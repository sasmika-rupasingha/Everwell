"""
Demo data: the Hughes family, relative to today.

    python -m app.seed            # adds the demo circle if it isn't there
    python -m app.seed --reset    # deletes and recreates it

Demo login: sarah@everwell.demo / everwell-demo-2026  (also in .env.example and the README)
"""

import sys
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import delete
from sqlalchemy.orm import Session

from . import models as m
from .db import configure, engine, get_db
from .schemas import DEFAULT_PREFS
from .security import hash_password, new_token

DEMO_EMAIL = "sarah@everwell.demo"
DEMO_PASSWORD = "everwell-demo-2026"  # noqa: S105 - public demo account
CIRCLE = "demo-hughes"


def _d(offset: int) -> str:
    return (date.today() + timedelta(days=offset)).isoformat()


def _ago(minutes: int) -> datetime:
    return datetime.now(UTC) - timedelta(minutes=minutes)


def _at(day: str, hhmm: str, plus_minutes: int = 0) -> datetime:
    h, mi = (int(x) for x in hhmm.split(":"))
    local = datetime.fromisoformat(f"{day}T{h:02d}:{mi:02d}").astimezone()
    return (local + timedelta(minutes=plus_minutes)).astimezone(UTC)


def seed(db: Session, reset: bool = False) -> None:
    if db.get(m.Circle, CIRCLE):
        if not reset:
            print("Demo circle already exists. Use --reset to recreate it.")
            return
        for model in (
            m.DoseLog,
            m.Medication,
            m.Appointment,
            m.Invite,
            m.Activity,
            m.Notification,
            m.Membership,
            m.Person,
        ):
            db.execute(delete(model).where(model.circle_id == CIRCLE))
        db.execute(delete(m.Circle).where(m.Circle.id == CIRCLE))
        db.execute(delete(m.User).where(m.User.email.like("%@everwell.demo")))
        db.commit()

    users = {
        "sarah": m.User(
            id="demo-sarah",
            email=DEMO_EMAIL,
            password_hash=hash_password(DEMO_PASSWORD),
            name="Sarah Hughes",
            first="Sarah",
            phone="+94 77 123 4567",
            relation="Daughter",
            tone="#DDE7D8",
            prefs=DEFAULT_PREFS,
            last_active=_ago(4),
        ),
        "michael": m.User(
            id="demo-michael",
            email="michael@everwell.demo",
            password_hash=hash_password(new_token()),
            name="Michael Hughes",
            first="Michael",
            relation="Son",
            tone="#F1DDD3",
            prefs=DEFAULT_PREFS,
            last_active=_ago(170),
        ),
        "emily": m.User(
            id="demo-emily",
            email="emily@everwell.demo",
            password_hash=hash_password(new_token()),
            name="Emily Hughes",
            first="Emily",
            relation="Granddaughter",
            tone="#EFE3C8",
            prefs=DEFAULT_PREFS,
            last_active=_ago(960),
        ),
    }
    db.add(m.Circle(id=CIRCLE, name="Hughes family"))
    db.add_all(users.values())
    db.flush()
    db.add_all(
        [
            m.Membership(
                circle_id=CIRCLE, user_id="demo-sarah", role="primary", relation="Daughter", active_parent_id="eleanor"
            ),
            m.Membership(circle_id=CIRCLE, user_id="demo-michael", role="family", relation="Son"),
            m.Membership(circle_id=CIRCLE, user_id="demo-emily", role="secondary", relation="Granddaughter"),
        ]
    )
    db.add_all(
        [
            m.Person(
                circle_id=CIRCLE,
                id="eleanor",
                name="Eleanor Hughes",
                first="Eleanor",
                relation="Mother",
                possessive="your mother",
                age=78,
                initials="EH",
                tone="#DDE7D8",
                town="Kandy",
                lives_with="Lives alone, neighbour checks in daily",
                conditions=["High blood pressure", "Osteopenia", "Mild knee arthritis"],
                allergies=["Penicillin"],
                gp="Dr. James Wilson",
                emergency="Michael Hughes · +94 71 555 0192",
                note="Likes her morning tablets with a cup of tea.",
            ),
            m.Person(
                circle_id=CIRCLE,
                id="robert",
                name="Robert Hughes",
                first="Robert",
                relation="Father",
                possessive="your father",
                age=81,
                initials="RH",
                tone="#F1DDD3",
                town="Kandy",
                lives_with="Lives with Eleanor",
                conditions=["Type 2 diabetes", "Glaucoma"],
                allergies=["None known"],
                gp="Dr. Mark Ellis",
                emergency="Sarah Hughes · +94 77 123 4567",
                note="Hard of hearing on the left side. Call his mobile, not the landline.",
            ),
        ]
    )
    db.flush()

    def med(id_, parent, name, strength, dosage, purpose, instructions, times, sms=False, lead=10, freq="daily"):
        return m.Medication(
            circle_id=CIRCLE,
            id=id_,
            parent_id=parent,
            name=name,
            strength=strength,
            dosage=dosage,
            purpose=purpose,
            instructions=instructions,
            frequency=freq,
            days=[],
            times=times,
            start_date=_d(-90),
            end_date=None,
            reminders={"app": freq != "asNeeded", "email": False, "sms": sms, "lead": lead},
        )

    meds = [
        med("m1", "eleanor", "Vitamin D3", "1000 IU", "1 tablet", "Bone health", "With breakfast", ["08:00"]),
        med(
            "m2",
            "eleanor",
            "Amlodipine",
            "5 mg",
            "1 tablet",
            "Blood pressure",
            "Same time every morning",
            ["08:00"],
            sms=True,
        ),
        med(
            "m3",
            "eleanor",
            "Calcium carbonate",
            "600 mg",
            "1 tablet",
            "Bone health",
            "After lunch, with a full glass of water",
            ["13:00"],
        ),
        med(
            "m4",
            "eleanor",
            "Atorvastatin",
            "10 mg",
            "1 tablet",
            "Cholesterol",
            "After dinner",
            ["19:00"],
            sms=True,
            lead=30,
        ),
        med(
            "m5",
            "eleanor",
            "Paracetamol",
            "500 mg",
            "1–2 tablets",
            "Knee pain",
            "Only when needed. No more than 8 tablets in 24 hours",
            [],
            lead=0,
            freq="asNeeded",
        ),
        med(
            "m6", "robert", "Metformin", "500 mg", "1 tablet", "Blood sugar", "With meals", ["08:00", "20:00"], sms=True
        ),
        med("m7", "robert", "Aspirin", "75 mg", "1 tablet", "Heart health", "After breakfast", ["08:30"]),
        med(
            "m8",
            "robert",
            "Latanoprost eye drops",
            "0.005%",
            "1 drop each eye",
            "Glaucoma",
            "At bedtime, after removing glasses",
            ["21:30"],
        ),
    ]
    # Stock counts (Amlodipine runs low so the refill warning shows).
    for x in meds:
        stock = {"m1": (40, 10), "m2": (11, 6), "m4": (25, 6), "m6": (56, 6)}.get(x.id)
        if stock:
            x.supply = {"onHand": stock[0], "perDose": 1, "countedOn": _d(-stock[1]), "warnDays": 7}
    db.add_all(meds)

    # Who is on duty: weekdays Sarah mornings, Emily afternoons, Michael evenings; weekends shared.
    weekday = {"morning": "demo-sarah", "afternoon": "demo-emily", "evening": "demo-michael"}
    eleanor = db.get(m.Person, (CIRCLE, "eleanor"))
    robert = db.get(m.Person, (CIRCLE, "robert"))
    eleanor.rota = {
        "0": {"morning": "demo-emily", "evening": "demo-sarah"},
        **{str(d): weekday for d in range(1, 6)},
        "6": {"morning": "demo-michael", "evening": "demo-sarah"},
    }
    robert.rota = {str(d): {"morning": "demo-michael"} for d in (1, 3, 5)}

    people = ["Sarah", "Emily", "Sarah", "Michael"]
    gaps = {
        "m4|-1|19:00", "m3|-4|13:00", "m6|-2|20:00", "m8|-5|21:30",
        "m3|-9|13:00", "m4|-13|19:00", "m2|-17|08:00", "m3|-22|13:00", "m4|-26|19:00",
    }  # fmt: skip
    # Four weeks of history, with a few deliberate gaps.
    for offset in range(-29, 0):
        day = _d(offset)
        for mi, x in enumerate(meds):
            if x.frequency != "daily":
                continue
            for ti, t in enumerate(x.times):
                if f"{x.id}|{offset}|{t}" in gaps:
                    continue
                db.add(
                    m.DoseLog(
                        circle_id=CIRCLE,
                        key=f"{x.id}|{day}|{t}",
                        status="taken",
                        by=people[(mi - offset + ti + 12) % 4],
                        at=_at(day, t, (mi * 7 - offset * 3) % 23),
                    )
                )

    def appt(id_, parent, doctor, specialty, offset, time, location, notes, escort, outcome=None):
        return m.Appointment(
            circle_id=CIRCLE,
            id=id_,
            parent_id=parent,
            doctor=doctor,
            specialty=specialty,
            date=_d(offset),
            time=time,
            location=location,
            notes=notes,
            escort=escort,
            outcome=outcome,
        )

    db.add_all(
        [
            appt(
                "a1",
                "eleanor",
                "Dr. James Wilson",
                "Cardiology review",
                2,
                "10:30",
                "Riverside Medical Centre, Room 204",
                "Bring the last four weeks of blood pressure readings and the current medication list.",
                "Sarah",
            ),
            appt(
                "a2",
                "eleanor",
                "Dr. Priya Fernando",
                "Eye examination",
                9,
                "14:15",
                "Clearview Eye Clinic, 2nd floor",
                "Pupils will be dilated. Arrange a ride home.",
                "Emily",
            ),
            appt(
                "a3",
                "eleanor",
                "Dr. Anne Collins",
                "Bone density scan",
                23,
                "09:00",
                "Hillside Imaging, Wing B",
                "No calcium tablet on the morning of the scan.",
                "Michael",
            ),
            appt(
                "a4",
                "eleanor",
                "Dr. James Wilson",
                "Blood pressure check",
                -12,
                "11:00",
                "Riverside Medical Centre, Room 204",
                "Bring readings.",
                "Sarah",
                "Steady at 132/84. Continue Amlodipine 5 mg. Review in two weeks.",
            ),
            appt(
                "a5",
                "eleanor",
                "Dr. Rohan Silva",
                "Physiotherapy, knee",
                -26,
                "16:00",
                "Greenfield Physio Studio",
                "",
                "Emily",
                "Gentle exercises twice a day. Short walks are encouraged.",
            ),
            appt(
                "a6",
                "robert",
                "Dr. Mark Ellis",
                "Diabetes review",
                5,
                "08:45",
                "Lakeside Family Practice",
                "Fasting blood test first. No breakfast until afterwards.",
                "Michael",
            ),
            appt(
                "a7",
                "robert",
                "Dr. Priya Fernando",
                "Glaucoma pressure check",
                -8,
                "10:00",
                "Clearview Eye Clinic, 2nd floor",
                "",
                "Sarah",
                "Eye pressure is stable. Keep using the evening drops.",
            ),
        ]
    )
    db.add(
        m.Invite(
            circle_id=CIRCLE,
            id="i1",
            name="David Perera",
            email="david.perera@example.com",
            relation="Neighbour",
            role="family",
            token_hash="demo-" + new_token()[:40],
            sent_at=_ago(3120),
        )
    )

    for id_, mins, actor, type_, parent, text in [
        ("h1", 960, "Emily", "medication", "eleanor", "changed the Atorvastatin reminder to 30 minutes before, by SMS"),
        ("h2", 1200, "Sarah", "appointment", "eleanor", "scheduled a cardiology review with Dr. James Wilson"),
        ("h3", 1260, "Emily", "medication", "eleanor", "marked Calcium carbonate (1:00 PM) as taken"),
        ("h4", 1800, "Michael", "medication", "robert", "marked Metformin (8:00 PM) as taken"),
        ("h5", 3000, "Michael", "circle", None, "joined the care circle as a family member"),
        ("h6", 3120, "Sarah", "circle", None, "invited David Perera to the care circle"),
        ("h7", 4500, "Sarah", "appointment", "robert", "scheduled a diabetes review with Dr. Mark Ellis"),
        ("h8", 6000, "Emily", "appointment", "eleanor", "added notes after the physiotherapy visit"),
        ("h9", 8400, "Sarah", "medication", "eleanor", "added Calcium carbonate (600 mg) to the schedule"),
    ]:
        db.add(
            m.Activity(circle_id=CIRCLE, id=id_, at=_ago(mins), actor=actor, type=type_, parent_id=parent, text=text)
        )

    for id_, kind, parent, title, body, mins, read, target in [
        (
            "n1",
            "safety",
            "eleanor",
            "Evening dose missed yesterday",
            "Atorvastatin 10 mg at 7:00 PM was not confirmed by anyone in the circle.",
            720,
            False,
            "medication",
        ),
        (
            "n2",
            "action",
            "eleanor",
            "Cardiology review in 2 days",
            "Dr. James Wilson, 10:30 AM. Bring the blood pressure readings.",
            95,
            False,
            "appointments",
        ),
        (
            "n3",
            "info",
            "eleanor",
            "Emily changed a reminder",
            "Atorvastatin now reminds 30 minutes early, by SMS.",
            960,
            True,
            "activity",
        ),
        (
            "n4",
            "info",
            None,
            "Michael joined the circle",
            "He can see daily care and confirm doses.",
            3000,
            True,
            "circle",
        ),
        (
            "n5",
            "action",
            "robert",
            "Fasting test before the diabetes review",
            "Robert should skip breakfast before his diabetes review.",
            180,
            False,
            "appointments",
        ),
    ]:
        db.add(
            m.Notification(
                circle_id=CIRCLE,
                id=id_,
                kind=kind,
                parent_id=parent,
                title=title,
                body=body,
                at=_ago(mins),
                read=read,
                target=target,
            )
        )

    db.commit()
    print(f"Demo circle ready. Sign in as {DEMO_EMAIL} / {DEMO_PASSWORD}")


def main() -> None:
    configure()
    m.Base.metadata.create_all(engine())  # harmless when Alembic already created the tables
    db = next(get_db())
    try:
        seed(db, reset="--reset" in sys.argv)
    finally:
        db.close()


if __name__ == "__main__":
    main()
