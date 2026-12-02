import type { DoseLogEntry, Medication, Person, State } from "../types";
import { addDays, atTime, minutesNow, toISODate } from "../lib/dates";

/**
 * Sample care circle used until the backend is connected.
 * Built relative to `now`, so "today" always has doses and appointments.
 */
export function createSampleState(now = new Date()): State {
  const today = toISODate(now);
  const minsAgo = (m: number) => new Date(now.getTime() - m * 6e4).toISOString();
  const after = (m: number) => minutesNow(now) > m;

  const parents: Person[] = [
    {
      id: "eleanor",
      name: "Eleanor Hughes",
      first: "Eleanor",
      relation: "Mother",
      possessive: "your mother",
      age: 78,
      initials: "EH",
      tone: "#DDE7D8",
      town: "Kandy",
      livesWith: "Lives alone, neighbour checks in daily",
      conditions: ["High blood pressure", "Osteopenia", "Mild knee arthritis"],
      allergies: ["Penicillin"],
      gp: "Dr. James Wilson",
      emergency: "Michael Hughes · +94 71 555 0192",
      note: "Likes her morning tablets with a cup of tea.",
    },
    {
      id: "robert",
      name: "Robert Hughes",
      first: "Robert",
      relation: "Father",
      possessive: "your father",
      age: 81,
      initials: "RH",
      tone: "#F1DDD3",
      town: "Kandy",
      livesWith: "Lives with Eleanor",
      conditions: ["Type 2 diabetes", "Glaucoma"],
      allergies: ["None known"],
      gp: "Dr. Mark Ellis",
      emergency: "Sarah Hughes · +94 77 123 4567",
      note: "Hard of hearing on the left side. Call his mobile, not the landline.",
    },
  ];

  const base = { days: [] as number[], endDate: null, startDate: addDays(today, -90) };
  const remind = (sms: boolean, lead = 10, app = true) => ({ app, email: false, sms, lead });
  const medications: Medication[] = [
    { ...base, id: "m1", parentId: "eleanor", name: "Vitamin D3", strength: "1000 IU", dosage: "1 tablet", purpose: "Bone health", instructions: "With breakfast", frequency: "daily", times: ["08:00"], reminders: remind(false) },
    { ...base, id: "m2", parentId: "eleanor", name: "Amlodipine", strength: "5 mg", dosage: "1 tablet", purpose: "Blood pressure", instructions: "Same time every morning", frequency: "daily", times: ["08:00"], reminders: remind(true) },
    { ...base, id: "m3", parentId: "eleanor", name: "Calcium carbonate", strength: "600 mg", dosage: "1 tablet", purpose: "Bone health", instructions: "After lunch, with a full glass of water", frequency: "daily", times: ["13:00"], reminders: remind(false) },
    { ...base, id: "m4", parentId: "eleanor", name: "Atorvastatin", strength: "10 mg", dosage: "1 tablet", purpose: "Cholesterol", instructions: "After dinner", frequency: "daily", times: ["19:00"], reminders: remind(true, 30) },
    { ...base, id: "m5", parentId: "eleanor", name: "Paracetamol", strength: "500 mg", dosage: "1–2 tablets", purpose: "Knee pain", instructions: "Only when needed. No more than 8 tablets in 24 hours", frequency: "asNeeded", times: [], reminders: remind(false, 0, false) },
    { ...base, id: "m6", parentId: "robert", name: "Metformin", strength: "500 mg", dosage: "1 tablet", purpose: "Blood sugar", instructions: "With meals", frequency: "daily", times: ["08:00", "20:00"], reminders: remind(true) },
    { ...base, id: "m7", parentId: "robert", name: "Aspirin", strength: "75 mg", dosage: "1 tablet", purpose: "Heart health", instructions: "After breakfast", frequency: "daily", times: ["08:30"], reminders: remind(false) },
    { ...base, id: "m8", parentId: "robert", name: "Latanoprost eye drops", strength: "0.005%", dosage: "1 drop each eye", purpose: "Glaucoma", instructions: "At bedtime, after removing glasses", frequency: "daily", times: ["21:30"], reminders: remind(false) },
  ];

  // Stock counts: Amlodipine is running low so the refill warning shows.
  const supplies: Record<string, { onHand: number; days: number }> = { m1: { onHand: 40, days: 10 }, m2: { onHand: 11, days: 6 }, m4: { onHand: 25, days: 6 }, m6: { onHand: 56, days: 6 } };
  medications.forEach((m) => {
    const s = supplies[m.id];
    if (s) m.supply = { onHand: s.onHand, perDose: 1, countedOn: addDays(today, -s.days), warnDays: 7 };
  });
  // Who is on duty: weekdays Sarah mornings, Emily afternoons, Michael evenings; weekends shared.
  const weekday = { morning: "sarah", afternoon: "emily", evening: "michael" };
  parents[0].rota = { "0": { morning: "emily", evening: "sarah" }, "1": weekday, "2": weekday, "3": weekday, "4": weekday, "5": weekday, "6": { morning: "michael", evening: "sarah" } };
  parents[1].rota = { "1": { morning: "michael" }, "3": { morning: "michael" }, "5": { morning: "michael" } };

  // Four weeks of history, with a few deliberate gaps so "missed" shows up.
  const doseLog: Record<string, DoseLogEntry> = {};
  const people = ["Sarah", "Emily", "Sarah", "Michael"];
  const gaps = new Set(["m4|-1|19:00", "m3|-4|13:00", "m6|-2|20:00", "m8|-5|21:30", "m3|-9|13:00", "m4|-13|19:00", "m2|-17|08:00", "m3|-22|13:00", "m4|-26|19:00"]);
  for (let offset = -29; offset <= -1; offset += 1) {
    const date = addDays(today, offset);
    medications.forEach((med, mi) => {
      if (med.frequency !== "daily") return;
      med.times.forEach((time, ti) => {
        if (gaps.has(`${med.id}|${offset}|${time}`)) return;
        const at = new Date(atTime(date, time));
        at.setMinutes(at.getMinutes() + ((mi * 7 - offset * 3) % 23));
        doseLog[`${med.id}|${date}|${time}`] = { status: "taken", by: people[(mi - offset + ti + 12) % 4], at: at.toISOString() };
      });
    });
  }
  if (after(486)) doseLog[`m1|${today}|08:00`] = { status: "taken", by: "Sarah", at: atTime(today, "08:06") };
  if (after(495)) doseLog[`m6|${today}|08:00`] = { status: "taken", by: "Michael", at: atTime(today, "08:15") };

  return {
    activeParentId: "eleanor",
    profile: { name: "Sarah Hughes", first: "Sarah", email: "sarah.hughes@example.com", phone: "+94 77 123 4567", relation: "Daughter" },
    parents,
    medications,
    doseLog,
    appointments: [
      { id: "a1", parentId: "eleanor", doctor: "Dr. James Wilson", specialty: "Cardiology review", date: addDays(today, 2), time: "10:30", location: "Riverside Medical Centre, Room 204", notes: "Bring the last four weeks of blood pressure readings and the current medication list.", escort: "Sarah" },
      { id: "a2", parentId: "eleanor", doctor: "Dr. Priya Fernando", specialty: "Eye examination", date: addDays(today, 9), time: "14:15", location: "Clearview Eye Clinic, 2nd floor", notes: "Pupils will be dilated. Arrange a ride home.", escort: "Emily" },
      { id: "a3", parentId: "eleanor", doctor: "Dr. Anne Collins", specialty: "Bone density scan", date: addDays(today, 23), time: "09:00", location: "Hillside Imaging, Wing B", notes: "No calcium tablet on the morning of the scan.", escort: "Michael" },
      { id: "a4", parentId: "eleanor", doctor: "Dr. James Wilson", specialty: "Blood pressure check", date: addDays(today, -12), time: "11:00", location: "Riverside Medical Centre, Room 204", notes: "Bring readings.", outcome: "Steady at 132/84. Continue Amlodipine 5 mg. Review in two weeks.", escort: "Sarah" },
      { id: "a5", parentId: "eleanor", doctor: "Dr. Rohan Silva", specialty: "Physiotherapy, knee", date: addDays(today, -26), time: "16:00", location: "Greenfield Physio Studio", notes: "", outcome: "Gentle exercises twice a day. Short walks are encouraged.", escort: "Emily" },
      { id: "a6", parentId: "robert", doctor: "Dr. Mark Ellis", specialty: "Diabetes review", date: addDays(today, 5), time: "08:45", location: "Lakeside Family Practice", notes: "Fasting blood test first. No breakfast until afterwards.", escort: "Michael" },
      { id: "a7", parentId: "robert", doctor: "Dr. Priya Fernando", specialty: "Glaucoma pressure check", date: addDays(today, -8), time: "10:00", location: "Clearview Eye Clinic, 2nd floor", notes: "", outcome: "Eye pressure is stable. Keep using the evening drops.", escort: "Sarah" },
    ],
    members: [
      { id: "sarah", name: "Sarah Hughes", first: "Sarah", relation: "Daughter", role: "primary", email: "sarah.hughes@example.com", tone: "#DDE7D8", lastActive: minsAgo(4), you: true },
      { id: "michael", name: "Michael Hughes", first: "Michael", relation: "Son", role: "family", email: "michael.hughes@example.com", tone: "#F1DDD3", lastActive: minsAgo(170) },
      { id: "emily", name: "Emily Hughes", first: "Emily", relation: "Granddaughter", role: "secondary", email: "emily.hughes@example.com", tone: "#EFE3C8", lastActive: minsAgo(960) },
    ],
    invites: [{ id: "i1", name: "David Perera", email: "david.perera@example.com", relation: "Neighbour", role: "family", sentAt: minsAgo(3120) }],
    activity: [
      ...(after(486) ? [{ id: "h0", at: atTime(today, "08:06"), actor: "Sarah", type: "medication" as const, parentId: "eleanor", text: "marked Vitamin D3 (8:00 AM) as taken" }] : []),
      ...(after(495) ? [{ id: "h00", at: atTime(today, "08:15"), actor: "Michael", type: "medication" as const, parentId: "robert", text: "marked Metformin (8:00 AM) as taken" }] : []),
      { id: "h1", at: minsAgo(960), actor: "Emily", type: "medication", parentId: "eleanor", text: "changed the Atorvastatin reminder to 30 minutes before, by SMS" },
      { id: "h2", at: minsAgo(1200), actor: "Sarah", type: "appointment", parentId: "eleanor", text: "scheduled a cardiology review with Dr. James Wilson" },
      { id: "h3", at: minsAgo(1260), actor: "Emily", type: "medication", parentId: "eleanor", text: "marked Calcium carbonate (1:00 PM) as taken" },
      { id: "h4", at: minsAgo(1800), actor: "Michael", type: "medication", parentId: "robert", text: "marked Metformin (8:00 PM) as taken" },
      { id: "h5", at: minsAgo(3000), actor: "Michael", type: "circle", parentId: null, text: "joined the care circle as a family member" },
      { id: "h6", at: minsAgo(3120), actor: "Sarah", type: "circle", parentId: null, text: "invited David Perera to the care circle" },
      { id: "h7", at: minsAgo(4500), actor: "Sarah", type: "appointment", parentId: "robert", text: "scheduled a diabetes review with Dr. Mark Ellis" },
      { id: "h8", at: minsAgo(6000), actor: "Emily", type: "appointment", parentId: "eleanor", text: "added notes after the physiotherapy visit" },
      { id: "h9", at: minsAgo(8400), actor: "Sarah", type: "medication", parentId: "eleanor", text: "added Calcium carbonate (600 mg) to the schedule" },
    ],
    notifications: [
      { id: "n1", kind: "safety", parentId: "eleanor", title: "Evening dose missed yesterday", body: "Atorvastatin 10 mg at 7:00 PM was not confirmed by anyone in the circle.", at: minsAgo(720), read: false, target: "medication" },
      { id: "n2", kind: "action", parentId: "eleanor", title: "Cardiology review in 2 days", body: "Dr. James Wilson, 10:30 AM. Bring the blood pressure readings.", at: minsAgo(95), read: false, target: "appointments" },
      { id: "n3", kind: "info", parentId: "eleanor", title: "Emily changed a reminder", body: "Atorvastatin now reminds 30 minutes early, by SMS.", at: minsAgo(960), read: true, target: "activity" },
      { id: "n4", kind: "info", parentId: null, title: "Michael joined the circle", body: "He can see daily care and confirm doses.", at: minsAgo(3000), read: true, target: "circle" },
      { id: "n5", kind: "action", parentId: "robert", title: "Fasting test on Friday", body: "Robert should skip breakfast before his diabetes review.", at: minsAgo(180), read: false, target: "appointments" },
    ],
    prefs: {
      channels: {
        medication: { app: true, email: false, sms: true },
        appointments: { app: true, email: true, sms: false },
        circle: { app: true, email: false, sms: false },
        safety: { app: true, email: true, sms: true },
      },
      lead: 10,
      quiet: { enabled: true, from: "22:00", to: "07:00" },
      textSize: "standard",
    },
  };
}
