"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Activity, Goal, GoalsDoc, Money, Smart, Status, Track } from "@/lib/goals";
import {
  DAYS, MONTHS, STATUSES, STATUS_LABEL, addDays, agenda, dayDiff, fmt, isClosed, isSpan, lagosToday,
  moneyStatus, naira, pointOf, sortKey, toUTC, trackStats, ymd, type AgendaItem,
} from "@/lib/goals-shared";
import ThemeToggle from "../ThemeToggle";
import "../admin/admin.css";
import "./goals.css";

const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`;
const pad = (n: number) => String(n).padStart(2, "0");

/* ---- zoom levels: pixels per day ---------------------------- */

type Zoom = "day" | "week" | "month" | "year";
const ZOOMS: [Zoom, string][] = [["day", "Day"], ["week", "Week"], ["month", "Month"], ["year", "Year"]];
const PPD: Record<Zoom, number> = { day: 44, week: 16, month: 2.3, year: 0.72 };

type Tick = { x: number; label: string; top?: string; shade?: boolean };

/** Header labels and grid lines for a zoom level. */
function ticks(zoom: Zoom, start: string, days: number, ppd: number): Tick[] {
  const out: Tick[] = [];
  for (let i = 0; i <= days; i++) {
    const s = addDays(start, i);
    const [y, m, d] = ymd(s);
    const wd = toUTC(s).getUTCDay();
    const x = i * ppd;
    if (zoom === "day") {
      out.push({ x, label: `${DAYS[wd][0]} ${d}`, top: d === 1 || i === 0 ? `${MONTHS[m - 1]} ${y}` : undefined, shade: wd === 0 || wd === 6 });
    } else if (zoom === "week") {
      if (wd === 1) out.push({ x, label: `${d} ${MONTHS[m - 1]}`, top: d <= 7 ? `${MONTHS[m - 1]} ${y}` : undefined });
    } else if (zoom === "month") {
      if (d === 1) out.push({ x, label: MONTHS[m - 1], top: m === 1 || out.length === 0 ? String(y) : undefined });
    } else if (d === 1 && (m - 1) % 3 === 0) {
      out.push({ x, label: `Q${(m - 1) / 3 + 1}`, top: m === 1 || out.length === 0 ? String(y) : undefined });
    }
  }
  return out;
}

/* ---- component --------------------------------------------- */

export default function Tracker({ initial }: { initial: GoalsDoc }) {
  const [doc, setDoc] = useState<GoalsDoc>(initial);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mailing, setMailing] = useState(false);
  const [toast, setToast] = useState<{ msg: string; bad?: boolean } | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [smartOpen, setSmartOpen] = useState<Set<string>>(new Set());
  const [goalFilter, setGoalFilter] = useState("all");
  const [hideDone, setHideDone] = useState(false);
  const [zoom, setZoom] = useState<Zoom>("month");
  const [layout, setLayout] = useState<"list" | "timeline">("timeline");
  const today = lagosToday();
  const [day, setDay] = useState(today);
  const scroller = useRef<HTMLDivElement>(null);
  const payday = doc.payday ?? 25;

  // Remember the view between visits; storage can be missing, so never let it throw.
  useEffect(() => {
    try { const z = localStorage.getItem("goals-zoom") as Zoom | null; if (z && z in PPD) setZoom(z); } catch { /* ignore */ }
  }, []);
  useEffect(() => { try { localStorage.setItem("goals-zoom", zoom); } catch { /* ignore */ } }, [zoom]);
  // Phones start on the card list; a choice you make is remembered.
  useEffect(() => {
    try { const l = localStorage.getItem("goals-layout"); if (l === "list" || l === "timeline") { setLayout(l); return; } } catch { /* ignore */ }
    if (window.matchMedia("(max-width: 760px)").matches) setLayout("list");
  }, []);
  const pickLayout = (l: "list" | "timeline") => { setLayout(l); try { localStorage.setItem("goals-layout", l); } catch { /* ignore */ } };

  const say = useCallback((msg: string, bad = false) => {
    setToast({ msg, bad });
    setTimeout(() => setToast(null), bad ? 6000 : 2600);
  }, []);

  const edit = useCallback((fn: (d: GoalsDoc) => void) => {
    setDoc((prev) => { const next = structuredClone(prev); fn(next); return next; });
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

  /* Timeline range: a month before today (or the earliest date) to a year after today (or the latest). */
  const range = useMemo(() => {
    const dates = doc.goals.flatMap((g) => g.tracks.flatMap((t) => [...t.activities.flatMap((a) => [a.start, a.end]), t.money?.due])).filter(Boolean) as string[];
    let lo = addDays(today, -31), hi = addDays(today, 366);
    for (const d of dates) { if (d < lo) lo = d; if (d > hi) hi = d; }
    const [ly, lm] = ymd(lo), [hy, hm] = ymd(hi);
    const start = `${ly}-${pad(lm)}-01`;
    const end = `${hy}-${pad(hm)}-${pad(new Date(Date.UTC(hy, hm, 0)).getUTCDate())}`;
    return { start, days: dayDiff(start, end) + 1 };
  }, [doc, today]);

  const ppd = PPD[zoom];
  const width = Math.ceil(range.days * ppd);
  const x = useCallback((s: string) => dayDiff(range.start, s) * ppd, [range.start, ppd]);
  const spanW = (a: string, b: string) => Math.max(8, x(b) - x(a) + ppd);
  const todayX = x(today);
  const marks = useMemo(() => ticks(zoom, range.start, range.days, ppd), [zoom, range, ppd]);

  // Bring today into view when the page opens and whenever the zoom changes.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = Math.max(0, todayX - Math.max(80, (el.clientWidth - 420) * 0.2));
  }, [zoom, todayX, layout]);

  const shown = doc.goals.filter((g) => goalFilter === "all" || g.id === goalFilter);
  const toggle = (set: typeof setOpen, id: string) => set((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allTrackIds = shown.flatMap((g) => g.tracks.map((t) => t.id));

  const onTrack = (tid: string, fn: (t: Track) => void) =>
    edit((d) => { const t = d.goals.flatMap((g) => g.tracks).find((t) => t.id === tid); if (t) fn(t); });
  const onGoal = (gid: string, fn: (g: Goal) => void) =>
    edit((d) => { const g = d.goals.find((g) => g.id === gid); if (g) fn(g); });
  const onAct = (tid: string, aid: string, fn: (a: Activity) => void) =>
    onTrack(tid, (t) => { const a = t.activities.find((q) => q.id === aid); if (a) fn(a); });

  const ag = useMemo(() => agenda(doc, day), [doc, day]);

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
          <p>Each row is one company, scholarship route or savings pot. Open a row to change a status, a date, a requirement or a cost, then press Save.</p>
        </div>

        {/* ---- the day's agenda ---- */}
        <section className="gt__today" aria-label="Agenda">
          <div className="gt__todayhead">
            <h2>{day === today ? "Today" : "Agenda for"} · {fmt(day, true)}</h2>
            <div className="gt__daynav">
              <button className="adm__btn" onClick={() => setDay(addDays(day, -1))} aria-label="Previous day">‹</button>
              <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} aria-label="Agenda date" />
              <button className="adm__btn" onClick={() => setDay(addDays(day, 1))} aria-label="Next day">›</button>
              {day !== today && <button className="adm__btn" onClick={() => setDay(today)}>Today</button>}
              <button className="adm__btn" disabled={mailing} onClick={async () => {
                setMailing(true);
                try {
                  const res = await fetch("/api/goals/digest?force=1", { method: "POST" });
                  const b = await res.json();
                  if (!res.ok || !b.sent) throw new Error(b.error ?? "Sending failed.");
                  say(`Sent to ${b.to}`);
                } catch (err) { say(err instanceof Error ? err.message : "Sending failed.", true); }
                finally { setMailing(false); }
              }}>{mailing ? "Sending…" : "Email me today's agenda"}</button>
            </div>
          </div>
          {ag.empty && !ag.soon.length ? <p className="gt__muted">Nothing scheduled for this day.</p> : (
            <div className="gt__lists">
              <AgendaList title="Due" items={ag.due} onAct={onAct} />
              {ag.savings.length > 0 && (
                <div className="gt__list">
                  <h3>Payday savings</h3>
                  <ul>{ag.savings.map((s) => <li key={s.trackId}><div><b>Move {naira(s.amount)}</b><small>into {s.track} · {naira(s.left)} still to save by {fmt(s.due)}</small></div></li>)}</ul>
                </div>
              )}
              <AgendaList title="Keep working on" items={ag.active} onAct={onAct} />
              <AgendaList title="Overdue" items={ag.overdue} onAct={onAct} warn />
              <AgendaList title="Next 7 days" items={ag.soon} onAct={onAct} />
            </div>
          )}
        </section>

        <div className="gt__tools">
          <div className="gt__seg" role="group" aria-label="Layout">
            <button className={layout === "list" ? "is-on" : ""} aria-pressed={layout === "list"} onClick={() => pickLayout("list")}>Cards</button>
            <button className={layout === "timeline" ? "is-on" : ""} aria-pressed={layout === "timeline"} onClick={() => pickLayout("timeline")}>Timeline</button>
          </div>
          {layout === "timeline" && <>
            <div className="gt__seg" role="group" aria-label="Timeline view">
              {ZOOMS.map(([z, l]) => <button key={z} className={zoom === z ? "is-on" : ""} aria-pressed={zoom === z} onClick={() => setZoom(z)}>{l}</button>)}
            </div>
            <button className="adm__btn" onClick={() => { const el = scroller.current; if (el) el.scrollLeft = Math.max(0, todayX - 120); }}>Jump to today</button>
          </>}
          <label className="gt__field"><span>Goal</span>
            <select value={goalFilter} onChange={(e) => setGoalFilter(e.target.value)}>
              <option value="all">All goals</option>
              {doc.goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          </label>
          <label className="gt__field"><span>Payday</span>
            <input type="number" min={1} max={31} value={payday} className="gt__num"
              onChange={(e) => { const v = Math.min(31, Math.max(1, Number(e.target.value) || 25)); edit((d) => { d.payday = v; }); }} />
          </label>
          <label className="gt__check"><input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} /> Hide finished</label>
          <span className="adm__spacer" />
          <button className="adm__btn" onClick={() => setOpen(new Set(allTrackIds))}>Expand all</button>
          <button className="adm__btn" onClick={() => setOpen(new Set())}>Collapse all</button>
          <button className="adm__btn" onClick={() => edit((d) => { d.goals.push({ id: uid("g"), title: "New goal", tracks: [] }); })}>Add goal</button>
        </div>

        {layout === "list" ? (
          <CardList goals={shown} today={today} payday={payday} hideDone={hideDone} open={open} smartOpen={smartOpen}
            toggleOpen={(id) => toggle(setOpen, id)} toggleSmart={(g) => {
              if (!g.smart) onGoal(g.id, (x) => { x.smart = { specific: "", measurable: "", achievable: "", relevant: "", timeBound: "" }; });
              toggle(setSmartOpen, g.id);
            }}
            addTrack={(gid) => { const tid = uid("t"); onGoal(gid, (x) => { x.tracks.push({ id: tid, title: "New track", requirements: [], activities: [] }); }); setOpen((s) => new Set(s).add(tid)); }}
            onTrack={onTrack} onGoal={onGoal} onAct={onAct} />
        ) : <>
        <div className="gt__legend" aria-label="Legend">
          <span><i className="lg lg--span" />Activity span</span>
          <span><i className="lg lg--doing" />In progress</span>
          <span><i className="lg lg--wait" />Waiting</span>
          <span><i className="lg lg--dia lg--done" />Completed</span>
          <span><i className="lg lg--dia" />Not started</span>
          <span><i className="lg lg--dia lg--miss" />Not done</span>
          <span><i className="lg lg--money" />Savings to target</span>
          <span><i className="lg lg--today" />Today</span>
        </div>

        <div className="gt__scroll" ref={scroller}>
          <div className="gt__board" style={{ ["--tl" as string]: `${width}px` }}>
            <div className="gt__grid" aria-hidden="true">
              {marks.map((m, i) => (
                <span key={i} className={`gt__gl${m.top ? " is-major" : ""}`} style={{ left: m.x }} />
              ))}
              {zoom === "day" && marks.filter((m) => m.shade).map((m, i) => <span key={`w${i}`} className="gt__wknd" style={{ left: m.x, width: ppd }} />)}
              <span className="gt__todayline" style={{ left: todayX }} />
            </div>

            <div className="gt__row gt__row--hd">
              <div className="gt__left gt__hdleft"><span>Goal · track</span><span>Done · health</span></div>
              <div className="gt__tl">
                {marks.map((m, i) => (
                  <span key={i} className="gt__mon" style={{ left: m.x }}>
                    {m.top && <b>{m.top}</b>}{m.label}
                  </span>
                ))}
                <span className="gt__todaytag" style={{ left: todayX }}>Today</span>
              </div>
            </div>

            {shown.map((g) => {
              const tracks = g.tracks.filter((t) => !hideDone || trackStats(t, today, payday).health.tone !== "done");
              const counted = g.tracks.flatMap((t) => t.activities).filter((a) => a.status !== "skipped");
              const gp = counted.length ? Math.round((counted.filter((a) => a.status === "done").length / counted.length) * 100) : 0;
              const sOpen = smartOpen.has(g.id);
              return (
                <section key={g.id} className="gt__goal">
                  <div className="gt__row gt__row--goal">
                    <div className="gt__left">
                      <input className="gt__goaltitle" value={g.title} aria-label="Goal title"
                        onChange={(e) => onGoal(g.id, (x) => { x.title = e.target.value; })} />
                      <span className="gt__goalmeta">
                        <span className="gt__muted">{g.tracks.length} tracks · {gp}% done</span>
                        <button className="gt__smartbtn" aria-expanded={sOpen} onClick={() => {
                          if (!g.smart) onGoal(g.id, (x) => { x.smart = { specific: "", measurable: "", achievable: "", relevant: "", timeBound: "" }; });
                          toggle(setSmartOpen, g.id);
                        }}>{g.smart ? (sOpen ? "Hide SMART" : "SMART") : "Add SMART"}</button>
                      </span>
                    </div>
                    <div className="gt__tl gt__tl--goal">
                      {g.summary && <span className="gt__summary" style={{ left: Math.max(8, todayX + 12) }}>{g.summary}</span>}
                    </div>
                  </div>
                  {sOpen && g.smart && <SmartPanel smart={g.smart} onChange={(k, v) => onGoal(g.id, (x) => { if (x.smart) x.smart[k] = v; })} />}

                  {tracks.map((t) => {
                    const s = trackStats(t, today, payday);
                    const isOpen = open.has(t.id);
                    const dated = t.activities.flatMap((a) => [a.start, a.end]).filter(Boolean) as string[];
                    const lo = dated.length ? dated.reduce((p, c) => (c < p ? c : p)) : undefined;
                    const hi = dated.length ? dated.reduce((p, c) => (c > p ? c : p)) : undefined;
                    return (
                      <div key={t.id} className={`gt__track${isOpen ? " is-open" : ""}`}>
                        <div className="gt__row">
                          <div className="gt__left">
                            <button className="gt__chev" aria-expanded={isOpen} aria-label={isOpen ? "Collapse" : "Expand"} onClick={() => toggle(setOpen, t.id)}>›</button>
                            <div className="gt__ttl">
                              <b>{t.title}</b>
                              {t.subtitle && <small>{t.subtitle}</small>}
                              {t.money && s.money ? (
                                <small className="gt__next">{naira(t.money.saved)} of {naira(t.money.target)} · {s.money.left ? `${naira(s.money.needed)} per payday needed (${s.money.months} left)` : "fully saved"}</small>
                              ) : (
                                <small className="gt__next">{s.next ? <>Next: {s.next.title}{pointOf(s.next) ? ` · ${fmt(s.next.start ?? s.next.end)}` : ""}</> : s.total ? "All activities finished" : "No activities yet"}</small>
                              )}
                            </div>
                            <div className="gt__stat">
                              <b>{s.pct}%</b>
                              <span className={`gt__pill gt__pill--${s.health.tone}`}>{s.health.label}</span>
                            </div>
                          </div>
                          <div className="gt__tl">
                            {t.money?.due && t.money.due >= today ? (
                              <span className="gt__sum gt__sum--money" style={{ left: todayX, width: spanW(today, t.money.due) }}>
                                <span style={{ width: `${s.pct}%` }} />
                              </span>
                            ) : lo && hi && lo !== hi && (
                              <span className="gt__sum" style={{ left: x(lo), width: spanW(lo, hi) }}><span style={{ width: `${s.pct}%` }} /></span>
                            )}
                            {t.activities.filter((a) => !isSpan(a) && pointOf(a)).map((a) => (
                              <i key={a.id} className={`gt__dia gt__dia--${a.status}`} style={{ left: x(pointOf(a)!) }} title={`${a.title} · ${fmt(pointOf(a))} · ${STATUS_LABEL[a.status]}`} />
                            ))}
                            {!dated.length && !t.money && <span className="gt__nodate">No dates set</span>}
                          </div>
                        </div>

                        {isOpen && (
                          <>
                            {[...t.activities].sort((p, q) => sortKey(p).localeCompare(sortKey(q))).map((a) => (
                              <div key={a.id} className={`gt__row gt__row--act${isClosed(a.status) ? " is-closed" : ""}`}>
                                <div className="gt__left gt__actleft">
                                  <input className="gt__acttitle" value={a.title} aria-label="Activity"
                                    onChange={(e) => onAct(t.id, a.id, (z) => { z.title = e.target.value; })} />
                                  <div className="gt__actmeta">
                                    <input type="date" value={a.start ?? ""} aria-label="Start"
                                      onChange={(e) => onAct(t.id, a.id, (z) => { z.start = e.target.value || undefined; })} />
                                    <span aria-hidden="true">→</span>
                                    <input type="date" value={a.end ?? ""} aria-label="End"
                                      onChange={(e) => onAct(t.id, a.id, (z) => { z.end = e.target.value || undefined; })} />
                                    <StatusSelect value={a.status} onChange={(v) => onAct(t.id, a.id, (z) => { z.status = v; })} />
                                    <button className="gt__x" aria-label={`Delete ${a.title}`} title="Delete activity"
                                      onClick={() => onTrack(t.id, (tt) => { tt.activities = tt.activities.filter((q) => q.id !== a.id); })}>×</button>
                                  </div>
                                  {a.note && <small className="gt__muted">{a.note}</small>}
                                </div>
                                <div className="gt__tl">
                                  {isSpan(a) ? (
                                    <span className={`gt__bar gt__bar--${a.status}`} style={{ left: x(a.start!), width: spanW(a.start!, a.end!) }} title={`${fmt(a.start)} – ${fmt(a.end)} · ${STATUS_LABEL[a.status]}`}>
                                      <em>{a.title}</em>
                                    </span>
                                  ) : pointOf(a) ? (
                                    <>
                                      <i className={`gt__dia gt__dia--${a.status}`} style={{ left: x(pointOf(a)!) }} />
                                      <span className="gt__dialabel" style={{ left: x(pointOf(a)!) + 12 }}>{a.title} · {fmt(pointOf(a))}</span>
                                    </>
                                  ) : <span className="gt__nodate">No date set</span>}
                                </div>
                              </div>
                            ))}
                            <Details goal={g} track={t} today={today} payday={payday} onTrack={onTrack} onGoal={onGoal} />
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

        </>}

        <section className="gt__log">
          <h2>Updates from official sources</h2>
          <p className="gt__muted">A weekly check adds new deadlines, prices and document lists here. Each one is applied once, so your own edits always win.</p>
          {(doc.log ?? []).length === 0 ? <p className="gt__muted">No updates yet.</p> : (
            <ul>
              {(doc.log ?? []).map((l) => (
                <li key={l.id}>
                  <time>{fmt(l.date)}</time>
                  <span>{l.summary}{l.source && <> · <a href={l.source} target="_blank" rel="noopener noreferrer">source ↗</a></>}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      {toast && <div className={`adm__toast${toast.bad ? " adm__toast--bad" : ""}`} role="status">{toast.msg}</div>}
    </div>
  );
}

/* ---- pieces ------------------------------------------------ */

function StatusSelect({ value, onChange }: { value: Status; onChange: (v: Status) => void }) {
  return (
    <select value={value} aria-label="Status" className={`gt__status gt__status--${value}`} onChange={(e) => onChange(e.target.value as Status)}>
      {STATUSES.map((v) => <option key={v} value={v}>{STATUS_LABEL[v]}</option>)}
    </select>
  );
}

function AgendaList({ title, items, onAct, warn }: {
  title: string; items: AgendaItem[]; warn?: boolean;
  onAct: (tid: string, aid: string, fn: (a: Activity) => void) => void;
}) {
  if (!items.length) return null;
  return (
    <div className={`gt__list${warn ? " is-warn" : ""}`}>
      <h3>{title} <span className="gt__muted">{items.length}</span></h3>
      <ul>
        {items.map((i) => (
          <li key={i.activity.id}>
            <div>
              <b>{i.activity.title}</b>
              <small>{i.track} · {isSpan(i.activity) ? `${fmt(i.activity.start)} – ${fmt(i.activity.end)}` : fmt(pointOf(i.activity))}</small>
            </div>
            <StatusSelect value={i.activity.status} onChange={(v) => onAct(i.trackId, i.activity.id, (a) => { a.status = v; })} />
          </li>
        ))}
      </ul>
    </div>
  );
}

const SMART_FIELDS: [keyof Smart, string][] = [
  ["specific", "Specific"], ["measurable", "Measurable"], ["achievable", "Achievable"], ["relevant", "Relevant"], ["timeBound", "Time-bound"],
];

function SmartPanel({ smart, onChange }: { smart: Smart; onChange: (k: keyof Smart, v: string) => void }) {
  return (
    <div className="gt__smart">
      {SMART_FIELDS.map(([k, l]) => (
        <label key={k} className="gt__lbl"><b>{l}</b>
          <textarea rows={2} value={smart[k]} onChange={(e) => onChange(k, e.target.value)} />
        </label>
      ))}
    </div>
  );
}

function MoneyEditor({ money, today, payday, set }: { money: Money; today: string; payday: number; set: (fn: (m: Money) => void) => void }) {
  const s = moneyStatus(money, today, payday);
  const num = (v: string) => Math.max(0, Math.round(Number(v.replace(/[^\d.]/g, "")) || 0));
  return (
    <div className="gt__money">
      <div className="gt__moneybar"><span style={{ width: `${s.pct}%` }} /></div>
      <p><b>{naira(money.saved)}</b> saved of {naira(money.target)} · {s.left ? <>{naira(s.left)} to go, {s.months} paydays left. You need <b>{naira(s.needed)}</b> per payday{money.monthly ? <>; your plan is {naira(money.monthly)} ({s.onTrack ? "enough" : "not enough"})</> : null}.</> : "Target reached."}</p>
      <div className="gt__moneygrid">
        <label className="gt__lbl">Saved so far (₦)<input inputMode="numeric" value={money.saved} onChange={(e) => set((m) => { m.saved = num(e.target.value); })} /></label>
        <label className="gt__lbl">Target (₦)<input inputMode="numeric" value={money.target} onChange={(e) => set((m) => { m.target = num(e.target.value); })} /></label>
        <label className="gt__lbl">Plan per payday (₦)<input inputMode="numeric" value={money.monthly} onChange={(e) => set((m) => { m.monthly = num(e.target.value); })} /></label>
        <label className="gt__lbl">Needed by<input type="date" value={money.due} onChange={(e) => set((m) => { m.due = e.target.value; })} /></label>
      </div>
      <label className="gt__check"><input type="checkbox" checked={money.remind !== false} onChange={(e) => set((m) => { m.remind = e.target.checked; })} /> Payday reminder in the daily email</label>
    </div>
  );
}

/* ---- the panel under an open track ------------------------- */

function Details({ goal, track: t, today, payday, onTrack, onGoal, inline }: {
  goal: Goal; track: Track; today: string; payday: number; inline?: boolean;
  onTrack: (tid: string, fn: (t: Track) => void) => void;
  onGoal: (gid: string, fn: (g: Goal) => void) => void;
}) {
  const set = (fn: (t: Track) => void) => onTrack(t.id, fn);
  const met = t.requirements.filter((r) => r.met).length;
  return (
    <div className={`gt__details${inline ? " gt__details--inline" : ""}`}>
      <div className="gt__col">
        {t.money && <><h3>Savings</h3><MoneyEditor money={t.money} today={today} payday={payday} set={(fn) => set((x) => { if (x.money) fn(x.money); })} /></>}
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
        <div className="gt__btns">
          <button className="adm__btn" onClick={() => set((x) => { x.requirements.push({ id: uid("r"), text: "", met: false }); })}>Add requirement</button>
          {!t.money && <button className="adm__btn" onClick={() => set((x) => { x.money = { target: 0, saved: 0, monthly: 0, due: addDays(today, 180) }; })}>Add savings target</button>}
        </div>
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
          <button className="adm__btn" onClick={() => set((x) => { x.activities.push({ id: uid("a"), title: "New activity", start: today, status: "planned" }); })}>Add activity</button>
          <button className="adm__btn adm__btn--warn" onClick={() => {
            if (window.confirm(`Delete the whole "${t.title}" track?`)) onGoal(goal.id, (g) => { g.tracks = g.tracks.filter((x) => x.id !== t.id); });
          }}>Delete track</button>
        </div>
      </div>
    </div>
  );
}

/* ---- phone-first card list ---------------------------------- */

function CardList({ goals, today, payday, hideDone, open, smartOpen, toggleOpen, toggleSmart, addTrack, onTrack, onGoal, onAct }: {
  goals: Goal[]; today: string; payday: number; hideDone: boolean; open: Set<string>; smartOpen: Set<string>;
  toggleOpen: (id: string) => void; toggleSmart: (g: Goal) => void; addTrack: (gid: string) => void;
  onTrack: (tid: string, fn: (t: Track) => void) => void;
  onGoal: (gid: string, fn: (g: Goal) => void) => void;
  onAct: (tid: string, aid: string, fn: (a: Activity) => void) => void;
}) {
  return (
    <div className="gl">
      {goals.map((g) => {
        const counted = g.tracks.flatMap((t) => t.activities).filter((a) => a.status !== "skipped");
        const gp = counted.length ? Math.round((counted.filter((a) => a.status === "done").length / counted.length) * 100) : 0;
        const tracks = g.tracks.filter((t) => !hideDone || trackStats(t, today, payday).health.tone !== "done");
        return (
          <section key={g.id} className="gl__goal">
            <header className="gl__ghead">
              <input className="gt__goaltitle" value={g.title} aria-label="Goal title" onChange={(e) => onGoal(g.id, (x) => { x.title = e.target.value; })} />
              <div className="gl__gmeta">
                <span className="gt__muted">{g.tracks.length} tracks · {gp}% done</span>
                <button className="gt__smartbtn" aria-expanded={smartOpen.has(g.id)} onClick={() => toggleSmart(g)}>{g.smart ? (smartOpen.has(g.id) ? "Hide SMART" : "SMART") : "Add SMART"}</button>
              </div>
              <div className="gl__bar"><span style={{ width: `${gp}%` }} /></div>
              {g.summary && <p className="gl__summary">{g.summary}</p>}
            </header>
            {smartOpen.has(g.id) && g.smart && <div className="gl__smart"><SmartPanel smart={g.smart} onChange={(k, v) => onGoal(g.id, (x) => { if (x.smart) x.smart[k] = v; })} /></div>}

            {tracks.map((t) => {
              const s = trackStats(t, today, payday);
              const isOpen = open.has(t.id);
              const acts = [...t.activities].sort((p, q) => sortKey(p).localeCompare(sortKey(q)));
              return (
                <article key={t.id} className={`gl__card${isOpen ? " is-open" : ""}`}>
                  <button className="gl__cardhead" aria-expanded={isOpen} onClick={() => toggleOpen(t.id)}>
                    <span className="gl__ttl">
                      <b>{t.title}</b>
                      {t.subtitle && <small>{t.subtitle}</small>}
                    </span>
                    <span className="gl__side">
                      <span className={`gt__pill gt__pill--${s.health.tone}`}>{s.health.label}</span>
                      <span className="gl__chev" aria-hidden="true">›</span>
                    </span>
                  </button>
                  <div className={`gl__bar${t.money ? " is-money" : ""}`}><span style={{ width: `${s.pct}%` }} /></div>
                  <p className="gl__next">
                    <b>{s.pct}%</b>{" · "}
                    {t.money && s.money
                      ? <>{naira(t.money.saved)} of {naira(t.money.target)} · {s.money.left ? `${naira(s.money.needed)} per payday needed` : "fully saved"}</>
                      : s.next ? <>Next: {s.next.title}{pointOf(s.next) ? ` · ${fmt(s.next.start ?? s.next.end)}` : ""}</> : s.total ? "All finished" : "No activities yet"}
                  </p>
                  {t.window && !isOpen && <p className="gl__window">{t.window}</p>}

                  {isOpen && (
                    <div className="gl__body">
                      {t.window && <p className="gl__window">{t.window}</p>}
                      <h3 className="gl__h">Activities <span className="gt__muted">{acts.length}</span></h3>
                      <ul className="gl__acts">
                        {acts.map((a) => (
                          <li key={a.id} className={`gl__act gl__act--${a.status}`}>
                            <textarea rows={1} className="gl__acttitle" value={a.title} aria-label="Activity" onChange={(e) => onAct(t.id, a.id, (z) => { z.title = e.target.value; })} />
                            <p className="gl__when">{isSpan(a) ? `${fmt(a.start)} – ${fmt(a.end)}` : pointOf(a) ? `Due ${fmt(pointOf(a), true)}` : "No date set"}{a.note ? ` · ${a.note}` : ""}</p>
                            <div className="gl__dates">
                              <label>Start<input type="date" value={a.start ?? ""} onChange={(e) => onAct(t.id, a.id, (z) => { z.start = e.target.value || undefined; })} /></label>
                              <label>End<input type="date" value={a.end ?? ""} onChange={(e) => onAct(t.id, a.id, (z) => { z.end = e.target.value || undefined; })} /></label>
                            </div>
                            <div className="gl__actfoot">
                              <StatusSelect value={a.status} onChange={(v) => onAct(t.id, a.id, (z) => { z.status = v; })} />
                              <button className="adm__btn adm__btn--ghost gl__del" onClick={() => onTrack(t.id, (tt) => { tt.activities = tt.activities.filter((q) => q.id !== a.id); })}>Delete</button>
                            </div>
                          </li>
                        ))}
                      </ul>
                      <Details goal={g} track={t} today={today} payday={payday} onTrack={onTrack} onGoal={onGoal} inline />
                    </div>
                  )}
                </article>
              );
            })}
            <button className="adm__btn adm__btn--ghost gl__add" onClick={() => addTrack(g.id)}>+ Add a track to this goal</button>
          </section>
        );
      })}
    </div>
  );
}
