/**
 * Refills, the care rota, adherence and missed-dose escalation. Pure functions over State.
 */
import type { Dose, Medication, Member, Notification, PartOfDay, Person, Rota, State } from "../types";
import { addDays, minutesNow, parseDate, partOfDay, toISODate, toMinutes } from "./dates";
import { dosesFor, notificationsFor } from "./schedule";

// ---------- refills ----------

/** Average scheduled doses per day. */
export function dosesPerDay(med: Medication): number {
  const n = med.times.length;
  switch (med.frequency) {
    case "daily":
      return n;
    case "alternate":
      return n / 2;
    case "days":
      return (n * med.days.length) / 7;
    default:
      return 0;
  }
}

export interface SupplyStatus {
  left: number;
  /** Whole days until it runs out, or null for "as needed" medicines. */
  daysLeft: number | null;
  runsOut: string | null;
  level: "ok" | "low" | "out";
}

/** Stock left = counted stock minus confirmed doses since the count. */
export function supplyStatus(med: Medication, doseLog: State["doseLog"], today: string): SupplyStatus | null {
  const s = med.supply;
  if (!s) return null;
  let taken = 0;
  for (const [key, entry] of Object.entries(doseLog)) {
    const [id, date] = key.split("|");
    if (id === med.id && entry.status === "taken" && date >= s.countedOn) taken += 1;
  }
  const left = Math.max(0, Math.round((s.onHand - taken * s.perDose) * 100) / 100);
  const perDay = dosesPerDay(med) * s.perDose;
  const daysLeft = perDay > 0 ? Math.floor(left / perDay) : null;
  const level = left <= 0 ? "out" : daysLeft !== null && daysLeft <= s.warnDays ? "low" : "ok";
  return { left, daysLeft, runsOut: daysLeft === null ? null : addDays(today, daysLeft), level };
}

// ---------- rota ----------

export const PARTS: PartOfDay[] = ["morning", "afternoon", "evening"];

const weekdayKey = (date: string) => String(parseDate(date).getDay()) as keyof Rota;

/** The member on duty for a person at a date and part of the day, if the rota names one who is still in the circle. */
export function onDuty(person: Person, members: Member[], date: string, part: PartOfDay): Member | null {
  const id = person.rota?.[weekdayKey(date)]?.[part];
  return (id && members.find((m) => m.id === id)) || null;
}

/** Copy of a rota with one slot changed ("" clears it). */
export function setRotaSlot(rota: Rota | undefined, weekday: number, part: PartOfDay, memberId: string): Rota {
  const key = String(weekday) as keyof Rota;
  const day = { ...(rota?.[key] ?? {}) };
  if (memberId) day[part] = memberId;
  else delete day[part];
  return { ...(rota ?? {}), [key]: day };
}

// ---------- escalation ----------

/** Minutes after the scheduled time before an unconfirmed dose is escalated. */
export const ESCALATE_AFTER = 30;

export interface Escalation {
  dose: Dose;
  minutesLate: number;
  onDuty: Member | null;
  /** Who to ask next: the primary caregiver, or the first other member. */
  backup: Member | null;
}

export function escalations(state: State, person: Person, now = new Date()): Escalation[] {
  const today = toISODate(now);
  return dosesFor(state, person.id, today, now)
    .filter((d) => d.status === "overdue" && minutesNow(now) - toMinutes(d.time) >= ESCALATE_AFTER)
    .map((dose) => {
      const duty = onDuty(person, state.members, today, partOfDay(dose.time));
      const backup = state.members.find((m) => m.role === "primary" && m.id !== duty?.id) ?? state.members.find((m) => m.id !== duty?.id) ?? null;
      return { dose, minutesLate: minutesNow(now) - toMinutes(dose.time), onDuty: duty, backup };
    });
}

// ---------- adherence (for the visit summary) ----------

export interface MedAdherence {
  med: Medication;
  due: number;
  taken: number;
  missed: number;
  /** 0..1, or null when nothing was due. */
  rate: number | null;
}

/**
 * The first day anyone in the circle recorded a dose for this person, or null if nobody has yet.
 * Days before it are not counted: the family wasn't using Everwell then, so "unconfirmed" means "unknown", not "missed".
 */
export function trackedSince(state: State, personId: string): string | null {
  const ids = new Set(state.medications.filter((m) => m.parentId === personId).map((m) => m.id));
  let first: string | null = null;
  for (const key of Object.keys(state.doseLog)) {
    const [medId, date] = key.split("|");
    if (ids.has(medId) && (first === null || date < first)) first = date;
  }
  return first;
}

/** The days (oldest first) of the last `days` before today that count, i.e. from the first recorded dose on. */
function countedDays(state: State, personId: string, days: number, today: string): string[] {
  const since = trackedSince(state, personId);
  if (since === null) return [];
  const out: string[] = [];
  for (let i = days; i >= 1; i--) {
    const date = addDays(today, -i);
    if (date >= since) out.push(date);
  }
  return out;
}

/**
 * Confirmed vs due doses over the `days` days before today (today is excluded: it isn't over),
 * starting no earlier than the first recorded dose. `from` is null when nothing was recorded yet.
 */
export function adherence(
  state: State,
  personId: string,
  days: number,
  now = new Date(),
): { meds: MedAdherence[]; overall: number | null; from: string | null; to: string } {
  const today = toISODate(now);
  const dates = countedDays(state, personId, days, today);
  const from = dates[0] ?? null;
  const to = addDays(today, -1);
  const byMed = new Map<string, MedAdherence>();
  state.medications
    .filter((m) => m.parentId === personId && m.frequency !== "asNeeded")
    .forEach((med) => byMed.set(med.id, { med, due: 0, taken: 0, missed: 0, rate: null }));
  for (const date of dates) {
    dosesFor(state, personId, date, now).forEach((d) => {
      const row = byMed.get(d.med.id);
      if (!row) return;
      row.due += 1;
      if (d.status === "taken") row.taken += 1;
      else row.missed += 1;
    });
  }
  const meds = [...byMed.values()].map((r) => ({ ...r, rate: r.due ? r.taken / r.due : null }));
  const due = meds.reduce((s, r) => s + r.due, 0);
  const taken = meds.reduce((s, r) => s + r.taken, 0);
  return { meds, overall: due ? taken / due : null, from, to };
}

/** Missed doses in the period, newest first (for the summary). */
export function missedDoses(state: State, personId: string, days: number, now = new Date()): Dose[] {
  const today = toISODate(now);
  const out: Dose[] = [];
  for (const date of countedDays(state, personId, days, today).reverse()) {
    out.push(...dosesFor(state, personId, date, now).filter((d) => d.status === "missed"));
  }
  return out;
}

// ---------- notifications ----------

/**
 * Everything for the notification center: escalations and refill warnings (live), then the
 * schedule's own live notices and stored notifications.
 */
export function careNotifications(state: State, person: Person, now = new Date()): Notification[] {
  const today = toISODate(now);
  const live: Notification[] = [];
  escalations(state, person, now).forEach((e) => {
    const who = e.onDuty ? `${e.onDuty.first} is on duty` : "Nobody is on duty";
    const ask = e.backup ? ` ${e.backup.first}, could you check?` : "";
    live.push({
      id: `esc-${e.dose.id}`,
      kind: "safety",
      live: true,
      dose: e.dose,
      title: `${e.dose.med.name} still not confirmed`,
      body: `${e.minutesLate} minutes late. ${who}.${ask} A quick call to ${person.first} might help.`,
      at: null,
      read: false,
    });
  });
  state.medications
    .filter((m) => m.parentId === person.id)
    .forEach((m) => {
      const s = supplyStatus(m, state.doseLog, today);
      if (!s || s.level === "ok") return;
      live.push({
        id: `refill-${m.id}`,
        kind: "action",
        live: true,
        title: s.level === "out" ? `${m.name} has run out` : `Refill ${m.name} soon`,
        body: s.level === "out" ? "No doses left by our count. Get a refill, then update the stock." : `About ${s.daysLeft} day${s.daysLeft === 1 ? "" : "s"} left (${s.left} left). Runs out around ${parseDate(s.runsOut!).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}.`,
        at: null,
        read: false,
        target: "medication",
      });
    });
  // The schedule's "overdue" notice is replaced by the escalation once it fires.
  const escalated = new Set(live.filter((n) => n.id.startsWith("esc-")).map((n) => n.id.slice(4)));
  const rest = notificationsFor(state, person, now).filter((n) => !(n.dose && escalated.has(n.dose.id)));
  return [...live, ...rest];
}
