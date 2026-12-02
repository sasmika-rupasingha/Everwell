"""Builds the same `State` object the frontend works with (see frontend/src/types.ts)."""

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models as m


def iso(dt: datetime | None) -> str | None:
    if dt is None:
        return None
    if not dt.tzinfo:
        dt = dt.replace(tzinfo=UTC)
    return dt.isoformat().replace("+00:00", "Z")


def person(p: m.Person) -> dict:
    return {
        "id": p.id,
        "name": p.name,
        "first": p.first,
        "relation": p.relation,
        "possessive": p.possessive,
        "age": p.age,
        "initials": p.initials,
        "tone": p.tone,
        "town": p.town,
        "livesWith": p.lives_with,
        "conditions": p.conditions,
        "allergies": p.allergies,
        "gp": p.gp,
        "emergency": p.emergency,
        "note": p.note,
        "rota": p.rota or {},
    }


def medication(x: m.Medication) -> dict:
    return {
        "id": x.id,
        "parentId": x.parent_id,
        "name": x.name,
        "strength": x.strength,
        "dosage": x.dosage,
        "purpose": x.purpose,
        "instructions": x.instructions,
        "frequency": x.frequency,
        "days": x.days,
        "times": x.times,
        "startDate": x.start_date,
        "endDate": x.end_date,
        "reminders": x.reminders,
        "supply": x.supply,
    }


def appointment(a: m.Appointment) -> dict:
    out = {
        "id": a.id,
        "parentId": a.parent_id,
        "doctor": a.doctor,
        "specialty": a.specialty,
        "date": a.date,
        "time": a.time,
        "location": a.location,
        "notes": a.notes,
        "escort": a.escort,
    }
    if a.outcome:
        out["outcome"] = a.outcome
    return out


def activity(a: m.Activity) -> dict:
    return {"id": a.id, "at": iso(a.at), "actor": a.actor, "type": a.type, "parentId": a.parent_id, "text": a.text}


def notification(n: m.Notification) -> dict:
    return {
        "id": n.id,
        "kind": n.kind,
        "parentId": n.parent_id,
        "title": n.title,
        "body": n.body,
        "at": iso(n.at),
        "read": n.read,
        "target": n.target,
    }


def circle_state(db: Session, circle_id: str, user: m.User, membership: m.Membership) -> dict:
    where = lambda model: model.circle_id == circle_id  # noqa: E731
    parents = db.scalars(select(m.Person).where(where(m.Person)).order_by(m.Person.id)).all()
    members = db.execute(
        select(m.Membership, m.User).join(m.User, m.User.id == m.Membership.user_id).where(where(m.Membership))
    ).all()
    active = (
        membership.active_parent_id
        if any(p.id == membership.active_parent_id for p in parents)
        else (parents[0].id if parents else "")
    )
    return {
        "circleId": circle_id,
        "role": membership.role,
        "activeParentId": active,
        "profile": {
            "name": user.name,
            "first": user.first,
            "email": user.email,
            "phone": user.phone,
            "relation": membership.relation or user.relation,
        },
        "parents": [person(p) for p in parents],
        "medications": [medication(x) for x in db.scalars(select(m.Medication).where(where(m.Medication)))],
        "doseLog": {
            d.key: {"status": d.status, "by": d.by, "at": iso(d.at)}
            for d in db.scalars(select(m.DoseLog).where(where(m.DoseLog)))
        },
        "appointments": [appointment(a) for a in db.scalars(select(m.Appointment).where(where(m.Appointment)))],
        "members": [
            {
                "id": u.id,
                "name": u.name,
                "first": u.first,
                "relation": ms.relation or u.relation,
                "role": ms.role,
                "email": u.email,
                "tone": u.tone,
                "lastActive": iso(u.last_active),
                **({"you": True} if u.id == user.id else {}),
            }
            for ms, u in members
        ],
        "invites": [
            {
                "id": i.id,
                "name": i.name,
                "email": i.email,
                "relation": i.relation,
                "role": i.role,
                "sentAt": iso(i.sent_at),
                "message": i.message,
            }
            for i in db.scalars(select(m.Invite).where(where(m.Invite)))
        ],
        "activity": [
            activity(a)
            for a in db.scalars(select(m.Activity).where(where(m.Activity)).order_by(m.Activity.at.desc()).limit(300))
        ],
        "notifications": [
            notification(n)
            for n in db.scalars(
                select(m.Notification).where(where(m.Notification)).order_by(m.Notification.at.desc()).limit(100)
            )
        ],
        "prefs": user.prefs,
    }
