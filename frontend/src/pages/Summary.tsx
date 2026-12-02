import { useState } from "react";
import { Icon, useNow } from "../ui";
import { useStore } from "../state/store";
import { addDays, formatDate, formatTime, toISODate } from "../lib/dates";
import { FREQUENCY_LABEL, WEEKDAYS } from "../lib/schedule";
import { adherence, missedDoses } from "../lib/care";

const DAYS = 30;
const pct = (x: number | null) => (x === null ? "–" : `${Math.round(x * 100)}%`);

/** One printable page to take to a doctor's appointment. */
export function Summary() {
  const { state, parent } = useStore();
  const now = useNow(60_000);
  const today = toISODate(now);
  const [questions, setQuestions] = useState("");
  const meds = state.medications.filter((m) => m.parentId === parent.id && (!m.endDate || m.endDate >= today));
  const adh = adherence(state, parent.id, DAYS, now);
  const missed = missedDoses(state, parent.id, DAYS, now).slice(0, 12);
  const appts = state.appointments.filter((a) => a.parentId === parent.id).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const past = appts.filter((a) => a.date < today && a.outcome).slice(-3).reverse();
  const next = appts.find((a) => a.date >= today);

  return (
    <div className="page summary">
      <div className="summary__tools no-print">
        <a href="#circle" className="btn btn--text">
          <Icon name="left" size={18} /> Back
        </a>
        <button type="button" className="btn btn--primary" onClick={() => window.print()}>
          <Icon name="note" size={18} /> Print or save as PDF
        </button>
      </div>

      <article className="sheet" aria-labelledby="sum-h">
        <header className="sheet__head">
          <div>
            <p className="eyebrow">Visit summary</p>
            <h1 id="sum-h" className="h1">
              {parent.name}
            </h1>
            <p>{[`${parent.age} years`, parent.town, parent.livesWith].filter(Boolean).join(" · ")}</p>
          </div>
          <dl className="sheet__meta">
            <div>
              <dt>Prepared</dt>
              <dd>{formatDate(today, { day: "numeric", month: "long", year: "numeric" })}</dd>
            </div>
            <div>
              <dt>By</dt>
              <dd>
                {state.profile.name} ({state.profile.relation.toLowerCase() || "carer"}){state.profile.phone && ` · ${state.profile.phone}`}
              </dd>
            </div>
          </dl>
        </header>

        <section className="sheet__facts" aria-label="Health background">
          <div>
            <h2>Conditions</h2>
            <p>{parent.conditions.join(", ") || "None recorded"}</p>
          </div>
          <div className={parent.allergies[0] && parent.allergies[0] !== "None known" ? "is-alert" : ""}>
            <h2>Allergies</h2>
            <p>{parent.allergies.join(", ") || "None known"}</p>
          </div>
          <div>
            <h2>Family doctor</h2>
            <p>{parent.gp || "–"}</p>
          </div>
          <div>
            <h2>Emergency contact</h2>
            <p>{parent.emergency || "–"}</p>
          </div>
        </section>

        <section aria-labelledby="sum-meds">
          <h2 id="sum-meds" className="sheet__h">
            Current medication
          </h2>
          <table className="sheet__table">
            <thead>
              <tr>
                <th scope="col">Medicine</th>
                <th scope="col">Dose</th>
                <th scope="col">When</th>
                <th scope="col">For</th>
                <th scope="col">Taken ({DAYS} days)</th>
              </tr>
            </thead>
            <tbody>
              {meds.map((m) => {
                const a = adh.meds.find((x) => x.med.id === m.id);
                return (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.name}</strong> {m.strength}
                      {m.instructions && <small>{m.instructions}</small>}
                    </td>
                    <td>{m.dosage}</td>
                    <td>
                      {m.frequency === "days" ? m.days.map((d) => WEEKDAYS[d]).join(", ") : FREQUENCY_LABEL[m.frequency]}
                      {m.times.length > 0 && <small>{m.times.map(formatTime).join(", ")}</small>}
                    </td>
                    <td>{m.purpose || "–"}</td>
                    <td>{m.frequency === "asNeeded" ? "As needed" : a?.due ? `${pct(a.rate)} (${a.taken}/${a.due})` : "–"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="sheet__note">
            {adh.from === null || adh.overall === null ? (
              <>No doses have been confirmed in Everwell yet, so there is no record to show.</>
            ) : (
              <>
                Overall, {pct(adh.overall)} of scheduled doses were confirmed between {formatDate(adh.from, { day: "numeric", month: "short" })} and{" "}
                {formatDate(adh.to, { day: "numeric", month: "short" })}, as recorded by the family in Everwell
                {adh.from > addDays(today, -DAYS) ? " (records start on the first confirmed dose)" : ""}.
              </>
            )}
          </p>
        </section>

        {missed.length > 0 && (
          <section aria-labelledby="sum-missed">
            <h2 id="sum-missed" className="sheet__h">
              Missed doses
            </h2>
            <ul className="sheet__list">
              {missed.map((d) => (
                <li key={d.id}>
                  {formatDate(d.date, { weekday: "short", day: "numeric", month: "short" })}, {formatTime(d.time)}: {d.med.name} {d.med.strength}
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="sum-visits">
          <h2 id="sum-visits" className="sheet__h">
            Recent visits
          </h2>
          {past.length === 0 ? (
            <p className="muted">No notes from past visits.</p>
          ) : (
            <ul className="sheet__list">
              {past.map((a) => (
                <li key={a.id}>
                  <strong>
                    {formatDate(a.date, { day: "numeric", month: "short" })}, {a.specialty}
                  </strong>{" "}
                  ({a.doctor}): {a.outcome}
                </li>
              ))}
            </ul>
          )}
          {next && (
            <p className="sheet__note">
              Next: {next.specialty} with {next.doctor}, {formatDate(next.date, { weekday: "long", day: "numeric", month: "long" })} at {formatTime(next.time)}.
            </p>
          )}
        </section>

        <section aria-labelledby="sum-q">
          <h2 id="sum-q" className="sheet__h">
            Questions for the doctor
          </h2>
          <label htmlFor="questions" className="sr-only">
            Questions for the doctor
          </label>
          <textarea
            id="questions"
            className="sheet__questions"
            rows={5}
            value={questions}
            onChange={(e) => setQuestions(e.target.value)}
            placeholder="Type questions here before printing, or leave blank and write by hand."
          />
          <div className="sheet__lines" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </section>

        <footer className="sheet__foot">Made with Everwell. Confirmations are recorded by family members and may not be complete.</footer>
      </article>
    </div>
  );
}
