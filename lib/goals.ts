import { put, list, del } from "@vercel/blob";
import { promises as fs } from "fs";
import path from "path";
import { GOALS_SEED } from "./goals-seed";

/* ---- the shape of the goals document ------------------------
   A goal holds tracks (one per company or scholarship route).
   A track holds the requirements you tick off and the dated
   activities that draw the timeline. */

export type Status = "planned" | "doing" | "done" | "missed";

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
};

export type Goal = { id: string; title: string; summary?: string; tracks: Track[] };

export type GoalsDoc = { version: number; updatedAt: string; goals: Goal[] };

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

export async function getGoals(): Promise<GoalsDoc> {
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
