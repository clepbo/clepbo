import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getContent } from "@/lib/content";
import { BrandBar } from "@/app/Studio";
import { Words } from "@/app/motion";
import { StudyGallery, StudyShowcase } from "./Gallery";
import StudyMotion from "./StudyMotion";

const framesOf = (p: { shots?: string[]; media: { type: string; stills?: string[] } }) =>
  p.shots?.length ? p.shots : p.media.type === "still" ? p.media.stills ?? [] : [];

const stillSrc = (n: string) => (/^https?:\/\//.test(n) ? n : `/assets/media/stills/${n}.jpg`);

export async function generateStaticParams() {
  const { work } = await getContent();
  return work.projects.filter((p) => !p.hidden).map((p) => ({ slug: p.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const content = await getContent();
  const p = content.work.projects.find((x) => x.id === slug && !x.hidden);
  if (!p) return { title: "Not found" };

  const title = `${p.title} — ${content.site.name}`;
  const description = p.case?.problem?.slice(0, 180) ?? p.story.slice(0, 180);
  // A case study is previewed with its own first screen; else the site's card.
  const first = framesOf(p)[0];
  const image = first
    ? { url: stillSrc(first), alt: `${p.title} — screen` }
    : { url: "/assets/media/og-studio.png", width: 1200, height: 630, alt: content.site.title };
  return {
    title,
    description,
    alternates: { canonical: `/work/${p.id}` },
    openGraph: { title, description, type: "article", url: `/work/${p.id}`, images: [image] },
    twitter: { card: "summary_large_image", images: [image.url] },
  };
}

export default async function Study({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const content = await getContent();
  const visible = content.work.projects.filter((p) => !p.hidden);
  const i = visible.findIndex((x) => x.id === slug);
  if (i === -1) notFound();

  const p = visible[i];
  const prev = visible[(i - 1 + visible.length) % visible.length];
  const next = visible[(i + 1) % visible.length];
  const channel = content.channels.find((c) => c.id === p.ch[0]);
  const frames = framesOf(p);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: p.title,
    description: p.case?.problem ?? p.story,
    creator: { "@type": "Person", name: content.site.name },
    about: p.kind,
    ...(p.client ? { sourceOrganization: { "@type": "Organization", name: p.client } } : {}),
    ...(p.link ? { url: p.link } : {}),
  };

  const services = p.ch.map((id) => content.channels.find((c) => c.id === id)).filter((c) => c && !c.hidden);
  const host = (() => { try { return new URL(p.link).hostname.replace(/^www\./, ""); } catch { return ""; } })();
  const c = p.case;
  const pad = (n: number) => String(n + 1).padStart(2, "0");
  const thumb = (x: typeof p) => framesOf(x)[0];

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />

      <header className="study__bar">
        <Link className="study__back" href="/#work">
          <span className="mark" aria-hidden="true">{initials(content.site.name)}</span>
          ← All work
        </Link>
        <span className="study__kind">{p.kind}</span>
        <Link className="btn btn--dark" href="/#contact" style={{ height: 36 }}>Start a project</Link>
      </header>

      <main className="study" style={{ ["--c" as string]: channel?.colour ?? "#A2A8A6" }}>
        {/* ---- the opening ---- */}
        <section className="study__head">
          <p className="study__eyebrow">
            <i aria-hidden="true" />{p.client || channel?.name}
            {p.status && <span className="card__status card__status--sheet">{p.status}</span>}
          </p>
          <h1 className="study__title"><Words text={p.title} /></h1>
          <p className="study__line">{p.line}</p>
          <div className="study__cta">
            {p.link && (
              <a className="btn btn--dark btn--lg" href={p.link} target="_blank" rel="noopener" data-magnetic>
                {p.linkText || "Visit the live site"} ↗
              </a>
            )}
            <Link className="btn btn--ghost btn--lg" href="/#contact" data-magnetic>Start a project like this</Link>
          </div>
        </section>

        <StudyShowcase frames={frames} title={p.title} video={p.video} />

        {/* ---- overview beside the facts ---- */}
        <section className="study__overview">
          <div>
            <p className="study__label">Overview</p>
            <p className="study__story">{p.story}</p>
            {c?.problem && <p className="study__problem">{c.problem}</p>}
          </div>
          <dl className="study__facts">
            {p.client && <div><dt>Client</dt><dd>{p.client}</dd></div>}
            {services.length > 0 && <div><dt>Services</dt><dd>{services.map((x) => x!.name).join(", ")}</dd></div>}
            {p.meta.map((m) => <div key={m.label}><dt>{m.label}</dt><dd>{m.value}</dd></div>)}
            {host && !p.meta.some((m) => /^(live|website|site|url)$/i.test(m.label.trim())) && (
              <div><dt>Live</dt><dd><a href={p.link} target="_blank" rel="noopener">{host} ↗</a></dd></div>
            )}
          </dl>
        </section>

        {p.brand && <section className="study__section"><BrandBar project={p} /></section>}

        {/* ---- what was delivered ---- */}
        {(c?.features?.length ?? 0) > 0 && (
          <section className="study__section">
            <p className="study__label">What I delivered</p>
            <ol className="feats__list">
              {c!.features!.map((f, n) => (
                <li className={`feat${f.shot ? "" : " feat--text"}`} key={f.title} data-reveal>
                  {f.shot && (
                    <a className="feat__shot" href={stillSrc(f.shot)} target="_blank" rel="noopener" data-cursor="View">
                      <img src={stillSrc(f.shot)} alt={`${p.title}: ${f.title}`} loading="lazy" decoding="async" />
                    </a>
                  )}
                  <div className="feat__copy">
                    <span className="case__n">{pad(n)}</span>
                    <h2 className="case__sub">{f.title}</h2>
                    <p className="case__text">{f.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* ---- how it ran ---- */}
        {(c?.process.length ?? 0) > 0 && (
          <section className="study__section">
            <h2 className="study__h2">How it ran</h2>
            <ol className="ran" style={{ ["--n" as string]: cols(c!.process.length) }}>
              {c!.process.map((s, n) => (
                <li className="ran__step" key={s.title} data-reveal style={{ ["--i" as string]: n }}>
                  <span className="ran__no">{pad(n)}</span>
                  <h3 className="ran__title">{s.title}</h3>
                  <p className="ran__body">{s.body}</p>
                </li>
              ))}
            </ol>
          </section>
        )}

        {(c?.decisions.length ?? 0) > 0 && (
          <section className="study__section">
            <h2 className="study__h2">Decisions worth explaining</h2>
            <ul className="calls">
              {c!.decisions.map((d) => (
                <li className="call" key={d.title} data-reveal>
                  <h3 className="call__title">{d.title}</h3>
                  <p className="call__body">{d.body}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {c?.outcome && (
          <section className="study__section study__outcome">
            <p className="study__label">Outcome</p>
            <p className="study__result">{c.outcome}</p>
          </section>
        )}

        {frames.length > 1 && (
          <section className="study__section">
            <h2 className="study__h2">Gallery</h2>
            <StudyGallery frames={frames} title={p.title} />
          </section>
        )}

        {p.note && <p className="sheet__note study__note">{p.note}</p>}

        {/* ---- elsewhere in the work ---- */}
        <nav className="study__nav" aria-label="Other work">
          {[{ x: prev, label: "Previous" }, { x: next, label: "Next" }].map(({ x, label }) => (
            <Link className={`study__step${label === "Next" ? " study__step--next" : ""}`} href={`/work/${x.id}`} key={label}>
              <span className="study__stepimg">
                {thumb(x) ? <img src={stillSrc(thumb(x)!)} alt="" loading="lazy" /> : <span className="study__stepblank">{x.title.slice(0, 1)}</span>}
              </span>
              <span className="study__steptxt"><span>{label === "Next" ? "Next →" : "← Previous"}</span><strong>{x.title}</strong></span>
            </Link>
          ))}
        </nav>

        <section className="study__end">
          <h2 className="study__endtitle"><Words text="Want something like this?" /></h2>
          <p>Tell me what you&apos;re trying to get done and when you need it. You&apos;ll get a straight answer, and a quote.</p>
          <Link className="btn btn--dark btn--lg" href="/#contact" data-magnetic>Start a project</Link>
        </section>
      </main>

      <footer className="foot">
        <div className="foot__in">
          <span className="foot__txt">{content.footer.left}</span>
          <span className="foot__txt">{content.footer.right}</span>
        </div>
      </footer>
      <StudyMotion />
    </>
  );
}

/** Columns for the process row: never one step left alone on a line. */
const cols = (n: number) => (n <= 5 ? n : n % 3 === 0 ? 3 : 4);

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
