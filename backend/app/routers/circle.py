"""Who is in the circle: invitations, roles, removal, and the signed-in user's own profile and prefs."""

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db
from ..deps import MANAGE, Member, circle_member, current_user
from ..errors import ApiError, forbidden, not_found
from ..routers.care import log
from ..schemas import AcceptInviteIn, Id, InviteIn, PrefsIn, ProfileIn, RoleIn
from ..security import new_id, new_token, token_hash

router = APIRouter(tags=["circle"])

ROLE_LABEL = {"primary": "primary caregiver", "secondary": "secondary caregiver", "family": "family member"}
INVITE_DAYS = 14


@router.post("/circles/{circle_id}/invites", status_code=201)
def invite(body: InviteIn, me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> dict:
    me.require(MANAGE)
    email = body.email.lower()
    in_circle = db.scalar(
        select(func.count())
        .select_from(m.Membership)
        .join(m.User, m.User.id == m.Membership.user_id)
        .where(m.Membership.circle_id == me.circle_id, m.User.email == email)
    )
    invited = db.scalar(
        select(func.count()).select_from(m.Invite).where(m.Invite.circle_id == me.circle_id, m.Invite.email == email)
    )
    if in_circle or invited:
        raise ApiError(409, "duplicate", "This person is already in the circle or invited.")
    token = new_token()
    inv = m.Invite(
        circle_id=me.circle_id,
        id=new_id(),
        name=body.name,
        email=email,
        relation=body.relation,
        role=body.role,
        message=body.message,
        token_hash=token_hash(token),
    )
    db.add(inv)
    log(db, me, "circle", f"invited {inv.name} as {ROLE_LABEL[inv.role]}", None)
    db.commit()
    # Email sending is not connected yet: the link is returned once so the inviter can share it.
    return {"id": inv.id, "acceptPath": f"/join?token={token}"}


@router.delete("/circles/{circle_id}/invites/{invite_id}", status_code=204)
def cancel_invite(invite_id: Id, me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> Response:
    me.require(MANAGE)
    inv = db.get(m.Invite, (me.circle_id, invite_id))
    if not inv:
        raise not_found("Invitation")
    db.delete(inv)
    log(db, me, "circle", f"cancelled the invitation to {inv.name}", None)
    db.commit()
    return Response(status_code=204)


@router.post("/invites/accept")
def accept_invite(body: AcceptInviteIn, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    inv = db.scalar(select(m.Invite).where(m.Invite.token_hash == token_hash(body.token)))
    sent = inv.sent_at if inv and inv.sent_at.tzinfo else (inv.sent_at.replace(tzinfo=UTC) if inv else None)
    if not inv or sent < datetime.now(UTC) - timedelta(days=INVITE_DAYS):
        raise ApiError(404, "invite_invalid", "This invitation has expired or was cancelled.")
    if inv.email != user.email:
        raise forbidden("This invitation was sent to a different email address.")
    if not db.get(m.Membership, (inv.circle_id, user.id)):
        db.add(m.Membership(circle_id=inv.circle_id, user_id=user.id, role=inv.role, relation=inv.relation))
        db.add(
            m.Activity(
                circle_id=inv.circle_id,
                id=new_id(),
                actor=user.first,
                type="circle",
                parent_id=None,
                text=f"joined the care circle as a {ROLE_LABEL[inv.role]}",
            )
        )
    db.delete(inv)
    db.commit()
    return {"circleId": inv.circle_id}


@router.patch("/circles/{circle_id}/members/{user_id}", status_code=204)
def set_role(user_id: Id, body: RoleIn, me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> Response:
    me.require(MANAGE)
    if user_id == me.user.id:
        raise ApiError(422, "invalid", "You can't change your own role.")
    ms = db.get(m.Membership, (me.circle_id, user_id))
    if not ms:
        raise not_found("Member")
    ms.role = body.role
    who = db.get(m.User, user_id)
    log(db, me, "circle", f"made {who.first if who else 'someone'} a {ROLE_LABEL[body.role]}", None)
    db.commit()
    return Response(status_code=204)


@router.delete("/circles/{circle_id}/members/{user_id}", status_code=204)
def remove_member(user_id: Id, me: Member = Depends(circle_member), db: Session = Depends(get_db)) -> Response:
    me.require(MANAGE)
    if user_id == me.user.id:
        raise ApiError(422, "invalid", "The primary caregiver can't remove themselves.")
    ms = db.get(m.Membership, (me.circle_id, user_id))
    if not ms:
        raise not_found("Member")
    who = db.get(m.User, user_id)
    db.delete(ms)
    log(db, me, "circle", f"removed {who.first if who else 'someone'} from the care circle", None)
    db.commit()
    return Response(status_code=204)


# ---------- the signed-in user ----------


@router.put("/me/profile")
def save_profile(body: ProfileIn, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    email = body.email.lower()
    if email != user.email and db.scalar(select(func.count()).select_from(m.User).where(m.User.email == email)):
        raise ApiError(409, "email_taken", "Another account already uses this email.")
    user.name, user.first, user.email, user.phone, user.relation = (
        body.name,
        body.name.split()[0],
        email,
        body.phone,
        body.relation,
    )
    for ms in db.scalars(select(m.Membership).where(m.Membership.user_id == user.id)):
        ms.relation = body.relation
        db.add(
            m.Activity(
                circle_id=ms.circle_id,
                id=new_id(),
                actor=user.first,
                type="settings",
                parent_id=None,
                text="updated their profile details",
            )
        )
    db.commit()
    return {"name": user.name, "first": user.first, "email": user.email, "phone": user.phone, "relation": user.relation}


@router.put("/me/prefs")
def save_prefs(body: PrefsIn, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    user.prefs = body.model_dump(by_alias=True)
    db.commit()
    return user.prefs
