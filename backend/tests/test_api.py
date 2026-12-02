from datetime import date, datetime

from app.schedule import dose_status, format_time, is_scheduled_on

from .conftest import csrf, login

TODAY = date.today().isoformat()


def test_login_and_state(client):
    me = login(client)
    assert me["circles"][0]["id"] == "demo-hughes"
    st = client.get("/api/v1/circles/demo-hughes/state").json()
    assert st["profile"]["first"] == "Sarah"
    assert {p["id"] for p in st["parents"]} == {"eleanor", "robert"}
    assert any(m["you"] for m in st["members"] if "you" in m)


def test_wrong_password_is_generic(client):
    r = client.post("/api/v1/auth/login", json={"email": "sarah@everwell.demo", "password": "nope"})
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "bad_credentials"
    r = client.post("/api/v1/auth/login", json={"email": "nobody@everwell.demo", "password": "nope"})
    assert r.json()["error"]["code"] == "bad_credentials"


def test_requires_login(client):
    assert client.get("/api/v1/circles/demo-hughes/state").status_code == 401


def test_csrf_required_for_changes(client):
    login(client)
    body = {"medId": "m1", "date": TODAY, "time": "08:00", "status": "taken"}
    assert client.post("/api/v1/circles/demo-hughes/doses", json=body).status_code == 403
    r = client.post("/api/v1/circles/demo-hughes/doses", json=body, headers=csrf(client))
    assert r.status_code == 200, r.text
    assert r.json()["by"] == "Sarah"


def test_other_circles_are_invisible(client):
    """A new user can't read or change the demo circle (no IDOR)."""
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "name": "Nimal Perera",
            "email": "nimal@example.com",
            "password": "a-long-password-1",
            "parent": {"name": "Kamala Perera", "relation": "Mother", "age": 80},
        },
    )
    assert reg.status_code == 201, reg.text
    assert client.get("/api/v1/circles/demo-hughes/state").status_code == 404
    r = client.put(
        "/api/v1/circles/demo-hughes/medications/m1",
        json={
            "parentId": "eleanor",
            "name": "X",
            "dosage": "1",
            "frequency": "daily",
            "times": ["08:00"],
            "startDate": TODAY,
        },
        headers=csrf(client),
    )
    assert r.status_code == 404
    own = reg.json()["circles"][0]["id"]
    assert client.get(f"/api/v1/circles/{own}/state").json()["parents"][0]["first"] == "Kamala"


def test_family_member_cannot_edit_medication(client):
    # Michael is a family member: he may confirm doses but not change the schedule.
    from app import db as dbmod
    from app import models as m
    from app.security import hash_password

    db = next(dbmod.get_db())
    db.get(m.User, "demo-michael").password_hash = hash_password("michael-password-1")
    db.commit()
    db.close()
    login(client, "michael@everwell.demo", "michael-password-1")
    r = client.delete("/api/v1/circles/demo-hughes/medications/m1", headers=csrf(client))
    assert r.status_code == 403


def test_medication_validation(client):
    login(client)
    r = client.put(
        "/api/v1/circles/demo-hughes/medications/new1",
        json={
            "parentId": "eleanor",
            "name": "Test",
            "dosage": "1 tablet",
            "frequency": "daily",
            "times": ["08:00", "08:00"],
            "startDate": TODAY,
        },
        headers=csrf(client),
    )
    assert r.status_code == 422
    r = client.put(
        "/api/v1/circles/demo-hughes/medications/new1",
        json={
            "parentId": "eleanor",
            "name": "Test",
            "dosage": "1 tablet",
            "frequency": "daily",
            "times": ["09:00"],
            "startDate": TODAY,
        },
        headers=csrf(client),
    )
    assert r.status_code == 200, r.text
    hist = client.get("/api/v1/circles/demo-hughes/state").json()["activity"]
    assert hist[0]["text"] == "added Test (1 tablet) to the schedule"


def test_invite_flow(client):
    login(client)
    r = client.post(
        "/api/v1/circles/demo-hughes/invites", json={"name": "Ravi", "email": "ravi@example.com"}, headers=csrf(client)
    )
    assert r.status_code == 201
    token = r.json()["acceptPath"].split("token=")[1]
    client.post("/api/v1/auth/logout", headers=csrf(client))
    client.post(
        "/api/v1/auth/register",
        json={
            "name": "Ravi Silva",
            "email": "ravi@example.com",
            "password": "ravi-password-1",
            "parent": {"name": "Own Parent", "relation": "Father", "age": 70},
        },
    )
    r = client.post("/api/v1/invites/accept", json={"token": token}, headers=csrf(client))
    assert r.status_code == 200, r.text
    assert client.get("/api/v1/circles/demo-hughes/state").json()["role"] == "family"


def test_login_rate_limited(client):
    for _ in range(10):
        client.post("/api/v1/auth/login", json={"email": "sarah@everwell.demo", "password": "wrong"})
    r = client.post("/api/v1/auth/login", json={"email": "sarah@everwell.demo", "password": "wrong"})
    assert r.status_code == 429


def test_refill_tracking(client):
    login(client)
    st = client.get("/api/v1/circles/demo-hughes/state").json()
    assert next(x for x in st["medications"] if x["id"] == "m2")["supply"]["onHand"] == 11
    r = client.put(
        "/api/v1/circles/demo-hughes/medications/m2/supply",
        json={"onHand": 30, "countedOn": TODAY},
        headers=csrf(client),
    )
    assert r.status_code == 200, r.text
    assert r.json()["supply"] == {"onHand": 30, "perDose": 1, "countedOn": TODAY, "warnDays": 7}
    assert (
        client.put(
            "/api/v1/circles/demo-hughes/medications/m2/supply", json={"onHand": 5}, headers=csrf(client)
        ).status_code
        == 422
    )
    r = client.put("/api/v1/circles/demo-hughes/medications/m2/supply", json={"clear": True}, headers=csrf(client))
    assert r.json()["supply"] is None


def test_rota_only_names_circle_members(client):
    login(client)
    ok = client.put(
        "/api/v1/circles/demo-hughes/people/eleanor/rota", json={"1": {"morning": "demo-emily"}}, headers=csrf(client)
    )
    assert ok.status_code == 200, ok.text
    assert ok.json()["rota"] == {"1": {"morning": "demo-emily"}}
    bad = client.put(
        "/api/v1/circles/demo-hughes/people/eleanor/rota", json={"1": {"morning": "someone-else"}}, headers=csrf(client)
    )
    assert bad.status_code == 422
    assert (
        client.put(
            "/api/v1/circles/demo-hughes/people/eleanor/rota",
            json={"9": {"morning": "demo-emily"}},
            headers=csrf(client),
        ).status_code
        == 422
    )


def test_add_and_edit_person(client):
    login(client)
    body = {"name": "Kamala Perera", "relation": "Aunt", "age": 84, "allergies": [], "conditions": ["Asthma"]}
    r = client.put("/api/v1/circles/demo-hughes/people/kamala", json=body, headers=csrf(client))
    assert r.status_code == 200, r.text
    assert (
        r.json()["initials"] == "KP"
        and r.json()["allergies"] == ["None known"]
        and r.json()["possessive"] == "your aunt"
    )
    r = client.put("/api/v1/circles/demo-hughes/people/kamala", json={**body, "age": 85}, headers=csrf(client))
    assert r.json()["age"] == 85
    assert any(p["id"] == "kamala" for p in client.get("/api/v1/circles/demo-hughes/state").json()["parents"])


def test_schedule_rules():
    now = datetime(2026, 11, 30, 10, 30)
    assert dose_status(None, "2026-11-30", "11:00", now) == "upcoming"
    assert dose_status(None, "2026-11-30", "09:00", now) == "overdue"
    assert dose_status(None, "2026-11-30", "08:00", now) == "missed"
    assert dose_status("taken", "2026-11-30", "08:00", now) == "taken"
    assert is_scheduled_on("days", [1], "2026-11-01", None, "2026-11-30")  # Monday
    assert not is_scheduled_on("alternate", [], "2026-11-01", None, "2026-11-04")
    assert format_time("13:05") == "1:05 PM"
