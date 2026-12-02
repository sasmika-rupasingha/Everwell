/** Date helpers. Dates are local "YYYY-MM-DD" strings; times are "HH:MM". */

export const pad = (n: number | string) => String(n).padStart(2, "0");

export const toISODate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const parseDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (s: string, n: number) => {
  const d = parseDate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
};

export const daysBetween = (a: string, b: string) => Math.round((parseDate(a).getTime() - parseDate(b).getTime()) / 864e5);

export const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};

export const minutesNow = (d = new Date()) => d.getHours() * 60 + d.getMinutes();

export function splitClock(t: string) {
  let [h] = t.split(":").map(Number);
  const m = Number(t.split(":")[1]);
  const mer = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return { clock: `${h}:${pad(m)}`, mer };
}

/** "08:00" -> "8:00 AM" */
export const formatTime = (t: string) => {
  const c = splitClock(t);
  return `${c.clock} ${c.mer}`;
};

/** Date object -> "8:06 AM" */
export const formatClock = (d: Date) => formatTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`);

export const formatDate = (s: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) =>
  parseDate(s).toLocaleDateString("en-GB", opts);

/** "Today", "Tomorrow", "In 3 days", "2 days ago" or "12 Nov". */
export function relativeDay(s: string, today: string) {
  const n = daysBetween(s, today);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  if (n > 1 && n < 7) return `In ${n} days`;
  if (n < -1 && n > -7) return `${-n} days ago`;
  return formatDate(s, { day: "numeric", month: "short" });
}

export function timeAgo(iso: string, now = new Date()) {
  const then = new Date(iso);
  const secs = (now.getTime() - then.getTime()) / 1000;
  if (secs < 60) return "Just now";
  if (secs < 3600) return `${Math.floor(secs / 60)} min ago`;
  if (toISODate(then) === toISODate(now)) return `${Math.floor(secs / 3600)} h ago`;
  return `${relativeDay(toISODate(then), toISODate(now))}, ${formatClock(then)}`;
}

export type PartOfDay = "morning" | "afternoon" | "evening";

export const partOfDay = (t: string): PartOfDay => {
  const m = toMinutes(t);
  return m < 720 ? "morning" : m < 1020 ? "afternoon" : "evening";
};

export const greeting = (d = new Date()) => {
  const h = d.getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

/** ISO timestamp for a local date + time. */
export const atTime = (date: string, time: string) => {
  const d = parseDate(date);
  const [h, m] = time.split(":").map(Number);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

export function isoWeek(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 864e5 + 1) / 7);
}

export const uid = () => Math.random().toString(36).slice(2, 9);
