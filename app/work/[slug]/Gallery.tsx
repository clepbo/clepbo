"use client";

import VideoPlayer from "@/app/VideoPlayer";
import { CurvedCarousel, Lightbox, useLightbox, type Frame } from "@/app/Showcase";

const src = (n: string) => (/^https?:\/\//.test(n) ? n : `/assets/media/stills/${n}.jpg`);
const toFrames = (frames: string[], title: string): Frame[] =>
  frames.map((f, i) => ({ src: src(f), alt: `${title} — screen ${i + 1}` }));

/** The top of a case study: the screens on a curve, or the film if there is one. */
export function StudyShowcase({ frames, title, video }: { frames: string[]; title: string; video?: string }) {
  const list = toFrames(frames, title);
  const lb = useLightbox(list.length);

  if (video) {
    return (
      <section className="study__film">
        <div className="study__screen">
          <VideoPlayer video={video} poster={list[0]?.src} title={title} />
        </div>
      </section>
    );
  }
  if (!list.length) return null;
  return (
    <section className="study__showcase" aria-label={`${title} screens`}>
      {list.length === 1 ? (
        <button className="study__single" type="button" onClick={() => lb.open(0)} data-cursor="View">
          <img src={list[0].src} alt={list[0].alt} />
        </button>
      ) : (
        <CurvedCarousel frames={list} onOpen={lb.open} />
      )}
      {lb.at !== null && <Lightbox frames={list} at={lb.at} onClose={lb.close} onStep={lb.step} />}
    </section>
  );
}

/** Every screen, laid out to browse; any one opens full size. */
export function StudyGallery({ frames, title }: { frames: string[]; title: string }) {
  const list = toFrames(frames, title);
  const lb = useLightbox(list.length);
  if (list.length < 2) return null;
  return (
    <>
      <div className="gal">
        {list.map((f, i) => (
          <button
            key={f.src}
            type="button"
            className={`gal__item${i % 5 === 0 ? " gal__item--wide" : ""}`}
            onClick={() => lb.open(i)}
            data-cursor="View"
            data-reveal
            style={{ "--i": i % 3 } as React.CSSProperties}
          >
            <img src={f.src} alt={f.alt} loading="lazy" decoding="async" />
          </button>
        ))}
      </div>
      {lb.at !== null && <Lightbox frames={list} at={lb.at} onClose={lb.close} onStep={lb.step} />}
    </>
  );
}
