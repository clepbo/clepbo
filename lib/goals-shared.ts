import type { Activity, GoalsDoc, Money, Status, Track } from "./goals";

/* Logic shared by the tracker page, the agenda endpoint and the
   daily email. Nothing here touches the server, so the browser can
   import it too. */

export const STATUS_LABEL: Record<Status, string> = {
  planned: "Not started",
  doing: "In progress",
  done: "Completed",
  missed: "Not done",
  waiting: "Waiting",
  skipped: "Not needed",
};
export const STATUSES = Object.keys(STATUS_LABEL) as Status[];

/** Finished, one way or the other: nothing left to do. */
export const isClosed = (s: Status) => s === "done" || s === "skipped";

/* ---- dates (YYYY-MM-DD strings, no time zones) -------------- */

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const pad = (n: number) => String(n).padStart(2, "0");
export const ymd = (s: string) => s.split("-").map(Number) as [number, number, number];
export const toStr = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
export const toUTC = (s: string) => { const [y, m, d] = ymd(s); return new Date(Date.UTC(y, m - 1, d)); };
export const addDays = (s: string, n: number) => { const d = toUTC(s); d.setUTCDate(d.getUTCDate() + n); return toStr(d); };
export const dayDiff = (a: string, b: string) => Math.round((toUTC(b).getTime() - toUTC(a).getTime()) / 86400000);

/** Today in Lagos, whatever time zone the server or browser is in. */
export function lagosToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  return parts; // en-CA formats as YYYY-MM-DD
}

export function fmt(s?: string, withDay = false) {
  if (!s) return "";
  const [y, m, d] = ymd(s);
  return `${withDay ? `${DAYS[toUTC(s).getUTCDay()]} ` : ""}${d} ${MONTHS[m - 1]} ${y}`;
}

export const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;

/* ---- activities --------------------------------------------- */

export const isSpan = (a: Activity) => Boolean(a.start && a.end && a.start !== a.end);
export const pointOf = (a: Activity) => a.end ?? a.start;
export const sortKey = (a: Activity) => a.start ?? a.end ?? "9999";

/* ---- savings ------------------------------------------------ */

/** Paydays left from `today` up to and including the due date. */
export function paydaysLeft(m: Money, today: string, payday = 25) {
  if (!m.due) return 0;
  let n = 0;
  let [y, mo] = ymd(today);
  for (let i = 0; i < 240; i++) {
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const day = `${y}-${pad(mo)}-${pad(Math.min(payday, last))}`;
    if (day > m.due) break;
    if (day >= today) n++;
    mo++; if (mo > 12) { mo = 1; y++; }
  }
  return n;
}

export function moneyStatus(m: Money, today: string, payday = 25) {
  const left = Math.max(0, m.target - m.saved);
  const months = paydaysLeft(m, today, payday);
  const needed = months ? Math.ceil(left / months) : left;
  const onTrack = left === 0 || m.saved + m.monthly * months >= m.target;
  return { left, months, needed, onTrack, pct: m.target ? Math.min(100, Math.round((m.saved / m.target) * 100)) : 0 };
}

/* ---- the day's agenda --------------------------------------- */

export type AgendaItem = { goal: string; track: string; trackId: string; activity: Activity };
export type Agenda = {
  day: string;
  due: AgendaItem[];
  active: AgendaItem[];
  overdue: AgendaItem[];
  soon: AgendaItem[];
  savings: { goal: string; track: string; trackId: string; amount: number; left: number; due: string }[];
  empty: boolean;
};

export function agenda(doc: GoalsDoc, day: string, soonDays = 7): Agenda {
  const due: AgendaItem[] = [], active: AgendaItem[] = [], overdue: AgendaItem[] = [], soon: AgendaItem[] = [];
  const savings: Agenda["savings"] = [];
  const horizon = addDays(day, soonDays);
  const payday = doc.payday ?? 25;
  const [y, mo, d] = ymd(day);
  const lastDay = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const isPayday = d === Math.min(payday, lastDay);

  for (const g of doc.goals) {
    for (const t of g.tracks) {
      for (const a of t.activities) {
        if (isClosed(a.status)) continue;
        const item = { goal: g.title, track: t.title, trackId: t.id, activity: a };
        const point = pointOf(a);
        if (!point) continue;
        if (isSpan(a)) {
          if (a.end === day) due.push(item);
          else if (a.start! <= day && day < a.end!) active.push(item);
          else if (a.end! < day) overdue.push(item);
          else if (a.start! <= horizon) soon.push(item);
        } else {
          if (point === day) due.push(item);
          else if (point < day) overdue.push(item);
          else if (point <= horizon) soon.push(item);
        }
      }
      if (t.money && isPayday && t.money.remind !== false) {
        const s = moneyStatus(t.money, day, payday);
        if (s.left > 0 && t.money.due >= day) {
          savings.push({ goal: g.title, track: t.title, trackId: t.id, amount: Math.max(t.money.monthly, 0) || s.needed, left: s.left, due: t.money.due });
        }
      }
    }
  }
  const byDate = (p: AgendaItem, q: AgendaItem) => sortKey(p.activity).localeCompare(sortKey(q.activity));
  [due, active, overdue, soon].forEach((l) => l.sort(byDate));
  return { day, due, active, overdue, soon, savings, empty: !due.length && !active.length && !overdue.length && !savings.length };
}

export function agendaText(a: Agenda, siteUrl: string) {
  const line = (i: AgendaItem) => {
    const x = i.activity;
    const when = isSpan(x) ? `${fmt(x.start)} – ${fmt(x.end)}` : fmt(pointOf(x));
    return `- ${i.track}: ${x.title} (${STATUS_LABEL[x.status]}; ${when})${x.note ? ` — ${x.note}` : ""}`;
  };
  const out: string[] = [`Your goals for ${fmt(a.day, true)}`, ""];
  if (a.empty) out.push("Nothing is scheduled for today.", "");
  if (a.due.length) out.push("Due today:", ...a.due.map(line), "");
  if (a.savings.length) out.push("Payday savings:", ...a.savings.map((s) => `- Move ${naira(s.amount)} into "${s.track}" (${naira(s.left)} still to save by ${fmt(s.due)})`), "");
  if (a.active.length) out.push("Keep working on:", ...a.active.map(line), "");
  if (a.overdue.length) out.push("Overdue — finish or update the date:", ...a.overdue.map(line), "");
  if (a.soon.length) out.push("Coming up in the next 7 days:", ...a.soon.map(line), "");
  out.push(`Update your progress: ${siteUrl.replace(/\/$/, "")}/goals`);
  return out.join("\n");
}

/* ---- per-track summary for the timeline ---------------------- */

export type Health = { label: string; tone: "ok" | "warn" | "done" | "idle" };

export function trackStats(t: Track, today: string, payday = 25) {
  const counted = t.activities.filter((a) => a.status !== "skipped");
  const total = counted.length;
  const done = counted.filter((a) => a.status === "done").length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const late = counted.some((a) => a.status === "missed" || (!isClosed(a.status) && (pointOf(a) ?? "9999") < today));
  const begun = counted.some((a) => a.status === "doing" || a.status === "done");
  const money = t.money ? moneyStatus(t.money, today, payday) : undefined;
  let health: Health =
    total > 0 && done === total ? { label: "Done", tone: "done" }
      : late ? { label: "Needs attention", tone: "warn" }
        : begun ? { label: "On track", tone: "ok" }
          : { label: "Not started", tone: "idle" };
  if (money) {
    health = money.left === 0 ? { label: "Funded", tone: "done" }
      : money.onTrack ? (t.money!.saved > 0 ? { label: "On track", tone: "ok" } : { label: "Not started", tone: "idle" })
        : { label: "Behind", tone: "warn" };
  }
  const next = [...t.activities].filter((a) => !isClosed(a.status)).sort((x, y) => sortKey(x).localeCompare(sortKey(y)))[0];
  return { pct: money ? money.pct : pct, health, next, total, money };
}
