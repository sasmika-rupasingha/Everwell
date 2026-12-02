import type { Activity, Appointment, Dose, DoseStatus, Invite, Medication, Member, Person, State } from "../types";
import { Avatar, Icon } from "../ui";
import { useStore } from "../state/store";
import { addDays, formatClock, formatDate, formatTime, minutesNow, parseDate, relativeDay, splitClock, timeAgo, toISODate, toMinutes } from "../lib/dates";
import { STATUS_LABEL, WEEKDAYS, doseKey, doseStatus, isScheduledOn } from "../lib/schedule";
import { supplyStatus } from "../lib/care";
import { Portrait, StatusMark } from "./art";

/** "18 left · about 9 days" with a button to update the count. */
export function SupplyLine({ med, today }: { med: Medication; today: string }) {
  const { state, openPanel } = useStore();
  if (med.frequency === "asNeeded" && !med.supply) return null;
  const s = supplyStatus(med, state.doseLog, today);
  return (
    <p className={`supply supply--${s?.level ?? "none"}`}>
      <Icon name={s && s.level !== "ok" ? "info" : "pill"} size={16} />
      {s ? (
        <span>
          {s.level === "out" ? "Run out by our count" : `${s.left} left`}
          {s.daysLeft !== null && s.level !== "out" && ` · about ${s.daysLeft} day${s.daysLeft === 1 ? "" : "s"}`}
          {s.level === "low" && s.runsOut && ` · refill by ${formatDate(s.runsOut, { day: "numeric", month: "short" })}`}
        </span>
      ) : (
        <span className="muted">Stock not tracked</span>
      )}
      <button type="button" className="btn btn--text btn--sm" onClick={() => openPanel({ type: "supply", payload: med })}>
        {s ? "Update stock" : "Track stock"}
      </button>
    </p>
  );
}

/** One dose with the right action for its state; every change can be undone. */
export function DoseRow({ dose }: { dose: Dose }) {
  const { dispatch, toast } = useStore();
  const { med, status, log } = dose;
  const clear = () => dispatch({ type: "CLEAR_DOSE", dose });
  const markTaken = () => {
    dispatch({ type: "LOG_DOSE", dose, status: "taken" });
    toast(`${med.name} confirmed as taken.`, { action: { label: "Undo", onClick: clear } });
  };
  return (
    <li className={`dose dose--${status}`}>
      <StatusMark status={status} />
      <div className="dose__main">
        <p className="dose__name">
          {med.name} <span className="dose__strength">{med.strength}</span>
        </p>
        <p className="dose__meta">
          {med.dosage} · {med.instructions}
        </p>
        <p className="dose__state">
          <span className={`state state--${status}`}>{STATUS_LABEL[status]}</span>
          {log?.status === "taken" && (
            <>
              {" "}
              · {formatClock(new Date(log.at))} by {log.by}
            </>
          )}
          {log?.status === "missed" && <> · logged by {log.by}</>}
          {!log && status === "overdue" && <> · was due {formatTime(dose.time)}</>}
        </p>
      </div>
      <div className="dose__actions">
        {status === "upcoming" && (
          <button type="button" className="btn btn--quiet btn--sm" onClick={markTaken}>
            <Icon name="check" size={16} /> Mark taken
          </button>
        )}
        {status === "overdue" && (
          <>
            <button type="button" className="btn btn--primary btn--sm" onClick={markTaken}>
              <Icon name="check" size={16} /> Mark taken
            </button>
            <button
              type="button"
              className="btn btn--text btn--sm"
              onClick={() => {
                dispatch({ type: "LOG_DOSE", dose, status: "missed" });
                toast(`${med.name} logged as missed. The circle can see this.`, { tone: "warn", action: { label: "Undo", onClick: clear } });
              }}
            >
              Missed
            </button>
          </>
        )}
        {status === "missed" && !log && (
          <button type="button" className="btn btn--quiet btn--sm" onClick={markTaken}>
            Log late dose
          </button>
        )}
        {log && (
          <button type="button" className="icon-btn icon-btn--sm dose__undo" onClick={clear} aria-label={`Undo status for ${med.name} at ${formatTime(dose.time)}`}>
            <Icon name="undo" size={18} />
          </button>
        )}
      </div>
    </li>
  );
}

export function BigTime({ time }: { time: string }) {
  const c = splitClock(time);
  return (
    <span className="bigtime">
      {c.clock}
      <small>{c.mer}</small>
    </span>
  );
}

interface TicketProps {
  appt: Appointment;
  today: string;
  featured?: boolean;
  onEdit?: (a: Appointment) => void;
  onDelete?: (a: Appointment) => void;
}

/** Appointment card with a tear-off date stub, prep notes before and outcome after. */
export function Ticket({ appt, today, featured, onEdit, onDelete }: TicketProps) {
  const date = parseDate(appt.date);
  const past = appt.date < today;
  return (
    <article className={`ticket ${featured ? "ticket--featured" : ""} ${past ? "ticket--past" : ""}`}>
      <div className="ticket__date" aria-hidden="true">
        <span className="ticket__mon">{date.toLocaleDateString("en-GB", { month: "short" })}</span>
        <span className="ticket__day">{date.getDate()}</span>
        <span className="ticket__wd">{date.toLocaleDateString("en-GB", { weekday: "short" })}</span>
      </div>
      <div className="ticket__body">
        <p className="eyebrow">
          <span className="sr-only">{date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, </span>
          {relativeDay(appt.date, today)} · {formatTime(appt.time)}
        </p>
        <h3 className="ticket__title">{appt.specialty}</h3>
        <p className="ticket__doc">{appt.doctor}</p>
        <ul className="ticket__facts">
          <li>
            <Icon name="pin" size={16} />
            {appt.location}
          </li>
          {appt.escort && (
            <li>
              <Icon name="people" size={16} />
              {past ? "Went with" : "Going with"} {appt.escort}
            </li>
          )}
        </ul>
        {appt.notes && !past && (
          <p className="ticket__note">
            <span className="ticket__note-label">Before the visit</span>
            {appt.notes}
          </p>
        )}
        {appt.outcome && (
          <p className="ticket__note ticket__note--after">
            <span className="ticket__note-label">After the visit</span>
            {appt.outcome}
          </p>
        )}
        {(onEdit || onDelete) && (
          <div className="ticket__actions">
            {onEdit && (
              <button type="button" className="btn btn--text btn--sm" onClick={() => onEdit(appt)}>
                <Icon name="edit" size={16} /> Edit
              </button>
            )}
            {onDelete && (
              <button type="button" className="btn btn--text btn--sm btn--danger" onClick={() => onDelete(appt)}>
                <Icon name="trash" size={16} /> Cancel visit
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

export function Feed({ items, now }: { items: Activity[]; now: Date }) {
  return (
    <ol className="feed">
      {items.map((a) => (
        <li key={a.id} className="feed__item">
          <span className={`feed__dot feed__dot--${a.type}`} aria-hidden="true" />
          <p className="feed__text">
            <strong>{a.actor}</strong> {a.text}
          </p>
          <p className="feed__time">
            <time dateTime={a.at}>{timeAgo(a.at, now)}</time>
          </p>
        </li>
      ))}
    </ol>
  );
}

export function DoseProgress({ doses }: { doses: Dose[] }) {
  return (
    <div className="dprog" aria-hidden="true">
      {doses.map((d) => (
        <span key={d.id} className={`dprog__seg dprog__seg--${d.status}`} />
      ))}
    </div>
  );
}

const CAL_WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

interface CalendarProps {
  month: Date;
  setMonth: (d: Date) => void;
  selected: string;
  setSelected: (s: string) => void;
  today: string;
  appts: Appointment[];
}

/** Month calendar ("almanac") with a dot on days that have appointments. */
export function Calendar({ month, setMonth, selected, setSelected, today, appts }: CalendarProps) {
  const lead = (new Date(month.getFullYear(), month.getMonth(), 1).getDay() + 6) % 7;
  const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  const byDate = appts.reduce<Record<string, Appointment[]>>((acc, a) => ({ ...acc, [a.date]: [...(acc[a.date] || []), a] }), {});
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <div className="almanac">
      <header className="almanac__head">
        <h2 className="almanac__month" aria-live="polite">
          {month.toLocaleDateString("en-GB", { month: "long" })}
          <span>{month.getFullYear()}</span>
        </h2>
        <div className="almanac__nav">
          <button type="button" className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month">
            <Icon name="left" />
          </button>
          <button
            type="button"
            className="btn btn--text btn--sm"
            onClick={() => {
              const n = new Date();
              setMonth(new Date(n.getFullYear(), n.getMonth(), 1));
              setSelected(today);
            }}
          >
            Today
          </button>
          <button type="button" className="icon-btn" onClick={() => shift(1)} aria-label="Next month">
            <Icon name="right" />
          </button>
        </div>
      </header>
      <div className="almanac__grid" role="grid" aria-label="Calendar">
        {CAL_WEEKDAYS.map((w) => (
          <span key={w} className="almanac__wd" role="columnheader">
            {w}
          </span>
        ))}
        {cells.map((cell, i) => {
          if (!cell) return <span key={`e${i}`} className="almanac__cell almanac__cell--empty" />;
          const iso = toISODate(cell);
          const list = byDate[iso] || [];
          const cls = ["almanac__cell", iso === today && "is-today", iso === selected && "is-selected", iso < today && "is-past", list.length && "has-appt"].filter(Boolean).join(" ");
          return (
            <button
              key={iso}
              type="button"
              role="gridcell"
              className={cls}
              aria-pressed={iso === selected}
              aria-label={`${formatDate(iso)}${list.length ? `, ${list.length} appointment${list.length > 1 ? "s" : ""}` : ""}`}
              onClick={() => setSelected(iso)}
            >
              <span className="almanac__n">{cell.getDate()}</span>
              {list.length > 0 && <span className="almanac__mark" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The parent in the middle, the circle (and pending invites) around them. */
export function Orbit({ parent, members, invites }: { parent: Person; members: Member[]; invites: Invite[] }) {
  const people = [...members.map((m) => ({ ...m, pending: false })), ...invites.map((i) => ({ ...i, first: i.name, tone: "#FFFFFF", pending: true }))];
  return (
    <div className="orbit" aria-hidden="true">
      <svg viewBox="0 0 320 320" className="orbit__ring">
        <circle cx="160" cy="160" r={118} fill="none" stroke="var(--line-strong)" strokeDasharray="2 7" />
        <circle cx="160" cy="160" r="70" fill="var(--accent-wash)" opacity=".55" />
      </svg>
      <div className="orbit__center">
        <Portrait person={parent} size="sm" />
      </div>
      {people.map((p, i) => {
        const angle = (i / people.length) * Math.PI * 2 - Math.PI / 2;
        const left = 50 + (Math.cos(angle) * 118 * 100) / 320;
        const top = 50 + (Math.sin(angle) * 118 * 100) / 320;
        return (
          <span key={p.id} className={`orbit__p ${p.pending ? "is-pending" : ""}`} style={{ left: `${left}%`, top: `${top}%` }}>
            <Avatar person={p} size="md" />
            <span className="orbit__name">{p.pending ? `${p.name.split(" ")[0]} · invited` : p.first}</span>
          </span>
        );
      })}
    </div>
  );
}

/** Seven-day grid of dose marks per medication and time, plus the adherence rate. */
export function WeekHistory({ meds, today, state, now }: { meds: Medication[]; today: string; state: State; now: Date }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6));
  const rows = meds.flatMap((m) => m.times.map((t) => ({ m, t })));
  let due = 0;
  let taken = 0;
  rows.forEach(({ m, t }) =>
    days.forEach((day) => {
      if (isScheduledOn(m, day) && day !== today) {
        due += 1;
        if (state.doseLog[doseKey(m.id, day, t)]?.status === "taken") taken += 1;
      }
    }),
  );
  return (
    <>
      <div className="hist__wrap">
        <table className="hist">
          <caption className="sr-only">Dose status for the last seven days</caption>
          <thead>
            <tr>
              <th scope="col">Medication</th>
              {days.map((day) => (
                <th key={day} scope="col" className={day === today ? "is-today" : ""}>
                  <span>{WEEKDAYS[parseDate(day).getDay()]}</span>
                  <strong>{parseDate(day).getDate()}</strong>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ m, t }) => (
              <tr key={m.id + t}>
                <th scope="row">
                  {m.name}
                  <small>{formatTime(t)}</small>
                </th>
                {days.map((day) => {
                  if (!isScheduledOn(m, day))
                    return (
                      <td key={day} className="hist__na">
                        ·
                      </td>
                    );
                  const s = doseStatus(state.doseLog[doseKey(m.id, day, t)], day, t, now);
                  return (
                    <td key={day}>
                      <StatusMark status={s} size={20} />
                      <span className="sr-only">{STATUS_LABEL[s]}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="hist__foot">
        <ul className="legend">
          {(["taken", "overdue", "missed", "upcoming"] as DoseStatus[]).map((s) => (
            <li key={s}>
              <StatusMark status={s} size={16} /> {STATUS_LABEL[s]}
            </li>
          ))}
        </ul>
        {due > 0 && (
          <p>
            <strong className="num">{Math.round((taken / due) * 100)}%</strong> of doses confirmed over the past six days.
          </p>
        )}
      </div>
    </>
  );
}

/** The day as a sun-arc from 6 AM to 10 PM: a dot per dose time, and "now". */
export function DayArc({ doses, now }: { doses: Dose[]; now: Date }) {
  const P0 = [24, 104];
  const P1 = [500, -46];
  const P2 = [976, 104];
  const point = (mins: number) => {
    const t = Math.min(1, Math.max(0, (mins - 360) / 960));
    return [(1 - t) ** 2 * P0[0] + 2 * (1 - t) * t * P1[0] + t ** 2 * P2[0], (1 - t) ** 2 * P0[1] + 2 * (1 - t) * t * P1[1] + t ** 2 * P2[1]];
  };
  const times = [...new Set(doses.map((d) => d.time))];
  const worst = (time: string) => {
    const statuses = doses.filter((d) => d.time === time).map((d) => d.status);
    return (["overdue", "missed", "upcoming", "taken"] as DoseStatus[]).find((s) => statuses.includes(s));
  };
  const nowMins = minutesNow(now);
  const [nx, ny] = point(nowMins);
  const pos = (x: number, y: number) => ({ left: `${x / 10}%`, top: `${(y / 120) * 100}%` });
  return (
    <div className="dayarc" aria-hidden="true">
      <svg viewBox="0 0 1000 120" preserveAspectRatio="none">
        <path d={`M${P0} Q${P1} ${P2}`} fill="none" stroke="var(--line-strong)" strokeWidth="1.5" strokeDasharray="2 6" vectorEffect="non-scaling-stroke" />
      </svg>
      {times.map((t) => {
        const [x, y] = point(toMinutes(t));
        return <span key={t} className={`dayarc__pt dayarc__pt--${worst(t)}`} style={pos(x, y)} />;
      })}
      {nowMins >= 360 && nowMins <= 1320 && <span className="dayarc__now" style={pos(nx, ny)} />}
      <span className="dayarc__lbl dayarc__lbl--a">6 AM</span>
      <span className="dayarc__lbl dayarc__lbl--b">10 PM</span>
    </div>
  );
}
