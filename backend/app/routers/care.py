"""Care data inside one circle. Every route depends on `circle_member`, which checks membership."""

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .. import models as m
from .. import serialize as ser
from ..db import get_db
from ..deps import EDIT, MANAGE, VIEW, Member, circle_member
from ..errors import ApiError, not_found
from ..schedule import dose_key, format_time, is_scheduled_on
from ..schemas import ActiveParentIn, AppointmentIn, DoseIn, DoseRef, Id, MedicationIn, PersonIn, RotaIn, SupplyIn
from ..security import new_id

router = APIRouter(prefix="/circles/{circle_id}", tags=["care"])


def log(db: Session, me: Member, type_: str, text: str, parent_id: str | None) -> None:
    """Write to the shared activity history (the server decides the wording, not the client)."""
    db.add(
        m.Activity(circle_id=me.circle_id, id=new_id(), actor=me.user.first, type=type_, parent_id=parent_id, text=text)
    )
    me.user.last_active = datetime.now(UTC)


def _person(db: Session, me: Member, parent_id: str) -> m.Person:
    p = db.get(m.Person, (me.circle_id, parent_id))
    if not p:
        raise not_found("Person")
    return p


@router.get("/state")
def state(me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> dict:
    return ser.circle_state(db, me.circle_id, me.user, me.membership)


@router.put("/active-parent", status_code=204)
def set_active_parent(
    body: ActiveParentIn, me: Member = Depends(circle_member), db: Session = Depends(get_db)
) -> Response:
    _person(db, me, body.id)
    me.membership.active_parent_id = body.id
    db.commit()
    return Response(status_code=204)


# ---------- doses ----------


@router.post("/doses")
def log_dose(body: DoseIn, me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> dict:
    me.require(VIEW)  # every role may confirm doses
    med = db.get(m.Medication, (me.circle_id, body.med_id))
    if not med:
        raise not_found("Medication")
    if body.time not in med.times or not is_scheduled_on(
        med.frequency, med.days, med.start_date, med.end_date, body.date
    ):
        raise ApiError(422, "not_scheduled", f"{med.name} isn't scheduled at that time.")
    # The server runs in UTC; allow one day ahead so families east of UTC can confirm early-morning doses.
    if body.date > (datetime.now(UTC) + timedelta(days=1)).date().isoformat():
        raise ApiError(422, "future_dose", "A dose can't be confirmed before its day.")
    key = dose_key(med.id, body.date, body.time)
    row = db.get(m.DoseLog, (me.circle_id, key)) or m.DoseLog(circle_id=me.circle_id, key=key)
    row.status, row.by, row.at = body.status, me.user.first, datetime.now(UTC)
    db.add(row)
    log(db, me, "medication", f"marked {med.name} ({format_time(body.time)}) as {body.status}", med.parent_id)
    db.commit()
    return {"key": key, "status": row.status, "by": row.by, "at": ser.iso(row.at)}


@router.post("/doses/clear", status_code=204)
def clear_dose(body: DoseRef, me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> Response:
    me.require(VIEW)
    med = db.get(m.Medication, (me.circle_id, body.med_id))
    row = db.get(m.DoseLog, (me.circle_id, dose_key(body.med_id, body.date, body.time)))
    if row:
        db.delete(row)
        if med:
            log(db, me, "medication", f"cleared the status of {med.name} ({format_time(body.time)})", med.parent_id)
        db.commit()
    return Response(status_code=204)


# ---------- medications ----------


@router.put("/medications/{med_id}")
def save_medication(
    med_id: Id, body: MedicationIn, me: Member = Depends(circle_member), db: Session = Depends(get_db)
) -> dict:
    me.require(EDIT)
    _person(db, me, body.parent_id)
    med = db.get(m.Medication, (me.circle_id, med_id))
    created = med is None
    if created:
        med = m.Medication(circle_id=me.circle_id, id=med_id)
    elif med.parent_id != body.parent_id:
        raise ApiError(422, "invalid", "A medication can't be moved to another person.")
    med.parent_id = body.parent_id
    med.name, med.strength, med.dosage = body.name, body.strength, body.dosage
    med.purpose, med.instructions, med.frequency = body.purpose, body.instructions, body.frequency
    med.days, med.times = body.days, body.times
    med.start_date, med.end_date = body.start_date, body.end_date or None
    med.reminders = body.reminders.model_dump()
    db.add(med)
    text = f"added {med.name} ({med.strength or med.dosage}) to the schedule" if created else f"updated {med.name}"
    log(db, me, "medication", text, med.parent_id)
    db.commit()
    return ser.medication(med)


@router.delete("/medications/{med_id}", status_code=204)
def delete_medication(med_id: Id, me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> Response:
    me.require(EDIT)
    med = db.get(m.Medication, (me.circle_id, med_id))
    if not med:
        raise not_found("Medication")
    db.delete(med)  # past confirmations stay in dose_logs and the activity history
    log(db, me, "medication", f"removed {med.name} from the schedule", med.parent_id)
    db.commit()
    return Response(status_code=204)


@router.put("/medications/{med_id}/supply")
def set_supply(med_id: Id, body: SupplyIn, me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> dict:
    """Refill tracker: stock counted on a date. Confirmed doses since then are subtracted by the app."""
    me.require(EDIT)
    med = db.get(m.Medication, (me.circle_id, med_id))
    if not med:
        raise not_found("Medication")
    if body.clear:
        med.supply = None
        log(db, me, "medication", f"stopped tracking stock of {med.name}", med.parent_id)
    else:
        med.supply = {
            "onHand": body.on_hand,
            "perDose": body.per_dose,
            "countedOn": body.counted_on,
            "warnDays": body.warn_days,
        }
        count = int(body.on_hand) if body.on_hand is not None and float(body.on_hand).is_integer() else body.on_hand
        log(db, me, "medication", f"counted {count} of {med.name} in stock", med.parent_id)
    db.commit()
    return ser.medication(med)


# ---------- people being cared for ----------


def _initials(name: str) -> str:
    return "".join(w[0] for w in name.split()[:2]).upper()


@router.put("/people/{person_id}")
def save_person(
    person_id: Id, body: PersonIn, me: Member = Depends(circle_member), db: Session = Depends(get_db)
) -> dict:
    p = db.get(m.Person, (me.circle_id, person_id))
    created = p is None
    me.require(MANAGE if created else EDIT)  # adding someone new is the primary caregiver's call
    if created:
        p = m.Person(circle_id=me.circle_id, id=person_id, rota={})
    first = body.name.split()[0]
    p.name, p.first, p.initials = body.name, first, _initials(body.name)
    p.relation, p.possessive, p.age = body.relation, f"your {body.relation.lower()}", body.age
    p.town, p.lives_with, p.gp, p.emergency, p.note = body.town, body.lives_with, body.gp, body.emergency, body.note
    p.conditions = [c.strip() for c in body.conditions if c.strip()]
    p.allergies = [a.strip() for a in body.allergies if a.strip()] or ["None known"]
    if created:
        p.tone = body.tone
    db.add(p)
    log(
        db,
        me,
        "circle",
        f"started caring for {first} in Everwell" if created else f"updated {first}'s care profile",
        person_id,
    )
    db.commit()
    return ser.person(p)


@router.put("/people/{person_id}/rota")
def save_rota(person_id: Id, body: RotaIn, me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> dict:
    me.require(EDIT)
    p = _person(db, me, person_id)
    members = {ms.user_id for ms in db.scalars(select(m.Membership).where(m.Membership.circle_id == me.circle_id))}
    unknown = {uid for day in body.values() for uid in day.values()} - members
    if unknown:
        raise ApiError(422, "invalid", "Everyone on the rota must be in the care circle.")
    p.rota = {day: dict(parts) for day, parts in body.items() if parts}
    log(db, me, "circle", f"changed who's on duty for {p.first}", person_id)
    db.commit()
    return ser.person(p)


# ---------- appointments ----------


@router.put("/appointments/{appt_id}")
def save_appointment(
    appt_id: Id, body: AppointmentIn, me: Member = Depends(circle_member), db: Session = Depends(get_db)
) -> dict:
    me.require(EDIT)
    _person(db, me, body.parent_id)
    appt = db.get(m.Appointment, (me.circle_id, appt_id))
    created = appt is None
    if created:
        if body.date < (datetime.now(UTC) - timedelta(days=1)).date().isoformat():
            raise ApiError(422, "invalid", "That date has already passed.")
        appt = m.Appointment(circle_id=me.circle_id, id=appt_id)
    for field in ("parent_id", "doctor", "specialty", "date", "time", "location", "notes", "outcome", "escort"):
        setattr(appt, field, getattr(body, field))
    db.add(appt)
    text = (
        f"scheduled {appt.specialty.lower()} with {appt.doctor}"
        if created
        else f"updated the appointment with {appt.doctor}"
    )
    log(db, me, "appointment", text, appt.parent_id)
    db.commit()
    return ser.appointment(appt)


@router.delete("/appointments/{appt_id}", status_code=204)
def delete_appointment(appt_id: Id, me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> Response:
    me.require(EDIT)
    appt = db.get(m.Appointment, (me.circle_id, appt_id))
    if not appt:
        raise not_found("Appointment")
    db.delete(appt)
    log(db, me, "appointment", f"cancelled the appointment with {appt.doctor}", appt.parent_id)
    db.commit()
    return Response(status_code=204)


# ---------- notifications ----------


@router.post("/notifications/read-all", status_code=204)
def read_all(me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> Response:
    db.execute(update(m.Notification).where(m.Notification.circle_id == me.circle_id).values(read=True))
    db.commit()
    return Response(status_code=204)


@router.post("/notifications/{notif_id}/read", status_code=204)
def read_one(notif_id: Id, me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> Response:
    n = db.get(m.Notification, (me.circle_id, notif_id))
    if not n:
        raise not_found("Notification")
    n.read = True
    db.commit()
    return Response(status_code=204)


@router.delete("/notifications/{notif_id}", status_code=204)
def dismiss(notif_id: Id, me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> Response:
    n = db.get(m.Notification, (me.circle_id, notif_id))
    if n:
        db.delete(n)
        db.commit()
    return Response(status_code=204)


@router.get("/activity")
def activity(
    me: Member = Depends(circle_member), db: Session = Depends(get_db), before: str | None = None, limit: int = 100
) -> list[dict]:
    """Older history, page by page (the state endpoint returns the latest 300)."""
    q = select(m.Activity).where(m.Activity.circle_id == me.circle_id)
    if before:
        try:
            q = q.where(m.Activity.at < datetime.fromisoformat(before.replace("Z", "+00:00")))
        except ValueError as exc:
            raise ApiError(422, "invalid", "`before` must be an ISO date-time.") from exc
    rows = db.scalars(q.order_by(m.Activity.at.desc()).limit(max(1, min(limit, 300))))
    return [ser.activity(a) for a in rows]
