export type PageId = "overview" | "medication" | "appointments" | "circle" | "activity" | "preferences" | "summary";
export type PartOfDay = "morning" | "afternoon" | "evening";

/** Who is on duty, per weekday ("0" = Sunday) and part of the day. Values are member ids. */
export type Rota = Partial<Record<"0" | "1" | "2" | "3" | "4" | "5" | "6", Partial<Record<PartOfDay, string>>>>;

/** Stock of a medicine, counted on a date. Doses confirmed since then are subtracted. */
export interface Supply {
  onHand: number;
  /** Units used per dose (tablets, drops...). */
  perDose: number;
  /** YYYY-MM-DD when onHand was counted. */
  countedOn: string;
  /** Warn this many days before it runs out. */
  warnDays: number;
}

export type DoseStatus = "taken" | "upcoming" | "overdue" | "missed";
export type Frequency = "daily" | "alternate" | "days" | "asNeeded";
export type Role = "primary" | "secondary" | "family";
export type ActivityType = "medication" | "appointment" | "circle" | "settings";
export type NotificationKind = "safety" | "action" | "info";
export type Channel = "app" | "email" | "sms";
export type ChannelCategory = "medication" | "appointments" | "circle" | "safety";

/** The person being cared for (an elderly parent). */
export interface Person {
  id: string;
  name: string;
  first: string;
  relation: string;
  possessive: string;
  age: number;
  initials: string;
  tone: string;
  town: string;
  livesWith: string;
  conditions: string[];
  allergies: string[];
  gp: string;
  emergency: string;
  note: string;
  rota?: Rota;
}

export interface Reminders {
  app: boolean;
  email: boolean;
  sms: boolean;
  lead: number;
}

export interface Medication {
  id: string;
  parentId: string;
  name: string;
  strength: string;
  dosage: string;
  purpose: string;
  instructions: string;
  frequency: Frequency;
  /** Weekdays (0 = Sunday) when frequency is "days". */
  days: number[];
  /** "HH:MM" times. Empty for "asNeeded". */
  times: string[];
  startDate: string;
  endDate: string | null;
  reminders: Reminders;
  supply?: Supply | null;
}

export interface DoseLogEntry {
  status: "taken" | "missed";
  by: string;
  at: string;
}

export interface Dose {
  id: string;
  med: Medication;
  time: string;
  date: string;
  log?: DoseLogEntry;
  status: DoseStatus;
}

export interface Appointment {
  id: string;
  parentId: string;
  doctor: string;
  specialty: string;
  date: string;
  time: string;
  location: string;
  notes: string;
  outcome?: string;
  escort: string;
}

export interface Member {
  id: string;
  name: string;
  first: string;
  relation: string;
  role: Role;
  email: string;
  tone: string;
  lastActive: string;
  you?: boolean;
}

export interface Invite {
  id: string;
  name: string;
  email: string;
  relation: string;
  role: Role;
  sentAt: string;
  message?: string;
}

export interface Activity {
  id: string;
  at: string;
  actor: string;
  type: ActivityType;
  parentId: string | null;
  text: string;
}

export interface Notification {
  id: string;
  kind: NotificationKind;
  parentId?: string | null;
  title: string;
  body: string;
  at: string | null;
  read: boolean;
  target?: PageId;
  /** Built from today's schedule rather than stored. */
  live?: boolean;
  dose?: Dose;
}

export interface Prefs {
  channels: Record<ChannelCategory, Record<Channel, boolean>>;
  lead: number;
  quiet: { enabled: boolean; from: string; to: string };
  textSize: "standard" | "large";
}

export interface Profile {
  name: string;
  first: string;
  email: string;
  phone: string;
  relation: string;
}

export interface State {
  /** Set when the data comes from the API. */
  circleId?: string;
  /** Your role in this circle (from the API). */
  role?: Role;
  activeParentId: string;
  profile: Profile;
  parents: Person[];
  medications: Medication[];
  /** Keyed by doseKey(medId, date, time). */
  doseLog: Record<string, DoseLogEntry>;
  appointments: Appointment[];
  members: Member[];
  invites: Invite[];
  activity: Activity[];
  notifications: Notification[];
  prefs: Prefs;
}
