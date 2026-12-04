"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/* Ways to put screenshots in motion — built on the page, not exported as
   video, so they stay sharp, use the real screens and respond to a hand.
   Every one of them holds still for anyone who asks for reduced motion. */

const reduced = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export type Frame = { src: string; alt: string };

/* ============================================================
   Curved carousel — screens stand on the inside of a curve and
   drift past. Drag, swipe or use the arrows; click to enlarge.
   ============================================================ */

export function CurvedCarousel({ frames, onOpen }: { frames: Frame[]; onOpen?: (i: number) => void }) {
  const stage = useRef<HTMLDivElement | null>(null);
  const cards = useRef<(HTMLButtonElement | null)[]>([]);
  const pos = useRef(0);          // fractional index at the centre
  const vel = useRef(0);
  const drag = useRef<{ x: number; start: number; moved: boolean } | null>(null);
  const hover = useRef(false);
  const [active, setActive] = useState(0);

  // A curve needs enough cards to read as one; repeat short sets.
  const n = frames.length;
  const reps = n >= 7 ? 1 : Math.ceil(7 / Math.max(1, n));
  const deck = useMemo(
    () => Array.from({ length: n * reps }, (_, i) => ({ ...frames[i % n], at: i % n })),
    [frames, n, reps],
  );
  const m = deck.length;

  useEffect(() => {
    const el = stage.current;
    if (!el || !m) return;
    const still = reduced();
    let raf = 0, last = performance.now(), lastActive = -1;

    const layout = () => {
      const w = el.clientWidth;
      const small = w < 640;
      const cardW = small ? w * 0.74 : Math.min(620, w * 0.46);
      const step = small ? 0.78 : 0.5;                  // radians between cards
      const radius = cardW / (2 * Math.sin(step / 2)) * 1.06;
      cards.current.forEach((card, i) => {
        if (!card) return;
        let d = i - pos.current;
        d = ((d % m) + m + m / 2) % m - m / 2;            // nearest way round
        const a = d * step;
        const visible = Math.abs(a) < Math.PI * 0.62;
        card.style.width = `${cardW}px`;
        card.style.marginLeft = `${-cardW / 2}px`;
        card.style.visibility = visible ? "visible" : "hidden";
        if (!visible) return;
        const x = Math.sin(a) * radius;
        const z = (Math.cos(a) - 1) * radius;
        card.style.transform = `translate3d(${x}px, 0, ${z}px) rotateY(${-a * 0.82}rad)`;
        card.style.zIndex = String(1000 - Math.round(Math.abs(d) * 10));
        card.style.opacity = String(Math.max(0, 1 - Math.abs(a) / (Math.PI * 0.62)) ** 0.6);
        card.tabIndex = Math.abs(d) < 0.5 ? 0 : -1;
      });
      const a = ((Math.round(pos.current) % m) + m) % m;
      if (a !== lastActive) { lastActive = a; setActive(deck[a].at); }
    };

    const tick = (t: number) => {
      const dt = Math.min(64, t - last) / 1000; last = t;
      if (!drag.current) {
        if (Math.abs(vel.current) > 0.002) {
          pos.current += vel.current * dt * 60;
          vel.current *= Math.pow(0.9, dt * 60);
        } else if (!still && !hover.current) {
          pos.current += dt * 0.16;                        // the slow drift
        } else {
          // Settle on the nearest card.
          const target = Math.round(pos.current);
          pos.current += (target - pos.current) * Math.min(1, dt * 6);
        }
      }
      layout();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const ro = new ResizeObserver(layout); ro.observe(el);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [m, deck]);

  const nudge = useCallback((d: number) => { vel.current = 0; pos.current = Math.round(pos.current) + d; }, []);

  const onDown = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, start: pos.current, moved: false };
    vel.current = 0;
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || !stage.current) return;
    const dx = e.clientX - d.x;
    if (Math.abs(dx) > 6) d.moved = true;
    const prev = pos.current;
    pos.current = d.start - dx / (stage.current.clientWidth * 0.34);
    vel.current = (pos.current - prev) * 0.6;
  };
  const onUp = () => { setTimeout(() => { drag.current = null; }, 0); };

  if (!n) return null;
  return (
    <div className="curve" onPointerEnter={() => { hover.current = true; }} onPointerLeave={() => { hover.current = false; onUp(); }}>
      <div
        className="curve__stage"
        ref={stage}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        role="group"
        aria-roledescription="carousel"
        aria-label="Screens"
      >
        {deck.map((f, i) => (
          <button
            key={i}
            type="button"
            className="curve__card"
            ref={(el) => { cards.current[i] = el; }}
            onClick={() => { if (!drag.current?.moved) onOpen?.(f.at); }}
            aria-label={`Enlarge: ${f.alt}`}
            data-cursor="View"
          >
            <span className="curve__bar"><i /><i /><i /></span>
            <img src={f.src} alt={f.alt} draggable={false} loading={i < 3 ? "eager" : "lazy"} decoding="async" />
          </button>
        ))}
      </div>
      <div className="curve__ctrl">
        <button type="button" className="curve__arrow" onClick={() => nudge(-1)} aria-label="Previous screen">←</button>
        <span className="curve__count" aria-live="polite">{String(active + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}</span>
        <button type="button" className="curve__arrow" onClick={() => nudge(1)} aria-label="Next screen">→</button>
      </div>
    </div>
  );
}

/* ============================================================
   Tilted wall — columns of screens on a leaning plane, sliding
   past each other in opposite directions.
   ============================================================ */

export function TiltWall({
  items, onPick,
}: { items: (Frame & { id?: string })[]; onPick?: (id: string) => void }) {
  if (items.length < 4) return null;
  const cols = 5;
  const columns = Array.from({ length: cols }, (_, c) =>
    Array.from({ length: Math.max(4, Math.ceil(items.length / cols) + 2) }, (_, r) => items[(c * 3 + r * 2) % items.length]),
  );
  return (
    <div className="wall" aria-hidden="true">
      <div className="wall__plane">
        {columns.map((col, c) => (
          <div className={`wall__col${c % 2 ? " wall__col--down" : ""}`} key={c} style={{ "--d": `${46 + c * 7}s` } as React.CSSProperties}>
            {[0, 1].map((dup) => (
              <div className="wall__set" key={dup}>
                {col.map((it, r) => (
                  <button
                    type="button"
                    tabIndex={-1}
                    className="wall__tile"
                    key={`${dup}-${r}`}
                    onClick={() => it.id && onPick?.(it.id)}
                    data-cursor={it.id ? "Open" : undefined}
                  >
                    <img src={it.src} alt="" loading="lazy" decoding="async" draggable={false} />
                  </button>
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================
   Card deck — the current screen sits on a stack and the next
   one is dealt over it.
   ============================================================ */

export function Deck({ frames, at, onOpen }: { frames: Frame[]; at: number; onOpen?: (i: number) => void }) {
  const n = frames.length;
  if (!n) return null;
  return (
    <div className="deck">
      {frames.map((f, i) => {
        const depth = (i - at + n) % n;               // 0 is on top
        return (
          <button
            key={f.src}
            type="button"
            className="deck__card"
            style={{ "--k": depth, zIndex: n - depth } as React.CSSProperties}
            aria-hidden={depth !== 0}
            tabIndex={depth === 0 ? 0 : -1}
            onClick={() => onOpen?.(i)}
            aria-label={`Enlarge: ${f.alt}`}
          >
            <img src={f.src} alt={depth === 0 ? f.alt : ""} loading={depth < 3 ? "eager" : "lazy"} decoding="async" />
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================
   Lightbox
   ============================================================ */

export function Lightbox({
  frames, at, onClose, onStep,
}: { frames: Frame[]; at: number; onClose: () => void; onStep: (d: number) => void }) {
  const close = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    close.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") onStep(1);
      else if (e.key === "ArrowLeft") onStep(-1);
    };
    document.addEventListener("keydown", key);
    document.body.classList.add("is-locked");
    return () => { document.removeEventListener("keydown", key); document.body.classList.remove("is-locked"); };
  }, [onClose, onStep]);

  const f = frames[at];
  if (!f) return null;
  return (
    <div className="lb" role="dialog" aria-modal="true" aria-label={f.alt}>
      <div className="lb__scrim" onClick={onClose} />
      <figure className="lb__fig" key={at}>
        <img src={f.src} alt={f.alt} />
        <figcaption>{String(at + 1).padStart(2, "0")} / {String(frames.length).padStart(2, "0")}</figcaption>
      </figure>
      <button className="lb__close" type="button" onClick={onClose} ref={close} aria-label="Close">×</button>
      {frames.length > 1 && (
        <>
          <button className="lb__nav lb__nav--prev" type="button" onClick={() => onStep(-1)} aria-label="Previous">←</button>
          <button className="lb__nav lb__nav--next" type="button" onClick={() => onStep(1)} aria-label="Next">→</button>
        </>
      )}
    </div>
  );
}

/** A lightbox's open/step state for a set of frames. */
export function useLightbox(count: number) {
  const [at, setAt] = useState<number | null>(null);
  const open = useCallback((i: number) => setAt(i), []);
  const close = useCallback(() => setAt(null), []);
  const step = useCallback((d: number) => setAt((v) => (v === null ? v : (v + d + count) % count)), [count]);
  return { at, open, close, step };
}
