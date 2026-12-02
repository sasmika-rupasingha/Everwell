import { useState } from "react";
import type { Appointment } from "../types";
import { Icon, PageHeader, useNow } from "../ui";
import { useStore } from "../state/store";
import { formatDate, formatTime, toISODate } from "../lib/dates";
import { Empty } from "../components/art";
import { Calendar, Ticket } from "../components/care";

export function Appointments() {
  const { state, parent, openPanel, askConfirm, dispatch, toast } = useStore();
  const now = useNow(60_000);
  const today = toISODate(now);
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const [selected, setSelected] = useState(today);
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [query, setQuery] = useState("");

  const all = state.appointments.filter((a) => a.parentId === parent.id).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const matches = (a: Appointment) => !query || `${a.doctor} ${a.specialty} ${a.location}`.toLowerCase().includes(query.toLowerCase());
  const upcoming = all.filter((a) => a.date >= today && matches(a));
  const past = all.filter((a) => a.date < today && matches(a)).reverse();
  const onDay = all.filter((a) => a.date === selected);
  const list = tab === "upcoming" ? upcoming : past;

  const cancel = (a: Appointment) =>
    askConfirm({
      title: "Cancel this appointment?",
      body: `${a.specialty} with ${a.doctor} on ${formatDate(a.date)} will be removed for everyone in the circle. Remember to call the clinic too.`,
      confirmLabel: "Cancel appointment",
      cancelLabel: "Keep it",
      danger: true,
      onConfirm: () => {
        dispatch({ type: "DELETE_APPT", appt: a });
        toast("Appointment cancelled.");
      },
    });
  const edit = (a: Appointment) => openPanel({ type: "appt", payload: { appt: a } });

  return (
    <div className="page">
      <PageHeader
        eyebrow={`${parent.first}'s appointments`}
        title="Visits & appointments"
        intro={`Who ${parent.first} is seeing, when, and who's going along. Notes from each visit stay with it.`}
        cta={
          <button type="button" className="btn btn--primary phead__cta" onClick={() => openPanel({ type: "appt", payload: { date: selected } })}>
            <Icon name="plus" size={18} /> Add appointment
          </button>
        }
      />

      <div className="apptgrid">
        <section className="apptgrid__cal" aria-label="Calendar">
          <Calendar month={month} setMonth={setMonth} selected={selected} setSelected={setSelected} today={today} appts={all} />
          <div className="dayagenda">
            <p className="eyebrow">{selected === today ? "Today" : formatDate(selected)}</p>
            {onDay.length === 0 ? (
              <p className="dayagenda__none">
                Nothing on this day.{" "}
                {selected >= today && (
                  <button type="button" className="btn btn--text btn--sm" onClick={() => openPanel({ type: "appt", payload: { date: selected } })}>
                    <Icon name="plus" size={16} /> Add one
                  </button>
                )}
              </p>
            ) : (
              <ul className="dayagenda__list">
                {onDay.map((a) => (
                  <li key={a.id}>
                    <span className="dayagenda__t">{formatTime(a.time)}</span>
                    <span>
                      <strong>{a.specialty}</strong> with {a.doctor}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="apptgrid__list" aria-labelledby="appts-h">
          <h2 id="appts-h" className="sr-only">
            Appointment list
          </h2>
          <div className="toolbar">
            <div className="tabs" role="tablist" aria-label="Appointment timing">
              <button type="button" role="tab" aria-selected={tab === "upcoming"} className={`tabs__t ${tab === "upcoming" ? "is-on" : ""}`} onClick={() => setTab("upcoming")}>
                Upcoming <span className="tabs__c">{upcoming.length}</span>
              </button>
              <button type="button" role="tab" aria-selected={tab === "past"} className={`tabs__t ${tab === "past" ? "is-on" : ""}`} onClick={() => setTab("past")}>
                Past <span className="tabs__c">{past.length}</span>
              </button>
            </div>
            <label className="search search--sm">
              <Icon name="search" size={18} />
              <span className="sr-only">Search appointments</span>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Doctor or clinic" />
            </label>
          </div>
          {list.length === 0 ? (
            <Empty title={query ? "No appointments match" : tab === "upcoming" ? "Nothing booked yet" : "No past visits recorded"}>
              {query ? "Try another name or clinic." : tab === "upcoming" ? `When ${parent.first} has a visit coming up, add it here so everyone knows.` : "Past appointments will collect here."}
            </Empty>
          ) : (
            <div className="tickets">
              {list.map((a, i) => (
                <Ticket key={a.id} appt={a} today={today} featured={tab === "upcoming" && i === 0} onEdit={edit} onDelete={tab === "upcoming" ? cancel : undefined} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
