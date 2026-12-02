import { useState } from "react";
import type { Channel, ChannelCategory, Prefs, Profile } from "../types";
import { Avatar, EMAIL_RE, Field, Icon, PageHeader, Switch, type FormErrors } from "../ui";
import { useStore } from "../state/store";

const CATEGORIES: { k: ChannelCategory; l: string; d: string; kind: string; locked?: boolean }[] = [
  { k: "medication", l: "Medication reminders", d: "Before each dose, and when one becomes overdue.", kind: "Action required" },
  { k: "appointments", l: "Appointment reminders", d: "The day before, and two hours before.", kind: "Action required" },
  { k: "circle", l: "Care circle updates", d: "When someone confirms a dose or changes the schedule.", kind: "Information" },
  { k: "safety", l: "Safety alerts", d: "Missed doses and anything that may need a call. Always on in the app.", kind: "Important", locked: true },
];

const CHANNELS: [Channel, string][] = [
  ["app", "In app"],
  ["email", "Email"],
  ["sms", "SMS"],
];

function ProfileCard() {
  const { state, dispatch, toast } = useStore();
  const me = state.members.find((m) => m.you);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Profile>(state.profile);
  const [errors, setErrors] = useState<FormErrors>({});
  const set = (k: keyof Profile, v: string) => setDraft((p) => ({ ...p, [k]: v }));

  if (!editing)
    return (
      <div className="profilecard">
        {me && <Avatar person={me} size="xl" />}
        <div>
          <p className="profilecard__name">{state.profile.name}</p>
          <p className="muted">{state.profile.relation} · Primary caregiver</p>
          <p>{state.profile.email}</p>
          <p>{state.profile.phone}</p>
        </div>
        <button
          type="button"
          className="btn btn--quiet"
          onClick={() => {
            setDraft(state.profile);
            setEditing(true);
          }}
        >
          <Icon name="edit" size={18} /> Edit profile
        </button>
      </div>
    );

  return (
    <form
      className="form form--inline"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const found: FormErrors = {};
        if (!draft.name.trim()) found.name = "Your name is needed so the circle knows who did what.";
        if (!EMAIL_RE.test(draft.email.trim())) found.email = "Enter a valid email address.";
        if (draft.phone && !/^[+\d][\d\s-]{6,}$/.test(draft.phone.trim())) found.phone = "Use digits, spaces or dashes, e.g. +94 77 123 4567.";
        setErrors(found);
        if (Object.keys(found).length) return;
        const name = draft.name.trim();
        dispatch({ type: "SET_PROFILE", profile: { ...draft, name, first: name.split(" ")[0] } });
        toast("Profile saved.");
        setEditing(false);
      }}
    >
      <div className="form__row">
        <Field label="Full name" error={errors.name}>
          {(p) => <input {...p} className="input" value={draft.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" />}
        </Field>
        <Field label="Relationship">{(p) => <input {...p} className="input" value={draft.relation} onChange={(e) => set("relation", e.target.value)} />}</Field>
      </div>
      <div className="form__row">
        <Field label="Email" error={errors.email}>
          {(p) => <input {...p} type="email" className="input" value={draft.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" />}
        </Field>
        <Field label="Mobile" optional error={errors.phone}>
          {(p) => <input {...p} type="tel" className="input" value={draft.phone} onChange={(e) => set("phone", e.target.value)} autoComplete="tel" />}
        </Field>
      </div>
      <div className="form__actions">
        <button type="button" className="btn btn--text" onClick={() => setEditing(false)}>
          Cancel
        </button>
        <button type="submit" className="btn btn--primary">
          <Icon name="check" size={18} /> Save profile
        </button>
      </div>
    </form>
  );
}

export function Settings() {
  const { state, dispatch, mode, signOut } = useStore();
  const prefs = state.prefs;
  const save = (p: Prefs) => dispatch({ type: "SET_PREFS", prefs: p });
  const setChannel = (k: ChannelCategory, c: Channel, v: boolean) => save({ ...prefs, channels: { ...prefs.channels, [k]: { ...prefs.channels[k], [c]: v } } });

  return (
    <div className="page">
      <PageHeader eyebrow="Your account" title="Settings" intro="How Everwell reaches you, and how it looks. Changes apply straight away." />
      <div className="settings">
        <section className="setrow" aria-labelledby="s-prof">
          <div className="setrow__label">
            <h2 id="s-prof" className="h3">
              Profile
            </h2>
            <p className="muted">What others in the circle see.</p>
          </div>
          <ProfileCard />
        </section>

        <section className="setrow" aria-labelledby="s-notif">
          <div className="setrow__label">
            <h2 id="s-notif" className="h3">
              Notifications
            </h2>
            <p className="muted">Choose where each kind of message reaches you.</p>
          </div>
          <div className="matrix" role="table" aria-label="Notification channels">
            <div className="matrix__row matrix__row--head" role="row">
              <span role="columnheader">Notification</span>
              {CHANNELS.map(([c, label]) => (
                <span key={c} role="columnheader">
                  {label}
                </span>
              ))}
            </div>
            {CATEGORIES.map((cat) => (
              <div key={cat.k} className={`matrix__row matrix__row--${cat.k}`} role="row">
                <div role="rowheader" className="matrix__cat">
                  <span className={`kind kind--${cat.k === "safety" ? "safety" : cat.kind === "Information" ? "info" : "action"}`}>{cat.kind}</span>
                  <strong>{cat.l}</strong>
                  <span className="muted">{cat.d}</span>
                </div>
                {CHANNELS.map(([c, label]) => {
                  const locked = cat.locked && c === "app";
                  return (
                    <div key={c} role="cell" className="matrix__cell">
                      <span className="matrix__mlabel" aria-hidden="true">
                        {label}
                      </span>
                      <Switch
                        checked={locked || prefs.channels[cat.k][c]}
                        disabled={locked}
                        onChange={(v) => setChannel(cat.k, c, v)}
                        label={`${cat.l} by ${label}${locked ? ", always on" : ""}`}
                      />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </section>

        <section className="setrow" aria-labelledby="s-time">
          <div className="setrow__label">
            <h2 id="s-time" className="h3">
              Timing
            </h2>
            <p className="muted">When reminders arrive, and when to stay quiet.</p>
          </div>
          <div className="stack">
            <Field label="Default reminder time">
              {(p) => (
                <select {...p} className="input" value={prefs.lead} onChange={(e) => save({ ...prefs, lead: Number(e.target.value) })}>
                  <option value={0}>At the scheduled time</option>
                  <option value={10}>10 minutes before</option>
                  <option value={30}>30 minutes before</option>
                </select>
              )}
            </Field>
            <div className="quiet">
              <div className="quiet__top">
                <div>
                  <strong id="qh">Quiet hours</strong>
                  <p className="muted">Hold non-urgent messages overnight. Safety alerts still come through.</p>
                </div>
                <Switch checked={prefs.quiet.enabled} onChange={(v) => save({ ...prefs, quiet: { ...prefs.quiet, enabled: v } })} label="Quiet hours" />
              </div>
              {prefs.quiet.enabled && (
                <div className="form__row">
                  <Field label="From">
                    {(p) => <input {...p} type="time" className="input" value={prefs.quiet.from} onChange={(e) => save({ ...prefs, quiet: { ...prefs.quiet, from: e.target.value } })} />}
                  </Field>
                  <Field label="Until">
                    {(p) => <input {...p} type="time" className="input" value={prefs.quiet.to} onChange={(e) => save({ ...prefs, quiet: { ...prefs.quiet, to: e.target.value } })} />}
                  </Field>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="setrow" aria-labelledby="s-read">
          <div className="setrow__label">
            <h2 id="s-read" className="h3">
              Reading comfort
            </h2>
            <p className="muted">Larger text for everyone using this device.</p>
          </div>
          <div className="sizepick" role="radiogroup" aria-labelledby="s-read">
            {(
              [
                ["standard", "Standard"],
                ["large", "Larger"],
              ] as const
            ).map(([size, label]) => (
              <button
                key={size}
                type="button"
                role="radio"
                aria-checked={prefs.textSize === size}
                className={`sizepick__opt sizepick__opt--${size} ${prefs.textSize === size ? "is-on" : ""}`}
                onClick={() => save({ ...prefs, textSize: size })}
              >
                <span className="sizepick__s">Aa</span>
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="setrow" aria-labelledby="s-about">
          <div className="setrow__label">
            <h2 id="s-about" className="h3">
              {mode === "demo" ? "About this preview" : "Account"}
            </h2>
          </div>
          <div className="stack">
            <p className="callout">
              <Icon name="info" size={18} />
              {mode === "demo"
                ? "Everwell is running on sample data. Reminders, emails and text messages are not sent, and changes reset when the page reloads."
                : "Changes are saved for everyone in your circle. Email and text reminders aren't connected yet."}
            </p>
            <button type="button" className="btn btn--quiet" onClick={signOut}>
              {mode === "demo" ? "Leave the sample data" : "Sign out"}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
