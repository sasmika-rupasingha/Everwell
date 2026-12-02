import { useState } from "react";
import type { Notification, NotificationKind } from "../types";
import { Icon, Panel, useNow, type IconName } from "../ui";
import { useStore } from "../state/store";
import { careNotifications } from "../lib/care";
import { timeAgo } from "../lib/dates";
import { Empty } from "./art";

const KIND: Record<NotificationKind, { label: string; icon: IconName }> = {
  safety: { label: "Safety alert", icon: "shield" },
  action: { label: "Needs action", icon: "clock" },
  info: { label: "For your information", icon: "info" },
};

/** Stored + live notifications (escalations, refills, overdue doses) for the person shown. */
export function useNotifications() {
  const { state, parent } = useStore();
  return careNotifications(state, parent, useNow());
}

export function NotificationCenter({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { dispatch, toast } = useStore();
  const all = useNotifications();
  const [filter, setFilter] = useState<"all" | NotificationKind>("all");
  const shown = all.filter((n) => filter === "all" || n.kind === filter);
  const count = (k: NotificationKind) => all.filter((n) => n.kind === k).length;

  const openTarget = (n: Notification) => {
    if (!n.live) dispatch({ type: "READ_NOTIF", id: n.id });
    if (n.target) {
      window.location.hash = n.target;
      onClose();
    }
  };

  const tabs: [typeof filter, string, number][] = [
    ["all", "All", all.length],
    ["action", "Action", count("action")],
    ["safety", "Safety", count("safety")],
    ["info", "Updates", count("info")],
  ];

  return (
    <Panel
      open={open}
      onClose={onClose}
      eyebrow="Notification center"
      title="What needs you"
      footer={
        <>
          <a href="#preferences" className="btn btn--text" onClick={onClose}>
            <Icon name="sliders" size={18} /> Preferences
          </a>
          <button type="button" className="btn btn--quiet" onClick={() => dispatch({ type: "READ_ALL" })}>
            Mark all as read
          </button>
        </>
      }
    >
      <div className="tabs" role="tablist" aria-label="Filter notifications">
        {tabs.map(([id, label, n]) => (
          <button key={id} type="button" role="tab" aria-selected={filter === id} className={`tabs__t ${filter === id ? "is-on" : ""}`} onClick={() => setFilter(id)}>
            {label} <span className="tabs__c">{n}</span>
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <Empty title="Nothing here">You're all caught up in this category.</Empty>
      ) : (
        <ul className="notes">
          {shown.map((n) => (
            <li key={n.id} className={`note note--${n.kind} ${n.read ? "is-read" : ""}`}>
              <span className="note__icon">
                <Icon name={KIND[n.kind].icon} size={18} />
              </span>
              <div className="note__main">
                <p className="note__kind">
                  {KIND[n.kind].label}
                  {!n.read && <span className="note__new">New</span>}
                </p>
                <p className="note__title">{n.title}</p>
                <p className="note__body">{n.body}</p>
                <p className="note__time">{n.live || !n.at ? "Live from today’s schedule" : timeAgo(n.at)}</p>
                <div className="note__actions">
                  {n.dose && (
                    <button
                      type="button"
                      className="btn btn--primary btn--sm"
                      onClick={() => {
                        dispatch({ type: "LOG_DOSE", dose: n.dose!, status: "taken" });
                        toast(`${n.dose!.med.name} confirmed as taken.`);
                      }}
                    >
                      <Icon name="check" size={16} /> Mark taken
                    </button>
                  )}
                  {n.target && (
                    <button type="button" className="btn btn--text btn--sm" onClick={() => openTarget(n)}>
                      Open <Icon name="arrow" size={16} />
                    </button>
                  )}
                  {!n.live && !n.read && (
                    <button type="button" className="btn btn--text btn--sm" onClick={() => dispatch({ type: "READ_NOTIF", id: n.id })}>
                      Mark read
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
