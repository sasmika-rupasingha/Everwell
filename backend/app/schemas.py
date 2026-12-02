"""Request/response shapes. JSON uses camelCase to match the frontend's types.ts."""

import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, field_validator, model_validator
from pydantic.alias_generators import to_camel

Id = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,40}$")]
Date = Annotated[str, StringConstraints(pattern=r"^\d{4}-\d{2}-\d{2}$")]
Time = Annotated[str, StringConstraints(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]
Color = Annotated[str, StringConstraints(pattern=r"^#[0-9A-Fa-f]{6}$")]

Role = Literal["primary", "secondary", "family"]
Frequency = Literal["daily", "alternate", "days", "asNeeded"]


class Camel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, str_strip_whitespace=True)


# ---------- auth ----------


class ParentIn(Camel):
    name: str = Field(min_length=1, max_length=120)
    relation: str = Field(min_length=1, max_length=60)
    age: int = Field(ge=40, le=120)


class RegisterIn(Camel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=10, max_length=200)
    relation: str = Field(default="", max_length=60)
    parent: ParentIn


class LoginIn(Camel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


# ---------- care data ----------


class RemindersIn(Camel):
    app: bool = True
    email: bool = False
    sms: bool = False
    lead: int = Field(default=10, ge=0, le=240)


class MedicationIn(Camel):
    name: str = Field(min_length=1, max_length=120)
    strength: str = Field(default="", max_length=60)
    dosage: str = Field(min_length=1, max_length=60)
    purpose: str = Field(default="", max_length=120)
    instructions: str = Field(default="", max_length=1000)
    frequency: Frequency
    days: list[int] = Field(default_factory=list, max_length=7)
    times: list[str] = Field(default_factory=list, max_length=12)
    start_date: Date
    end_date: str | None = None
    reminders: RemindersIn = RemindersIn()
    parent_id: Id

    @field_validator("days")
    @classmethod
    def weekdays(cls, v: list[int]) -> list[int]:
        if any(d < 0 or d > 6 for d in v):
            raise ValueError("Days are 0 (Sunday) to 6 (Saturday).")
        return sorted(set(v))

    @field_validator("times")
    @classmethod
    def times_valid(cls, v: list[str]) -> list[str]:
        if any(not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", t) for t in v):
            raise ValueError("Times must look like 08:00.")
        if len(set(v)) != len(v):
            raise ValueError("Two reminders share the same time.")
        return sorted(v)

    @model_validator(mode="after")
    def schedule_valid(self) -> "MedicationIn":
        if self.frequency != "asNeeded" and not self.times:
            raise ValueError("Add at least one time of day.")
        if self.frequency == "asNeeded":
            self.times = []
        if self.frequency == "days" and not self.days:
            raise ValueError("Pick at least one day.")
        if self.end_date and self.end_date < self.start_date:
            raise ValueError("The end date is before the start date.")
        return self


class AppointmentIn(Camel):
    parent_id: Id
    doctor: str = Field(min_length=1, max_length=120)
    specialty: str = Field(min_length=1, max_length=120)
    date: Date
    time: Time
    location: str = Field(default="", max_length=200)
    notes: str = Field(default="", max_length=2000)
    outcome: str | None = Field(default=None, max_length=2000)
    escort: str = Field(default="", max_length=60)


class DoseIn(Camel):
    med_id: Id
    date: Date
    time: Time
    status: Literal["taken", "missed"] = "taken"


class DoseRef(Camel):
    med_id: Id
    date: Date
    time: Time


class InviteIn(Camel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    relation: str = Field(default="", max_length=60)
    role: Literal["secondary", "family"] = "family"
    message: str = Field(default="", max_length=1000)


class AcceptInviteIn(Camel):
    token: str = Field(min_length=20, max_length=100)


class RoleIn(Camel):
    role: Literal["secondary", "family"]


class ActiveParentIn(Camel):
    id: Id


class SupplyIn(Camel):
    """Stock counted on a date; or {"clear": true} to stop tracking."""

    clear: bool = False
    on_hand: float | None = Field(default=None, ge=0, le=10_000)
    per_dose: float = Field(default=1, gt=0, le=50)
    counted_on: Date | None = None
    warn_days: int = Field(default=7, ge=0, le=60)

    @model_validator(mode="after")
    def complete(self) -> "SupplyIn":
        if not self.clear and (self.on_hand is None or self.counted_on is None):
            raise ValueError("Give onHand and countedOn, or clear: true.")
        return self


class PersonIn(Camel):
    name: str = Field(min_length=1, max_length=120)
    relation: str = Field(min_length=1, max_length=60)
    age: int = Field(ge=40, le=120)
    town: str = Field(default="", max_length=80)
    lives_with: str = Field(default="", max_length=160)
    conditions: list[Annotated[str, StringConstraints(max_length=80)]] = Field(default_factory=list, max_length=30)
    allergies: list[Annotated[str, StringConstraints(max_length=80)]] = Field(default_factory=list, max_length=30)
    gp: str = Field(default="", max_length=120)
    emergency: str = Field(default="", max_length=160)
    note: str = Field(default="", max_length=1000)
    tone: Color = "#DDE7D8"


Weekday = Literal["0", "1", "2", "3", "4", "5", "6"]
Part = Literal["morning", "afternoon", "evening"]
RotaIn = dict[Weekday, dict[Part, Id]]


class ProfileIn(Camel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    phone: str = Field(default="", max_length=40, pattern=r"^$|^[+\d][\d\s-]{6,}$")
    relation: str = Field(default="", max_length=60)


class Channels(Camel):
    app: bool
    email: bool
    sms: bool


class QuietHours(Camel):
    enabled: bool
    from_: str = Field(alias="from", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    to: Time


class PrefsIn(Camel):
    channels: dict[Literal["medication", "appointments", "circle", "safety"], Channels]
    lead: int = Field(ge=0, le=240)
    quiet: QuietHours
    text_size: Literal["standard", "large"] = "standard"

    @model_validator(mode="after")
    def safety_in_app(self) -> "PrefsIn":
        # Safety alerts are always shown in the app.
        if "safety" in self.channels:
            self.channels["safety"].app = True
        return self


DEFAULT_PREFS = {
    "channels": {
        "medication": {"app": True, "email": False, "sms": True},
        "appointments": {"app": True, "email": True, "sms": False},
        "circle": {"app": True, "email": False, "sms": False},
        "safety": {"app": True, "email": True, "sms": True},
    },
    "lead": 10,
    "quiet": {"enabled": True, "from": "22:00", "to": "07:00"},
    "textSize": "standard",
}
