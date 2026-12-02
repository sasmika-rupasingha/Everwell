"""
Database tables. Everything that belongs to a care circle has a composite primary key
(circle_id, id): ids can be created by the client for instant UI, but every query is
scoped by circle, so one circle can never read or overwrite another circle's rows.
"""

from datetime import UTC, datetime

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, ForeignKeyConstraint, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


def utcnow() -> datetime:
    return datetime.now(UTC)


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(200))
    name: Mapped[str] = mapped_column(String(120))
    first: Mapped[str] = mapped_column(String(60))
    phone: Mapped[str] = mapped_column(String(40), default="")
    relation: Mapped[str] = mapped_column(String(60), default="")
    tone: Mapped[str] = mapped_column(String(20), default="#DDE7D8")
    prefs: Mapped[dict] = mapped_column(JSON)
    last_active: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class AuthSession(Base):
    """Server-side session. Only a SHA-256 of the cookie token is stored."""

    __tablename__ = "auth_sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Circle(Base):
    __tablename__ = "circles"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Membership(Base):
    __tablename__ = "memberships"
    circle_id: Mapped[str] = mapped_column(ForeignKey("circles.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    role: Mapped[str] = mapped_column(String(20))  # primary | secondary | family
    relation: Mapped[str] = mapped_column(String(60), default="")
    active_parent_id: Mapped[str | None] = mapped_column(String(40), nullable=True)


class CircleOwned:
    """Mixin: composite key (circle_id, id)."""

    circle_id: Mapped[str] = mapped_column(ForeignKey("circles.id", ondelete="CASCADE"), primary_key=True)
    id: Mapped[str] = mapped_column(String(40), primary_key=True)


class Person(CircleOwned, Base):
    """Someone the circle cares for."""

    __tablename__ = "people"
    name: Mapped[str] = mapped_column(String(120))
    first: Mapped[str] = mapped_column(String(60))
    relation: Mapped[str] = mapped_column(String(60))
    possessive: Mapped[str] = mapped_column(String(60))
    age: Mapped[int] = mapped_column(Integer)
    initials: Mapped[str] = mapped_column(String(4))
    tone: Mapped[str] = mapped_column(String(20))
    town: Mapped[str] = mapped_column(String(80), default="")
    lives_with: Mapped[str] = mapped_column(String(160), default="")
    conditions: Mapped[list] = mapped_column(JSON, default=list)
    allergies: Mapped[list] = mapped_column(JSON, default=list)
    gp: Mapped[str] = mapped_column(String(120), default="")
    emergency: Mapped[str] = mapped_column(String(160), default="")
    note: Mapped[str] = mapped_column(Text, default="")
    # Who is on duty: {"1": {"morning": "<user id>", ...}, ...} with "0" = Sunday.
    rota: Mapped[dict] = mapped_column(JSON, default=dict)


class Medication(CircleOwned, Base):
    __tablename__ = "medications"
    parent_id: Mapped[str] = mapped_column(String(40))
    name: Mapped[str] = mapped_column(String(120))
    strength: Mapped[str] = mapped_column(String(60), default="")
    dosage: Mapped[str] = mapped_column(String(60))
    purpose: Mapped[str] = mapped_column(String(120), default="")
    instructions: Mapped[str] = mapped_column(Text, default="")
    frequency: Mapped[str] = mapped_column(String(20))
    days: Mapped[list] = mapped_column(JSON, default=list)
    times: Mapped[list] = mapped_column(JSON, default=list)
    start_date: Mapped[str] = mapped_column(String(10))
    end_date: Mapped[str | None] = mapped_column(String(10), nullable=True)
    reminders: Mapped[dict] = mapped_column(JSON)
    # Refill tracking: {"onHand", "perDose", "countedOn", "warnDays"} or null.
    supply: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    __table_args__ = (
        ForeignKeyConstraint(["circle_id", "parent_id"], ["people.circle_id", "people.id"], ondelete="CASCADE"),
    )


class DoseLog(Base):
    """A confirmation. key = "<medId>|<YYYY-MM-DD>|<HH:MM>"."""

    __tablename__ = "dose_logs"
    circle_id: Mapped[str] = mapped_column(ForeignKey("circles.id", ondelete="CASCADE"), primary_key=True)
    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    status: Mapped[str] = mapped_column(String(10))  # taken | missed
    by: Mapped[str] = mapped_column(String(60))
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Appointment(CircleOwned, Base):
    __tablename__ = "appointments"
    parent_id: Mapped[str] = mapped_column(String(40))
    doctor: Mapped[str] = mapped_column(String(120))
    specialty: Mapped[str] = mapped_column(String(120))
    date: Mapped[str] = mapped_column(String(10))
    time: Mapped[str] = mapped_column(String(5))
    location: Mapped[str] = mapped_column(String(200), default="")
    notes: Mapped[str] = mapped_column(Text, default="")
    outcome: Mapped[str | None] = mapped_column(Text, nullable=True)
    escort: Mapped[str] = mapped_column(String(60), default="")
    __table_args__ = (
        ForeignKeyConstraint(["circle_id", "parent_id"], ["people.circle_id", "people.id"], ondelete="CASCADE"),
    )


class Invite(CircleOwned, Base):
    __tablename__ = "invites"
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str] = mapped_column(String(254))
    relation: Mapped[str] = mapped_column(String(60), default="")
    role: Mapped[str] = mapped_column(String(20))
    message: Mapped[str] = mapped_column(Text, default="")
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    sent_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Activity(CircleOwned, Base):
    __tablename__ = "activity"
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    actor: Mapped[str] = mapped_column(String(60))
    type: Mapped[str] = mapped_column(String(20))
    parent_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    text: Mapped[str] = mapped_column(Text)


class Notification(CircleOwned, Base):
    __tablename__ = "notifications"
    kind: Mapped[str] = mapped_column(String(10))  # safety | action | info
    parent_id: Mapped[str | None] = mapped_column(String(40), nullable=True)
    title: Mapped[str] = mapped_column(String(200))
    body: Mapped[str] = mapped_column(Text)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    target: Mapped[str | None] = mapped_column(String(20), nullable=True)
