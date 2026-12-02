import { useState } from "react";
import type { DoseStatus, Medication as Med } from "../types";
import { Icon, PageHeader, useNow } from "../ui";
import { useStore } from "../state/store";
import { formatDate, formatTime, partOfDay, toISODate } from "../lib/dates";
import { FREQUENCY_LABEL, WEEKDAYS, countByStatus, dosesFor } from "../lib/schedule";
import { Empty, StatusMark } from "../components/art";
import { BigTime, DoseRow, SupplyLine, WeekHistory } from "../components/care";

const STATS: [DoseStatus, string][] = [
  ["taken", "Confirmed today"],
  ["upcoming", "Still to come"],
  ["overdue", "Overdue"],
  ["missed", "Missed"],
];

export function Medication() {
  const { state, parent, openPanel, askConfirm, dispatch, toast } = useStore();
  const now = useNow();
  const today = toISODate(now);
  const [query, setQuery] = useState("");
  const [when, setWhen] = useState("all");

  const meds = state.medications.filter((m) => m.parentId === parent.id);
  const doses = dosesFor(state, parent.id, today, now);
  const counts = countByStatus(doses);
  const shown = meds.filter((m) => {
    const text = `${m.name} ${m.purpose} ${m.instructions}`.toLowerCase();
    if (query && !text.includes(query.toLowerCase())) return false;
    if (when === "all") return true;
    if (when === "asNeeded") return m.frequency === "asNeeded";
    return m.times.some((t) => partOfDay(t) === when);
  });

  const remove = (m: Med) =>
    askConfirm({
      title: `Remove ${m.name}?`,
      body: `${m.name} will no longer appear in ${parent.first}'s schedule or send reminders. Past confirmations stay in the history.`,
      confirmLabel: "Remove medication",
      danger: true,
      onConfirm: () => {
        dispatch({ type: "DELETE_MED", med: m });
        toast(`${m.name} removed from the schedule.`);
      },
    });

  return (
    <div className="page">
      <PageHeader
        eyebrow={`${parent.first}'s medication`}
        title="Medication care"
        introClassName="dropcap"
        intro={`Everything ${parent.first} takes, when it's due, and who confirmed it. A dose only counts as taken once someone in the circle confirms it. Reminders alone never mark it.`}
        cta={
          <button type="button" className="btn btn--primary phead__cta" onClick={() => openPanel({ type: "med" })}>
            <Icon name="plus" size={18} /> Add medication
          </button>
        }
      />

      <dl className="stats">
        {STATS.map(([s, label]) => (
          <div key={s} className={`stat stat--${s}`}>
            <dt>
              <StatusMark status={s} size={16} /> {label}
            </dt>
            <dd>{counts[s]}</dd>
          </div>
        ))}
      </dl>

      <div className="medgrid">
        <section className="medgrid__day" aria-labelledby="hour-h">
          <h2 id="hour-h" className="h3">
            Today, hour by hour
          </h2>
          {doses.length === 0 ? (
            <p className="muted">Nothing scheduled today.</p>
          ) : (
            <ol className="hours">
              {[...new Set(doses.map((d) => d.time))].map((t) => (
                <li key={t} className="hours__slot">
                  <BigTime time={t} />
                  <ul className="doses">
                    {doses
                      .filter((d) => d.time === t)
                      .map((d) => (
                        <DoseRow key={d.id} dose={d} />
                      ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="medgrid__list" aria-labelledby="active-h">
          <header className="sec-head">
            <h2 id="active-h" className="h3">
              Active medication <span className="count">{meds.length}</span>
            </h2>
          </header>
          <div className="toolbar">
            <label className="search">
              <Icon name="search" size={18} />
              <span className="sr-only">Search medication</span>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or purpose" />
            </label>
            <label className="selectwrap">
              <span className="sr-only">Filter by time of day</span>
              <select className="input input--sm" value={when} onChange={(e) => setWhen(e.target.value)}>
                <option value="all">All times</option>
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="evening">Evening</option>
                <option value="asNeeded">As needed</option>
              </select>
            </label>
          </div>
          {shown.length === 0 ? (
            <Empty
              title={meds.length ? "No medication matches" : "No medication yet"}
              action={
                meds.length ? (
                  <button
                    type="button"
                    className="btn btn--quiet"
                    onClick={() => {
                      setQuery("");
                      setWhen("all");
                    }}
                  >
                    Clear filters
                  </button>
                ) : (
                  <button type="button" className="btn btn--primary" onClick={() => openPanel({ type: "med" })}>
                    <Icon name="plus" size={18} /> Add medication
                  </button>
                )
              }
            >
              {meds.length ? "Try a different name or time of day." : `Add ${parent.first}'s first medication to get started.`}
            </Empty>
          ) : (
            <ol className="index">
              {shown.map((m, i) => (
                <li key={m.id} className="index__item">
                  <span className="index__num" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="index__main">
                    <h3 className="index__name">
                      {m.name} <span>{m.strength}</span>
                    </h3>
                    <p className="index__meta">
                      {m.dosage}
                      {m.purpose && <> · {m.purpose}</>}
                    </p>
                    {m.instructions && <p className="index__ins">{m.instructions}</p>}
                    <div className="index__sched">
                      <span className="pill-tag">{m.frequency === "days" ? m.days.map((d) => WEEKDAYS[d]).join(", ") : FREQUENCY_LABEL[m.frequency]}</span>
                      {m.times.map((t) => (
                        <span key={t} className="time-tag">
                          {formatTime(t)}
                        </span>
                      ))}
                      {m.endDate && <span className="pill-tag pill-tag--soft">Until {formatDate(m.endDate, { day: "numeric", month: "short" })}</span>}
                    </div>
                    <SupplyLine med={m} today={today} />
                  </div>
                  <div className="index__actions">
                    <button type="button" className="icon-btn" onClick={() => openPanel({ type: "med", payload: m })} aria-label={`Edit ${m.name}`}>
                      <Icon name="edit" />
                    </button>
                    <button type="button" className="icon-btn icon-btn--danger" onClick={() => remove(m)} aria-label={`Remove ${m.name}`}>
                      <Icon name="trash" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section id="med-history" className="band band--plain" aria-labelledby="hist-h">
        <header className="sec-head">
          <div>
            <p className="eyebrow">Medication history</p>
            <h2 id="hist-h" className="h2">
              The last seven days
            </h2>
          </div>
        </header>
        <WeekHistory meds={meds.filter((m) => m.frequency !== "asNeeded")} today={today} state={state} now={now} />
      </section>
    </div>
  );
}
