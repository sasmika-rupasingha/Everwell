import { describe, expect, it } from "vitest";
import type { Medication } from "../types";
import { createSampleState } from "../data/sample";
import { reducer } from "../state/store";
import { countByStatus, doseStatus, dosesFor, isScheduledOn, notificationsFor } from "./schedule";
import { relativeDay, partOfDay, formatTime } from "./dates";

const at = (iso: string) => new Date(iso);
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
  times: ["08:00"],
  startDate: "2026-11-01",
  endDate: null,
  reminders: { app: true, email: false, sms: false, lead: 10 },
  ...over,
});

describe("isScheduledOn", () => {
  it("respects start and end dates", () => {
    const m = med({ endDate: "2026-11-10" });
    expect(isScheduledOn(m, "2026-10-31")).toBe(false);
    expect(isScheduledOn(m, "2026-11-05")).toBe(true);
    expect(isScheduledOn(m, "2026-11-11")).toBe(false);
  });
  it("handles every other day, selected days and as needed", () => {
    expect(isScheduledOn(med({ frequency: "alternate" }), "2026-11-03")).toBe(true);
    expect(isScheduledOn(med({ frequency: "alternate" }), "2026-11-04")).toBe(false);
    // 30 Nov 2026 is a Monday (1)
    expect(isScheduledOn(med({ frequency: "days", days: [1] }), "2026-11-30")).toBe(true);
    expect(isScheduledOn(med({ frequency: "days", days: [2] }), "2026-11-30")).toBe(false);
    expect(isScheduledOn(med({ frequency: "asNeeded" }), "2026-11-30")).toBe(false);
  });
});

describe("doseStatus", () => {
  const now = at("2026-11-30T10:30:00");
  it("is upcoming before the time, overdue for two hours, then missed", () => {
    expect(doseStatus(undefined, "2026-11-30", "11:00", now)).toBe("upcoming");
    expect(doseStatus(undefined, "2026-11-30", "09:00", now)).toBe("overdue");
    expect(doseStatus(undefined, "2026-11-30", "08:00", now)).toBe("missed");
  });
  it("uses the log when someone confirmed it", () => {
    expect(doseStatus({ status: "taken", by: "Sarah", at: "" }, "2026-11-30", "08:00", now)).toBe("taken");
  });
  it("treats unconfirmed past days as missed and future days as upcoming", () => {
    expect(doseStatus(undefined, "2026-11-29", "23:00", now)).toBe("missed");
    expect(doseStatus(undefined, "2026-12-01", "07:00", now)).toBe("upcoming");
  });
});

describe("sample day", () => {
  const now = at("2026-11-30T19:30:00");
  const state = createSampleState(now);
  it("lists Eleanor's doses in time order with morning ones confirmed", () => {
    const doses = dosesFor(state, "eleanor", "2026-11-30", now);
    expect(doses.map((d) => d.time)).toEqual(["08:00", "08:00", "13:00", "19:00"]);
    expect(countByStatus(doses)).toEqual({ taken: 1, upcoming: 0, overdue: 1, missed: 2 });
  });
  it("raises a live notification for the overdue dose", () => {
    const n = notificationsFor(state, state.parents[0], now);
    expect(n[0].title).toBe("Atorvastatin is overdue");
  });
});

describe("reducer", () => {
  const now = at("2026-11-30T19:30:00");
  it("logs a dose, records who did it, and can undo", () => {
    const state = createSampleState(now);
    const dose = dosesFor(state, "eleanor", "2026-11-30", now).find((d) => d.med.id === "m4")!;
    const after = reducer(state, { type: "LOG_DOSE", dose, status: "taken" });
    expect(after.doseLog[dose.id].by).toBe("Sarah");
    expect(after.activity[0].text).toBe("marked Atorvastatin (7:00 PM) as taken");
    const undone = reducer(after, { type: "CLEAR_DOSE", dose });
    expect(undone.doseLog[dose.id]).toBeUndefined();
  });
  it("updates the member row when the profile changes", () => {
    const state = createSampleState(now);
    const after = reducer(state, { type: "SET_PROFILE", profile: { ...state.profile, name: "Sara Hughes", first: "Sara" } });
    expect(after.members.find((m) => m.you)?.first).toBe("Sara");
  });
  it("records stock counts, rota changes and new people", () => {
    const state = createSampleState(now);
    const med = state.medications.find((m) => m.id === "m2")!;
    const counted = reducer(state, { type: "SET_SUPPLY", med, supply: { onHand: 30, perDose: 1, countedOn: "2026-11-30", warnDays: 7 } });
    expect(counted.medications.find((m) => m.id === "m2")?.supply?.onHand).toBe(30);
    expect(counted.activity[0].text).toBe("counted 30 of Amlodipine in stock");
    const rota = reducer(state, { type: "SET_ROTA", personId: "eleanor", rota: { "1": { morning: "emily" } } });
    expect(rota.parents[0].rota).toEqual({ "1": { morning: "emily" } });
    const added = reducer(state, { type: "SAVE_PERSON", person: { ...state.parents[0], id: "new", name: "Kamala Perera", first: "Kamala" } });
    expect(added.parents).toHaveLength(3);
    expect(added.activeParentId).toBe("new");
  });
});

describe("dates", () => {
  it("formats friendly days and times", () => {
    expect(relativeDay("2026-12-01", "2026-11-30")).toBe("Tomorrow");
    expect(relativeDay("2026-11-27", "2026-11-30")).toBe("3 days ago");
    expect(formatTime("13:05")).toBe("1:05 PM");
    expect(partOfDay("16:59")).toBe("afternoon");
  });
});
