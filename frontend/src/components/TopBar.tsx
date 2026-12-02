import { useEffect, useRef, useState } from "react";
import { Avatar, Icon, useNow } from "../ui";
import { useStore } from "../state/store";
import { formatDate, isoWeek, toISODate } from "../lib/dates";
import { Portrait, Sprig } from "./art";

/** "Caring for Eleanor ▾": switch between the people this circle looks after. */
function PersonSwitcher() {
  const { state, dispatch, parent, toast } = useStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="pswitch" ref={ref}>
      <button type="button" className="pswitch__btn" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)}>
        <Portrait person={parent} size="xs" />
        <span className="pswitch__text">
          <span className="pswitch__label">Caring for</span>
          <span className="pswitch__name">{parent.first}</span>
        </span>
        <Icon name="down" size={16} />
      </button>
      {open && (
        <div className="pswitch__menu">
          <p className="eyebrow">Switch person</p>
          <ul>
            {state.parents.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className={`pswitch__opt ${p.id === parent.id ? "is-on" : ""}`}
                  aria-pressed={p.id === parent.id}
                  onClick={() => {
                    dispatch({ type: "SET_PARENT", id: p.id });
                    setOpen(false);
                    if (p.id !== parent.id) toast(`Now showing ${p.first}'s care.`);
                  }}
                >
                  <Portrait person={p} size="xs" />
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {p.relation} · {p.age}
                    </small>
                  </span>
                  {p.id === parent.id && <Icon name="check" size={18} />}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function TopBar({ onBell, unread }: { onBell: () => void; unread: number }) {
  const { state } = useStore();
  const now = useNow();
  const me = state.members.find((m) => m.you);
  const today = toISODate(now);
  return (
    <header className="topbar">
      <div className="topbar__date">
        <span className="topbar__wd">{formatDate(today, { weekday: "long" })}</span>
        <span className="topbar__d">
          {formatDate(today, { day: "numeric", month: "long" })} <span className="topbar__wk">· Week {isoWeek(now)}</span>
        </span>
      </div>
      <a href="#overview" className="topbar__brand">
        <Sprig className="brand__sprig" />
        Everwell
      </a>
      <div className="topbar__right">
        <PersonSwitcher />
        <button type="button" className="icon-btn bell" onClick={onBell} aria-label={unread ? `Notifications, ${unread} need attention` : "Notifications"}>
          <Icon name="bell" size={22} />
          {unread > 0 && (
            <span className="bell__badge" aria-hidden="true">
              {unread}
            </span>
          )}
        </button>
        {me && (
          <a href="#preferences" className="me" aria-label="Your profile and settings">
            <Avatar person={me} size="sm" />
            <span className="me__name">{me.first}</span>
          </a>
        )}
      </div>
    </header>
  );
}
