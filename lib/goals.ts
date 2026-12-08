import { put, list, del } from "@vercel/blob";
import { promises as fs } from "fs";
import path from "path";
import { GOALS_SEED } from "./goals-seed";
import { GOAL_UPDATES, type GoalUpdate } from "./goal-updates";

/* ---- the shape of the goals document ------------------------
   A goal holds tracks (one per company or scholarship route).
   A track holds the requirements you tick off and the dated
   activities that draw the timeline. */

/** planned = not started, doing = in progress, done = completed, missed = not done,
 *  waiting = waiting on someone else or an announcement, skipped = not needed. */
export type Status = "planned" | "doing" | "done" | "missed" | "waiting" | "skipped";

export type Activity = {
  id: string;
  title: string;
  /** YYYY-MM-DD. A start with no end, or the same start and end, is drawn as a milestone. */
  start?: string;
  end?: string;
  status: Status;
  note?: string;
};

export type Requirement = { id: string; text: string; met: boolean };

export type Cost = { item: string; amount: string; note?: string };

/** A savings target. Amounts are in naira. */
export type Money = { target: number; saved: number; monthly: number; due: string; /** Payday reminder on (default) or off. */ remind?: boolean };

export type Smart = { specific: string; measurable: string; achievable: string; relevant: string; timeBound: string };

export type Track = {
  id: string;
  title: string;
  subtitle?: string;
  /** When applications usually open, in words. */
  window?: string;
  link?: string;
  notes?: string;
  requirements: Requirement[];
  activities: Activity[];
  costs?: Cost[];
  money?: Money;
};

export type Goal = { id: string; title: string; summary?: string; smart?: Smart; tracks: Track[] };

export type LogEntry = { id: string; date: string; summary: string; source?: string };

export type GoalsDoc = {
  version: number;
  updatedAt: string;
  goals: Goal[];
  /** Day of the month savings reminders go out. */
  payday?: number;
  /** Ids of entries from lib/goal-updates.ts already applied to this document. */
  applied?: string[];
  /** What those updates changed, newest first. */
  log?: LogEntry[];
};

/* ---- news and price updates ---------------------------------
   lib/goal-updates.ts lists dated changes (a new deadline, a new
   price, an exact document list) with their source. Each one is
   applied once, on top of whatever you've saved, then remembered
   in `applied`, so your own later edits always win. Statuses and
   ticks are never touched. */

export function applyUpdates(input: GoalsDoc, updates: GoalUpdate[] = GOAL_UPDATES): GoalsDoc {
  const doc: GoalsDoc = structuredClone(input);
  const done = new Set(doc.applied ?? []);
  const log = doc.log ?? [];
  const goalOf = (id: string) => doc.goals.find((g) => g.id === id);
  const trackOf = (id: string) => doc.goals.flatMap((g) => g.tracks).find((t) => t.id === id);

  for (const u of [...updates].sort((a, b) => a.date.localeCompare(b.date))) {
    if (done.has(u.id)) continue;
    for (const o of u.ops) {
      if (o.op === "add-goal") {
        if (!goalOf(o.goal.id)) doc.goals.push(structuredClone(o.goal));
      } else if (o.op === "goal") {
        const g = goalOf(o.goal);
        if (g) Object.assign(g, o.set);
      } else if (o.op === "add-track") {
        const g = goalOf(o.goal);
        if (g && !trackOf(o.track.id)) g.tracks.push(structuredClone(o.track));
      } else {
        const t = trackOf(o.track);
        if (!t) continue; // you deleted it; leave it gone
        if (o.op === "track") Object.assign(t, o.set);
        else if (o.op === "activity") {
          const a = t.activities.find((x) => x.id === o.activity);
          if (a) Object.assign(a, o.set);
        } else if (o.op === "add-activity") {
          if (!t.activities.some((x) => x.id === o.activity.id)) t.activities.push(structuredClone(o.activity));
        } else if (o.op === "requirement") {
          const r = t.requirements.find((x) => x.id === o.requirement);
          if (r) r.text = o.text;
        } else if (o.op === "add-requirement") {
          if (!t.requirements.some((x) => x.id === o.requirement.id)) t.requirements.push(structuredClone(o.requirement));
        } else if (o.op === "cost") {
          t.costs ??= [];
          const c = t.costs.find((x) => x.item.toLowerCase() === o.item.toLowerCase());
          if (c) Object.assign(c, o.set);
          else t.costs.push({ item: o.item, amount: o.set.amount ?? "", ...(o.set.note ? { note: o.set.note } : {}) });
        } else if (o.op === "money") {
          if (t.money) Object.assign(t.money, o.set);
          else if (o.set.target !== undefined) t.money = { target: 0, saved: 0, monthly: 0, due: "", ...o.set };
        }
      }
    }
    done.add(u.id);
    log.unshift({ id: u.id, date: u.date, summary: u.summary, ...(u.source ? { source: u.source } : {}) });
  }
  doc.applied = [...done];
  doc.log = log.slice(0, 200);
  return doc;
}

/* ---- storage ------------------------------------------------
   Same pattern as the site content: Vercel Blob in production, a
   file on disk for a local checkout with no token. Unlike the site
   content this document is private, so every save gets a random
   suffix (the URL can't be guessed) and the newest one wins. The
   last KEEP saves are kept, which doubles as a simple history. */

const PREFIX = "goals/tracker";
const KEEP = 15;
const hasBlob = () => Boolean(process.env.BLOB_READ_WRITE_TOKEN);
const localFile = () => path.join(process.cwd(), ".data", "goals.json");

async function newestBlobs() {
  const { blobs } = await list({ prefix: PREFIX, limit: 100 });
  return blobs.sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime());
}

async function readStored(): Promise<GoalsDoc> {
  try {
    if (hasBlob()) {
      const [hit] = await newestBlobs();
      if (!hit) return GOALS_SEED;
      const res = await fetch(hit.url, { cache: "no-store" });
      return res.ok ? ((await res.json()) as GoalsDoc) : GOALS_SEED;
    }
    return JSON.parse(await fs.readFile(localFile(), "utf8")) as GoalsDoc;
  } catch {
    return GOALS_SEED;
  }
}

/** The saved document with any new updates applied. */
export async function getGoals(): Promise<GoalsDoc> {
  return applyUpdates(await readStored());
}

export async function saveGoals(next: GoalsDoc): Promise<GoalsDoc> {
  const doc: GoalsDoc = { ...next, version: (next.version ?? 0) + 1, updatedAt: new Date().toISOString() };
  const body = JSON.stringify(doc, null, 2);
  if (hasBlob()) {
    await put(`${PREFIX}.json`, body, {
      access: "public",
      contentType: "application/json",
      addRandomSuffix: true,
      cacheControlMaxAge: 0,
    });
    // Trim old saves; a failed trim must not fail the save.
    try {
      const all = await newestBlobs();
      for (const old of all.slice(KEEP)) await del(old.url);
    } catch (err) {
      console.error("goals trim failed:", err);
    }
  } else {
    await fs.mkdir(path.dirname(localFile()), { recursive: true });
    await fs.writeFile(localFile(), body, "utf8");
  }
  return doc;
}

/** Light shape check before a save is accepted. */
export function isGoalsDoc(x: unknown): x is GoalsDoc {
  const d = x as GoalsDoc;
  return Boolean(
    d && Array.isArray(d.goals) &&
    d.goals.every((g) => g && typeof g.title === "string" && Array.isArray(g.tracks) &&
      g.tracks.every((t) => t && typeof t.title === "string" && Array.isArray(t.activities) && Array.isArray(t.requirements))),
  );
}
