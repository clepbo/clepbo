"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Activity, Goal, GoalsDoc, Status, Track } from "@/lib/goals";
import ThemeToggle from "../ThemeToggle";
import "../admin/admin.css";
import "./goals.css";

/* ---- dates -------------------------------------------------- */

const pad = (n: number) => String(n).padStart(2, "0");
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
const ymd = (s: string) => s.split("-").map(Number) as [number, number, number];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function fmt(s?: string) {
  if (!s) return "";
  const [y, m, d] = ymd(s);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`;

/** Activities with a start and a different end are spans; anything else with a date is a milestone. */
const isSpan = (a: Activity) => Boolean(a.start && a.end && a.start !== a.end);
const pointOf = (a: Activity) => a.end ?? a.start;
const sortKey = (a: Activity) => a.start ?? a.end ?? "9999";

/* ---- derived state ----------------------------------------- */

type Health = { label: string; tone: "ok" | "warn" | "done" | "idle" };

function stats(t: Track, today: string) {
  const total = t.activities.length;
  const done = t.activities.filter((a) => a.status === "done").length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const late = t.activities.some(
    (a) => a.status === "missed" || (a.status !== "done" && (pointOf(a) ?? "9999") < today),
  );
  const begun = t.activities.some((a) => a.status === "doing" || a.status === "done");
  const health: Health =
    total > 0 && done === total ? { label: "Done", tone: "done" }
      : late ? { label: "Needs attention", tone: "warn" }
        : begun ? { label: "On track", tone: "ok" }
          : { label: "Not started", tone: "idle" };
  const next = [...t.activities].filter((a) => a.status !== "done").sort((x, y) => sortKey(x).localeCompare(sortKey(y)))[0];
  return { pct, health, next, total };
}

const STATUS: [Status, string][] = [["planned", "Planned"], ["doing", "In progress"], ["done", "Done"], ["missed", "Missed"]];

/* ---- component --------------------------------------------- */

export default function Tracker({ initial }: { initial: GoalsDoc }) {
  const [doc, setDoc] = useState<GoalsDoc>(initial);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; bad?: boolean } | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [goalFilter, setGoalFilter] = useState("all");
  const [hideDone, setHideDone] = useState(false);
  const today = todayStr();

  const say = useCallback((msg: string, bad = false) => {
    setToast({ msg, bad });
    setTimeout(() => setToast(null), bad ? 6000 : 2600);
  }, []);

  const edit = useCallback((fn: (d: GoalsDoc) => void) => {
    setDoc((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
    setDirty(true);
  }, []);

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/goals", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(doc) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Save failed.");
      setDoc(body);
      setDirty(false);
      say("Saved");
    } catch (err) {
      say(err instanceof Error ? err.message : "Save failed.", true);
    } finally {
      setSaving(false);
    }
  }

  /* Timeline range: from last month to the month after the latest date, at least 13 months. */
  const range = useMemo(() => {
    const dates = doc.goals.flatMap((g) => g.tracks.flatMap((t) => t.activities.flatMap((a) => [a.start, a.end]))).filter(Boolean) as string[];
    const [ty, tm] = ymd(today);
    let lo = ty * 12 + tm - 2;
    let hi = lo + 12;
    for (const d of dates) {
      const [y, m] = ymd(d);
      lo = Math.min(lo, y * 12 + m - 1);
      hi = Math.max(hi, y * 12 + m);
    }
    return { lo, months: hi - lo + 1 };
  }, [doc, today]);

  const COL = 68;
  const width = range.months * COL;
  const x = useCallback((s: string) => {
    const [y, m, d] = ymd(s);
    const days = new Date(y, m, 0).getDate();
    return (y * 12 + m - 1 - range.lo + (d - 1) / days) * COL;
  }, [range.lo]);
  const todayX = x(today);

  const shown = doc.goals.filter((g) => goalFilter === "all" || g.id === goalFilter);
  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allTrackIds = shown.flatMap((g) => g.tracks.map((t) => t.id));

  /* helpers for edits addressed by id */
  const onTrack = (gid: string, tid: string, fn: (t: Track) => void) =>
    edit((d) => { const t = d.goals.find((g) => g.id === gid)?.tracks.find((t) => t.id === tid); if (t) fn(t); });
  const onGoal = (gid: string, fn: (g: Goal) => void) =>
    edit((d) => { const g = d.goals.find((g) => g.id === gid); if (g) fn(g); });

  return (
    <div className="adm gt">
      <header className="adm__bar">
        <a className="adm__brand" href="/admin" title="Back to the studio">
          <span className="adm__mark" aria-hidden="true">IO</span>
          <span className="adm__brandtxt"><b>Goals</b><small>Private tracker</small></span>
        </a>
        <span className={`adm__state${dirty ? " is-dirty" : ""}`}><i aria-hidden="true" />{dirty ? "Unsaved changes" : "All saved"}</span>
        <span className="adm__spacer" />
        <span className="adm__theme"><ThemeToggle /></span>
        <a className="adm__btn adm__btn--ghost adm__hide-sm" href="/admin">Studio</a>
        <button className="adm__btn adm__btn--go" onClick={save} disabled={saving || !dirty}>{saving ? "Saving…" : "Save"}</button>
      </header>

      <main className="gt__main">
        <div className="gt__head">
          <h1>Goals and timeline</h1>
          <p>Each row is one company or scholarship route. Open a row to see its requirements, activities and costs, and to edit them.</p>
        </div>

        <div className="gt__tools">
          <label className="gt__field"><span>Goal</span>
            <select value={goalFilter} onChange={(e) => setGoalFilter(e.target.value)}>
              <option value="all">All goals</option>
              {doc.goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          </label>
          <label className="gt__check"><input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} /> Hide finished tracks</label>
          <span className="adm__spacer" />
          <button className="adm__btn" onClick={() => setOpen(new Set(allTrackIds))}>Expand all</button>
          <button className="adm__btn" onClick={() => setOpen(new Set())}>Collapse all</button>
          <button className="adm__btn" onClick={() => edit((d) => { d.goals.push({ id: uid("g"), title: "New goal", tracks: [] }); })}>Add goal</button>
        </div>

        <div className="gt__legend" aria-label="Legend">
          <span><i className="lg lg--span" />Activity span, filled when done</span>
          <span><i className="lg lg--doing" />In progress</span>
          <span><i className="lg lg--dia lg--done" />Done</span>
          <span><i className="lg lg--dia" />Planned</span>
          <span><i className="lg lg--dia lg--miss" />Missed</span>
          <span><i className="lg lg--today" />Today</span>
        </div>

        <div className="gt__scroll">
          <div className="gt__board" style={{ ["--tl" as string]: `${width}px`, ["--col" as string]: `${COL}px` }}>
            <div className="gt__row gt__row--hd">
              <div className="gt__left gt__hdleft"><span>Goal · track</span><span>Done · health</span></div>
              <div className="gt__tl">
                {Array.from({ length: range.months }, (_, i) => {
                  const mi = range.lo + i;
                  const m = mi % 12;
                  return <span key={i} className="gt__mon" style={{ left: i * COL }}>{(m === 0 || i === 0) && <b>{Math.floor(mi / 12)}</b>}{MONTHS[m]}</span>;
                })}
                <span className="gt__todaytag" style={{ left: todayX }}>Today</span>
              </div>
            </div>

            {shown.map((g) => {
              const tracks = g.tracks.filter((t) => !hideDone || stats(t, today).health.tone !== "done");
              const all = g.tracks.flatMap((t) => t.activities);
              const gp = all.length ? Math.round((all.filter((a) => a.status === "done").length / all.length) * 100) : 0;
              return (
                <section key={g.id} className="gt__goal">
                  <div className="gt__row gt__row--goal">
                    <div className="gt__left">
                      <input className="gt__goaltitle" value={g.title} aria-label="Goal title"
                        onChange={(e) => onGoal(g.id, (x) => { x.title = e.target.value; })} />
                      <span className="gt__muted">{g.tracks.length} tracks · {gp}% done</span>
                    </div>
                    <div className="gt__tl gt__tl--goal">
                      {g.summary && <span className="gt__summary" style={{ left: Math.max(8, todayX + 12) }}>{g.summary}</span>}
                    </div>
                  </div>

                  {tracks.map((t) => {
                    const s = stats(t, today);
                    const isOpen = open.has(t.id);
                    const dated = t.activities.flatMap((a) => [a.start, a.end]).filter(Boolean) as string[];
                    const lo = dated.length ? dated.reduce((p, c) => (c < p ? c : p)) : undefined;
                    const hi = dated.length ? dated.reduce((p, c) => (c > p ? c : p)) : undefined;
                    return (
                      <div key={t.id} className={`gt__track${isOpen ? " is-open" : ""}`}>
                        <div className="gt__row">
                          <div className="gt__left">
                            <button className="gt__chev" aria-expanded={isOpen} aria-label={isOpen ? "Collapse" : "Expand"} onClick={() => toggle(t.id)}>›</button>
                            <div className="gt__ttl">
                              <b>{t.title}</b>
                              {t.subtitle && <small>{t.subtitle}</small>}
                              <small className="gt__next">{s.next ? <>Next: {s.next.title}{pointOf(s.next) ? ` · ${fmt(s.next.start ?? s.next.end)}` : ""}</> : s.total ? "All activities done" : "No activities yet"}</small>
                            </div>
                            <div className="gt__stat">
                              <b>{s.pct}%</b>
                              <span className={`gt__pill gt__pill--${s.health.tone}`}>{s.health.label}</span>
                            </div>
                          </div>
                          <div className="gt__tl">
                            {lo && hi && lo !== hi && (
                              <span className="gt__sum" style={{ left: x(lo), width: Math.max(8, x(hi) - x(lo) + COL / 30) }}>
                                <span style={{ width: `${s.pct}%` }} />
                              </span>
                            )}
                            {t.activities.filter((a) => !isSpan(a) && pointOf(a)).map((a) => (
                              <i key={a.id} className={`gt__dia gt__dia--${a.status}`} style={{ left: x(pointOf(a)!) }} title={`${a.title} · ${fmt(pointOf(a))}`} />
                            ))}
                            {!dated.length && <span className="gt__nodate">No dates set</span>}
                            <i className="gt__today" style={{ left: todayX }} />
                          </div>
                        </div>

                        {isOpen && (
                          <>
                            {[...t.activities].sort((p, q) => sortKey(p).localeCompare(sortKey(q))).map((a) => (
                              <div key={a.id} className="gt__row gt__row--act">
                                <div className="gt__left gt__actleft">
                                  <input className="gt__acttitle" value={a.title} aria-label="Activity"
                                    onChange={(e) => onTrack(g.id, t.id, (tt) => { const z = tt.activities.find((q) => q.id === a.id); if (z) z.title = e.target.value; })} />
                                  <div className="gt__actmeta">
                                    <input type="date" value={a.start ?? ""} aria-label="Start"
                                      onChange={(e) => onTrack(g.id, t.id, (tt) => { const z = tt.activities.find((q) => q.id === a.id); if (z) z.start = e.target.value || undefined; })} />
                                    <span aria-hidden="true">→</span>
                                    <input type="date" value={a.end ?? ""} aria-label="End"
                                      onChange={(e) => onTrack(g.id, t.id, (tt) => { const z = tt.activities.find((q) => q.id === a.id); if (z) z.end = e.target.value || undefined; })} />
                                    <select value={a.status} aria-label="Status"
                                      onChange={(e) => onTrack(g.id, t.id, (tt) => { const z = tt.activities.find((q) => q.id === a.id); if (z) z.status = e.target.value as Status; })}>
                                      {STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                                    </select>
                                    <button className="gt__x" aria-label={`Delete ${a.title}`} title="Delete activity"
                                      onClick={() => onTrack(g.id, t.id, (tt) => { tt.activities = tt.activities.filter((q) => q.id !== a.id); })}>×</button>
                                  </div>
                                  {a.note && <small className="gt__muted">{a.note}</small>}
                                </div>
                                <div className="gt__tl">
                                  {isSpan(a) ? (
                                    <span className={`gt__bar gt__bar--${a.status}`} style={{ left: x(a.start!), width: Math.max(8, x(a.end!) - x(a.start!) + COL / 30) }} title={`${fmt(a.start)} – ${fmt(a.end)}`}>
                                      <em>{a.title}</em>
                                    </span>
                                  ) : pointOf(a) ? (
                                    <>
                                      <i className={`gt__dia gt__dia--${a.status}`} style={{ left: x(pointOf(a)!) }} />
                                      <span className="gt__dialabel" style={{ left: x(pointOf(a)!) + 12 }}>{a.title} · {fmt(pointOf(a))}</span>
                                    </>
                                  ) : <span className="gt__nodate">No date set</span>}
                                  <i className="gt__today" style={{ left: todayX }} />
                                </div>
                              </div>
                            ))}
                            <Details goal={g} track={t} onTrack={onTrack} onGoal={onGoal} />
                          </>
                        )}
                      </div>
                    );
                  })}

                  <div className="gt__row gt__row--add">
                    <div className="gt__left">
                      <button className="adm__btn adm__btn--ghost" onClick={() => {
                        const tid = uid("t");
                        onGoal(g.id, (x) => { x.tracks.push({ id: tid, title: "New track", requirements: [], activities: [] }); });
                        setOpen((s) => new Set(s).add(tid));
                      }}>+ Add a track to this goal</button>
                    </div>
                    <div className="gt__tl" />
                  </div>
                </section>
              );
            })}
          </div>
        </div>
        <p className="gt__foot">Dates for 2027–28 are projected from the 2026 cycles. Confirm each one when the window opens, then update it here.</p>
      </main>

      {toast && <div className={`adm__toast${toast.bad ? " adm__toast--bad" : ""}`} role="status">{toast.msg}</div>}
    </div>
  );
}

/* ---- the panel under an open track ------------------------- */

function Details({ goal, track: t, onTrack, onGoal }: {
  goal: Goal;
  track: Track;
  onTrack: (gid: string, tid: string, fn: (t: Track) => void) => void;
  onGoal: (gid: string, fn: (g: Goal) => void) => void;
}) {
  const set = (fn: (t: Track) => void) => onTrack(goal.id, t.id, fn);
  const met = t.requirements.filter((r) => r.met).length;
  return (
    <div className="gt__details">
      <div className="gt__col">
        <h3>Requirements <span className="gt__muted">{met} of {t.requirements.length} met</span></h3>
        <ul className="gt__reqs">
          {t.requirements.map((r) => (
            <li key={r.id}>
              <input type="checkbox" checked={r.met} aria-label="Met"
                onChange={(e) => set((x) => { const z = x.requirements.find((q) => q.id === r.id); if (z) z.met = e.target.checked; })} />
              <textarea rows={1} value={r.text} aria-label="Requirement"
                onChange={(e) => set((x) => { const z = x.requirements.find((q) => q.id === r.id); if (z) z.text = e.target.value; })} />
              <button className="gt__x" aria-label="Remove requirement" onClick={() => set((x) => { x.requirements = x.requirements.filter((q) => q.id !== r.id); })}>×</button>
            </li>
          ))}
        </ul>
        <button className="adm__btn" onClick={() => set((x) => { x.requirements.push({ id: uid("r"), text: "", met: false }); })}>Add requirement</button>
      </div>

      <div className="gt__col">
        <h3>About this track</h3>
        <label className="gt__lbl">Name<input value={t.title} onChange={(e) => set((x) => { x.title = e.target.value; })} /></label>
        <label className="gt__lbl">Line under the name<input value={t.subtitle ?? ""} onChange={(e) => set((x) => { x.subtitle = e.target.value; })} /></label>
        <label className="gt__lbl">When it opens<textarea rows={2} value={t.window ?? ""} onChange={(e) => set((x) => { x.window = e.target.value; })} /></label>
        <label className="gt__lbl">Link<input type="url" value={t.link ?? ""} placeholder="https://" onChange={(e) => set((x) => { x.link = e.target.value; })} /></label>
        {t.link && /^https?:\/\//.test(t.link) && <a className="gt__link" href={t.link} target="_blank" rel="noopener noreferrer">Open the official page ↗</a>}
        <label className="gt__lbl">Notes<textarea rows={3} value={t.notes ?? ""} onChange={(e) => set((x) => { x.notes = e.target.value; })} /></label>
      </div>

      <div className="gt__col">
        <h3>Costs and cover</h3>
        {(t.costs ?? []).length === 0 && <p className="gt__muted">No costs listed.</p>}
        <ul className="gt__costs">
          {(t.costs ?? []).map((c, i) => (
            <li key={i}>
              <input value={c.item} aria-label="Item" onChange={(e) => set((x) => { x.costs![i].item = e.target.value; })} />
              <input value={c.amount} aria-label="Amount" onChange={(e) => set((x) => { x.costs![i].amount = e.target.value; })} />
              <input value={c.note ?? ""} aria-label="Note" placeholder="Note" onChange={(e) => set((x) => { x.costs![i].note = e.target.value; })} />
              <button className="gt__x" aria-label="Remove cost" onClick={() => set((x) => { x.costs = x.costs!.filter((_, j) => j !== i); })}>×</button>
            </li>
          ))}
        </ul>
        <div className="gt__btns">
          <button className="adm__btn" onClick={() => set((x) => { (x.costs ??= []).push({ item: "", amount: "" }); })}>Add cost</button>
          <button className="adm__btn" onClick={() => set((x) => { x.activities.push({ id: uid("a"), title: "New activity", status: "planned" }); })}>Add activity</button>
          <button className="adm__btn adm__btn--warn" onClick={() => {
            if (window.confirm(`Delete the whole "${t.title}" track?`)) onGoal(goal.id, (g) => { g.tracks = g.tracks.filter((x) => x.id !== t.id); });
          }}>Delete track</button>
        </div>
      </div>
    </div>
  );
}
