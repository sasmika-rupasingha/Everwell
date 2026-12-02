import { createContext, useCallback, useContext, useEffect, useReducer, useRef, useState, type ReactNode } from "react";
import type { Activity, Appointment, Dose, Invite, Medication, Member, Person, Prefs, Profile, Role, Rota, State, Supply } from "../types";
import { formatTime, uid } from "../lib/dates";
import { ROLES } from "../lib/schedule";
import { loadState, syncAction } from "../api/sync";
import type { ConfirmRequest, Toast } from "../ui";

export type Action =
  | { type: "LOAD"; state: State }
  | { type: "SET_PARENT"; id: string }
  | { type: "LOG_DOSE"; dose: Dose; status: "taken" | "missed" }
  | { type: "CLEAR_DOSE"; dose: Dose }
  | { type: "SAVE_MED"; med: Medication }
  | { type: "DELETE_MED"; med: Medication }
  | { type: "SAVE_APPT"; appt: Appointment }
  | { type: "DELETE_APPT"; appt: Appointment }
  | { type: "INVITE"; invite: Invite }
  | { type: "CANCEL_INVITE"; invite: Invite }
  | { type: "SET_ROLE"; id: string; role: Role }
  | { type: "REMOVE_MEMBER"; member: Member }
  | { type: "READ_NOTIF"; id: string }
  | { type: "READ_ALL" }
  | { type: "DISMISS_NOTIF"; id: string }
  | { type: "SET_PREFS"; prefs: Prefs }
  | { type: "SET_PROFILE"; profile: Profile }
  | { type: "SET_SUPPLY"; med: Medication; supply: Supply | null }
  | { type: "SAVE_PERSON"; person: Person }
  | { type: "SET_ROTA"; personId: string; rota: Rota };

/** Every change is written to the shared activity history, newest first. */
function log(state: State, entry: Omit<Activity, "id" | "at" | "actor" | "parentId"> & { parentId?: string | null }): Activity[] {
  const parentId = entry.parentId === undefined ? state.activeParentId : entry.parentId;
  return [{ id: uid(), at: new Date().toISOString(), actor: state.profile.first, type: entry.type, text: entry.text, parentId }, ...state.activity];
}

export function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "LOAD":
      return action.state;
    case "SET_SUPPLY": {
      const { med, supply } = action;
      return {
        ...state,
        medications: state.medications.map((m) => (m.id === med.id ? { ...m, supply } : m)),
        activity: log(state, {
          type: "medication",
          parentId: med.parentId,
          text: supply ? `counted ${supply.onHand} of ${med.name} in stock` : `stopped tracking stock of ${med.name}`,
        }),
      };
    }
    case "SAVE_PERSON": {
      const exists = state.parents.some((p) => p.id === action.person.id);
      return {
        ...state,
        parents: exists ? state.parents.map((p) => (p.id === action.person.id ? action.person : p)) : [...state.parents, action.person],
        activeParentId: exists ? state.activeParentId : action.person.id,
        activity: log(state, { type: "circle", parentId: action.person.id, text: exists ? `updated ${action.person.first}'s care profile` : `started caring for ${action.person.first} in Everwell` }),
      };
    }
    case "SET_ROTA": {
      const person = state.parents.find((p) => p.id === action.personId);
      if (!person) return state;
      return {
        ...state,
        parents: state.parents.map((p) => (p.id === action.personId ? { ...p, rota: action.rota } : p)),
        activity: log(state, { type: "circle", parentId: action.personId, text: `changed who's on duty for ${person.first}` }),
      };
    }
    case "SET_PARENT":
      return { ...state, activeParentId: action.id };
    case "LOG_DOSE": {
      const { dose, status } = action;
      return {
        ...state,
        doseLog: { ...state.doseLog, [dose.id]: { status, by: state.profile.first, at: new Date().toISOString() } },
        activity: log(state, { type: "medication", parentId: dose.med.parentId, text: `marked ${dose.med.name} (${formatTime(dose.time)}) as ${status}` }),
      };
    }
    case "CLEAR_DOSE": {
      const doseLog = { ...state.doseLog };
      delete doseLog[action.dose.id];
      return {
        ...state,
        doseLog,
        activity: log(state, { type: "medication", parentId: action.dose.med.parentId, text: `cleared the status of ${action.dose.med.name} (${formatTime(action.dose.time)})` }),
      };
    }
    case "SAVE_MED": {
      const exists = state.medications.some((m) => m.id === action.med.id);
      return {
        ...state,
        medications: exists ? state.medications.map((m) => (m.id === action.med.id ? action.med : m)) : [...state.medications, action.med],
        activity: log(state, {
          type: "medication",
          parentId: action.med.parentId,
          text: exists ? `updated ${action.med.name}` : `added ${action.med.name} (${action.med.strength || action.med.dosage}) to the schedule`,
        }),
      };
    }
    case "DELETE_MED":
      return {
        ...state,
        medications: state.medications.filter((m) => m.id !== action.med.id),
        activity: log(state, { type: "medication", parentId: action.med.parentId, text: `removed ${action.med.name} from the schedule` }),
      };
    case "SAVE_APPT": {
      const exists = state.appointments.some((a) => a.id === action.appt.id);
      return {
        ...state,
        appointments: exists ? state.appointments.map((a) => (a.id === action.appt.id ? action.appt : a)) : [...state.appointments, action.appt],
        activity: log(state, {
          type: "appointment",
          parentId: action.appt.parentId,
          text: exists ? `updated the appointment with ${action.appt.doctor}` : `scheduled ${action.appt.specialty.toLowerCase()} with ${action.appt.doctor}`,
        }),
      };
    }
    case "DELETE_APPT":
      return {
        ...state,
        appointments: state.appointments.filter((a) => a.id !== action.appt.id),
        activity: log(state, { type: "appointment", parentId: action.appt.parentId, text: `cancelled the appointment with ${action.appt.doctor}` }),
      };
    case "INVITE":
      return {
        ...state,
        invites: [...state.invites, action.invite],
        activity: log(state, { type: "circle", parentId: null, text: `invited ${action.invite.name} as ${ROLES[action.invite.role].label.toLowerCase()}` }),
      };
    case "CANCEL_INVITE":
      return {
        ...state,
        invites: state.invites.filter((i) => i.id !== action.invite.id),
        activity: log(state, { type: "circle", parentId: null, text: `cancelled the invitation to ${action.invite.name}` }),
      };
    case "SET_ROLE": {
      const member = state.members.find((m) => m.id === action.id);
      if (!member) return state;
      return {
        ...state,
        members: state.members.map((m) => (m.id === action.id ? { ...m, role: action.role } : m)),
        activity: log(state, { type: "circle", parentId: null, text: `made ${member.first} a ${ROLES[action.role].label.toLowerCase()}` }),
      };
    }
    case "REMOVE_MEMBER":
      return {
        ...state,
        members: state.members.filter((m) => m.id !== action.member.id),
        activity: log(state, { type: "circle", parentId: null, text: `removed ${action.member.first} from the care circle` }),
      };
    case "READ_NOTIF":
      return { ...state, notifications: state.notifications.map((n) => (n.id === action.id ? { ...n, read: true } : n)) };
    case "READ_ALL":
      return { ...state, notifications: state.notifications.map((n) => ({ ...n, read: true })) };
    case "DISMISS_NOTIF":
      return { ...state, notifications: state.notifications.filter((n) => n.id !== action.id) };
    case "SET_PREFS":
      return { ...state, prefs: action.prefs };
    case "SET_PROFILE":
      return {
        ...state,
        profile: action.profile,
        members: state.members.map((m) =>
          m.you ? { ...m, name: action.profile.name, first: action.profile.first, email: action.profile.email, relation: action.profile.relation } : m,
        ),
        activity: log(state, { type: "settings", parentId: null, text: "updated their profile details" }),
      };
    default:
      return state;
  }
}

export type PanelRequest =
  | { type: "med"; payload?: Medication }
  | { type: "appt"; payload?: { appt?: Appointment; date?: string } }
  | { type: "invite"; payload?: undefined }
  | { type: "supply"; payload: Medication }
  | { type: "person"; payload?: Person };

export type Mode = "demo" | "live";

interface StoreValue {
  /** "demo" = sample data in this browser only; "live" = saved through the API. */
  mode: Mode;
  signOut: () => void;
  state: State;
  dispatch: (a: Action) => void;
  /** The person whose care is being shown. */
  parent: Person;
  toast: (message: string, opts?: Omit<Toast, "id" | "message">) => void;
  toasts: Toast[];
  dismissToast: (id: string) => void;
  panel: PanelRequest | null;
  openPanel: (p: PanelRequest) => void;
  closePanel: () => void;
  confirm: ConfirmRequest | null;
  askConfirm: (c: ConfirmRequest | null) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

interface ProviderProps {
  initial: State;
  mode: Mode;
  onSignOut: () => void;
  children: ReactNode;
}

export function StoreProvider({ initial, mode, onSignOut, children }: ProviderProps) {
  const [state, apply] = useReducer(reducer, initial);
  const latest = useRef(state);
  latest.current = state;
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [panel, setPanel] = useState<PanelRequest | null>(null);
  const [confirm, askConfirm] = useState<ConfirmRequest | null>(null);

  const dismissToast = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (message: string, opts: Omit<Toast, "id" | "message"> = {}) => {
      const id = uid();
      setToasts((t) => [...t.slice(-2), { id, message, ...opts }]);
      setTimeout(() => dismissToast(id), opts.duration || 5200);
    },
    [dismissToast],
  );

  useEffect(() => {
    document.documentElement.dataset.text = state.prefs.textSize;
  }, [state.prefs.textSize]);

  /** Apply locally first (instant UI), then save through the API in live mode. */
  const dispatch = useCallback(
    (a: Action) => {
      const before = latest.current;
      apply(a);
      if (mode !== "live" || !before.circleId) return;
      const circleId = before.circleId;
      const reload = () =>
        loadState(circleId)
          .then((s) => apply({ type: "LOAD", state: s }))
          .catch(() => undefined);
      syncAction(before, a)
        .then((res) => {
          if (res?.notice) toast(res.notice, { duration: 20000 });
          if (res?.reload) reload();
        })
        .catch((err: Error) => {
          toast(`${err.message} Your change wasn't saved.`, { tone: "warn", duration: 8000 });
          reload();
        });
    },
    [mode, toast],
  );

  const parent = state.parents.find((p) => p.id === state.activeParentId) ?? state.parents[0];
  const value: StoreValue = {
    mode,
    signOut: onSignOut,
    state,
    dispatch,
    parent,
    toast,
    toasts,
    dismissToast,
    panel,
    openPanel: setPanel,
    closePanel: () => setPanel(null),
    confirm,
    askConfirm,
  };
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const v = useContext(StoreContext);
  if (!v) throw new Error("useStore must be used inside <StoreProvider>");
  return v;
}
