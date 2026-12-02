from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from .. import models as m
from ..config import get_settings
from ..db import get_db
from ..deps import current_user
from ..errors import ApiError
from ..schemas import DEFAULT_PREFS, LoginIn, RegisterIn
from ..security import (
    SESSION_COOKIE,
    clear_auth_cookies,
    hash_password,
    limiter,
    new_id,
    new_token,
    session_expiry,
    set_auth_cookies,
    set_csrf_cookie,
    token_hash,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])

TONES = ["#DDE7D8", "#F1DDD3", "#EFE3C8", "#DCE3EE"]


def _limit(request: Request, action: str) -> None:
    ip = request.client.host if request.client else "unknown"
    if not limiter.allow(f"{action}:{ip}", get_settings().auth_rate_limit_per_minute):
        raise ApiError(429, "rate_limited", "Too many attempts. Please wait a minute and try again.")


def _start_session(db: Session, response: Response, user: m.User) -> None:
    token = new_token()
    db.add(m.AuthSession(token_hash=token_hash(token), user_id=user.id, expires_at=session_expiry()))
    user.last_active = datetime.now(UTC)
    db.commit()
    set_auth_cookies(response, token)


def _me(db: Session, user: m.User) -> dict:
    rows = db.execute(
        select(m.Circle, m.Membership)
        .join(m.Membership, m.Membership.circle_id == m.Circle.id)
        .where(m.Membership.user_id == user.id)
    ).all()
    return {
        "user": {"id": user.id, "name": user.name, "first": user.first, "email": user.email},
        "circles": [{"id": c.id, "name": c.name, "role": ms.role} for c, ms in rows],
    }


def _possessive(relation: str) -> str:
    r = relation.strip().lower()
    return f"your {r}" if r else "their"


@router.post("/register", status_code=201)
def register(body: RegisterIn, request: Request, response: Response, db: Session = Depends(get_db)) -> dict:
    _limit(request, "register")
    email = body.email.lower()
    if db.scalar(select(func.count()).select_from(m.User).where(m.User.email == email)):
        # Same wording as a generic failure would invite enumeration; this is acceptable for sign-up UX.
        raise ApiError(409, "email_taken", "An account with this email already exists. Try signing in.")
    first = body.name.split()[0]
    user = m.User(
        id=new_id(),
        email=email,
        password_hash=hash_password(body.password),
        name=body.name,
        first=first,
        relation=body.relation,
        prefs=DEFAULT_PREFS,
    )
    circle = m.Circle(id=new_id(), name=f"{body.parent.name.split()[0]}'s care circle")
    parent_first = body.parent.name.split()[0]
    initials = "".join(w[0] for w in body.parent.name.split()[:2]).upper()
    parent = m.Person(
        circle_id=circle.id,
        id=new_id(),
        name=body.parent.name,
        first=parent_first,
        relation=body.parent.relation,
        possessive=_possessive(body.parent.relation),
        age=body.parent.age,
        initials=initials,
        tone=TONES[0],
    )
    db.add_all([user, circle])
    db.flush()
    db.add_all(
        [
            parent,
            m.Membership(
                circle_id=circle.id, user_id=user.id, role="primary", relation=body.relation, active_parent_id=parent.id
            ),
        ]
    )
    db.add(
        m.Activity(
            circle_id=circle.id,
            id=new_id(),
            actor=first,
            type="circle",
            parent_id=None,
            text=f"started a care circle for {parent_first}",
        )
    )
    _start_session(db, response, user)
    return _me(db, user)


@router.post("/login")
def login(body: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)) -> dict:
    _limit(request, "login")
    user = db.scalar(select(m.User).where(m.User.email == body.email.lower()))
    if not verify_password(user.password_hash if user else None, body.password) or not user:
        raise ApiError(401, "bad_credentials", "That email and password don't match.")
    _start_session(db, response, user)
    return _me(db, user)


@router.post("/logout", status_code=204)
def logout(
    request: Request, response: Response, db: Session = Depends(get_db), _: m.User = Depends(current_user)
) -> Response:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        db.execute(delete(m.AuthSession).where(m.AuthSession.token_hash == token_hash(token)))
        db.commit()
    response.status_code = 204
    clear_auth_cookies(response)
    return response


@router.get("/me")
def me(user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return _me(db, user)


@router.get("/csrf", status_code=204)
def csrf(response: Response) -> Response:
    """Refresh the CSRF cookie (e.g. after it was cleared)."""
    set_csrf_cookie(response)
    response.status_code = 204
    return response
