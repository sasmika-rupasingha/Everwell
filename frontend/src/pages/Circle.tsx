import type { CSSProperties } from "react";
import type { Member, PartOfDay, Role } from "../types";
import { Avatar, Icon, PageHeader, useNow, type IconName } from "../ui";
import { useStore } from "../state/store";
import { timeAgo } from "../lib/dates";
import { ROLES } from "../lib/schedule";
import { PARTS, setRotaSlot } from "../lib/care";
import { Portrait } from "../components/art";
import { Feed, Orbit } from "../components/care";

const lower = (s: string) => s.replace(/^\w/, (c) => c.toLowerCase());

const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first
const DAY_NAME = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PART_LABEL: Record<PartOfDay, { label: string; icon: IconName }> = {
  morning: { label: "Morning", icon: "sun" },
  afternoon: { label: "Afternoon", icon: "noon" },
  evening: { label: "Evening", icon: "moon" },
};

/** Who is on duty for each part of each weekday. Doses that go unconfirmed are escalated from here. */
function RotaGrid({ editable }: { editable: boolean }) {
  const { state, parent, dispatch, toast } = useStore();
  const today = new Date().getDay();
  const member = (id?: string) => state.members.find((m) => m.id === id);
  const set = (day: number, part: PartOfDay, id: string) => {
    dispatch({ type: "SET_ROTA", personId: parent.id, rota: setRotaSlot(parent.rota, day, part, id) });
    const who = member(id);
    toast(who ? `${who.first} is on duty ${DAY_NAME[day]} ${part}.` : `${DAY_NAME[day]} ${part} is now open.`);
  };
  const filled = WEEK.reduce((n, d) => n + PARTS.filter((p) => parent.rota?.[String(d) as "0"]?.[p]).length, 0);

  return (
    <section className="band band--plain rota" aria-labelledby="rota-h">
      <header className="sec-head">
        <div>
          <p className="eyebrow">Care rota</p>
          <h2 id="rota-h" className="h2">
            Who's on duty
          </h2>
        </div>
        <p className="muted">
          {filled} of 21 slots covered. If a dose is still unconfirmed 30 minutes after its time, the person on duty and the primary caregiver are alerted.
        </p>
      </header>
      <div className="rota__wrap">
        <table className="rota__grid">
          <caption className="sr-only">Who is on duty for {parent.first}, by day and time of day</caption>
          <thead>
            <tr>
              <th scope="col">
                <span className="sr-only">Time of day</span>
              </th>
              {WEEK.map((d) => (
                <th key={d} scope="col" className={d === today ? "is-today" : ""}>
                  {DAY_NAME[d]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PARTS.map((part) => (
              <tr key={part}>
                <th scope="row">
                  <Icon name={PART_LABEL[part].icon} size={16} /> {PART_LABEL[part].label}
                </th>
                {WEEK.map((d) => {
                  const id = parent.rota?.[String(d) as "0"]?.[part] ?? "";
                  const m = member(id);
                  return (
                    <td key={d} className={`${d === today ? "is-today" : ""} ${m ? "is-set" : ""}`} style={m ? ({ "--tone": m.tone } as CSSProperties) : undefined}>
                      {editable ? (
                        <select className="rota__sel" value={m ? id : ""} onChange={(e) => set(d, part, e.target.value)} aria-label={`${DAY_NAME[d]} ${part}`}>
                          <option value="">Open</option>
                          {state.members.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.first}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span>{m?.first ?? "Open"}</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Circle() {
  const { state, parent, dispatch, openPanel, askConfirm, toast } = useStore();
  const now = useNow(60_000);
  const myRole = state.members.find((m) => m.you)?.role;
  const isPrimary = myRole === "primary";
  const canEdit = myRole === "primary" || myRole === "secondary";
  const recent = state.activity.filter((a) => a.actor !== state.profile.first && (!a.parentId || a.parentId === parent.id)).slice(0, 4);

  const remove = (m: Member) =>
    askConfirm({
      title: `Remove ${m.first} from the circle?`,
      body: `${m.first} will lose access to ${parent.first}'s care straight away. You can invite them again later.`,
      confirmLabel: `Remove ${m.first}`,
      danger: true,
      onConfirm: () => {
        dispatch({ type: "REMOVE_MEMBER", member: m });
        toast(`${m.first} removed from the circle.`);
      },
    });

  return (
    <div className="page">
      <PageHeader
        eyebrow="Family & helpers"
        title="Care circle"
        intro={`The people who look after ${parent.first}, and what each of them can do. Care is easier when it's shared.`}
        cta={
          isPrimary && (
            <button type="button" className="btn btn--primary phead__cta" onClick={() => openPanel({ type: "invite" })}>
              <Icon name="userPlus" size={18} /> Invite someone
            </button>
          )
        }
      />

      <section className="profile band" aria-labelledby="pp-h">
        <div className="profile__portrait">
          <Portrait person={parent} size="lg" />
        </div>
        <div className="profile__body">
          <p className="eyebrow">Care profile</p>
          <h2 id="pp-h" className="h2">
            {parent.name}
          </h2>
          <p className="profile__sub">{[parent.relation, `${parent.age} years`, parent.town, parent.livesWith].filter(Boolean).join(" · ")}</p>
          <dl className="facts">
            <div>
              <dt>Conditions</dt>
              <dd>{parent.conditions.join(", ")}</dd>
            </div>
            <div>
              <dt>Allergies</dt>
              <dd className={parent.allergies[0] === "None known" ? "" : "facts__alert"}>{parent.allergies.join(", ")}</dd>
            </div>
            <div>
              <dt>Family doctor</dt>
              <dd>{parent.gp}</dd>
            </div>
            <div>
              <dt>Emergency contact</dt>
              <dd>{parent.emergency}</dd>
            </div>
          </dl>
          {parent.note && (
            <p className="profile__note">
              <Icon name="note" size={18} /> {parent.note}
            </p>
          )}
          <div className="profile__actions">
            <a href="#summary" className="btn btn--primary btn--sm">
              <Icon name="note" size={16} /> Visit summary for the doctor
            </a>
            {canEdit && (
              <button type="button" className="btn btn--quiet btn--sm" onClick={() => openPanel({ type: "person", payload: parent })}>
                <Icon name="edit" size={16} /> Edit profile
              </button>
            )}
            {isPrimary && (
              <button type="button" className="btn btn--text btn--sm" onClick={() => openPanel({ type: "person" })}>
                <Icon name="plus" size={16} /> Care for someone else too
              </button>
            )}
          </div>
        </div>
      </section>

      <RotaGrid editable={canEdit} />

      <div className="circlegrid">
        <Orbit parent={parent} members={state.members} invites={state.invites} />
        <section aria-labelledby="mem-h">
          <h2 id="mem-h" className="h3">
            In the circle <span className="count">{state.members.length}</span>
          </h2>
          <ul className="members">
            {state.members.map((m) => (
              <li key={m.id} className="member">
                <Avatar person={m} size="lg" />
                <div className="member__main">
                  <p className="member__name">
                    {m.name} {m.you && <span className="you">You</span>}
                  </p>
                  <p className="member__rel">
                    {m.relation} · active {lower(timeAgo(m.lastActive, now))}
                  </p>
                  <p className="member__can">{ROLES[m.role].can.join(" · ")}</p>
                </div>
                <div className="member__role">
                  {isPrimary && !m.you ? (
                    <label>
                      <span className="sr-only">Role for {m.first}</span>
                      <select
                        className="input input--sm"
                        value={m.role}
                        onChange={(e) => {
                          const role = e.target.value as Role;
                          dispatch({ type: "SET_ROLE", id: m.id, role });
                          toast(`${m.first} is now a ${ROLES[role].label.toLowerCase()}.`);
                        }}
                      >
                        <option value="secondary">{ROLES.secondary.label}</option>
                        <option value="family">{ROLES.family.label}</option>
                      </select>
                    </label>
                  ) : (
                    <span className={`role role--${m.role}`}>{ROLES[m.role].label}</span>
                  )}
                  {isPrimary && !m.you && (
                    <button type="button" className="btn btn--text btn--sm btn--danger" onClick={() => remove(m)}>
                      Remove
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <h3 className="h4">Waiting to join</h3>
          {state.invites.length === 0 ? (
            <p className="muted">No pending invitations.</p>
          ) : (
            <ul className="invites">
              {state.invites.map((inv) => (
                <li key={inv.id} className="invite">
                  <Icon name="mail" size={20} />
                  <div>
                    <p>
                      <strong>{inv.name}</strong> {inv.relation && <>· {inv.relation}</>}
                    </p>
                    <p className="muted">
                      {inv.email} · {ROLES[inv.role].label} · invited {lower(timeAgo(inv.sentAt, now))}
                    </p>
                  </div>
                  <div className="invite__actions">
                    <button type="button" className="btn btn--text btn--sm" onClick={() => toast(`Invitation to ${inv.name} queued again. Email isn't connected in this preview.`)}>
                      Resend
                    </button>
                    <button
                      type="button"
                      className="btn btn--text btn--sm btn--danger"
                      onClick={() => {
                        dispatch({ type: "CANCEL_INVITE", invite: inv });
                        toast(`Invitation to ${inv.name} cancelled.`);
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="band band--plain" aria-labelledby="rc-h">
        <header className="sec-head">
          <h2 id="rc-h" className="h2">
            What the circle has been doing
          </h2>
          <a href="#activity" className="link-arrow">
            Full history <Icon name="arrow" size={16} />
          </a>
        </header>
        {recent.length ? <Feed items={recent} now={now} /> : <p className="muted">No activity from others yet.</p>}
      </section>
    </div>
  );
}
