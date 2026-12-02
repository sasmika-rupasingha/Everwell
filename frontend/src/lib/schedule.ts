import type { Dose, DoseLogEntry, DoseStatus, Frequency, Medication, Notification, Person, Role, State } from "../types";
import { formatTime, minutesNow, parseDate, toISODate, toMinutes, daysBetween } from "./dates";

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  daily: "Every day",
  alternate: "Every other day",
  days: "Selected days",
  asNeeded: "As needed",
};

export const STATUS_LABEL: Record<DoseStatus, string> = {
  taken: "Taken",
  upcoming: "Upcoming",
  overdue: "Overdue",
  missed: "Missed",
};

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const ROLES: Record<Role, { label: string; can: string[] }> = {
  primary: {
    label: "Primary caregiver",
    can: ["Manages medication and appointments", "Confirms doses", "Invites and manages the circle"],
  },
  secondary: { label: "Secondary caregiver", can: ["Edits medication and appointments", "Confirms doses"] },
  family: { label: "Family member", can: ["Sees each day's care", "Confirms doses"] },
};

/** Minutes after the scheduled time during which a dose is "overdue" rather than "missed". */
export const OVERDUE_WINDOW = 120;

export function isScheduledOn(med: Medication, date: string) {
  if (med.frequency === "asNeeded") return false;
  if (med.startDate && date < med.startDate) return false;
  if (med.endDate && date > med.endDate) return false;
  if (med.frequency === "alternate") return daysBetween(date, med.startDate) % 2 === 0;
  if (med.frequency === "days") return med.days.includes(parseDate(date).getDay());
  return true;
}

export function doseStatus(log: DoseLogEntry | undefined, date: string, time: string, now = new Date()): DoseStatus {
  if (log) return log.status;
  const today = toISODate(now);
  if (date < today) return "missed";
  if (date > today) return "upcoming";
  const late = minutesNow(now) - toMinutes(time);
  if (late < 0) return "upcoming";
  return late <= OVERDUE_WINDOW ? "overdue" : "missed";
}

export const doseKey = (medId: string, date: string, time: string) => `${medId}|${date}|${time}`;

/** Every scheduled dose for one person on one day, in time order. */
export function dosesFor(state: State, parentId: string, date: string, now = new Date()): Dose[] {
  const doses: Dose[] = [];
  state.medications
    .filter((m) => m.parentId === parentId && isScheduledOn(m, date))
    .forEach((med) =>
      med.times.forEach((time) => {
        const id = doseKey(med.id, date, time);
        const log = state.doseLog[id];
        doses.push({ id, med, time, date, log, status: doseStatus(log, date, time, now) });
      }),
    );
  return doses.sort((a, b) => toMinutes(a.time) - toMinutes(b.time) || a.med.name.localeCompare(b.med.name));
}

export function countByStatus(doses: Dose[]) {
  const counts: Record<DoseStatus, number> = { taken: 0, upcoming: 0, overdue: 0, missed: 0 };
  doses.forEach((d) => (counts[d.status] += 1));
  return counts;
}

/** Stored notifications for this person plus live ones built from today's schedule. */
export function notificationsFor(state: State, parent: Person, now = new Date()): Notification[] {
  const doses = dosesFor(state, parent.id, toISODate(now), now);
  const live: Notification[] = [];
  doses
    .filter((d) => d.status === "overdue")
    .forEach((d) =>
      live.push({
        id: `live-${d.id}`,
        kind: "action",
        live: true,
        dose: d,
        title: `${d.med.name} is overdue`,
        body: `${d.med.dosage} at ${formatTime(d.time)} hasn't been confirmed yet.`,
        at: null,
        read: false,
      }),
    );
  const next = doses.find((d) => d.status === "upcoming" && toMinutes(d.time) - minutesNow(now) <= 60);
  if (next)
    live.push({
      id: `live-next-${next.id}`,
      kind: "info",
      live: true,
      title: `Coming up: ${next.med.name}`,
      body: `${next.med.dosage} at ${formatTime(next.time)} · ${next.med.instructions}`,
      at: null,
      read: true,
    });
  const stored = state.notifications.filter((n) => !n.parentId || n.parentId === parent.id);
  return [...live, ...stored];
}
