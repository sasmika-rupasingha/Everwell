import { useState } from "react";
import type { Activity as Entry, ActivityType } from "../types";
import { Avatar, Icon, PageHeader, useNow } from "../ui";
import { useStore } from "../state/store";
import { formatClock, formatDate, relativeDay, toISODate } from "../lib/dates";
import { Empty } from "../components/art";

const TYPES: ["all" | ActivityType, string][] = [
  ["all", "Everything"],
  ["medication", "Medication"],
  ["appointment", "Appointments"],
  ["circle", "Care circle"],
  ["settings", "Settings"],
];

export function Activity() {
  const { state, parent } = useStore();
  const today = toISODate(useNow(60_000));
  const [type, setType] = useState<"all" | ActivityType>("all");
  const [query, setQuery] = useState("");
  const [who, setWho] = useState("all");

  const shown = state.activity
    .filter((a) => !a.parentId || a.parentId === parent.id)
    .filter((a) => type === "all" || a.type === type)
    .filter((a) => who === "all" || a.actor === who)
    .filter((a) => !query || `${a.actor} ${a.text}`.toLowerCase().includes(query.toLowerCase()));
  const byDay = shown.reduce<Record<string, Entry[]>>((acc, a) => {
    (acc[toISODate(new Date(a.at))] ||= []).push(a);
    return acc;
  }, {});
  const actors = [...new Set(state.activity.map((a) => a.actor))];

  return (
    <div className="page">
      <PageHeader eyebrow="A shared record" title="Activity history" intro="Every confirmation, change and invitation, in order. Useful for a doctor's visit, or for peace of mind." />

      <div className="toolbar toolbar--wrap">
        <div className="chips" role="group" aria-label="Filter by type">
          {TYPES.map(([id, label]) => (
            <button key={id} type="button" className={`chip ${type === id ? "is-on" : ""}`} aria-pressed={type === id} onClick={() => setType(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="toolbar__end">
          <label className="selectwrap">
            <span className="sr-only">Filter by person</span>
            <select className="input input--sm" value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="all">Everyone</option>
              {actors.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label className="search search--sm">
            <Icon name="search" size={18} />
            <span className="sr-only">Search activity</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" />
          </label>
        </div>
      </div>

      {shown.length === 0 ? (
        <Empty title="No activity matches">Try another filter, or clear the search.</Empty>
      ) : (
        <div className="journal">
          {Object.entries(byDay).map(([day, items]) => (
            <section key={day} className="journal__day" aria-label={formatDate(day)}>
              <h2 className="journal__date">
                <span>{relativeDay(day, today)}</span>
                <small>{formatDate(day, { weekday: "long", day: "numeric", month: "long" })}</small>
              </h2>
              <ol className="journal__list">
                {items.map((a) => {
                  const member = state.members.find((m) => m.first === a.actor);
                  return (
                    <li key={a.id} className="journal__item">
                      <time className="journal__time" dateTime={a.at}>
                        {formatClock(new Date(a.at))}
                      </time>
                      <Avatar person={member || { name: a.actor, tone: "var(--paper-2)" }} size="sm" />
                      <p>
                        <strong>{a.actor}</strong> {a.text}
                      </p>
                      <span className={`ttag ttag--${a.type}`}>{TYPES.find((t) => t[0] === a.type)?.[1]}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
