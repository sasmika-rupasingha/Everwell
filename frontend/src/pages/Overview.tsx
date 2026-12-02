import { Icon, useNow, type IconName } from "../ui";
import { useStore } from "../state/store";
import { formatDate, greeting, isoWeek, partOfDay, toISODate, type PartOfDay } from "../lib/dates";
import { countByStatus, dosesFor } from "../lib/schedule";
import { onDuty } from "../lib/care";
import { Blob, Empty, Portrait, StatusMark } from "../components/art";
import { BigTime, DayArc, DoseProgress, DoseRow, Feed, Ticket } from "../components/care";

const PARTS: { id: PartOfDay; label: string; icon: IconName }[] = [
  { id: "morning", label: "Morning", icon: "sun" },
  { id: "afternoon", label: "Afternoon", icon: "noon" },
  { id: "evening", label: "Evening", icon: "moon" },
];

export function Overview() {
  const { state, parent, openPanel } = useStore();
  const now = useNow();
  const today = toISODate(now);
  const doses = dosesFor(state, parent.id, today, now);
  const counts = countByStatus(doses);
  const upcoming = state.appointments
    .filter((a) => a.parentId === parent.id && a.date >= today)
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const notes = state.activity.filter((a) => !a.parentId || a.parentId === parent.id).slice(0, 5);
  const overdue = doses.find((d) => d.status === "overdue");

  // One calm sentence about how the day is going.
  const mood: { tone: "good" | "attn" | "calm"; text: string } = !doses.length
    ? { tone: "calm", text: `No scheduled doses today. A quiet day for ${parent.first}.` }
    : overdue
      ? { tone: "attn", text: `${overdue.med.name} is waiting to be confirmed. A quick call might help.` }
      : counts.taken === doses.length
        ? { tone: "good", text: "Every dose today is confirmed. Lovely work." }
        : counts.missed
          ? { tone: "attn", text: `${counts.missed === 1 ? "One dose was" : `${counts.missed} doses were`} missed earlier. Worth a gentle check-in.` }
          : { tone: "good", text: `${parent.first}'s day is on track so far.` };

  return (
    <div className="page page--overview">
      <section className="hero" aria-labelledby="greet">
        <div className="hero__text">
          <p className="eyebrow">Care journal · Week {isoWeek(now)}</p>
          <h1 id="greet" className="display">
            {greeting(now)}, <em>{state.profile.first}.</em>
          </h1>
          <p className="lead">Here's how {parent.possessive}'s care is looking today.</p>
          <p className={`mood mood--${mood.tone}`}>
            <StatusMark status={mood.tone === "attn" ? "overdue" : "taken"} size={18} />
            {mood.text}
          </p>
        </div>
        <figure className="hero__person">
          <Blob className="hero__blob" />
          <Portrait person={parent} size="lg" />
          <figcaption>
            <span className="hero__name">{parent.name}</span>
            <span className="hero__meta">
              {parent.relation} · {parent.age} · {parent.town}
            </span>
            <span className="hero__quote">“{parent.note}”</span>
          </figcaption>
        </figure>
      </section>

      <section className="today band" aria-labelledby="today-h">
        <header className="today__head">
          <div>
            <p className="eyebrow">The centrepiece of the day</p>
            <h2 id="today-h" className="h2">
              Today's care
            </h2>
          </div>
          {doses.length > 0 && (
            <div className="today__progress">
              <p className="fraction" aria-hidden="true">
                {counts.taken}
                <span>/{doses.length}</span>
              </p>
              <div>
                <p className="today__plabel">
                  {counts.taken} of {doses.length} doses confirmed today
                </p>
                <DoseProgress doses={doses} />
              </div>
            </div>
          )}
        </header>
        {doses.length === 0 ? (
          <Empty
            title="No medication scheduled today"
            action={
              <button type="button" className="btn btn--primary" onClick={() => openPanel({ type: "med" })}>
                <Icon name="plus" size={18} /> Add medication
              </button>
            }
          >
            Add {parent.first}'s first medication to start a daily routine.
          </Empty>
        ) : (
          <>
            <DayArc doses={doses} now={now} />
            <div className="parts">
              {PARTS.map((part) => {
                const inPart = doses.filter((d) => partOfDay(d.time) === part.id);
                const times = [...new Set(inPart.map((d) => d.time))];
                const duty = onDuty(parent, state.members, today, part.id);
                return (
                  <section key={part.id} className="part" aria-label={part.label}>
                    <h3 className="part__h">
                      <Icon name={part.icon} size={18} />
                      {part.label}
                      <a href="#circle" className={`part__duty ${duty ? "" : "is-open"}`}>
                        {duty ? `${duty.first} on duty` : "Nobody on duty"}
                      </a>
                    </h3>
                    {times.length === 0 && <p className="part__none">Nothing scheduled.</p>}
                    {times.map((t) => (
                      <div key={t} className="slot">
                        <BigTime time={t} />
                        <ul className="doses">
                          {inPart
                            .filter((d) => d.time === t)
                            .map((d) => (
                              <DoseRow key={d.id} dose={d} />
                            ))}
                        </ul>
                      </div>
                    ))}
                  </section>
                );
              })}
            </div>
          </>
        )}
      </section>

      <div className="split">
        <section className="split__main" aria-labelledby="appt-h">
          <header className="sec-head">
            <h2 id="appt-h" className="h2">
              Coming up
            </h2>
            <a href="#appointments" className="link-arrow">
              All appointments <Icon name="arrow" size={16} />
            </a>
          </header>
          {upcoming.length === 0 ? (
            <Empty
              title="No appointments ahead"
              action={
                <button type="button" className="btn btn--quiet" onClick={() => openPanel({ type: "appt" })}>
                  <Icon name="plus" size={18} /> Schedule one
                </button>
              }
            />
          ) : (
            <>
              <Ticket appt={upcoming[0]} today={today} featured />
              {upcoming.length > 1 && (
                <ul className="later">
                  {upcoming.slice(1, 3).map((a) => (
                    <li key={a.id}>
                      <span className="later__date">{formatDate(a.date, { day: "numeric", month: "short" })}</span>
                      <span className="later__what">
                        {a.specialty}
                        <small>{a.doctor}</small>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
        <section className="split__side" aria-labelledby="feed-h">
          <header className="sec-head">
            <h2 id="feed-h" className="h2">
              Care notes
            </h2>
            <a href="#activity" className="link-arrow">
              History <Icon name="arrow" size={16} />
            </a>
          </header>
          <Feed items={notes} now={now} />
        </section>
      </div>

      <section className="shortcuts" aria-labelledby="sc-h">
        <h2 id="sc-h" className="eyebrow">
          Shortcuts
        </h2>
        <div className="shortcuts__row">
          <button type="button" className="shortcut" onClick={() => openPanel({ type: "med" })}>
            <Icon name="pill" size={22} />
            <span>Add medication</span>
          </button>
          <button type="button" className="shortcut" onClick={() => openPanel({ type: "appt" })}>
            <Icon name="calendar" size={22} />
            <span>Schedule appointment</span>
          </button>
          <button type="button" className="shortcut" onClick={() => openPanel({ type: "invite" })}>
            <Icon name="userPlus" size={22} />
            <span>Invite a caregiver</span>
          </button>
          <a href="#medication" className="shortcut" onClick={() => setTimeout(() => document.getElementById("med-history")?.scrollIntoView({ behavior: "smooth" }), 120)}>
            <Icon name="history" size={22} />
            <span>Medication history</span>
          </a>
        </div>
      </section>
    </div>
  );
}
