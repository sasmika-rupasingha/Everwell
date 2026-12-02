"""Dose rules. Mirrors frontend/src/lib/schedule.ts so the server and the app agree."""

from datetime import date, datetime

OVERDUE_WINDOW = 120  # minutes after the scheduled time before a dose counts as missed


def _d(s: str) -> date:
    return date.fromisoformat(s)


def _minutes(t: str) -> int:
    h, m = t.split(":")
    return int(h) * 60 + int(m)


def is_scheduled_on(frequency: str, days: list[int], start: str, end: str | None, on: str) -> bool:
    if frequency == "asNeeded":
        return False
    if start and on < start:
        return False
    if end and on > end:
        return False
    if frequency == "alternate":
        return (_d(on) - _d(start)).days % 2 == 0
    if frequency == "days":
        # Python: Monday=0; the app uses Sunday=0.
        return (_d(on).weekday() + 1) % 7 in days
    return True


def dose_status(logged: str | None, on: str, time: str, now: datetime) -> str:
    if logged:
        return logged
    today = now.date().isoformat()
    if on < today:
        return "missed"
    if on > today:
        return "upcoming"
    late = now.hour * 60 + now.minute - _minutes(time)
    if late < 0:
        return "upcoming"
    return "overdue" if late <= OVERDUE_WINDOW else "missed"


def dose_key(med_id: str, on: str, time: str) -> str:
    return f"{med_id}|{on}|{time}"


def format_time(t: str) -> str:
    h, m = (int(x) for x in t.split(":"))
    return f"{h % 12 or 12}:{m:02d} {'PM' if h >= 12 else 'AM'}"
