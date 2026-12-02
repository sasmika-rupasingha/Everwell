import { describe, expect, it } from "vitest";
import type { Medication, State } from "../types";
import { createSampleState } from "../data/sample";
import { adherence, careNotifications, dosesPerDay, escalations, missedDoses, onDuty, setRotaSlot, supplyStatus } from "./care";

const now = new Date(2026, 10, 30, 19, 45); // Monday 30 Nov 2026, 7:45 PM
const sample = () => createSampleState(now);
const med = (over: Partial<Medication> = {}): Medication => ({
  id: "x",
  parentId: "p",
  name: "Test",
  strength: "",
  dosage: "1 tablet",
  purpose: "",
  instructions: "",
  frequency: "daily",
  days: [],
  times: ["08:00", "20:00"],
  startDate: "2026-11-01",
  endDate: null,
  reminders: { app: true, email: false, sms: false, lead: 10 },
  ...over,
});

describe("refills", () => {
  it("averages doses per day for every schedule", () => {
    expect(dosesPerDay(med())).toBe(2);
    expect(dosesPerDay(med({ frequency: "alternate" }))).toBe(1);
    expect(dosesPerDay(med({ frequency: "days", days: [1, 3, 5, 0, 2, 4, 6], times: ["08:00"] }))).toBe(1);
    expect(dosesPerDay(med({ frequency: "asNeeded", times: [] }))).toBe(0);
  });

  it("subtracts confirmed doses since the count", () => {
    const m = med({ supply: { onHand: 20, perDose: 1, countedOn: "2026-11-28", warnDays: 7 } });
    const log: State["doseLog"] = {
      "x|2026-11-27|08:00": { status: "taken", by: "S", at: "" }, // before the count: ignored
      "x|2026-11-28|08:00": { status: "taken", by: "S", at: "" },
      "x|2026-11-29|08:00": { status: "taken", by: "S", at: "" },
      "x|2026-11-29|20:00": { status: "missed", by: "S", at: "" }, // missed: not used
      "y|2026-11-29|08:00": { status: "taken", by: "S", at: "" }, // another medicine
    };
    expect(supplyStatus(m, log, "2026-11-30")).toEqual({ left: 18, daysLeft: 9, runsOut: "2026-12-09", level: "ok" });
  });

  it("warns when low and when out", () => {
    const low = med({ supply: { onHand: 10, perDose: 1, countedOn: "2026-11-30", warnDays: 7 } });
    expect(supplyStatus(low, {}, "2026-11-30")?.level).toBe("low");
    const out = med({ supply: { onHand: 1, perDose: 2, countedOn: "2026-11-30", warnDays: 7 } });
    expect(supplyStatus(out, { "x|2026-11-30|08:00": { status: "taken", by: "S", at: "" } }, "2026-11-30")?.level).toBe("out");
    expect(supplyStatus(med(), {}, "2026-11-30")).toBeNull();
  });
});

describe("rota", () => {
  it("finds who is on duty and edits slots", () => {
    const s = sample();
    const eleanor = { ...s.parents[0], rota: setRotaSlot(undefined, 1, "evening", "michael") };
    expect(onDuty(eleanor, s.members, "2026-11-30", "evening")?.first).toBe("Michael");
    expect(onDuty(eleanor, s.members, "2026-11-30", "morning")).toBeNull();
    expect(onDuty({ ...eleanor, rota: setRotaSlot(eleanor.rota, 1, "evening", "") }, s.members, "2026-11-30", "evening")).toBeNull();
  });
});

describe("escalation", () => {
  it("escalates a dose 30+ minutes late to the person on duty and a backup", () => {
    const s = sample();
    const eleanor = { ...s.parents[0], rota: setRotaSlot(undefined, 1, "evening", "emily") };
    const list = escalations(s, eleanor, now); // Atorvastatin at 19:00, now 19:45
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ minutesLate: 45, onDuty: { first: "Emily" }, backup: { first: "Sarah" } });
    expect(escalations(s, eleanor, new Date(2026, 10, 30, 19, 20))).toHaveLength(0); // only 20 minutes
  });

  it("puts escalations and refill warnings first in the notification center", () => {
    const s = sample();
    s.medications = s.medications.map((m) => (m.id === "m2" ? { ...m, supply: { onHand: 3, perDose: 1, countedOn: "2026-11-30", warnDays: 5 } } : m));
    const ids = careNotifications(s, s.parents[0], now).map((n) => n.id);
    expect(ids[0]).toBe("esc-m4|2026-11-30|19:00");
    expect(ids[1]).toBe("refill-m2");
    expect(ids).not.toContain("live-m4|2026-11-30|19:00"); // replaced by the escalation
  });
});

describe("adherence", () => {
  it("counts the last days, not today", () => {
    const s = sample();
    const a = adherence(s, "eleanor", 6, now);
    const ator = a.meds.find((m) => m.med.id === "m4")!;
    expect(ator).toMatchObject({ due: 6, taken: 5, missed: 1 });
    expect(a.from).toBe("2026-11-24");
    expect(a.to).toBe("2026-11-29");
    expect(a.overall).toBeGreaterThan(0.9);
    expect(missedDoses(s, "eleanor", 6, now).map((d) => d.med.id).sort()).toEqual(["m3", "m4"]);
  });
  it("starts at the first recorded dose, so days before Everwell aren't counted as missed", () => {
    const s = sample();
    s.doseLog = Object.fromEntries(Object.entries(s.doseLog).filter(([key]) => key.split("|")[1] >= "2026-11-27"));
    const a = adherence(s, "eleanor", 30, now);
    expect(a.from).toBe("2026-11-27");
    expect(a.meds.find((m) => m.med.id === "m4")?.due).toBe(3);
    expect(missedDoses(s, "eleanor", 30, now).every((d) => d.date >= "2026-11-27")).toBe(true);
    expect(adherence({ ...s, doseLog: {} }, "eleanor", 30, now)).toMatchObject({ from: null, overall: null });
  });
});
