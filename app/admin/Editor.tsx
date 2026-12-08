"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Content, Project, ProjectContext, Version } from "@/lib/types";
import ThemeToggle from "../ThemeToggle";
import "./admin.css";

type Tab = "site" | "channels" | "rack" | "work" | "says" | "about" | "contact" | "history";
const TABS: [Tab, string, string][] = [
  ["site", "Site", "Hero, title and footer"],
  ["work", "Work", "Projects and case studies"],
  ["channels", "Services", "What I build"],
  ["rack", "Toolkit", "The tools strip"],
  ["about", "About", "Your story and facts"],
  ["says", "Testimonials", "Client quotes"],
  ["contact", "Contact", "Email, links and the form"],
  ["history", "History", "Restore an earlier save"],
];

const pad = (n: number) => String(n).padStart(2, "0");
const isUrl = (n: string) => /^https?:\/\//.test(n);
const stillSrc = (n: string) => (isUrl(n) ? n : `/assets/media/stills/${n}.jpg`);
const markSrc = (n: string) => (isUrl(n) ? n : `/assets/media/marks/${/\./.test(n) ? n : `${n}.png`}`);

const AI_MODES = [
  ["tighten", "Tighten"], ["rewrite", "Rewrite"], ["expand", "Expand"], ["proofread", "Fix"],
] as const;

export default function Editor({ initial }: { initial: Content }) {
  const [doc, setDoc] = useState<Content>(initial);
  const [tab, setTab] = useState<Tab>("site");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; bad?: boolean } | null>(null);

  const say = useCallback((msg: string, bad = false) => {
    setToast({ msg, bad });
    setTimeout(() => setToast(null), bad ? 6000 : 2600);
  }, []);

  const edit = useCallback((fn: (d: Content) => void) => {
    setDoc((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
    setDirty(true);
  }, []);

  async function save() {
    setSaving(true);
    try {
      const res = await fetch("/api/content", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(doc),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Save failed.");
      setDoc(body);
      setDirty(false);
      say("Saved — the site is live");
    } catch (err) {
      say(err instanceof Error ? err.message : "Save failed.", true);
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    await fetch("/api/session", { method: "DELETE" });
    window.location.href = "/admin/login";
  }

  const shared = { edit, say };

  const initials = doc.site.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const counts: Partial<Record<Tab, number>> = {
    work: doc.work.projects.filter((p) => !p.hidden).length,
    channels: doc.channels.filter((c) => !c.hidden).length,
    rack: doc.rack.tools.filter((t) => !t.hidden).length,
    says: (doc.testimonials?.items ?? []).filter((t) => !t.hidden).length,
  };

  return (
    <div className="adm">
      <header className="adm__bar">
        <a className="adm__brand" href="/" target="_blank" rel="noopener" title="Open the site">
          <span className="adm__mark" aria-hidden="true">{initials}</span>
          <span className="adm__brandtxt"><b>{doc.site.name}</b><small>Studio</small></span>
        </a>
        <span className={`adm__state${dirty ? " is-dirty" : ""}`} role="status">
          <i aria-hidden="true" />{dirty ? "Unsaved changes" : `Published · v${doc.version}`}
        </span>
        <span className="adm__spacer" />
        <span className="adm__theme"><ThemeToggle /></span>
        <a className="adm__btn adm__btn--ghost adm__hide-sm" href="/goals">Goals</a>
        <a className="adm__btn adm__btn--ghost adm__hide-sm" href="/" target="_blank" rel="noopener">View site ↗</a>
        <button className="adm__btn adm__btn--ghost adm__hide-sm" onClick={signOut}>Sign out</button>
        <button className="adm__btn adm__btn--go" onClick={save} disabled={saving || !dirty}>
          {saving ? "Publishing…" : "Save & publish"}
        </button>
      </header>

      <div className="adm__body">
        <nav className="adm__nav" aria-label="Sections">
          <p className="adm__navlabel">Content</p>
          {TABS.map(([id, label, hint]) => (
            <button key={id} className="adm__tab" aria-current={tab === id} onClick={() => setTab(id)}>
              <span className="adm__tabtxt"><b>{label}</b><small>{hint}</small></span>
              {counts[id] !== undefined && <span className="adm__count">{counts[id]}</span>}
            </button>
          ))}
          <div className="adm__navfoot">
            <a href="/" target="_blank" rel="noopener">View site ↗</a>
            <button onClick={signOut}>Sign out</button>
          </div>
        </nav>

        <main className="adm__main" key={tab}>
          {tab === "site" && <SiteTab doc={doc} {...shared} />}
          {tab === "channels" && <ChannelsTab doc={doc} {...shared} />}
          {tab === "work" && <WorkTab doc={doc} {...shared} />}
          {tab === "says" && <SaysTab doc={doc} {...shared} />}
          {tab === "history" && <HistoryTab say={say} onRestore={(d) => { setDoc(d); setDirty(false); }} />}
          {tab === "rack" && <RackTab doc={doc} {...shared} />}
          {tab === "about" && <AboutTab doc={doc} {...shared} />}
          {tab === "contact" && <ContactTab doc={doc} {...shared} />}
        </main>
      </div>

      {toast && <p className={`adm__toast${toast.bad ? " adm__toast--bad" : ""}`} role="status">{toast.msg}</p>}
    </div>
  );
}

/* ---------- shared bits ---------- */

type Shared = { edit: (fn: (d: Content) => void) => void; say: (m: string, bad?: boolean) => void };

function Head({ title, note }: { title: string; note: string }) {
  return (
    <div className="adm__head">
      <p className="adm__eyebrow"><i aria-hidden="true" />Editing</p>
      <h2>{title}</h2>
      <p>{note}</p>
    </div>
  );
}

function Field({
  label, value, onChange, area, ai, context, say, rows, projectId,
}: {
  label: string; value: string; onChange: (v: string) => void;
  area?: boolean; ai?: boolean; context?: string; say?: Shared["say"];
  rows?: number; projectId?: string;
}) {
  const [busy, setBusy] = useState<string | null>(null);

  async function run(mode: string) {
    if (!value.trim()) return;
    setBusy(mode);
    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, text: value, context: context ?? label, projectId }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Claude failed.");
      onChange(body.text);
      say?.("Claude rewrote it — undo by editing back");
    } catch (err) {
      say?.(err instanceof Error ? err.message : "Claude failed.", true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <label className="fld">
      <span className="fld__top">
        <span className="fld__label">{label}</span>
        {ai && (
          <span className="fld__ai">
            {AI_MODES.map(([mode, name]) => (
              <button key={mode} type="button" disabled={Boolean(busy)} onClick={() => run(mode)}>
                {busy === mode ? "…" : name}
              </button>
            ))}
          </span>
        )}
      </span>
      {area ? (
        <textarea value={value} rows={rows ?? 4} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input type="text" value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </label>
  );
}

function StringList({
  label, items, onChange,
}: { label: string; items: string[]; onChange: (v: string[]) => void }) {
  const [draft, setDraft] = useState("");
  return (
    <div className="fld">
      <span className="fld__top"><span className="fld__label">{label}</span></span>
      <div className="chips">
        {items.map((it, i) => (
          <span className="chip" key={`${it}-${i}`}>
            {it}
            <button type="button" aria-label={`Remove ${it}`} onClick={() => onChange(items.filter((_, j) => j !== i))}>×</button>
          </span>
        ))}
      </div>
      <div style={{ display: "flex", gap: ".4rem" }}>
        <input
          type="text" value={draft} placeholder="Add one and press enter"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && draft.trim()) {
              e.preventDefault();
              onChange([...items, draft.trim()]);
              setDraft("");
            }
          }}
        />
      </div>
    </div>
  );
}

function PairList({
  label, items, onChange, keyName = "label", valName = "value",
}: {
  label: string;
  items: { label: string; value: string }[];
  onChange: (v: { label: string; value: string }[]) => void;
  keyName?: string; valName?: string;
}) {
  return (
    <div className="fld">
      <span className="fld__top"><span className="fld__label">{label}</span></span>
      {items.map((row, i) => (
        <div className="row" key={i} style={{ gridTemplateColumns: "1fr 2fr auto", alignItems: "start", gap: ".4rem", marginBottom: ".4rem" }}>
          <input type="text" aria-label={keyName} value={row.label}
            onChange={(e) => onChange(items.map((r, j) => (j === i ? { ...r, label: e.target.value } : r)))} />
          <input type="text" aria-label={valName} value={row.value}
            onChange={(e) => onChange(items.map((r, j) => (j === i ? { ...r, value: e.target.value } : r)))} />
          <button className="adm__btn" type="button" onClick={() => onChange(items.filter((_, j) => j !== i))}>Remove</button>
        </div>
      ))}
      <button className="adm__btn" type="button" onClick={() => onChange([...items, { label: "", value: "" }])}>Add row</button>
    </div>
  );
}

function Upload({
  kind, label, onDone, say,
}: { kind: "still" | "mark"; label: string; onDone: (url: string, palette: string[]) => void; say: Shared["say"] }) {
  const ref = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(file: File) {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      fd.set("kind", kind);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Upload failed.");
      onDone(body.url, body.palette ?? []);
      say(body.palette?.length ? "Uploaded — palette sampled from the logo" : "Uploaded and optimised");
    } catch (err) {
      say(err instanceof Error ? err.message : "Upload failed.", true);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <>
      <button className="adm__btn" type="button" disabled={busy} onClick={() => ref.current?.click()}>
        {busy ? "Working…" : label}
      </button>
      <input
        ref={ref} type="file" accept="image/*" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); }}
      />
    </>
  );
}

function move<T>(arr: T[], i: number, d: number): T[] {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const out = arr.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/* ---------- tabs ---------- */

function SiteTab({ doc, edit, say }: { doc: Content } & Shared) {
  const s = doc.site;
  return (
    <>
      <Head title="Site" note="Your name, the hero at the top of the page, what search engines show, and the footer." />
      <div className="row">
        <Field label="Name" value={s.name} onChange={(v) => edit((d) => { d.site.name = v; })} />
        <Field label="Tagline under the hero" value={s.role} onChange={(v) => edit((d) => { d.site.role = v; })} />
        <Field label="Where you work (search engines only)" value={s.location} onChange={(v) => edit((d) => { d.site.location = v; })} />
              </div>
      <Field label="Browser tab and search title" value={s.title} onChange={(v) => edit((d) => { d.site.title = v; })} />
      <Field label="Meta description" value={s.description} area ai say={say}
        context="the search-engine description of a portfolio site"
        onChange={(v) => edit((d) => { d.site.description = v; })} />
      <Field label="Hero headline" value={s.headline ?? ""} area ai say={say}
        context="the big headline at the top of a portfolio homepage, under ten words"
        onChange={(v) => edit((d) => { d.site.headline = v; })} />
      <Field label="Intro paragraph" value={s.intro ?? ""} area ai say={say}
        context="the paragraph that fills in word by word below the hero, one or two sentences"
        onChange={(v) => edit((d) => { d.site.intro = v; })} />
      <div className="sub"><h3>Footer</h3></div>
      <div className="row">
        <Field label="Footer left" value={doc.footer.left} onChange={(v) => edit((d) => { d.footer.left = v; })} />
        <Field label="Footer right" value={doc.footer.right} onChange={(v) => edit((d) => { d.footer.right = v; })} />
      </div>

      <div className="sub"><h3>CV</h3></div>
      <div className="row" style={{ alignItems: "end" }}>
        <Field label="Button label" value={doc.site.cv?.label ?? ""}
          onChange={(v) => edit((d) => { d.site.cv = { label: v, url: d.site.cv?.url ?? "" }; })} />
        <Field label="File URL" value={doc.site.cv?.url ?? ""}
          onChange={(v) => edit((d) => { d.site.cv = { label: d.site.cv?.label ?? "", url: v }; })} />
        <div className="fld">
          <span className="fld__top"><span className="fld__label">Upload</span></span>
          <CvUpload say={say} onDone={(url) => edit((d) => {
            d.site.cv = { label: d.site.cv?.label || "Download CV", url };
          })} />
        </div>
      </div>
      <p className="adm__note" style={{ marginTop: "-.5rem" }}>
        Leave the URL empty and no CV link appears on the site.
      </p>

      <ContextPanel
        ctx={doc.site.context}
        say={say}
        title="Background for the whole site — how you work, who you serve, anything Claude should always know."
        onChange={(v) => edit((d) => { d.site.context = v; })}
      />
    </>
  );
}

function ChannelsTab({ doc, edit, say }: { doc: Content } & Shared) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <Head title="Services" note="The services in “What I build”: their copy, the list under each, and the colour that tints them across the site." />
      {doc.channels.map((c, i) => (
        <div className={`card2${c.hidden ? " card2--off" : ""}`} key={c.id}>
          <div className="card2__top">
            <span className="card2__grip">{pad(i + 1)}</span>
            <span className="sw" style={{ background: c.colour }} />
            <span className="card2__name">{c.name}</span>
            <span className="card2__acts">
              <button onClick={() => edit((d) => { d.channels = move(d.channels, i, -1); })}>↑</button>
              <button onClick={() => edit((d) => { d.channels = move(d.channels, i, 1); })}>↓</button>
              <button onClick={() => edit((d) => { d.channels[i].hidden = !d.channels[i].hidden; })}>
                {c.hidden ? "Show" : "Hide"}
              </button>
              <button onClick={() => setOpen(open === c.id ? null : c.id)}>{open === c.id ? "Close" : "Edit"}</button>
            </span>
          </div>
          {open === c.id && (
            <div className="card2__open">
              <div className="row">
                <Field label="Name" value={c.name} onChange={(v) => edit((d) => { d.channels[i].name = v; })} />
                <Field label="Short name" value={c.word} onChange={(v) => edit((d) => { d.channels[i].word = v; })} />
                <Field label="Short name, second part" value={c.sub} onChange={(v) => edit((d) => { d.channels[i].sub = v; })} />
              </div>
              <Field label="One line" value={c.line} ai say={say} context="the one-line summary of a service"
                onChange={(v) => edit((d) => { d.channels[i].line = v; })} />
              <StringList label="Tags (shown in the animation)" items={c.tags} onChange={(v) => edit((d) => { d.channels[i].tags = v; })} />

              <div className="sub"><h3>Colour &amp; animation</h3></div>
              <div className="row">
                {(["colour"] as const).map((k) => (
                  <label className="fld" key={k}>
                    <span className="fld__top"><span className="fld__label">Accent colour</span></span>
                    <div style={{ display: "flex", gap: ".4rem" }}>
                      <input type="color" value={c[k]} aria-label={`${k} colour`} className="fld__swatch"
                        onChange={(e) => edit((d) => { d.channels[i][k] = e.target.value; })} />
                      <input type="text" value={c[k]} onChange={(e) => edit((d) => { d.channels[i][k] = e.target.value; })} />
                    </div>
                  </label>
                ))}
                <label className="fld">
                  <span className="fld__top"><span className="fld__label">Animation beside it</span></span>
                  <select value={c.wave} onChange={(e) => edit((d) => { d.channels[i].wave = e.target.value as typeof c.wave; })}>
                    <option value="step">A website being built</option>
                    <option value="grid">A product design canvas</option>
                    <option value="vu">A video edit timeline</option>
                    <option value="ramp">An API and data flow</option>
                  </select>
                </label>
              </div>

              <div className="sub"><h3>The text in “What I build”</h3></div>
              <Field label="Headline" value={c.brief.head} ai say={say} context="the headline of a service"
                onChange={(v) => edit((d) => { d.channels[i].brief.head = v; })} />
              <Field label="Body" value={c.brief.body} area rows={5} ai say={say} context="the body paragraph describing a service"
                onChange={(v) => edit((d) => { d.channels[i].brief.body = v; })} />
              <StringList label="What it covers (the chips)" items={c.brief.list} onChange={(v) => edit((d) => { d.channels[i].brief.list = v; })} />
              <PairList label="Facts under the animation (first two show)" items={c.brief.spec} onChange={(v) => edit((d) => { d.channels[i].brief.spec = v; })} />
            </div>
          )}
        </div>
      ))}
    </>
  );
}

function WorkTab({ doc, edit, say }: { doc: Content } & Shared) {
  const [open, setOpen] = useState<string | null>(null);
  const projects = doc.work.projects;

  function add() {
    const id = `project-${Date.now()}`;
    edit((d) => {
      d.work.projects.unshift({
        id, ch: [d.channels[0]?.id ?? 1], kind: "Website · WordPress", client: "",
        title: "New project", line: "", story: "",
        media: { type: "plate", glyph: "01" }, meta: [], link: "", linkText: "Visit the site",
      });
    });
    setOpen(id);
  }

  return (
    <>
      <Head title="Work" note="Every project on the site, in order. Drafts and anything you hide stay here without showing on the page." />
      <div className="row" style={{ gridTemplateColumns: "1fr", marginBottom: "1rem" }}>
        <Field label="Section note" value={doc.work.note} onChange={(v) => edit((d) => { d.work.note = v; })} />
      </div>
      <FromLink doc={doc} edit={edit} say={say} onDrafted={(id) => setOpen(id)} />
      <button className="adm__btn" onClick={add} style={{ marginBottom: "1rem" }}>Or add a blank project</button>

      {projects.map((p, i) => (
        <div className={`card2${p.hidden ? " card2--off" : ""}`} key={p.id}>
          <div className="card2__top">
            <span className="card2__grip">{pad(i + 1)}</span>
            <Thumb project={p} />
            <span className="card2__name">
              {p.title}
              <small>{p.kind}{p.status ? ` · ${p.status}` : ""}</small>
            </span>
            <span className="card2__kind">
              {p.ch.map((id) => doc.channels.find((c) => c.id === id)).filter(Boolean).map((c) => (
                <span className="dot" key={c!.id} title={c!.name} style={{ background: c!.colour }} />
              ))}
            </span>
            <span className="card2__acts">
              <button onClick={() => edit((d) => { d.work.projects = move(d.work.projects, i, -1); })}>↑</button>
              <button onClick={() => edit((d) => { d.work.projects = move(d.work.projects, i, 1); })}>↓</button>
              <button onClick={() => edit((d) => { d.work.projects[i].hidden = !d.work.projects[i].hidden; })}>
                {p.hidden ? "Show" : "Hide"}
              </button>
              <button onClick={() => setOpen(open === p.id ? null : p.id)}>{open === p.id ? "Close" : "Edit"}</button>
            </span>
          </div>
          {open === p.id && <ProjectForm doc={doc} index={i} edit={edit} say={say} />}
        </div>
      ))}
    </>
  );
}

/* Paste a site or a repo; Claude reads it and drafts the whole project.
   The draft arrives hidden, so nothing reaches the site until it's checked. */
function FromLink({
  edit, say, onDrafted,
}: { doc: Content; onDrafted: (id: string) => void } & Shared) {
  const [links, setLinks] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<{ title: string; review: string[]; problems: string[]; read: string[]; pictures: number } | null>(null);

  useEffect(() => {
    if (!busy) return;
    const started = Date.now();
    const t = setInterval(() => setElapsed(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, [busy]);

  async function draft() {
    if (!links.trim() || busy) return;
    setBusy(true); setElapsed(0); setResult(null);
    try {
      const res = await fetch("/api/curate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ links, notes }),
      });
      const body = await res.json().catch(() => ({ error: "The server didn't answer properly." }));
      if (!res.ok) throw new Error(body.error ?? "Drafting failed.");
      const project = body.project as Project;
      edit((d) => { d.work.projects.unshift(project); });
      onDrafted(project.id);
      setResult({ title: project.title, review: body.review ?? [], problems: body.problems ?? [], read: body.read ?? [], pictures: body.pictures ?? 0 });
      setLinks(""); setNotes("");
      say("Draft added at the top, hidden. Review it, press Show, then Save & publish.");
    } catch (err) {
      say(err instanceof Error ? err.message : "Drafting failed.", true);
    } finally {
      setBusy(false);
    }
  }

  const stage = elapsed < 15 ? "Reading the links…" : elapsed < 60 ? "Claude is drafting the project…" : "Taking screenshots…";

  return (
    <div className="curate">
      <div className="curate__head">
        <h3>Add a project from a link</h3>
        <p>
          Paste the website, the GitHub repository, or both. Claude reads them — the pages, the README, the docs
          and who made which commits — then drafts the card, the story and the case study, with screenshots and
          the logo. Nothing goes live until you&apos;ve checked it.
        </p>
      </div>
      <label className="fld">
        <span className="fld__top"><span className="fld__label">Links — one per line</span></span>
        <textarea rows={3} value={links} disabled={busy} onChange={(e) => setLinks(e.target.value)}
          placeholder={"https://example.com\nhttps://github.com/you/repo"} />
      </label>
      <label className="fld">
        <span className="fld__top"><span className="fld__label">Anything it should know? (optional)</span></span>
        <textarea rows={2} value={notes} disabled={busy} onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. I designed the dashboard in Figma; the marketing site was built by me with AI." />
      </label>
      <button className="adm__btn adm__btn--go" type="button" onClick={draft} disabled={busy || !links.trim()}>
        {busy ? `${stage} ${elapsed}s` : "Draft the project"}
      </button>
      {busy && <p className="curate__hint">This usually takes one to two minutes. Keep this tab open.</p>}

      {result && (
        <div className="curate__result">
          <p><strong>{result.title}</strong> was drafted from {result.read.length} source{result.read.length === 1 ? "" : "s"}
            {result.pictures ? `, with ${result.pictures} screenshot${result.pictures === 1 ? "" : "s"}` : ", without screenshots"}.
            It&apos;s hidden — open it below, check it, press <em>Show</em>, then <em>Save &amp; publish</em>.</p>
          {result.review.length > 0 && (
            <>
              <p className="curate__label">Worth checking before you publish</p>
              <ul>{result.review.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </>
          )}
          {result.problems.length > 0 && (
            <>
              <p className="curate__label">Couldn&apos;t read</p>
              <ul>{result.problems.map((r, i) => <li key={i}>{r}</li>)}</ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/* A small picture of each project in the list: its first screen, else its logo. */
function Thumb({ project: p }: { project: Project }) {
  const still = p.shots?.[0] ?? (p.media.type === "still" ? p.media.stills[0] : undefined);
  if (still) return <img className="thumb" src={stillSrc(still)} alt="" loading="lazy" />;
  if (p.brand?.mark) return <span className="thumb thumb--mark"><img src={markSrc(p.brand.mark)} alt="" loading="lazy" /></span>;
  return <span className="thumb thumb--blank" aria-hidden="true" />;
}

function ToolThumb({ icon }: { icon: string }) {
  if (!icon || icon === "cut") return <span className="thumb thumb--tool" aria-hidden="true" />;
  return <span className="thumb thumb--tool"><img src={isUrl(icon) ? icon : `/assets/icons/${icon}.svg`} alt="" /></span>;
}

function ProjectForm({ doc, index, edit, say }: { doc: Content; index: number } & Shared) {
  const p = doc.work.projects[index];
  const set = (fn: (x: Project) => void) => edit((d) => fn(d.work.projects[index]));
  const shots = p.shots ?? [];

  return (
    <div className="card2__open">
      <div className="row">
        <Field label="Title" value={p.title} onChange={(v) => set((x) => { x.title = v; })} />
        <Field label="Client" value={p.client} onChange={(v) => set((x) => { x.client = v; })} />
        <Field label="Kind label" value={p.kind} onChange={(v) => set((x) => { x.kind = v; })} />
      </div>

      <div className="fld">
        <span className="fld__top"><span className="fld__label">Services — the first one sets the card&apos;s colour</span></span>
        <div className="chips">
          {doc.channels.filter((c) => !c.hidden || p.ch.includes(c.id)).map((c) => (
            <label className="chip" key={c.id}>
              <input type="checkbox" checked={p.ch.includes(c.id)}
                onChange={(e) => set((x) => {
                  x.ch = e.target.checked ? [...x.ch, c.id].sort() : x.ch.filter((n) => n !== c.id);
                })} />
              <span className="dot" style={{ background: c.colour }} />{c.name}
            </label>
          ))}
        </div>
      </div>

      <Field label="Card line" value={p.line} ai say={say} projectId={p.id} context="the one-line summary on a portfolio project card"
        onChange={(v) => set((x) => { x.line = v; })} />
      <Field label="Story" value={p.story} area rows={5} ai say={say} projectId={p.id} context="the opening paragraph of a portfolio case study"
        onChange={(v) => set((x) => { x.story = v; })} />

      <div className="sub"><h3>Visual</h3></div>
      <div className="row">
        <label className="fld">
          <span className="fld__top"><span className="fld__label">Card shows</span></span>
          <select value={p.media.type} onChange={(e) => set((x) => {
            const t = e.target.value;
            x.media = t === "brand" ? { type: "brand" }
              : t === "still" ? { type: "still", stills: [] }
              : t === "canvas" ? { type: "canvas", src: "" }
              : { type: "plate", glyph: "01" };
          })}>
            <option value="brand">Brand plate (the client&apos;s logo)</option>
            <option value="still">A frame or screenshot</option>
            <option value="canvas">Design-file canvas map</option>
            <option value="plate">Typographic plate</option>
          </select>
        </label>
        {p.media.type === "plate" && (
          <Field label="Glyph" value={p.media.glyph}
            onChange={(v) => set((x) => { if (x.media.type === "plate") x.media.glyph = v; })} />
        )}
      </div>

      {p.media.type === "still" && (
        <ImageList label="Card frames" items={p.media.stills} say={say}
          onChange={(v) => set((x) => { if (x.media.type === "still") x.media.stills = v; })}
          extra={
            <label className="chip">
              <input type="checkbox" checked={Boolean(p.media.type === "still" && p.media.video)}
                onChange={(e) => set((x) => { if (x.media.type === "still") x.media.video = e.target.checked; })} />
              Play badge (video)
            </label>
          } />
      )}

      <ImageList label="Screens shown in the monitor" items={shots} say={say}
        onChange={(v) => set((x) => { x.shots = v; })} />

      <Field label="Watch link (plays on the site, no redirect)" value={p.video ?? ""}
        onChange={(v) => set((x) => { x.video = v.trim() || undefined; })} />
      <p className="adm__note" style={{ marginTop: "-.5rem" }}>
        Paste a YouTube, Google&nbsp;Drive, Cloudflare&nbsp;Stream or Bunny link, or a direct
        .mp4 URL. The first card frame above becomes the poster; nothing loads from the host
        until a visitor presses play. Leave it empty for no player.
      </p>

      <div className="sub"><h3>Brand strip</h3></div>
      {p.brand ? (
        <>
          <div className="row" style={{ alignItems: "end" }}>
            <Field label="Mark file or URL" value={p.brand.mark} onChange={(v) => set((x) => { if (x.brand) x.brand.mark = v; })} />
            <Field label="Typeface" value={p.brand.type ?? ""} onChange={(v) => set((x) => { if (x.brand) x.brand.type = v; })} />
            <div className="fld">
              <span className="fld__top"><span className="fld__label">Logo</span></span>
              <div style={{ display: "flex", gap: ".4rem", alignItems: "center" }}>
                <Upload kind="mark" label="Upload logo" say={say}
                  onDone={(url, palette) => set((x) => {
                    if (!x.brand) return;
                    x.brand.mark = url;
                    if (palette.length) x.brand.colors = palette;
                  })} />
                <label className="chip">
                  <input type="checkbox" checked={Boolean(p.brand.dark)}
                    onChange={(e) => set((x) => { if (x.brand) x.brand.dark = e.target.checked; })} />
                  Dark plate
                </label>
              </div>
            </div>
          </div>
          <StringList label="Palette (sampled on upload)" items={p.brand.colors}
            onChange={(v) => set((x) => { if (x.brand) x.brand.colors = v; })} />
          <button className="adm__btn adm__btn--warn" onClick={() => set((x) => { delete x.brand; })}>Remove brand strip</button>
        </>
      ) : (
        <button className="adm__btn" onClick={() => set((x) => { x.brand = { mark: "", colors: [] }; })}>Add a brand strip</button>
      )}

      <div className="sub"><h3>Case study</h3></div>
      {p.case ? <CaseForm doc={doc} index={index} edit={edit} say={say} /> : (
        <button className="adm__btn" onClick={() => set((x) => {
          x.case = { problem: "", process: [], decisions: [], outcome: "" };
        })}>Add a case study</button>
      )}

      <div className="sub"><h3>Details</h3></div>
      <PairList label="Spec rows" items={p.meta} onChange={(v) => set((x) => { x.meta = v; })} />
      <div className="row">
        <Field label="Link" value={p.link} onChange={(v) => set((x) => { x.link = v; })} />
        <Field label="Link text" value={p.linkText} onChange={(v) => set((x) => { x.linkText = v; })} />
      </div>
      <Field label="Note (optional)" value={p.note ?? ""} onChange={(v) => set((x) => { x.note = v; })} />
      <Field label="Status badge (optional, e.g. In progress)" value={p.status ?? ""}
        onChange={(v) => set((x) => { x.status = v || undefined; })} />

      <ContextPanel
        ctx={p.context}
        say={say}
        title="Background for this project only — the PRD, the spec, the notes, a screenshot of the thing."
        onChange={(v) => set((x) => { x.context = v; })}
      />

      <div style={{ display: "flex", gap: ".5rem", marginTop: "1.25rem" }}>
        <label className="chip">
          <input type="checkbox" checked={Boolean(p.slot)} onChange={(e) => set((x) => { x.slot = e.target.checked; })} />
          Mark as a placeholder
        </label>
        <button className="adm__btn adm__btn--warn"
          onClick={() => { if (confirm(`Delete "${p.title}" for good?`)) edit((d) => { d.work.projects.splice(index, 1); }); }}>
          Delete project
        </button>
      </div>
    </div>
  );
}

function CaseForm({ doc, index, edit, say }: { doc: Content; index: number } & Shared) {
  const p = doc.work.projects[index];
  const c = p.case!;
  const set = (fn: (x: NonNullable<Project["case"]>) => void) =>
    edit((d) => { const t = d.work.projects[index].case; if (t) fn(t); });

  return (
    <>
      <Field label="The problem" value={c.problem} area rows={5} ai say={say} projectId={p.id}
        context="the problem section of a design case study"
        onChange={(v) => set((x) => { x.problem = v; })} />

      <div className="fld">
        <span className="fld__top"><span className="fld__label">What it does (optional)</span></span>
        {(c.features ?? []).map((s, i) => (
          <div className="card2" key={i} style={{ background: "var(--sur2)" }}>
            <div className="card2__top">
              <span className="card2__grip">{String(i + 1).padStart(2, "0")}</span>
              <input type="text" value={s.title} aria-label="Feature"
                onChange={(e) => set((x) => { x.features![i].title = e.target.value; })} />
              <span className="card2__acts">
                <button onClick={() => set((x) => { x.features = move(x.features!, i, -1); })}>↑</button>
                <button onClick={() => set((x) => { x.features = move(x.features!, i, 1); })}>↓</button>
                <button onClick={() => set((x) => { x.features!.splice(i, 1); })}>Remove</button>
              </span>
            </div>
            <div style={{ padding: "0 .9rem .9rem" }}>
              <Field label="What it does and why it matters" value={s.body} area ai say={say} projectId={p.id}
                context="a feature of the product in a case study"
                onChange={(v) => set((x) => { x.features![i].body = v; })} />
              <Field label="Screen (a still's name, or an image URL)" value={s.shot ?? ""}
                onChange={(v) => set((x) => { x.features![i].shot = v.trim() || undefined; })} />
            </div>
          </div>
        ))}
        <button className="adm__btn" onClick={() => set((x) => { (x.features ??= []).push({ title: "", body: "" }); })}>Add a feature</button>
      </div>

      <div className="fld">
        <span className="fld__top"><span className="fld__label">How it was worked out</span></span>
        {c.process.map((s, i) => (
          <div className="card2" key={i} style={{ background: "var(--sur2)" }}>
            <div className="card2__top">
              <span className="card2__grip">{String(i + 1).padStart(2, "0")}</span>
              <input type="text" value={s.title} aria-label="Step title"
                onChange={(e) => set((x) => { x.process[i].title = e.target.value; })} />
              <span className="card2__acts">
                <button onClick={() => set((x) => { x.process = move(x.process, i, -1); })}>↑</button>
                <button onClick={() => set((x) => { x.process = move(x.process, i, 1); })}>↓</button>
                <button onClick={() => set((x) => { x.process.splice(i, 1); })}>Remove</button>
              </span>
            </div>
            <div style={{ padding: "0 .9rem .9rem" }}>
              <Field label="What you did" value={s.body} area ai say={say} projectId={p.id}
                context="a process step in a design case study"
                onChange={(v) => set((x) => { x.process[i].body = v; })} />
            </div>
          </div>
        ))}
        <button className="adm__btn" onClick={() => set((x) => { x.process.push({ title: "", body: "" }); })}>Add a step</button>
      </div>

      <div className="fld">
        <span className="fld__top"><span className="fld__label">Design decisions</span></span>
        {c.decisions.map((s, i) => (
          <div className="card2" key={i} style={{ background: "var(--sur2)" }}>
            <div className="card2__top">
              <input type="text" value={s.title} aria-label="Decision"
                onChange={(e) => set((x) => { x.decisions[i].title = e.target.value; })} />
              <span className="card2__acts">
                <button onClick={() => set((x) => { x.decisions = move(x.decisions, i, -1); })}>↑</button>
                <button onClick={() => set((x) => { x.decisions = move(x.decisions, i, 1); })}>↓</button>
                <button onClick={() => set((x) => { x.decisions.splice(i, 1); })}>Remove</button>
              </span>
            </div>
            <div style={{ padding: "0 .9rem .9rem" }}>
              <Field label="Why it beat the alternative" value={s.body} area ai say={say} projectId={p.id}
                context="a design decision and its rationale in a case study"
                onChange={(v) => set((x) => { x.decisions[i].body = v; })} />
            </div>
          </div>
        ))}
        <button className="adm__btn" onClick={() => set((x) => { x.decisions.push({ title: "", body: "" }); })}>Add a decision</button>
      </div>

      <Field label="Outcome" value={c.outcome} area ai say={say} projectId={p.id}
        context="the outcome line of a design case study"
        onChange={(v) => set((x) => { x.outcome = v; })} />

      <button className="adm__btn adm__btn--warn"
        onClick={() => edit((d) => { delete d.work.projects[index].case; })}>Remove case study</button>
    </>
  );
}

function ImageList({
  label, items, onChange, say, extra,
}: {
  label: string; items: string[]; onChange: (v: string[]) => void;
  say: Shared["say"]; extra?: React.ReactNode;
}) {
  return (
    <div className="fld">
      <span className="fld__top"><span className="fld__label">{label}</span></span>
      <div className="chips">
        {items.map((it, i) => (
          <span className="chip" key={`${it}-${i}`} title={it}>
            <img src={/^https?:\/\//.test(it) ? it : `/assets/media/stills/${it}.jpg`} alt=""
              style={{ width: "3.2rem", height: "2rem", objectFit: "cover" }} />
            <span style={{ maxWidth: "9rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {it.split("/").pop()}
            </span>
            <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))}>×</button>
          </span>
        ))}
        {extra}
      </div>
      <Upload kind="still" label="Upload an image" say={say} onDone={(url) => onChange([...items, url])} />
    </div>
  );
}

function CvUpload({ say, onDone }: { say: Shared["say"]; onDone: (url: string) => void }) {
  const ref = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(file: File) {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/context", { method: "POST", body: fd });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Upload failed.");
      onDone(body.url);
      say("CV uploaded");
    } catch (err) {
      say(err instanceof Error ? err.message : "Upload failed.", true);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  return (
    <>
      <button className="adm__btn" type="button" disabled={busy} onClick={() => ref.current?.click()}>
        {busy ? "Uploading…" : "Upload a PDF"}
      </button>
      <input ref={ref} type="file" accept=".pdf" hidden
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void send(f); }} />
    </>
  );
}

function ContextPanel({
  ctx, onChange, say, title,
}: {
  ctx: ProjectContext | undefined;
  onChange: (v: ProjectContext | undefined) => void;
  say: Shared["say"];
  title: string;
}) {
  const ref = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const value: ProjectContext = ctx ?? { brief: "", docs: [] };

  async function add(file: File) {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set("file", file);
      const res = await fetch("/api/context", { method: "POST", body: fd });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Upload failed.");
      onChange({ ...value, docs: [...value.docs, body] });
      say(
        body.kind === "image"
          ? "Screenshot attached — Claude will look at it"
          : `Read ${body.pages ? `${body.pages} pages of ` : ""}${body.name}${body.truncated ? " (trimmed)" : ""}`,
      );
    } catch (err) {
      say(err instanceof Error ? err.message : "Upload failed.", true);
    } finally {
      setBusy(false);
      if (ref.current) ref.current.value = "";
    }
  }

  async function remove(id: string, url: string) {
    onChange({ ...value, docs: value.docs.filter((d) => d.id !== id) });
    await fetch("/api/context", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url }),
    }).catch(() => {});
  }

  return (
    <>
      <div className="sub"><h3>Context for the AI</h3></div>
      <p className="adm__note" style={{ marginBottom: "1rem" }}>
        {title} Everything here is given to Claude whenever you use a rewrite button,
        and never appears on the site.
      </p>

      <Field
        label="Brief — the angle you want this to take"
        value={value.brief}
        area
        rows={4}
        onChange={(v) => onChange({ ...value, brief: v })}
      />

      <div className="fld">
        <span className="fld__top"><span className="fld__label">Documents &amp; screenshots</span></span>
        {value.docs.length > 0 && (
          <div className="chips">
            {value.docs.map((d) => (
              <span className="chip" key={d.id} title={d.name}>
                {d.kind === "image"
                  ? <img src={d.url} alt="" style={{ width: "2.6rem", height: "1.8rem", objectFit: "cover" }} />
                  : <span style={{ color: "var(--go)" }}>DOC</span>}
                <span style={{ maxWidth: "12rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {d.name}
                </span>
                <span style={{ color: "var(--mute)" }}>
                  {d.kind === "image"
                    ? `${Math.round(d.bytes / 1024)} kB`
                    : `${d.pages ? `${d.pages}p · ` : ""}${Math.round((d.text?.length ?? 0) / 1000)}k chars${d.truncated ? " · trimmed" : ""}`}
                </span>
                <button type="button" aria-label={`Remove ${d.name}`} onClick={() => void remove(d.id, d.url)}>×</button>
              </span>
            ))}
          </div>
        )}
        <button className="adm__btn" type="button" disabled={busy} onClick={() => ref.current?.click()}>
          {busy ? "Reading…" : "Attach a PRD, spec, write-up or screenshot"}
        </button>
        <input
          ref={ref} type="file" hidden
          accept=".pdf,.docx,.txt,.md,.markdown,.csv,.json,image/*"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void add(f); }}
        />
        <p className="adm__note" style={{ marginTop: ".5rem" }}>
          PDF, Word, text, markdown or an image. Up to 20 MB each — text is read out
          on upload, so a scanned PDF needs OCR first.
        </p>
      </div>
    </>
  );
}

function SaysTab({ doc, edit, say }: { doc: Content } & Shared) {
  const items = doc.testimonials?.items ?? [];
  return (
    <>
      <Head
        title="Testimonials"
        note="Three honest sentences from a client will do more for you than any feature on this site."
      />
      <div className="row">
        <Field label="Eyebrow" value={doc.testimonials.eyebrow} onChange={(v) => edit((d) => { d.testimonials.eyebrow = v; })} />
        <Field label="Heading" value={doc.testimonials.title} onChange={(v) => edit((d) => { d.testimonials.title = v; })} />
      </div>
      <Field label="Section note" value={doc.testimonials.note} onChange={(v) => edit((d) => { d.testimonials.note = v; })} />

      <button
        className="adm__btn adm__btn--go"
        style={{ margin: "1rem 0" }}
        onClick={() => edit((d) => {
          d.testimonials.items.unshift({ id: `t-${Date.now()}`, quote: "", name: "", role: "", ch: [] });
        })}
      >
        Add a testimonial
      </button>

      {items.length === 0 && (
        <p className="adm__note">
          Nothing here yet, so the section stays off the site until you add one.
        </p>
      )}

      {items.map((t, i) => (
        <div className={`card2${t.hidden ? " card2--off" : ""}`} key={t.id}>
          <div className="card2__top">
            <span className="card2__grip">{String(i + 1).padStart(2, "0")}</span>
            <span className="card2__name">{t.name || "Unnamed"}</span>
            <span className="card2__acts">
              <button onClick={() => edit((d) => { d.testimonials.items = move(d.testimonials.items, i, -1); })}>↑</button>
              <button onClick={() => edit((d) => { d.testimonials.items = move(d.testimonials.items, i, 1); })}>↓</button>
              <button onClick={() => edit((d) => { d.testimonials.items[i].hidden = !d.testimonials.items[i].hidden; })}>
                {t.hidden ? "Show" : "Hide"}
              </button>
              <button onClick={() => edit((d) => { d.testimonials.items.splice(i, 1); })}>Remove</button>
            </span>
          </div>
          <div className="card2__open">
            <Field label="Quote" value={t.quote} area rows={4} ai say={say}
              context="a client testimonial on a freelance portfolio — keep the client's own voice"
              onChange={(v) => edit((d) => { d.testimonials.items[i].quote = v; })} />
            <div className="row">
              <Field label="Name" value={t.name} onChange={(v) => edit((d) => { d.testimonials.items[i].name = v; })} />
              <Field label="Role and company" value={t.role} onChange={(v) => edit((d) => { d.testimonials.items[i].role = v; })} />
            </div>
            <div className="fld">
              <span className="fld__top"><span className="fld__label">Which services it speaks to</span></span>
              <div className="chips">
                {doc.channels.filter((c) => !c.hidden || (t.ch ?? []).includes(c.id)).map((c) => (
                  <label className="chip" key={c.id}>
                    <input type="checkbox" checked={Boolean(t.ch?.includes(c.id))}
                      onChange={(e) => edit((d) => {
                        const list = d.testimonials.items[i].ch ?? [];
                        d.testimonials.items[i].ch = e.target.checked
                          ? [...list, c.id].sort()
                          : list.filter((n) => n !== c.id);
                      })} />
                    <span className="dot" style={{ background: c.colour }} />{c.name}
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      ))}
    </>
  );
}

function HistoryTab({ say, onRestore }: { say: Shared["say"]; onRestore: (d: Content) => void }) {
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/versions")
      .then((r) => r.json())
      .then((b) => setVersions(b.versions ?? []))
      .catch(() => setVersions([]));
  }, []);

  async function restore(v: Version) {
    if (!confirm(`Restore version ${v.version}? The current version is kept in history.`)) return;
    setBusy(v.pathname);
    try {
      const res = await fetch("/api/versions", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pathname: v.pathname }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Restore failed.");
      onRestore(body);
      say(`Restored version ${v.version} — published as v${body.version}`);
      setVersions(null);
      const list = await fetch("/api/versions").then((r) => r.json());
      setVersions(list.versions ?? []);
    } catch (err) {
      say(err instanceof Error ? err.message : "Restore failed.", true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Head title="History" note="Every save is kept. The last twenty are here — restoring one publishes it as a new version, so the restore itself is undoable." />
      {versions === null && <p className="adm__note">Reading history…</p>}
      {versions?.length === 0 && (
        <p className="adm__note">
          No snapshots yet. They start once you save with Blob storage connected —
          local development writes to disk and keeps no history.
        </p>
      )}
      {versions?.map((v) => (
        <div className="card2" key={v.pathname}>
          <div className="card2__top">
            <span className="card2__grip">v{v.version}</span>
            <span className="card2__name">
              {new Date(v.updatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
            </span>
            <span className="card2__kind">{Math.round(v.bytes / 1024)} kB</span>
            <span className="card2__acts">
              <button disabled={busy === v.pathname} onClick={() => void restore(v)}>
                {busy === v.pathname ? "…" : "Restore"}
              </button>
            </span>
          </div>
        </div>
      ))}
    </>
  );
}

function RackTab({ doc, edit }: { doc: Content } & Shared) {
  const tools = doc.rack.tools;
  return (
    <>
      <Head title="Toolkit" note="The tools in the moving strips. Tick the services each one is used for; the first sets its tint." />
      <Field label="Section note" value={doc.rack.note} onChange={(v) => edit((d) => { d.rack.note = v; })} />
      {tools.map((t, i) => (
        <div className={`card2${t.hidden ? " card2--off" : ""}`} key={i}>
          <div className="card2__top">
            <span className="card2__grip">{pad(i + 1)}</span>
            <ToolThumb icon={t.icon} />
            <input type="text" value={t.name} aria-label="Tool name"
              onChange={(e) => edit((d) => { d.rack.tools[i].name = e.target.value; })} />
            <input type="text" value={t.icon} aria-label="Icon file" className="card2__icon"
              onChange={(e) => edit((d) => { d.rack.tools[i].icon = e.target.value; })} />
            <span className="chips" style={{ margin: 0 }}>
              {doc.channels.filter((c) => !c.hidden || t.ch.includes(c.id)).map((c) => (
                <label className="chip" key={c.id}>
                  <input type="checkbox" checked={t.ch.includes(c.id)}
                    onChange={(e) => edit((d) => {
                      const list = d.rack.tools[i].ch;
                      d.rack.tools[i].ch = e.target.checked ? [...list, c.id].sort() : list.filter((n) => n !== c.id);
                    })} />
                  <span className="dot" style={{ background: c.colour }} />{c.word}
                </label>
              ))}
            </span>
            <span className="card2__acts">
              <button onClick={() => edit((d) => { d.rack.tools = move(d.rack.tools, i, -1); })}>↑</button>
              <button onClick={() => edit((d) => { d.rack.tools = move(d.rack.tools, i, 1); })}>↓</button>
              <button onClick={() => edit((d) => { d.rack.tools[i].hidden = !d.rack.tools[i].hidden; })}>
                {t.hidden ? "Show" : "Hide"}
              </button>
              <button className="is-danger" onClick={() => edit((d) => { d.rack.tools.splice(i, 1); })}>Delete</button>
            </span>
          </div>
        </div>
      ))}
      <button className="adm__btn adm__btn--go"
        onClick={() => edit((d) => { d.rack.tools.push({ icon: "figma", name: "New tool", ch: [] }); })}>
        Add a tool
      </button>
    </>
  );
}

function AboutTab({ doc, edit, say }: { doc: Content } & Shared) {
  const a = doc.about;
  return (
    <>
      <Head title="About" note="Who you are, in your own words." />
      <Field label="Heading" value={a.title} onChange={(v) => edit((d) => { d.about.title = v; })} />
      <Field label="Lead paragraph" value={a.lead} area rows={4} ai say={say} context="the opening paragraph of an about section"
        onChange={(v) => edit((d) => { d.about.lead = v; })} />
      {a.body.map((para, i) => (
        <Field key={i} label={`Paragraph ${i + 2}`} value={para} area rows={4} ai say={say}
          context="a paragraph in a portfolio about section"
          onChange={(v) => edit((d) => { d.about.body[i] = v; })} />
      ))}
      <button className="adm__btn" onClick={() => edit((d) => { d.about.body.push(""); })}>Add a paragraph</button>
      <div className="sub"><h3>Facts</h3></div>
      <PairList label="Fact rows" items={a.facts} onChange={(v) => edit((d) => { d.about.facts = v; })} />
    </>
  );
}

function ContactTab({ doc, edit, say }: { doc: Content } & Shared) {
  const c = doc.contact;
  return (
    <>
      <Head title="Contact" note="The section at the end of the page: the heading, your email and links, and the enquiry form." />
      <Field label="Headline" value={c.title} ai say={say} context="the headline of a contact section"
        onChange={(v) => edit((d) => { d.contact.title = v; })} />
      <Field label="Body" value={c.body} area ai say={say} context="the paragraph above a contact email address"
        onChange={(v) => edit((d) => { d.contact.body = v; })} />
      <Field label="Email" value={c.email} onChange={(v) => edit((d) => { d.contact.email = v; })} />
      <div className="sub"><h3>Links</h3></div>
      {c.links.map((l, i) => (
        <div className="row" key={i} style={{ gridTemplateColumns: "1fr 2fr auto", gap: ".4rem", marginBottom: ".4rem" }}>
          <input type="text" value={l.label} aria-label="Label"
            onChange={(e) => edit((d) => { d.contact.links[i].label = e.target.value; })} />
          <input type="text" value={l.href} aria-label="URL"
            onChange={(e) => edit((d) => { d.contact.links[i].href = e.target.value; })} />
          <button className="adm__btn" onClick={() => edit((d) => { d.contact.links.splice(i, 1); })}>Remove</button>
        </div>
      ))}
      <button className="adm__btn"
        onClick={() => edit((d) => { d.contact.links.push({ label: "", href: "" }); })}>Add a link</button>

      <div className="sub"><h3>Enquiry form</h3></div>
      <p className="adm__note" style={{ marginBottom: "1rem" }}>
        Sends the enquiry to you and an automatic confirmation to whoever wrote it.
        Needs RESEND_API_KEY set, and a sender address on a domain you have verified
        with Resend.
      </p>
      <label className="chip" style={{ marginBottom: "1rem" }}>
        <input type="checkbox" checked={c.form?.enabled ?? false}
          onChange={(e) => edit((d) => { d.contact.form.enabled = e.target.checked; })} />
        Show the form on the site
      </label>

      <div className="row">
        <Field label="Heading" value={c.form?.heading ?? ""}
          onChange={(v) => edit((d) => { d.contact.form.heading = v; })} />
        <Field label="Button" value={c.form?.button ?? ""}
          onChange={(v) => edit((d) => { d.contact.form.button = v; })} />
      </div>
      <Field label="Note under the heading" value={c.form?.note ?? ""} area ai say={say}
        context="the reassurance line above a contact form"
        onChange={(v) => edit((d) => { d.contact.form.note = v; })} />
      <Field label="Message shown after sending" value={c.form?.success ?? ""} area ai say={say}
        context="the confirmation shown on screen after someone sends an enquiry"
        onChange={(v) => edit((d) => { d.contact.form.success = v; })} />

      <div className="row">
        <Field label="Deliver enquiries to (blank = the email above)" value={c.form?.deliverTo ?? ""}
          onChange={(v) => edit((d) => { d.contact.form.deliverTo = v; })} />
        <Field label="Send from (must be a verified Resend sender)" value={c.form?.from ?? ""}
          onChange={(v) => edit((d) => { d.contact.form.from = v; })} />
      </div>

      <Field label="Confirmation subject" value={c.form?.replySubject ?? ""}
        onChange={(v) => edit((d) => { d.contact.form.replySubject = v; })} />
      <Field label="Confirmation email" value={c.form?.replyBody ?? ""} area rows={7} ai say={say}
        context="the automatic email someone receives after sending an enquiry"
        onChange={(v) => edit((d) => { d.contact.form.replyBody = v; })} />
    </>
  );
}
