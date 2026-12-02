import { useState } from "react";
import type { Appointment, Frequency, Medication, Person, Reminders, Role } from "../types";
import { EMAIL_RE, ErrorSummary, Field, FormFooter, Icon, Panel, Segmented, Switch, useFormSubmit, type FormErrors } from "../ui";
import { useStore } from "../state/store";
import { formatTime, toISODate, uid } from "../lib/dates";
import { ROLES, WEEKDAYS } from "../lib/schedule";

const QUICK_TIMES = [
  { label: "Morning", t: "08:00" },
  { label: "Midday", t: "13:00" },
  { label: "Evening", t: "19:00" },
  { label: "Bedtime", t: "21:30" },
];

type MedDraft = Omit<Medication, "id" | "parentId" | "endDate"> & { endDate: string };

export function MedForm({ med, onClose }: { med?: Medication; onClose: () => void }) {
  const { dispatch, parent, toast } = useStore();
  const today = toISODate(new Date());
  const [d, setD] = useState<MedDraft>(() =>
    med
      ? { ...med, endDate: med.endDate || "" }
      : {
          name: "",
          strength: "",
          dosage: "1 tablet",
          purpose: "",
          instructions: "",
          frequency: "daily",
          days: [1, 3, 5],
          times: ["08:00"],
          startDate: today,
          endDate: "",
          reminders: { app: true, email: false, sms: false, lead: 10 },
        },
  );
  const set = <K extends keyof MedDraft>(k: K, v: MedDraft[K]) => setD((p) => ({ ...p, [k]: v }));
  const setReminder = <K extends keyof Reminders>(k: K, v: Reminders[K]) => setD((p) => ({ ...p, reminders: { ...p.reminders, [k]: v } }));

  const { errors, saving, submit, formRef } = useFormSubmit(
    () => {
      const e: FormErrors = {};
      if (!d.name.trim()) e.name = "Add the medication name, as it appears on the box.";
      if (!d.dosage.trim()) e.dosage = 'Say how much to take, for example "1 tablet".';
      if (d.frequency !== "asNeeded") {
        if (!d.times.length) e.times = "Add at least one time of day.";
        else if (new Set(d.times).size !== d.times.length) e.times = "Two reminders share the same time.";
      }
      if (d.frequency === "days" && !d.days.length) e.days = "Pick at least one day.";
      if (!d.startDate) e.startDate = "Choose when this starts.";
      if (d.endDate && d.endDate < d.startDate) e.endDate = "The end date is before the start date.";
      return e;
    },
    () => {
      const saved: Medication = {
        ...d,
        id: med?.id || uid(),
        parentId: med?.parentId || parent.id,
        name: d.name.trim(),
        times: d.frequency === "asNeeded" ? [] : [...d.times].sort(),
        endDate: d.endDate || null,
      };
      dispatch({ type: "SAVE_MED", med: saved });
      toast(med ? `${saved.name} updated.` : `${saved.name} added to ${parent.first}'s schedule.`);
      onClose();
    },
  );

  const setTime = (i: number, v: string) => set("times", d.times.map((t, j) => (j === i ? v : t)));
  const addTime = (t?: string) => set("times", [...d.times, t || "12:00"]);
  const removeTime = (i: number) => set("times", d.times.filter((_, j) => j !== i));
  const toggleDay = (n: number) => set("days", d.days.includes(n) ? d.days.filter((x) => x !== n) : [...d.days, n].sort());

  return (
    <Panel
      open
      onClose={onClose}
      eyebrow={`${parent.first}'s medication`}
      title={med ? `Edit ${med.name}` : "Add a medication"}
      footer={<FormFooter formId="med-form" saving={saving} label={med ? "Save changes" : "Add medication"} onCancel={onClose} />}
    >
      <form id="med-form" ref={formRef} onSubmit={submit} noValidate className="form">
        <ErrorSummary errors={errors} />
        <div className="form__row">
          <Field label="Medication name" error={errors.name}>
            {(p) => <input {...p} className="input" value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Amlodipine" autoComplete="off" />}
          </Field>
          <Field label="Strength" optional>
            {(p) => <input {...p} className="input" value={d.strength} onChange={(e) => set("strength", e.target.value)} placeholder="e.g. 5 mg" />}
          </Field>
        </div>
        <div className="form__row">
          <Field label="Dosage" error={errors.dosage}>
            {(p) => <input {...p} className="input" value={d.dosage} onChange={(e) => set("dosage", e.target.value)} placeholder="e.g. 1 tablet" />}
          </Field>
          <Field label="What it's for" optional>
            {(p) => <input {...p} className="input" value={d.purpose} onChange={(e) => set("purpose", e.target.value)} placeholder="e.g. Blood pressure" />}
          </Field>
        </div>
        <Field label="Instructions" optional hint="Anything the person giving it should know.">
          {(p) => <textarea {...p} className="input" rows={2} value={d.instructions} onChange={(e) => set("instructions", e.target.value)} placeholder="e.g. With breakfast, swallow whole" />}
        </Field>
        <hr className="rule" />
        <Segmented<Frequency>
          legend="How often"
          name="freq"
          value={d.frequency}
          onChange={(v) => set("frequency", v)}
          options={[
            { value: "daily", label: "Every day" },
            { value: "alternate", label: "Every other day" },
            { value: "days", label: "Certain days" },
            { value: "asNeeded", label: "As needed" },
          ]}
        />
        {d.frequency === "days" && (
          <fieldset className={`daypick ${errors.days ? "has-error" : ""}`}>
            <legend className="sr-only">Days of the week</legend>
            {WEEKDAYS.map((w, i) => (
              <label key={w} className={`daypick__d ${d.days.includes(i) ? "is-on" : ""}`}>
                <input type="checkbox" checked={d.days.includes(i)} onChange={() => toggleDay(i)} />
                {w}
              </label>
            ))}
            {errors.days && <p className="field__error">{errors.days}</p>}
          </fieldset>
        )}
        {d.frequency !== "asNeeded" && (
          <fieldset className={`times ${errors.times ? "has-error" : ""}`}>
            <legend className="field__label">Scheduled times</legend>
            <ul className="times__list">
              {d.times.map((t, i) => (
                <li key={i} className="times__item">
                  <input type="time" className="input input--time" value={t} onChange={(e) => setTime(i, e.target.value)} aria-label={`Time ${i + 1}`} aria-invalid={errors.times ? true : undefined} />
                  <span className="times__read">{t && formatTime(t)}</span>
                  <button type="button" className="icon-btn icon-btn--sm" onClick={() => removeTime(i)} aria-label={`Remove ${t ? formatTime(t) : "time"}`}>
                    <Icon name="x" size={16} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="chips">
              {QUICK_TIMES.filter((q) => !d.times.includes(q.t)).map((q) => (
                <button key={q.t} type="button" className="chip" onClick={() => addTime(q.t)}>
                  <Icon name="plus" size={14} /> {q.label} · {formatTime(q.t)}
                </button>
              ))}
              <button type="button" className="chip" onClick={() => addTime()}>
                <Icon name="plus" size={14} /> Other time
              </button>
            </div>
            {errors.times && <p className="field__error">{errors.times}</p>}
          </fieldset>
        )}
        <div className="form__row">
          <Field label="Start date" error={errors.startDate}>
            {(p) => <input {...p} type="date" className="input" value={d.startDate} onChange={(e) => set("startDate", e.target.value)} />}
          </Field>
          <Field label="End date" optional error={errors.endDate} hint="Leave empty if ongoing.">
            {(p) => <input {...p} type="date" className="input" value={d.endDate} onChange={(e) => set("endDate", e.target.value)} />}
          </Field>
        </div>
        {d.frequency !== "asNeeded" && (
          <>
            <hr className="rule" />
            <fieldset className="remind">
              <legend className="field__label">Reminders</legend>
              {(
                [
                  ["app", "In the app"],
                  ["email", "Email"],
                  ["sms", "Text message"],
                ] as const
              ).map(([k, label]) => (
                <div key={k} className="remind__row">
                  <span>{label}</span>
                  <Switch checked={d.reminders[k]} onChange={(v) => setReminder(k, v)} label={`${label} reminders`} />
                </div>
              ))}
              <Field label="Send reminders">
                {(p) => (
                  <select {...p} className="input" value={d.reminders.lead} onChange={(e) => setReminder("lead", Number(e.target.value))}>
                    <option value={0}>At the scheduled time</option>
                    <option value={10}>10 minutes before</option>
                    <option value={30}>30 minutes before</option>
                    <option value={60}>1 hour before</option>
                  </select>
                )}
              </Field>
              <p className="microcopy">
                <Icon name="info" size={16} /> A reminder never marks a dose as taken. Someone in the circle has to confirm it.
              </p>
            </fieldset>
          </>
        )}
      </form>
    </Panel>
  );
}

export function ApptForm({ appt, presetDate, onClose }: { appt?: Appointment; presetDate?: string; onClose: () => void }) {
  const { dispatch, parent, toast, state } = useStore();
  const today = toISODate(new Date());
  const [d, setD] = useState<Omit<Appointment, "id" | "parentId">>(
    () =>
      appt || {
        doctor: "",
        specialty: "",
        date: presetDate && presetDate >= today ? presetDate : today,
        time: "10:00",
        location: "",
        notes: "",
        escort: state.profile.first,
      },
  );
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((p) => ({ ...p, [k]: v }));

  const { errors, saving, submit, formRef } = useFormSubmit(
    () => {
      const e: FormErrors = {};
      if (!d.doctor.trim()) e.doctor = "Add who the appointment is with.";
      if (!d.specialty.trim()) e.specialty = "Say what the visit is for.";
      if (!d.date) e.date = "Choose a date.";
      else if (!appt && d.date < today) e.date = "That date has already passed.";
      if (!d.time) e.time = "Choose a time.";
      return e;
    },
    () => {
      const saved: Appointment = { ...d, id: appt?.id || uid(), parentId: appt?.parentId || parent.id, doctor: d.doctor.trim(), specialty: d.specialty.trim() };
      dispatch({ type: "SAVE_APPT", appt: saved });
      toast(appt ? "Appointment updated." : `Appointment with ${saved.doctor} added.`);
      onClose();
    },
  );

  return (
    <Panel
      open
      onClose={onClose}
      eyebrow={`${parent.first}'s appointments`}
      title={appt ? "Edit appointment" : "Schedule an appointment"}
      footer={<FormFooter formId="appt-form" saving={saving} label={appt ? "Save changes" : "Add appointment"} onCancel={onClose} />}
    >
      <form id="appt-form" ref={formRef} onSubmit={submit} noValidate className="form">
        <ErrorSummary errors={errors} />
        <Field label="Doctor or clinician" error={errors.doctor}>
          {(p) => <input {...p} className="input" value={d.doctor} onChange={(e) => set("doctor", e.target.value)} placeholder="e.g. Dr. James Wilson" />}
        </Field>
        <Field label="What it's for" error={errors.specialty}>
          {(p) => <input {...p} className="input" value={d.specialty} onChange={(e) => set("specialty", e.target.value)} placeholder="e.g. Cardiology review" />}
        </Field>
        <div className="form__row">
          <Field label="Date" error={errors.date}>
            {(p) => <input {...p} type="date" className="input" value={d.date} onChange={(e) => set("date", e.target.value)} />}
          </Field>
          <Field label="Time" error={errors.time}>
            {(p) => <input {...p} type="time" className="input" value={d.time} onChange={(e) => set("time", e.target.value)} />}
          </Field>
        </div>
        <Field label="Location" optional>
          {(p) => <input {...p} className="input" value={d.location} onChange={(e) => set("location", e.target.value)} placeholder="Clinic name, room or floor" />}
        </Field>
        <Field label="Who's going with them" optional>
          {(p) => (
            <select {...p} className="input" value={d.escort} onChange={(e) => set("escort", e.target.value)}>
              <option value="">No one yet</option>
              {state.members.map((m) => (
                <option key={m.id} value={m.first}>
                  {m.first}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Preparation notes" optional hint="Fasting, documents to bring, transport.">
          {(p) => <textarea {...p} className="input" rows={3} value={d.notes} onChange={(e) => set("notes", e.target.value)} />}
        </Field>
      </form>
    </Panel>
  );
}

export function InviteForm({ onClose }: { onClose: () => void }) {
  const { dispatch, toast, state } = useStore();
  const [d, setD] = useState({ name: "", email: "", relation: "", role: "family" as Role, message: "" });
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => setD((p) => ({ ...p, [k]: v }));

  const { errors, saving, submit, formRef } = useFormSubmit(
    () => {
      const e: FormErrors = {};
      const email = d.email.trim().toLowerCase();
      if (!d.name.trim()) e.name = "Add their name.";
      if (!EMAIL_RE.test(d.email.trim())) e.email = "Enter a valid email address, like name@example.com.";
      else if ([...state.members, ...state.invites].some((p) => p.email.toLowerCase() === email)) e.email = "This person is already in the circle or invited.";
      return e;
    },
    () => {
      dispatch({ type: "INVITE", invite: { ...d, id: uid(), name: d.name.trim(), email: d.email.trim(), sentAt: new Date().toISOString() } });
      toast(`Invitation ready for ${d.name.trim()}. Email sending isn't connected in this preview.`);
      onClose();
    },
  );

  return (
    <Panel open onClose={onClose} eyebrow="Care circle" title="Invite someone to help" footer={<FormFooter formId="invite-form" saving={saving} label="Send invitation" onCancel={onClose} />}>
      <form id="invite-form" ref={formRef} onSubmit={submit} noValidate className="form">
        <ErrorSummary errors={errors} />
        <div className="form__row">
          <Field label="Name" error={errors.name}>
            {(p) => <input {...p} className="input" value={d.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" />}
          </Field>
          <Field label="Relationship" optional>
            {(p) => <input {...p} className="input" value={d.relation} onChange={(e) => set("relation", e.target.value)} placeholder="e.g. Nephew, neighbour" />}
          </Field>
        </div>
        <Field label="Email" error={errors.email}>
          {(p) => <input {...p} type="email" className="input" value={d.email} onChange={(e) => set("email", e.target.value)} autoComplete="off" />}
        </Field>
        <fieldset className="rolepick">
          <legend className="field__label">What they can do</legend>
          {(["secondary", "family"] as const).map((r) => (
            <label key={r} className={`rolepick__opt ${d.role === r ? "is-on" : ""}`}>
              <input type="radio" name="role" value={r} checked={d.role === r} onChange={() => set("role", r)} />
              <span className="rolepick__name">{ROLES[r].label}</span>
              <span className="rolepick__can">{ROLES[r].can.join(" · ")}</span>
            </label>
          ))}
        </fieldset>
        <Field label="A note to go with the invitation" optional>
          {(p) => (
            <textarea {...p} className="input" rows={3} value={d.message} onChange={(e) => set("message", e.target.value)} placeholder="Would you mind helping with Mum's evening tablets on weekdays?" />
          )}
        </Field>
      </form>
    </Panel>
  );
}

/** Count what's in the box now; Everwell subtracts confirmed doses from here on. */
export function SupplyForm({ med, onClose }: { med: Medication; onClose: () => void }) {
  const { dispatch, toast } = useStore();
  const [d, setD] = useState({ onHand: String(med.supply?.onHand ?? ""), perDose: String(med.supply?.perDose ?? 1), warnDays: String(med.supply?.warnDays ?? 7) });
  const { errors, saving, submit, formRef } = useFormSubmit(
    () => {
      const e: FormErrors = {};
      const n = Number(d.onHand);
      if (d.onHand.trim() === "" || !Number.isFinite(n) || n < 0 || n > 10000) e.onHand = "Enter how many are left, e.g. 28.";
      const per = Number(d.perDose);
      if (!Number.isFinite(per) || per <= 0 || per > 50) e.perDose = "How many are used per dose, e.g. 1.";
      const w = Number(d.warnDays);
      if (!Number.isInteger(w) || w < 0 || w > 60) e.warnDays = "A whole number of days, 0 to 60.";
      return e;
    },
    () => {
      dispatch({ type: "SET_SUPPLY", med, supply: { onHand: Number(d.onHand), perDose: Number(d.perDose), warnDays: Number(d.warnDays), countedOn: toISODate(new Date()) } });
      toast(`Stock of ${med.name} updated.`);
      onClose();
    },
  );
  return (
    <Panel open onClose={onClose} eyebrow="Refill tracker" title={`${med.name} in stock`} footer={<FormFooter formId="supply-form" saving={saving} label="Save count" onCancel={onClose} />}>
      <form id="supply-form" ref={formRef} onSubmit={submit} noValidate className="form">
        <ErrorSummary errors={errors} />
        <Field label="How many are left right now?" hint="Count tablets, capsules or doses in the box. After a refill, count the new total." error={errors.onHand}>
          {(p) => <input {...p} inputMode="decimal" className="input" value={d.onHand} onChange={(e) => setD({ ...d, onHand: e.target.value })} />}
        </Field>
        <div className="form__row">
          <Field label="Used per dose" error={errors.perDose}>
            {(p) => <input {...p} inputMode="decimal" className="input" value={d.perDose} onChange={(e) => setD({ ...d, perDose: e.target.value })} />}
          </Field>
          <Field label="Warn me (days before)" error={errors.warnDays}>
            {(p) => <input {...p} type="number" min={0} max={60} className="input" value={d.warnDays} onChange={(e) => setD({ ...d, warnDays: e.target.value })} />}
          </Field>
        </div>
        <p className="microcopy">
          <Icon name="info" size={16} /> Only confirmed doses are counted, so the estimate stays right even when a dose is missed.
        </p>
        {med.supply && (
          <button
            type="button"
            className="btn btn--text btn--danger"
            onClick={() => {
              dispatch({ type: "SET_SUPPLY", med, supply: null });
              onClose();
            }}
          >
            Stop tracking stock
          </button>
        )}
      </form>
    </Panel>
  );
}

const TONES = ["#DDE7D8", "#F1DDD3", "#EFE3C8", "#DCE3EE"];
const list = (s: string) =>
  s
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);

/** Add someone to care for, or edit their care profile. */
export function PersonForm({ person, onClose }: { person?: Person; onClose: () => void }) {
  const { dispatch, toast, state } = useStore();
  const [d, setD] = useState({
    name: person?.name ?? "",
    relation: person?.relation ?? "",
    age: String(person?.age ?? ""),
    town: person?.town ?? "",
    livesWith: person?.livesWith ?? "",
    conditions: person?.conditions.join(", ") ?? "",
    allergies: person?.allergies.join(", ") ?? "",
    gp: person?.gp ?? "",
    emergency: person?.emergency ?? "",
    note: person?.note ?? "",
  });
  const set = (k: keyof typeof d, v: string) => setD((p) => ({ ...p, [k]: v }));
  const { errors, saving, submit, formRef } = useFormSubmit(
    () => {
      const e: FormErrors = {};
      if (!d.name.trim()) e.name = "Add their name.";
      if (!d.relation.trim()) e.relation = "Say how they're related to you, e.g. Mother.";
      const age = Number(d.age);
      if (!Number.isInteger(age) || age < 40 || age > 120) e.age = "Enter an age between 40 and 120.";
      return e;
    },
    () => {
      const name = d.name.trim();
      const words = name.split(/\s+/);
      const saved: Person = {
        ...(person ?? { id: uid(), tone: TONES[state.parents.length % TONES.length], rota: {} }),
        name,
        first: words[0],
        initials: words.slice(0, 2).map((w) => w[0]!.toUpperCase()).join(""),
        relation: d.relation.trim(),
        possessive: `your ${d.relation.trim().toLowerCase()}`,
        age: Number(d.age),
        town: d.town.trim(),
        livesWith: d.livesWith.trim(),
        conditions: list(d.conditions),
        allergies: list(d.allergies).length ? list(d.allergies) : ["None known"],
        gp: d.gp.trim(),
        emergency: d.emergency.trim(),
        note: d.note.trim(),
      };
      dispatch({ type: "SAVE_PERSON", person: saved });
      toast(person ? "Care profile saved." : `${saved.first} added. You can now add their medication.`);
      onClose();
    },
  );
  return (
    <Panel
      open
      onClose={onClose}
      eyebrow="Care profile"
      title={person ? `Edit ${person.first}'s profile` : "Add someone to care for"}
      footer={<FormFooter formId="person-form" saving={saving} label={person ? "Save profile" : "Add person"} onCancel={onClose} />}
    >
      <form id="person-form" ref={formRef} onSubmit={submit} noValidate className="form">
        <ErrorSummary errors={errors} />
        <Field label="Full name" error={errors.name}>
          {(p) => <input {...p} className="input" value={d.name} onChange={(e) => set("name", e.target.value)} />}
        </Field>
        <div className="form__row">
          <Field label="They are your…" error={errors.relation}>
            {(p) => <input {...p} className="input" value={d.relation} onChange={(e) => set("relation", e.target.value)} placeholder="e.g. Mother" />}
          </Field>
          <Field label="Age" error={errors.age}>
            {(p) => <input {...p} type="number" inputMode="numeric" className="input" value={d.age} onChange={(e) => set("age", e.target.value)} />}
          </Field>
        </div>
        <div className="form__row">
          <Field label="Town" optional>
            {(p) => <input {...p} className="input" value={d.town} onChange={(e) => set("town", e.target.value)} />}
          </Field>
          <Field label="Living situation" optional>
            {(p) => <input {...p} className="input" value={d.livesWith} onChange={(e) => set("livesWith", e.target.value)} placeholder="e.g. Lives alone" />}
          </Field>
        </div>
        <Field label="Conditions" optional hint="Separate with commas.">
          {(p) => <input {...p} className="input" value={d.conditions} onChange={(e) => set("conditions", e.target.value)} placeholder="e.g. High blood pressure, Diabetes" />}
        </Field>
        <Field label="Allergies" optional hint="Separate with commas. Leave empty if none are known.">
          {(p) => <input {...p} className="input" value={d.allergies} onChange={(e) => set("allergies", e.target.value)} />}
        </Field>
        <div className="form__row">
          <Field label="Family doctor" optional>
            {(p) => <input {...p} className="input" value={d.gp} onChange={(e) => set("gp", e.target.value)} />}
          </Field>
          <Field label="Emergency contact" optional>
            {(p) => <input {...p} className="input" value={d.emergency} onChange={(e) => set("emergency", e.target.value)} placeholder="Name · phone" />}
          </Field>
        </div>
        <Field label="Something the circle should know" optional>
          {(p) => <textarea {...p} rows={2} className="input" value={d.note} onChange={(e) => set("note", e.target.value)} placeholder="e.g. Likes her tablets with tea" />}
        </Field>
      </form>
    </Panel>
  );
}

/** Opens whichever form the store asked for. */
export function PanelHost() {
  const { panel, closePanel } = useStore();
  if (!panel) return null;
  if (panel.type === "med") return <MedForm med={panel.payload} onClose={closePanel} />;
  if (panel.type === "appt") return <ApptForm appt={panel.payload?.appt} presetDate={panel.payload?.date} onClose={closePanel} />;
  if (panel.type === "supply") return <SupplyForm med={panel.payload} onClose={closePanel} />;
  if (panel.type === "person") return <PersonForm person={panel.payload} onClose={closePanel} />;
  return <InviteForm onClose={closePanel} />;
}
