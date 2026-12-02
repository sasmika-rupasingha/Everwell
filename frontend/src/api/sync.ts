import type { State } from "../types";
import type { Action } from "../state/store";
import { api } from "./client";

export interface SyncResult {
  /** Show this to the user (e.g. the invitation link). */
  notice?: string;
  /** The server assigned ids or wording: fetch fresh state. */
  reload?: boolean;
}

export const loadState = (circleId: string) => api<State>("GET", `/circles/${encodeURIComponent(circleId)}/state`);

/**
 * Sends one store action to the API. The store has already applied it locally (instant UI);
 * if this throws, the store shows the error and reloads the server's state.
 */
export async function syncAction(before: State, a: Action): Promise<SyncResult | void> {
  const c = `/circles/${encodeURIComponent(before.circleId ?? "")}`;
  switch (a.type) {
    case "SET_PARENT":
      return void (await api("PUT", `${c}/active-parent`, { id: a.id }));
    case "LOG_DOSE":
      return void (await api("POST", `${c}/doses`, { medId: a.dose.med.id, date: a.dose.date, time: a.dose.time, status: a.status }));
    case "CLEAR_DOSE":
      return void (await api("POST", `${c}/doses/clear`, { medId: a.dose.med.id, date: a.dose.date, time: a.dose.time }));
    case "SAVE_MED":
      return void (await api("PUT", `${c}/medications/${a.med.id}`, a.med));
    case "DELETE_MED":
      return void (await api("DELETE", `${c}/medications/${a.med.id}`));
    case "SAVE_APPT":
      return void (await api("PUT", `${c}/appointments/${a.appt.id}`, a.appt));
    case "DELETE_APPT":
      return void (await api("DELETE", `${c}/appointments/${a.appt.id}`));
    case "INVITE": {
      const { name, email, relation, role, message } = a.invite;
      const res = await api<{ acceptPath: string }>("POST", `${c}/invites`, { name, email, relation, role, message });
      const link = `${window.location.origin}${res.acceptPath}`;
      return { reload: true, notice: `Invitation created. Email isn't connected yet, so send ${name} this link: ${link}` };
    }
    case "CANCEL_INVITE":
      return void (await api("DELETE", `${c}/invites/${a.invite.id}`));
    case "SET_ROLE":
      return void (await api("PATCH", `${c}/members/${a.id}`, { role: a.role }));
    case "REMOVE_MEMBER":
      return void (await api("DELETE", `${c}/members/${a.member.id}`));
    case "READ_NOTIF":
      return void (await api("POST", `${c}/notifications/${a.id}/read`));
    case "READ_ALL":
      return void (await api("POST", `${c}/notifications/read-all`));
    case "DISMISS_NOTIF":
      return void (await api("DELETE", `${c}/notifications/${a.id}`));
    case "SET_PREFS":
      return void (await api("PUT", "/me/prefs", a.prefs));
    case "SET_PROFILE": {
      const { name, email, phone, relation } = a.profile;
      return void (await api("PUT", "/me/profile", { name, email, phone, relation }));
    }
    case "SET_SUPPLY":
      return void (await api("PUT", `${c}/medications/${a.med.id}/supply`, a.supply ? a.supply : { clear: true }));
    case "SAVE_PERSON": {
      const person = { ...a.person };
      delete person.rota; // the rota has its own endpoint
      return void (await api("PUT", `${c}/people/${a.person.id}`, person));
    }
    case "SET_ROTA":
      return void (await api("PUT", `${c}/people/${a.personId}/rota`, a.rota));
    case "LOAD":
      return;
  }
}
