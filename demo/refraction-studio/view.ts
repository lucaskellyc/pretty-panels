import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MutableRefObject, type RefObject } from 'react';

/**
 * Fitting content into a box, and the view gestures on top of it — trackpad
 * pan, pinch zoom about the pointer, touch pan and pinch, and a way back to
 * the fit.
 *
 * From Pillotalk Studio (pretty-panels demo/pillotalk-studio/view.ts), with `fit` and `setView`
 * exposed so the stage can frame a single artboard.
 */

/** Fraction of the free area the content fills, leaving a margin around it. */
const FIT_MARGIN = 0.92;
/** e-folds of zoom per pixel of pinch. */
const ZOOM_SPEED = 0.01;
/** Wheel delta honoured in one event, so a mouse notch can't jump an order of
 *  magnitude at a time. */
const ZOOM_STEP_CAP = 24;
/** Zoom bounds, in multiples of the fit zoom. */
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 64;
/** deltaMode 1 is lines, not pixels — mice in some configurations. */
const LINE_PX = 16;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The user's view on top of the fit: a zoom multiplier and a pan in screen
 *  pixels. Zoom is relative to the fit, so a window resize re-fits underneath
 *  the gesture instead of fighting it. */
export interface View {
  zoom: number;
  x: number;
  y: number;
}

const FIT_VIEW: View = { zoom: 1, x: 0, y: 0 };

/** What lies over the framed room's edges — open plates — in screen pixels.
 *  The locked camera fits the content into what they leave. */
export interface Insets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const NO_INSETS: Insets = { left: 0, right: 0, top: 0, bottom: 0 };
/** The locked camera's move when a plate opens or closes: the plate's own
 *  scale-out (--dur-slow, --ease-out). */
const ROOM_MS = 240;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

/** `room`, eased: a plate opening moves the locked camera with it rather than
 *  cutting. A resize doesn't change the insets, so it still lands at once. */
function useEasedInsets(room: Insets): Insets {
  const [shown, setShown] = useState(room);
  const shownRef = useRef(shown);
  shownRef.current = shown;
  const { left, right, top, bottom } = room;
  useEffect(() => {
    const from = shownRef.current;
    const to = { left, right, top, bottom };
    if (from.left === left && from.right === right && from.top === top && from.bottom === bottom) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShown(to);
      return;
    }
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / ROOM_MS);
      const k = easeOut(t);
      const mix = (a: number, b: number) => a + (b - a) * k;
      setShown(t < 1 ? { left: mix(from.left, left), right: mix(from.right, right), top: mix(from.top, top), bottom: mix(from.bottom, bottom) } : to);
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [left, right, top, bottom]);
  return shown;
}

export interface FitView {
  ref: RefObject<HTMLDivElement>;
  /** Screen pixels per content unit at the fit. */
  fit: number;
  /** Screen pixels per content unit: the fit, times the user's zoom. */
  scale: number;
  box: { width: number; height: number };
  /** How far the box runs on down under the timeline: drawn on, not framed in. */
  under: number;
  view: View;
  offFit: boolean;
  /** The camera is held at the fit — centred and zoomed to fit in the room the
   *  open plates leave — and no gesture moves it. */
  locked: boolean;
  reset: () => void;
  pan: (dx: number, dy: number) => void;
  setView: (view: View) => void;
  /** Set by the stage: asked on each touch's press whether the stage takes it
   *  (a finger on a metaball drags the metaball). A taken touch neither pans nor
   *  pinches, and while one is down no other touch does either. */
  grab: MutableRefObject<((e: PointerEvent) => boolean) | null>;
}

export function useFitView(
  width: number,
  height: number,
  under = 0,
  locked = false,
  room: Insets = NO_INSETS,
): FitView {
  const ref = useRef<HTMLDivElement>(null);
  // Read by the native gesture listeners, which are bound once.
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  // For the gestures, which pin about the framed room's centre.
  const underRef = useRef(under);
  underRef.current = under;
  const [fit, setFit] = useState(1);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [view, setViewState] = useState<View>(FIT_VIEW);
  const grab = useRef<((e: PointerEvent) => boolean) | null>(null);
  // Locking drops whatever the gestures had done, so unlocking starts at the fit.
  useEffect(() => {
    if (locked) setViewState(FIT_VIEW);
  }, [locked]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || width <= 0 || height <= 0) return;
    const measure = () => {
      const b = el.getBoundingClientRect();
      if (b.width === 0 || b.height <= under) return;
      setFit(Math.min(b.width / width, (b.height - under) / height) * FIT_MARGIN);
      setBox((prev) =>
        prev.width === b.width && prev.height === b.height ? prev : { width: b.width, height: b.height },
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height, under]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Native and non-passive: React's onWheel is passive, and without
    // preventDefault Chromium runs page zoom and swipe navigation underneath.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (lockedRef.current) return;
      const b = el.getBoundingClientRect();
      const cx = b.left + b.width / 2;
      const cy = b.top + (b.height - underRef.current) / 2;
      const unit = e.deltaMode === 1 ? LINE_PX : 1;
      // macOS synthesises a ctrl-wheel for a trackpad pinch; ⌘ is the mouse
      // equivalent. Everything else is a two-finger pan.
      const zooming = e.ctrlKey || e.metaKey;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      const { clientX, clientY } = e;

      setViewState((v) => {
        if (!dx && !dy) return v;
        if (!zooming) return { ...v, x: v.x - dx, y: v.y - dy };
        const step = clamp(dy, -ZOOM_STEP_CAP, ZOOM_STEP_CAP);
        const zoom = clamp(v.zoom * Math.exp(-step * ZOOM_SPEED), MIN_ZOOM, MAX_ZOOM);
        // Pin the point under the pointer.
        const ratio = zoom / v.zoom;
        const ox = clientX - cx - v.x;
        const oy = clientY - cy - v.y;
        return { zoom, x: v.x + ox * (1 - ratio), y: v.y + oy * (1 - ratio) };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // Touch: one finger pans, two pinch about their midpoint and pan with it.
  // Anywhere on the stage, artboards included — the stages themselves only
  // turn a touch that never travels into a tap.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const touches = new Map<number, { x: number; y: number }>();
    const taken = new Set<number>();
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || taken.size) return;
      if (!touches.size && grab.current?.(e)) taken.add(e.pointerId);
      else touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    };
    const move = (e: PointerEvent) => {
      const t = touches.get(e.pointerId);
      if (!t || lockedRef.current) return;
      if (touches.size === 1) {
        const dx = e.clientX - t.x;
        const dy = e.clientY - t.y;
        t.x = e.clientX;
        t.y = e.clientY;
        setViewState((v) => (dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v));
        return;
      }
      const [a, b] = touches.values();
      const mid0 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const d0 = Math.hypot(a.x - b.x, a.y - b.y);
      t.x = e.clientX;
      t.y = e.clientY;
      const mid1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const d1 = Math.hypot(a.x - b.x, a.y - b.y);
      if (!d0) return;
      const box = el.getBoundingClientRect();
      const cx = box.left + box.width / 2;
      const cy = box.top + (box.height - underRef.current) / 2;
      setViewState((v) => {
        const zoom = clamp(v.zoom * (d1 / d0), MIN_ZOOM, MAX_ZOOM);
        // Pin the point under the fingers, then follow them.
        const ratio = zoom / v.zoom;
        const ox = mid0.x - cx - v.x;
        const oy = mid0.y - cy - v.y;
        return {
          zoom,
          x: v.x + ox * (1 - ratio) + (mid1.x - mid0.x),
          y: v.y + oy * (1 - ratio) + (mid1.y - mid0.y),
        };
      });
    };
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      taken.delete(e.pointerId);
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
  }, []);

  const reset = useCallback(() => setViewState(FIT_VIEW), []);
  const pan = useCallback(
    (dx: number, dy: number) =>
      !lockedRef.current && setViewState((v) => (dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v)),
    [],
  );
  const setView = useCallback(
    (next: View) => !lockedRef.current && setViewState({ ...next, zoom: clamp(next.zoom, MIN_ZOOM, MAX_ZOOM) }),
    [],
  );

  // Locked, the fit is the view from the first render, before the effect above
  // lands — refitted into the room the open plates leave, which the unlocked
  // fit ignores (opening a plate mustn't rescale a view the user set up).
  const inset = useEasedInsets(room);
  const shown = locked ? lockedView(width, height, box, under, fit, inset) : view;
  return {
    ref,
    fit,
    scale: fit * shown.zoom,
    box,
    under,
    view: shown,
    offFit: !locked && (shown.zoom !== 1 || shown.x !== 0 || shown.y !== 0),
    locked,
    reset,
    pan,
    setView,
    grab,
  };
}

/** The locked camera's view: the content fitted into the framed room less the
 *  insets, and centred in what's left. A room too cramped to frame anything
 *  keeps the plain fit. */
function lockedView(width: number, height: number, box: { width: number; height: number }, under: number, fit: number, inset: Insets): View {
  const w = box.width - inset.left - inset.right;
  const h = box.height - under - inset.top - inset.bottom;
  if (w <= 0 || h <= 0 || width <= 0 || height <= 0 || !fit) return FIT_VIEW;
  const zoom = (Math.min(w / width, h / height) * FIT_MARGIN) / fit;
  return { zoom, x: (inset.left - inset.right) / 2, y: (inset.top - inset.bottom) / 2 };
}

/** Travel under which a touch is a tap rather than the start of a pan. */
const TAP_SLOP = 8;

interface TouchLike {
  type: string;
  pointerType: string;
  pointerId: number;
  clientX: number;
  clientY: number;
  target: EventTarget;
}

/**
 * A stage's taps. Touch pans and pinches belong to useFitView, so a stage
 * hands its touches here instead of acting on the press: `onTap` runs on the
 * lift, for a touch that never travelled and had no second finger join it.
 * Each handler returns whether the event was a touch, and so taken.
 */
export function useTouchTap(onTap: (target: Element) => void) {
  const tap = useRef<{ id: number; x: number; y: number; target: Element; live: boolean } | null>(null);
  const handle = useRef(onTap);
  handle.current = onTap;
  return {
    down(e: TouchLike) {
      if (e.pointerType !== 'touch') return false;
      if (tap.current) tap.current.live = false;
      else tap.current = { id: e.pointerId, x: e.clientX, y: e.clientY, target: e.target as Element, live: true };
      return true;
    },
    move(e: TouchLike) {
      const t = tap.current;
      if (e.pointerType !== 'touch') return false;
      if (t && t.id === e.pointerId && Math.hypot(e.clientX - t.x, e.clientY - t.y) > TAP_SLOP) t.live = false;
      return true;
    },
    up(e: TouchLike) {
      if (e.pointerType !== 'touch') return false;
      const t = tap.current;
      if (t && t.id === e.pointerId) {
        tap.current = null;
        // A cancelled touch (the browser took it) is never a tap.
        if (t.live && e.type !== 'pointercancel') handle.current(t.target);
      }
      return true;
    },
  };
}
