/* Checks lib/goal-updates.ts before it ships.
   Run: npx -y tsx scripts/check-goal-updates.ts

   Fails if an entry id repeats, a date or link is malformed, or an op
   points at a goal, track, activity or requirement that doesn't exist
   in the seed or in an earlier entry. A typo there would otherwise be
   skipped silently and the update would never show. */

import { GOALS_SEED } from "../lib/goals-seed";
import { GOAL_UPDATES } from "../lib/goal-updates";
import { applyUpdates } from "../lib/goals";

const errors: string[] = [];
const goals = new Set(GOALS_SEED.goals.map((g) => g.id));
const tracks = new Map<string, { acts: Set<string>; reqs: Set<string> }>();
for (const g of GOALS_SEED.goals) for (const t of g.tracks) {
  tracks.set(t.id, { acts: new Set(t.activities.map((a) => a.id)), reqs: new Set(t.requirements.map((r) => r.id)) });
}
const addTrack = (id: string, acts: string[], reqs: string[]) => tracks.set(id, { acts: new Set(acts), reqs: new Set(reqs) });

const seen = new Set<string>();
const dateRe = /^\d{4}-\d{2}-\d{2}$/;
const ordered = [...GOAL_UPDATES].sort((a, b) => a.date.localeCompare(b.date));

for (const u of ordered) {
  const at = `[${u.id}]`;
  if (seen.has(u.id)) errors.push(`${at} id is used twice`);
  seen.add(u.id);
  if (!dateRe.test(u.date)) errors.push(`${at} date must be YYYY-MM-DD`);
  if (u.source && !/^https:\/\//.test(u.source)) errors.push(`${at} source must be an https link`);
  if (!u.summary.trim()) errors.push(`${at} summary is empty`);
  for (const o of u.ops) {
    if (o.op === "add-goal") {
      goals.add(o.goal.id);
      for (const t of o.goal.tracks) addTrack(t.id, t.activities.map((a) => a.id), t.requirements.map((r) => r.id));
      continue;
    }
    if (o.op === "goal") { if (!goals.has(o.goal)) errors.push(`${at} unknown goal ${o.goal}`); continue; }
    if (o.op === "add-track") {
      if (!goals.has(o.goal)) errors.push(`${at} unknown goal ${o.goal}`);
      addTrack(o.track.id, o.track.activities.map((a) => a.id), o.track.requirements.map((r) => r.id));
      continue;
    }
    const t = tracks.get(o.track);
    if (!t) { errors.push(`${at} unknown track ${o.track}`); continue; }
    if (o.op === "activity" && !t.acts.has(o.activity)) errors.push(`${at} unknown activity ${o.activity} on ${o.track}`);
    if (o.op === "activity") for (const k of ["start", "end"] as const) { const v = o.set[k]; if (v && !dateRe.test(v)) errors.push(`${at} ${k} must be YYYY-MM-DD`); }
    if (o.op === "add-activity") { if (t.acts.has(o.activity.id)) errors.push(`${at} activity id ${o.activity.id} already exists`); t.acts.add(o.activity.id); }
    if (o.op === "requirement" && !t.reqs.has(o.requirement)) errors.push(`${at} unknown requirement ${o.requirement} on ${o.track}`);
    if (o.op === "add-requirement") { if (t.reqs.has(o.requirement.id)) errors.push(`${at} requirement id ${o.requirement.id} already exists`); t.reqs.add(o.requirement.id); }
    if (o.op === "money" && o.set.due && !dateRe.test(o.set.due)) errors.push(`${at} money.due must be YYYY-MM-DD`);
  }
}

// And the whole set must apply cleanly to the seed.
try { applyUpdates(GOALS_SEED); } catch (err) { errors.push(`applying the updates threw: ${String(err)}`); }

if (errors.length) {
  console.error(`goal-updates: ${errors.length} problem(s)\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log(`goal-updates: ${GOAL_UPDATES.length} entries OK`);
