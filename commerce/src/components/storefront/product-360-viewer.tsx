'use client';

import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Pause, Play, Rotate3d } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';

import { normalizeFrames } from '@/lib/spin-frames';
import { cn } from '@/lib/utils';

import { sfButton } from './storefront-primitives';

/**
 * D-177 Step 2 — the 360° product viewer.
 *
 * No WebGL, no 3D library, no canvas render loop: it swaps one `<img>` between
 * preloaded frames, which is what keeps a phone at 60 fps and the bundle small.
 * A pointer drag, a touch swipe, the step buttons, the arrow keys and the
 * optional auto-rotation all end in the same `showFrame` path.
 *
 * Inertia: a release with speed keeps the turn going on an animation frame and
 * decays it smoothly (`FRICTION_PER_MS`); a release without speed stops at once.
 * Wrapping: the frame index is always taken modulo the sequence length, so the
 * last frame flows into the first (and back) without an edge.
 *
 * Touch: `touch-action: none` on the stage plus a non-passive `touchmove`
 * listener that calls `preventDefault()` stops the page from scrolling while a
 * thumb spins the garment. The rest of the page still scrolls normally.
 *
 * Layout stability: the stage is a fixed 4:5 box (matching the gallery and the
 * quiet editorial card) and every frame is absolutely positioned inside it, so
 * loading, dragging and frame changes cannot move the page (CLS stays 0).
 *
 * Frames: pass `frames` (16–36 URLs is the intended range, up to 36 are used).
 * Only real product-specific or merchant-uploaded frames are accepted. Without
 * at least two usable frames the viewer renders nothing; the parent hides the
 * 360° tab instead of showing generated or unrelated fallback frames.
 */

const AUTOPLAY_MS = 110;
/** One full horizontal drag across the stage advances this many turns. */
const DRAG_TURNS = 1;
/** Exponential velocity decay per millisecond while coasting after release. */
const FRICTION_PER_MS = 0.0045;
/** Inertia stops below this many frames per millisecond. */
const MIN_INERTIA_VELOCITY = 0.003;
/** Starting coast speed is clamped to this many frames per millisecond. */
const MAX_INERTIA_VELOCITY = 0.1;
/** A pointer that rested this long before release does not fling. */
const FLING_IDLE_MS = 90;
/** Release speed (px per ms) below which no inertia starts. */
const MIN_FLING_PX_PER_MS = 0.12;

export function Product360Viewer({
  title,
  colorLabel,
  frames,
}: {
  title: string;
  colorLabel: string | null;
  frames: readonly string[];
}) {
  const sequence = useMemo(() => normalizeFrames(frames), [frames]);
  const total = sequence.length;

  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [touched, setTouched] = useState(false);
  const [ready, setReady] = useState(false);
  const [loadedCount, setLoadedCount] = useState(0);
  /** Phone-friendly fullscreen: the viewer fills the viewport, Escape leaves. */
  const [expanded, setExpanded] = useState(false);

  const indexRef = useRef(0);
  const widthRef = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const pendingRef = useRef(0);
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    lastX: 0,
    lastTime: 0,
    lastMoveAt: 0,
    velocity: 0,
    carry: 0,
  });
  const inertiaRef = useRef({ raf: 0, last: 0, velocity: 0, carry: 0 });

  /**
   * The only place the frame changes. It writes the ref first so a burst of
   * pointer moves can read the newest value without waiting for a render, and
   * modulo keeps the sequence seamless in both directions.
   */
  const showFrame = useCallback(
    (next: number) => {
      const wrapped = ((next % total) + total) % total;
      if (wrapped === indexRef.current) {
        return;
      }
      indexRef.current = wrapped;
      setIndex(wrapped);
    },
    [total],
  );

  const step = useCallback((direction: 1 | -1) => showFrame(indexRef.current + direction), [showFrame]);

  const stopInertia = useCallback(() => {
    const inertia = inertiaRef.current;
    if (inertia.raf !== 0) {
      cancelAnimationFrame(inertia.raf);
    }
    inertia.raf = 0;
    inertia.velocity = 0;
    inertia.carry = 0;
  }, []);

  const startInertia = useCallback(
    (velocity: number) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        return;
      }
      stopInertia();
      const inertia = inertiaRef.current;
      inertia.velocity = Math.max(-MAX_INERTIA_VELOCITY, Math.min(MAX_INERTIA_VELOCITY, velocity));
      inertia.last = performance.now();
      inertia.carry = 0;

      const tick = (now: number) => {
        const dt = Math.min(64, Math.max(0, now - inertia.last));
        inertia.last = now;
        if (dt === 0) {
          inertia.raf = requestAnimationFrame(tick);
          return;
        }
        inertia.velocity *= Math.exp(-FRICTION_PER_MS * dt);
        inertia.carry += inertia.velocity * dt;
        const whole = Math.trunc(inertia.carry);
        if (whole !== 0) {
          inertia.carry -= whole;
          showFrame(indexRef.current - whole);
        }
        if (Math.abs(inertia.velocity) < MIN_INERTIA_VELOCITY) {
          inertia.raf = 0;
          inertia.velocity = 0;
          inertia.carry = 0;
          return;
        }
        inertia.raf = requestAnimationFrame(tick);
      };
      inertia.raf = requestAnimationFrame(tick);
    },
    [showFrame, stopInertia],
  );

  // Preload: the first frame gates the spinner; the rest load quietly one by
  // one, because a burst of 24 requests competes with the PDP's own images.
  useEffect(() => {
    // The parent keys this component by colour, so a new sequence means a new
    // mount: initial state (not loaded) is already correct here.
    let cancelled = false;

    const load = (src: string) =>
      new Promise<void>((resolve) => {
        const image = new Image();
        image.onload = () => resolve();
        image.onerror = () => resolve();
        image.src = src;
      });

    const first = sequence[0];
    if (!first) {
      return undefined;
    }

    void load(first).then(() => {
      if (cancelled) {
        return;
      }
      setReady(true);
      setLoadedCount(1);

      let cursor = 1;
      const loadNext = () => {
        if (cancelled || cursor >= sequence.length) {
          return;
        }
        const current = sequence[cursor];
        cursor += 1;
        if (!current) {
          loadNext();
          return;
        }
        void load(current).then(() => {
          if (cancelled) {
            return;
          }
          setLoadedCount((count) => Math.min(sequence.length, count + 1));
          window.setTimeout(loadNext, 16);
        });
      };
      window.setTimeout(loadNext, 60);
    });

    return () => {
      cancelled = true;
    };
  }, [sequence]);

  // Auto-rotation. A timer, not a render loop: one state change per tick.
  useEffect(() => {
    if (!playing || dragging || !ready) {
      return undefined;
    }
    const timer = window.setInterval(() => {
      setIndex((current) => {
        const next = (current + 1) % total;
        indexRef.current = next;
        return next;
      });
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [playing, dragging, ready, total]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) {
      return undefined;
    }
    const measure = () => {
      widthRef.current = stage.clientWidth;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  // Touch: stop the page from scrolling while a finger spins the garment.
  // React's synthetic touch listeners cannot be made non-passive, so this one
  // is attached directly with `{ passive: false }`.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) {
      return undefined;
    }
    const blockScroll = (event: TouchEvent) => {
      if (event.cancelable) {
        event.preventDefault();
      }
    };
    stage.addEventListener('touchmove', blockScroll, { passive: false });
    return () => stage.removeEventListener('touchmove', blockScroll);
  }, []);

  function flushCarry() {
    if (pendingRef.current !== 0) {
      cancelAnimationFrame(pendingRef.current);
      pendingRef.current = 0;
    }
    const drag = dragRef.current;
    const whole = Math.trunc(drag.carry);
    if (whole !== 0) {
      drag.carry -= whole;
      showFrame(indexRef.current - whole);
    }
  }

  function onPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }
    // A second finger during a spin must not restart the drag or jump frames.
    if (dragRef.current.active) {
      return;
    }
    stopInertia();
    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      lastX: event.clientX,
      lastTime: performance.now(),
      lastMoveAt: performance.now(),
      velocity: 0,
      carry: 0,
    };
    setDragging(true);
    setTouched(true);
    setPlaying(false);
    try {
      // A pointer capture keeps a fast drag alive after the cursor leaves the
      // stage. It is an enhancement, not a requirement — some engines throw for
      // a pointer they no longer consider active, and the drag still works.
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Ignore: rotation continues from the pointer events on the stage.
    }
  }

  function onPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    if (!drag.active || event.pointerId !== drag.pointerId) {
      return;
    }
    const width = widthRef.current || 1;
    const dx = event.clientX - drag.lastX;
    const now = performance.now();
    const dt = Math.max(1, now - drag.lastTime);
    // Smoothed velocity in pixels per millisecond, used only on release.
    drag.velocity = drag.velocity * 0.6 + (dx / dt) * 0.4;
    drag.lastX = event.clientX;
    drag.lastTime = now;
    drag.lastMoveAt = now;
    drag.carry += (dx / width) * total * DRAG_TURNS;

    // One render per animation frame at most: pointermove can fire faster than
    // the display refreshes on a high-rate touch panel.
    if (pendingRef.current !== 0) {
      return;
    }
    pendingRef.current = requestAnimationFrame(() => {
      pendingRef.current = 0;
      flushCarry();
    });
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>, fling: boolean) {
    const drag = dragRef.current;
    if (!drag.active || event.pointerId !== drag.pointerId) {
      return;
    }
    flushCarry();
    const idleFor = performance.now() - drag.lastMoveAt;
    const speed = drag.velocity;
    drag.active = false;
    drag.pointerId = -1;
    drag.carry = 0;
    drag.velocity = 0;
    setDragging(false);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore: the capture was never taken, or already released.
    }
    if (fling && idleFor <= FLING_IDLE_MS && Math.abs(speed) >= MIN_FLING_PX_PER_MS) {
      const width = widthRef.current || 1;
      startInertia((speed / width) * total * DRAG_TURNS);
    }
  }

  useEffect(
    () => () => {
      if (pendingRef.current !== 0) {
        cancelAnimationFrame(pendingRef.current);
      }
      if (inertiaRef.current.raf !== 0) {
        cancelAnimationFrame(inertiaRef.current.raf);
      }
    },
    [],
  );

  // Fullscreen keeps the page still underneath and lets Escape close it, so it
  // behaves like the dialogs elsewhere on the storefront.
  useEffect(() => {
    if (!expanded) {
      return undefined;
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExpanded(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [expanded]);

  const label = colorLabel ? `${title} — رنگ ${colorLabel}` : title;
  const hintHidden = touched || playing;

  // All hooks above run unconditionally; a product with fewer than two real
  // frames has no 360° view to render.
  if (sequence.length < 2) {
    return null;
  }

  return (
    <div className={cn('flex flex-col gap-4', expanded && 'sf-viewer-expanded')}>
      <div className="sf-studio">
        <div className="sf-studio-inner">
      <div
        ref={stageRef}
        role="group"
        aria-roledescription="نمای ۳۶۰ درجه"
        aria-label={`نمای ۳۶۰ درجه ${label}`}
        tabIndex={0}
        data-spin-stage
        className={cn(
          'relative aspect-[4/5] w-full touch-none select-none overflow-hidden rounded-sf bg-sf-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-ink',
          dragging ? 'cursor-grabbing' : 'cursor-grab',
        )}
        style={{ touchAction: 'none' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => endDrag(event, true)}
        onPointerCancel={(event) => endDrag(event, false)}
        onPointerLeave={(event) => endDrag(event, false)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft') {
            event.preventDefault();
            stopInertia();
            setTouched(true);
            setPlaying(false);
            step(1);
          } else if (event.key === 'ArrowRight') {
            event.preventDefault();
            stopInertia();
            setTouched(true);
            setPlaying(false);
            step(-1);
          } else if (event.key === 'Home') {
            event.preventDefault();
            stopInertia();
            setTouched(true);
            showFrame(0);
          } else if (event.key === 'End') {
            event.preventDefault();
            stopInertia();
            setTouched(true);
            showFrame(total - 1);
          }
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- frames are merchant-uploaded or resolved catalog URLs; the media host is still an open owner decision (D-172 G-5). */}
        <img
          src={sequence[index]}
          alt=""
          width={600}
          height={750}
          draggable={false}
          decoding="async"
          className="pointer-events-none absolute inset-0 size-full object-contain"
          onDragStart={(event) => event.preventDefault()}
        />

        {/* The number keeps the Latin machine face, but the POSITION stays on
            the wrapper: `.sf-code` sets `direction: ltr`, which would turn
            `end-3` into the right edge. */}
        <span className="absolute top-3 end-3 rounded-sf-pill bg-sf-ink/80 px-2 py-1 text-[0.625rem] text-sf-ink-inverse">
          <span className="sf-code">
            {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </span>
        </span>

        {!ready ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-sf-muted/95">
            <span
              aria-hidden="true"
              className="size-8 animate-spin rounded-full border-2 border-sf-edge-strong border-t-sf-ink motion-reduce:animate-none"
            />
            <p role="status" className="text-sf-caption text-sf-ink-muted">
              در حال آماده‌سازی نمای ۳۶۰ درجه…
            </p>
          </div>
        ) : null}

        {/* First-load drag hint: stays mounted so it can fade cleanly once the
            shopper touches, drags, scrubs, uses the keyboard or starts auto-spin.
            Decorative — the same instruction is in the sr-only paragraph below. */}
        {ready ? (
          <span
            aria-hidden="true"
            data-spin-hint
            data-hidden={hintHidden ? 'true' : 'false'}
            className={cn(
              'sf-spin-hint pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-2 bg-linear-to-t from-sf-surface/90 to-transparent px-3 pb-3 pt-8 text-sf-caption text-sf-ink-muted transition-opacity duration-500 ease-out motion-reduce:transition-none',
              hintHidden ? 'opacity-0' : 'opacity-100',
            )}
          >
            <Rotate3d aria-hidden="true" size={15} />
            برای چرخش بکشید
          </span>
        ) : null}
      </div>
        </div>

        {/* Film-strip scrub: a second, fluid way into the same `showFrame` path. */}
        <div className="mt-3 flex items-center gap-3 px-1 pb-0.5">
          <span className="sf-eyebrow sf-eyebrow-latin shrink-0 text-[0.5625rem] text-sf-ink-muted">
            Spin
          </span>
          <input
            type="range"
            name="spinFrame"
            autoComplete="off"
            className="sf-scrub"
            min={0}
            max={total - 1}
            step={1}
            value={index}
            disabled={!ready}
            aria-label="چرخش قاب"
            aria-valuetext={`قاب ${String(index + 1)} از ${String(total)}`}
            style={{ '--sf-scrub-progress': `${String((index / Math.max(total - 1, 1)) * 100)}%` } as CSSProperties}
            onChange={(event) => {
              stopInertia();
              setTouched(true);
              setPlaying(false);
              showFrame(Number(event.target.value));
            }}
          />
          <span className="sf-code shrink-0 text-[0.6875rem] text-sf-ink-muted">
            {String(index + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={sfButton.icon}
            aria-label="قاب قبلی"
            disabled={!ready}
            onClick={() => {
              stopInertia();
              setTouched(true);
              setPlaying(false);
              step(-1);
            }}
          >
            <ChevronRight aria-hidden="true" size={16} />
          </button>
          <button
            type="button"
            className={sfButton.icon}
            aria-label="قاب بعدی"
            disabled={!ready}
            onClick={() => {
              stopInertia();
              setTouched(true);
              setPlaying(false);
              step(1);
            }}
          >
            <ChevronLeft aria-hidden="true" size={16} />
          </button>
          <button
            type="button"
            className={sfButton.compact}
            aria-pressed={playing}
            disabled={!ready}
            onClick={() => {
              stopInertia();
              setTouched(true);
              setPlaying((current) => !current);
            }}
          >
            {playing ? (
              <Pause aria-hidden="true" size={16} />
            ) : (
              <Play aria-hidden="true" size={16} />
            )}
            {playing ? 'توقف چرخش' : 'چرخش خودکار'}
          </button>
          <button
            type="button"
            className={sfButton.compact}
            aria-pressed={expanded}
            onClick={() => setExpanded((current) => !current)}
          >
            {expanded ? (
              <Minimize2 aria-hidden="true" size={16} />
            ) : (
              <Maximize2 aria-hidden="true" size={16} />
            )}
            {expanded ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه'}
          </button>
        </div>

        <p className="text-sf-caption text-sf-ink-muted">
          {ready && loadedCount < total
            ? `آماده‌سازی قاب‌ها… ${String(loadedCount)}/${String(total)}`
            : 'بکشید یا از کلیدهای جهت‌دار استفاده کنید.'}
        </p>
      </div>

      <p className="sr-only">
        برای چرخش، انگشت یا نشانگر را روی تصویر بکشید. کلیدهای چپ و راست یک قاب جابه‌جا می‌شوند.
      </p>
    </div>
  );
}
