"""Request dependencies: who is signed in, CSRF, and circle membership with role checks."""

from dataclasses import dataclass
from datetime import UTC, datetime

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models as m
from .db import get_db
from .errors import ApiError, forbidden
from .security import SESSION_COOKIE, csrf_ok, token_hash

VIEW = {"primary", "secondary", "family"}
EDIT = {"primary", "secondary"}
MANAGE = {"primary"}
UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def current_user(request: Request, db: Session = Depends(get_db)) -> m.User:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise ApiError(401, "unauthenticated", "Please sign in.")
    sess = db.get(m.AuthSession, token_hash(token))
    if not sess or _aware(sess.expires_at) < datetime.now(UTC):
        raise ApiError(401, "unauthenticated", "Your session has ended. Please sign in again.")
    user = db.get(m.User, sess.user_id)
    if not user:
        raise ApiError(401, "unauthenticated", "Please sign in.")
    if request.method in UNSAFE and not csrf_ok(request):
        raise ApiError(403, "csrf", "This request could not be verified. Refresh the page and try again.")
    return user


@dataclass
class Member:
    user: m.User
    membership: m.Membership
    circle_id: str

    @property
    def role(self) -> str:
        return self.membership.role

    def require(self, roles: set[str]) -> None:
        if self.role not in roles:
            raise forbidden()


def circle_member(circle_id: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> Member:
    """Every circle route goes through this: no membership, no access (prevents IDOR)."""
    ms = db.scalar(select(m.Membership).where(m.Membership.circle_id == circle_id, m.Membership.user_id == user.id))
    if not ms:
        # Same answer whether the circle exists or not.
        raise ApiError(404, "not_found", "Care circle not found.")
    return Member(user=user, membership=ms, circle_id=circle_id)
