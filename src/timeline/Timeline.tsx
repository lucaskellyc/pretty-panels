import { Children, createContext, isValidElement, useContext, useId, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { Icon } from '../components/Icon';
import { Toolbar } from '../components/Toolbar';
import type { Easing, Keyframe } from './anim';
import type { TimelineController, TimelineGroup } from './controller';
import { GraphEditor, type GraphLane } from './GraphEditor';
import { ChevronDownIcon, LockIcon, LoopIcon, PauseIcon, PlayIcon, SectionChevronIcon, SkipEndIcon, SkipStartIcon } from './icons';
import { clampWindow, FULL_VIEW, rulerTicks } from './ruler';
import { frameAt, frameCount, snapToFrame, timecode } from './timecode';

/** How close (px) the pointer has to be to grab a work-area edge. */
const GRAB_PX = 7;
/** Horizontal travel that turns a press on a key into a retime. */
const RETIME_PX = 3;
// A finger is wider and less steady than a pointer: a wider reach for the
// edges, more travel before a tap on a key becomes a drag, and the slop a touch
// on the canvas may wander before it is a scrub rather than a tap (or the start
// of a vertical pan, which the browser takes — see `.pp-tl-canvas`).
const TOUCH_GRAB_PX = 18;
const TOUCH_RETIME_PX = 8;
const TOUCH_SCRUB_PX = 4;
/** Two taps this close, in ms and px, are a double-tap: fit the seeker. */
const DOUBLE_TAP_MS = 320;
const DOUBLE_TAP_PX = 24;
/** Vertical px per frame when scrubbing the timecode readout. */
const PX_PER_FRAME = 3;
/** Frames a Shift-arrow moves the folded dock's scrubber. */
const BIG_STEP = 10;
// Seeker zoom: e-folds per px of pinch, per-event cap, and line-mode wheel px.
const ZOOM_SPEED = 0.01;
const ZOOM_STEP_CAP = 24;
const LINE_PX = 16;

/** The DS timeline is driven by --t / --in / --out fractions set inline. */
const vars = (v: Record<string, number>): CSSProperties => v as CSSProperties;

/** The least finger spread a pinch measures from, so two fingers landing
 *  close together don't zoom by a huge ratio on their first move. */
const PINCH_FLOOR_PX = 40;
/** A swiped lane list keeps going, losing this much speed per ms. */
const FLING_DECAY = 0.995;

/** `touch` is a finger down on the canvas that hasn't yet moved far enough to
 *  say whether it is a scrub, a tap or a swipe through the lanes (`pan`). */
type Drag = 'scrub' | 'touch' | 'pan' | 'in' | 'out' | null;
type Edge = 'in' | 'out' | null;

/** Two fingers on the canvas. Their horizontal spread zooms the window and
 *  their midpoint pans it, keeping the moment under the midpoint under it. The
 *  rows keep their height: only time zooms. */
interface Pinch {
  mid0: number;
  dist0: number;
  anchor: number;
  seen0: number;
}

const spread = (a: number, b: number) => Math.max(PINCH_FLOOR_PX, Math.abs(a - b));

/** The dock's timeline, for the pieces inside it — the time-driven ones each
 *  subscribe to it themselves. */
const TimelineContext = createContext<TimelineController | null>(null);

function useTimeline(): TimelineController {
  const tl = useContext(TimelineContext);
  if (!tl) throw new Error('pretty-panels: timeline pieces must render inside <TimelineDock>');
  return tl;
}

/** What Delete acts on: a merged group mark (`prop: null`) or one channel's key. */
interface Selection {
  group: string;
  prop: string | null;
  t: number;
}

/** A key retime in flight, measured from where it was picked up. */
interface KeyGrab {
  group: string;
  prop: string | null;
  t0: number;
  t: number;
  x0: number;
  moved: boolean;
  /** Travel before it is a retime: more for a finger. */
  slop: number;
}

/** One mark on a group's merged lane: every channel keyed at this instant. */
interface LaneKey {
  t: number;
  ease: Easing;
  props: string[];
}

function laneKeys(group: TimelineGroup, tracks: Partial<Record<string, Keyframe[]>>): LaneKey[] {
  const byTime = new Map<number, LaneKey>();
  for (const prop of group.props) {
    for (const key of tracks[prop] ?? []) {
      const mark = byTime.get(key.t);
      if (mark) mark.props.push(prop);
      else byTime.set(key.t, { t: key.t, ease: key.ease ?? 'linear', props: [prop] });
    }
  }
  return [...byTime.values()].sort((a, b) => a.t - b.t);
}

/* ---- Time-driven pieces ---------------------------------------------------
   The only parts of the dock that change every frame during playback. Each
   subscribes to the playhead itself, so the lanes, names and graph re-render
   on edits and view changes only — never per frame.
   ------------------------------------------------------------------------- */

function PlayButton({ className }: { className?: string }) {
  const { transport, toggle } = useTimeline();
  const playing = transport.useSelect((s) => s.playing);
  return (
    <button className={`pp-tl-btn${className ? ` ${className}` : ''}`} aria-label={playing ? 'Pause' : 'Play'} aria-pressed={playing} title="Play / pause (Space)" onClick={toggle}>
      {playing ? <PauseIcon /> : <PlayIcon />}
    </button>
  );
}

function Playhead({ viewIn, span }: { viewIn: number; span: number }) {
  const { transport } = useTimeline();
  const time = transport.useSelect((s) => s.time);
  return (
    <div className="pp-tl-playhead" style={vars({ '--t': (time - viewIn) / span })}>
      <span className="pp-tl-head" />
    </div>
  );
}

/** fps · frame/total, and the timecode — which doubles as a vertical scrub control. */
function Readout() {
  const { fps: FPS, transport, anim, clock, seek } = useTimeline();
  const time = transport.useSelect((s) => s.time);
  const duration = anim.useSelect((s) => s.doc.duration);
  const grab = useRef<{ t0: number; y0: number } | null>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const end = () => {
    grab.current = null;
    setScrubbing(false);
  };
  return (
    <div className="pp-tl-readout">
      <span className="pp-tl-meta">
        {FPS} fps · {frameAt(time, FPS)}/{frameCount(duration, FPS)}
      </span>
      <span
        className={`pp-tl-time${scrubbing ? ' is-scrubbing' : ''}`}
        title="Drag up or down to scrub"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          grab.current = { t0: clock.time, y0: e.clientY };
          setScrubbing(true);
        }}
        onPointerMove={(e) => {
          const g = grab.current;
          if (!g) return;
          if (e.buttons === 0) return end();
          // Measured from the grab, so reversing lands back on the start frame.
          seek(g.t0 + (g.y0 - e.clientY) / PX_PER_FRAME / FPS);
        }}
        onPointerUp={end}
        onPointerCancel={end}
      >
        {timecode(time, FPS)}
      </span>
    </div>
  );
}

/**
 * The folded dock's seek bar, for when the lanes (the canvas's scrub surface)
 * are folded away. Press jumps the playhead, drag follows it — the whole
 * duration, not the seeker's zoomed view — with the work area shaded behind,
 * and the frame count and frame rate written across it.
 *
 * It lives in the Toolbar's `end` as a fixed-width slot, which is all the
 * fold counts, and the bar itself reaches left from there across the free
 * space up to the last item still on the bar (or the ⋯). So the scrubber fills
 * whatever the bar has spare without the fold mistaking it for content.
 */
function Scrubber() {
  const { fps: FPS, transport, anim, clock, seek, step } = useTimeline();
  const time = transport.useSelect((s) => s.time);
  const work = transport.useSelect((s) => s.work);
  const duration = anim.useSelect((s) => s.doc.duration);
  const slotRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [scrubbing, setScrubbing] = useState(false);

  // How far past its slot the track reaches, written as --reach.
  useLayoutEffect(() => {
    const slot = slotRef.current;
    const end = slot?.parentElement;
    const bar = end?.parentElement;
    if (!slot || !end || !bar) return;
    const measure = () => {
      const r = slot.getBoundingClientRect();
      if (r.width === 0) return; // expanded: the slot is display: none
      // local: rects are screen px, --reach the bar's own (a CSS zoom on the dock, as a phone layout may set).
      const scale = bar.offsetWidth ? bar.getBoundingClientRect().width / bar.offsetWidth : 1;
      // The last thing showing before `end` — folded, the ⋯ is display: none.
      let prev = end.previousElementSibling as HTMLElement | null;
      while (prev && !prev.offsetWidth) prev = prev.previousElementSibling as HTMLElement | null;
      const gap = parseFloat(getComputedStyle(bar).columnGap) || 0;
      const from = prev ? prev.getBoundingClientRect().right + gap * scale : bar.getBoundingClientRect().left;
      // The folded dock's play button, when shown, leads the slot in `end`: it
      // shifts left by the same --reach (set on `end`), so the track starts after it.
      const lead = slot.previousElementSibling as HTMLElement | null;
      // Measured off the slot, which never moves: the button's own rect already carries the shift.
      const left = lead?.offsetWidth ? r.left - (lead.offsetWidth + (parseFloat(getComputedStyle(end).columnGap) || 0)) * scale : r.left;
      end.style.setProperty('--reach', `${Math.max(0, (left - from) / scale)}px`);
    };
    const sizes = new ResizeObserver(measure);
    sizes.observe(bar);
    sizes.observe(end);
    sizes.observe(slot);
    // The fold adds and drops items (and the ⋯) without resizing the bar.
    const folds = new MutationObserver(measure);
    folds.observe(bar, { childList: true });
    measure();
    return () => {
      sizes.disconnect();
      folds.disconnect();
    };
  }, []);

  const timeFromClientX = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return clock.time;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) * duration;
  };
  const end = () => setScrubbing(false);
  const pct = (t: number) => `${Math.max(0, Math.min(1, t / duration)) * 100}%`;
  // Folded, the frame counter rides on the scrubber; the timecode stays its own capsule.
  const label = (
    <span className="pp-tl-scrub-text">
      <span className="pp-tl-scrub-frame">
        {frameAt(time, FPS)}/{frameCount(duration, FPS)}
      </span>
      <span className="pp-tl-meta">{FPS} fps</span>
    </span>
  );

  return (
    <div className="pp-tl-scrub-slot" ref={slotRef}>
      <div
        ref={trackRef}
        className={`pp-tl-scrub${scrubbing ? ' is-scrubbing' : ''}`}
        style={{ '--t': pct(time), '--in': pct(work.in), '--out': pct(work.out) } as CSSProperties}
        role="slider"
        tabIndex={0}
        aria-label="Playhead"
        aria-valuemin={0}
        aria-valuemax={duration}
        aria-valuenow={time}
        aria-valuetext={timecode(time, FPS)}
        title="Drag to scrub"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          e.currentTarget.focus({ focusVisible: false } as FocusOptions);
          setScrubbing(true);
          seek(timeFromClientX(e.clientX));
        }}
        onPointerMove={(e) => {
          if (!scrubbing) return;
          if (e.buttons === 0) return end();
          seek(timeFromClientX(e.clientX));
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onLostPointerCapture={end}
        onKeyDown={(e) => {
          const by = e.shiftKey ? BIG_STEP : 1;
          if (e.key === 'ArrowRight' || e.key === 'ArrowUp') step(by);
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') step(-by);
          else if (e.key === 'Home') seek(0);
          else if (e.key === 'End') seek(duration);
          else return;
          e.preventDefault();
        }}
      >
        <span className="pp-tl-scrub-range" />
        <span className="pp-tl-scrub-fill" />
        {label}
        {/* The same text in on-accent ink, clipped to the fill, so it flips
            color where the accent's edge crosses it (as a slider row does). */}
        <span className="pp-tl-scrub-ink" aria-hidden="true">
          {label}
        </span>
      </div>
    </div>
  );
}

/* ---- The timeline -------------------------------------------------------- */

/**
 * The timeline / seeker, ported from motion-studio (itself the woodshop design
 * system's `.tl`, re-expressed in React over the clock). Each group of scene
 * settings gets one merged lane; its twisty opens a lane per keyed channel. The
 * whole canvas scrubs, except near the work area's dashed edges (which drag)
 * and on keys (which drag to retime). Graph mode swaps the lanes for the value
 * graph of the selected group's channels.
 */
function Timeline({
  groups,
  collapsed,
  onToggleCollapsed,
  tools,
  hideWhenCollapsed,
  bodyRef,
}: {
  groups: readonly TimelineGroup[];
  collapsed: boolean;
  onToggleCollapsed: () => void;
  /** Extra buttons for the bar (record, still). */
  tools?: ReactNode;
  hideWhenCollapsed?: readonly TimelineBarItem[];
  bodyRef: React.RefObject<HTMLDivElement>;
}) {
  const tl = useTimeline();
  const { fps: FPS, transport, anim, clock, seek, setWork, goStart, goEnd, setLoop, toggleMuted, toggleLocked, setCurve, moveKeyTo } = tl;
  const laneLabel = tl.label;
  // Selections and grabs name their group by id; the controller wants the group.
  const moveKey = (id: string, prop: string | null, from: number, to: number) => {
    const g = groups.find((x) => x.id === id);
    if (g) tl.moveKey(g, prop, from, to);
  };
  const removeKey = (id: string, prop: string | null, t: number) => {
    const g = groups.find((x) => x.id === id);
    if (g) tl.removeKey(g, prop, t);
  };
  const { doc, muted, locked } = anim.use();
  const duration = doc.duration;
  // The wheel handler is bound once; it reads the length through this.
  const durationRef = useRef(duration);
  durationRef.current = duration;
  const loop = transport.useSelect((s) => s.loop);
  const work = transport.useSelect((s) => s.work);

  const canvasRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag>(null);
  const [edgeDrag, setEdgeDrag] = useState(false);
  const [overEdge, setOverEdge] = useState(false);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  const keyGrab = useRef<KeyGrab | null>(null);
  const [retiming, setRetiming] = useState(false);
  const [graph, setGraph] = useState(false);
  // The names column (the lanes' left sidebar), folded away to give the lanes
  // the dock's whole width.
  const [namesOpen, setNamesOpen] = useState(true);
  const [graphPick, setGraphGroup] = useState<string>('');
  // The graph shows the group last picked, or the first one while that is gone.
  const graphGroup = groups.some((g) => g.id === graphPick) ? graphPick : (groups[0]?.id ?? '');
  const [focusProp, setFocusProp] = useState<string | null>(null);

  // The visible window, as fractions of the duration.
  const [view, setView] = useState(FULL_VIEW);
  const viewIn = view.in * duration;
  const viewOut = view.out * duration;
  const span = Math.max(1e-6, viewOut - viewIn);
  const frac = (t: number) => (t - viewIn) / span;
  const timeAt = (f: number) => viewIn + f * span;
  const zoomed = view.in > 0 || view.out < 1;
  /** Back to the whole timeline. */
  const fitView = () => setView(FULL_VIEW);
  // The ruler's width, so a narrow one spaces its labels out (rulerTicks).
  const [rulerW, setRulerW] = useState(Infinity);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setRulerW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const ticks = useMemo(() => rulerTicks(viewIn, viewOut, duration, rulerW), [viewIn, viewOut, duration, rulerW]);

  const lanes = useMemo(
    () =>
      groups.map((group) => ({
        group,
        keys: laneKeys(group, doc.tracks),
        props: group.props
          .filter((p) => doc.tracks[p])
          .map((p) => ({ prop: p, label: laneLabel(p), keys: doc.tracks[p]! })),
      })),
    [groups, doc.tracks],
  );

  const graphLanes: GraphLane[] = useMemo(
    () => lanes.find((l) => l.group.id === graphGroup)?.props ?? [],
    [lanes, graphGroup],
  );

  /** The canvas's content box — the span the window is laid out across. */
  const metrics = (): { left: number; width: number } | null => {
    const el = canvasRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const padL = parseFloat(cs.paddingLeft) || 0;
    const width = rect.width - padL - (parseFloat(cs.paddingRight) || 0);
    return width > 0 ? { left: rect.left + padL, width } : null;
  };

  const timeFromClientX = (clientX: number): number => {
    const m = metrics();
    if (!m) return clock.time;
    return timeAt(Math.max(0, Math.min(1, (clientX - m.left) / m.width)));
  };

  const edgeAt = (clientX: number, reach = GRAB_PX): Edge => {
    const m = metrics();
    if (!m) return null;
    const x = clientX - m.left;
    const dIn = Math.abs(x - frac(work.in) * m.width);
    const dOut = Math.abs(x - frac(work.out) * m.width);
    if (dIn <= reach && dIn <= dOut) return 'in';
    if (dOut <= reach) return 'out';
    return null;
  };

  /* ---- Scrubbing + work area (under pointer capture) ----
     A mouse scrubs from the press. A finger waits: it may be a tap (which jumps
     the playhead on lift), a scrub (once it has moved sideways) or a swipe
     through the lanes (once it has moved up or down — the canvas takes every
     touch, `touch-action: none`, so a vertical pinch can't be claimed as a
     browser pan; the list is scrolled here instead). A second finger turns the
     gesture into a pinch. */

  /** Fingers on the canvas, by pointer id. */
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<Pinch | null>(null);
  /** Where a touch began, the playhead and the lane list's scroll then — a
   *  pinch puts the playhead back. */
  const touchStart = useRef<{ x: number; y: number; time: number; scroll: number } | null>(null);
  const lastTap = useRef<{ at: number; x: number } | null>(null);
  /** The swipe's last few positions, for the speed it is let go at. */
  const swipe = useRef<{ y: number; at: number }[]>([]);
  const fling = useRef(0);

  /** The body's own px per screen px — they differ under a CSS zoom on the dock. */
  const bodyScale = () => {
    const body = bodyRef.current;
    return body?.offsetHeight ? body.getBoundingClientRect().height / body.offsetHeight : 1;
  };

  const stopFling = () => cancelAnimationFrame(fling.current);
  useEffect(() => stopFling, []);

  const startFling = () => {
    const body = bodyRef.current;
    const pts = swipe.current;
    swipe.current = [];
    if (!body || pts.length < 2) return;
    const a = pts[0];
    const b = pts[pts.length - 1];
    if (b.at - a.at <= 0 || b.at - a.at > 120) return;
    let v = -((b.y - a.y) / (b.at - a.at)) / bodyScale(); // body px per ms
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      body.scrollTop += v * dt;
      v *= FLING_DECAY ** dt;
      if (Math.abs(v) > 0.02) fling.current = requestAnimationFrame(tick);
    };
    fling.current = requestAnimationFrame(tick);
  };

  const startPinch = () => {
    const m = metrics();
    const [a, b] = [...touches.current.values()];
    if (!m || a === undefined || b === undefined) return;
    // The first finger's scrub was the pinch arriving, not a seek: undo it.
    if (drag.current === 'scrub' && touchStart.current) seek(touchStart.current.time);
    drag.current = null;
    setEdgeDrag(false);
    stopFling();
    const mid0 = (a.x + b.x) / 2;
    pinch.current = { mid0, dist0: spread(a.x, b.x), anchor: timeAt((mid0 - m.left) / m.width), seen0: span };
  };

  const movePinch = () => {
    const p = pinch.current;
    const m = metrics();
    const [a, b] = [...touches.current.values()];
    if (!p || !m || a === undefined || b === undefined) return;
    const seen = p.seen0 * (p.dist0 / spread(a.x, b.x));
    const from = p.anchor - (((a.x + b.x) / 2 - m.left) / m.width) * seen;
    setView(clampWindow(from, from + seen, duration, FPS));
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || keyGrab.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const touch = e.pointerType === 'touch';
    if (touch) {
      stopFling();
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.current.size === 2) return startPinch();
      if (touches.current.size > 2) return;
    }
    const edge = edgeAt(e.clientX, touch ? TOUCH_GRAB_PX : GRAB_PX);
    if (edge) {
      drag.current = edge;
      setEdgeDrag(true);
      return;
    }
    if (touch) {
      drag.current = 'touch';
      touchStart.current = { x: e.clientX, y: e.clientY, time: clock.time, scroll: bodyRef.current?.scrollTop ?? 0 };
      return;
    }
    drag.current = 'scrub';
    setSelected(null);
    seek(timeFromClientX(e.clientX));
  };

  const endDrag = () => {
    drag.current = null;
    setEdgeDrag(false);
  };

  /** A finger lifted, or the gesture cancelled under it (`cancelled`). */
  const endTouch = (e: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    if (!touches.current.delete(e.pointerId)) return false;
    if (pinch.current) {
      // The other finger stays inert until it lifts too: carrying on as a scrub
      // from wherever it happens to be would jump the playhead.
      if (touches.current.size < 2) pinch.current = null;
      return true;
    }
    if (drag.current === 'pan' && !cancelled) startFling();
    if (drag.current === 'touch' && !cancelled) {
      // A tap: jump there — and a second one close by fits the seeker.
      setSelected(null);
      seek(timeFromClientX(e.clientX));
      const now = e.timeStamp;
      const prev = lastTap.current;
      if (prev && now - prev.at < DOUBLE_TAP_MS && Math.abs(e.clientX - prev.x) < DOUBLE_TAP_PX) {
        fitView();
        lastTap.current = null;
      } else lastTap.current = { at: now, x: e.clientX };
    }
    endDrag();
    return true;
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch' && touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch.current) return movePinch();
      if (touches.current.size > 1) return;
    }
    if (!drag.current) {
      if (e.pointerType === 'mouse') setOverEdge(!keyGrab.current && edgeAt(e.clientX) !== null);
      return;
    }
    if (e.buttons === 0) return endDrag();
    const from = touchStart.current;
    if (drag.current === 'touch' && from) {
      const dx = Math.abs(e.clientX - from.x);
      const dy = Math.abs(e.clientY - from.y);
      if (Math.max(dx, dy) < TOUCH_SCRUB_PX) return;
      drag.current = dy > dx ? 'pan' : 'scrub';
      lastTap.current = null;
      if (drag.current === 'scrub') setSelected(null);
    }
    if (drag.current === 'pan') {
      const body = bodyRef.current;
      if (!body || !from) return;
      body.scrollTop = from.scroll - (e.clientY - from.y) / bodyScale();
      swipe.current = [...swipe.current.filter((p) => e.timeStamp - p.at < 100), { y: e.clientY, at: e.timeStamp }];
      return;
    }
    const t = timeFromClientX(e.clientX);
    if (drag.current === 'scrub') return seek(t);
    // The work area never collapses: at least a frame between the marks.
    const gap = 1 / FPS;
    const snapped = snapToFrame(t, FPS);
    if (drag.current === 'in') setWork({ in: Math.min(snapped, work.out - gap), out: work.out });
    else setWork({ in: work.in, out: Math.max(snapped, work.in + gap) });
  };

  /* ---- Zoom + pan the seeker: pinch / ⌘-scroll zooms about the pointer, two
     fingers pan, double-click fits. Native + non-passive so it can
     preventDefault (React's onWheel is passive). ---- */
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const zooming = e.ctrlKey || e.metaKey;
      const unit = e.deltaMode === 1 ? LINE_PX : 1;
      const dx = e.deltaX * unit;
      const dy = e.deltaY * unit;
      // A plain vertical wheel scrolls the lane list.
      if (!zooming && Math.abs(dy) >= Math.abs(dx)) return;
      const m = metrics();
      if (!m) return;
      e.preventDefault();
      const { left, width } = m;
      const { clientX } = e;
      setView((v) => {
        const len = durationRef.current;
        const inSec = v.in * len;
        const outSec = v.out * len;
        const seen = Math.max(1e-6, outSec - inSec);
        if (!zooming) {
          const dt = (dx / width) * seen;
          return clampWindow(inSec + dt, outSec + dt, len, FPS);
        }
        const at = Math.max(0, Math.min(1, (clientX - left) / width));
        const anchor = inSec + at * seen;
        const stepd = Math.max(-ZOOM_STEP_CAP, Math.min(ZOOM_STEP_CAP, dy));
        const next = seen * Math.exp(stepd * ZOOM_SPEED);
        return clampWindow(anchor - at * next, anchor - at * next + next, len, FPS);
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  /* ---- Retiming keys ---- */

  const startKeyDrag = (e: PointerEvent<HTMLSpanElement>, group: string, prop: string | null, t: number) => {
    e.stopPropagation(); // not a scrub
    if (e.button !== 0) return;
    e.preventDefault();
    seek(t); // the playhead parks on the key either way
    if (locked.includes(group)) return;
    setSelected({ group, prop, t });
    const slop = e.pointerType === 'touch' ? TOUCH_RETIME_PX : RETIME_PX;
    keyGrab.current = { group, prop, t0: t, t, x0: e.clientX, moved: false, slop };
    setRetiming(true);
  };

  // On the window rather than under capture: a retime re-keys the diamond, so
  // React replaces the element (and any capture it held) mid-gesture.
  useEffect(() => {
    if (!retiming) return;
    const end = () => {
      keyGrab.current = null;
      setRetiming(false);
    };
    const cancel = () => {
      const g = keyGrab.current;
      end();
      if (!g?.moved || g.t === g.t0) return;
      moveKey(g.group, g.prop, g.t, g.t0);
      setSelected({ group: g.group, prop: g.prop, t: g.t0 });
      seek(g.t0);
    };
    const onMove = (e: globalThis.PointerEvent) => {
      const g = keyGrab.current;
      if (!g) return;
      if (e.buttons === 0) return end();
      const m = metrics();
      if (!m) return;
      const dx = e.clientX - g.x0;
      if (!g.moved) {
        if (Math.abs(dx) < g.slop) return; // still a click that selects
        g.moved = true;
      }
      const t = snapToFrame(Math.max(0, Math.min(duration, g.t0 + (dx / m.width) * span)), FPS);
      if (frameAt(t, FPS) === frameAt(g.t, FPS)) return;
      moveKey(g.group, g.prop, g.t, t);
      g.t = t;
      setSelected({ group: g.group, prop: g.prop, t });
      seek(t);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      cancel();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [retiming, span]);

  /* ---- Selection + delete ---- */

  const toggleExpanded = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
    setSelected((s) => (s?.group === id && s.prop !== null ? null : s));
  };

  // The selection resolved against the doc, so a delete or emptied track drops it.
  const selectionLive = useMemo(() => {
    if (!selected) return false;
    const lane = lanes.find((l) => l.group.id === selected.group);
    if (!lane) return false;
    if (selected.prop === null) return lane.keys.some((k) => k.t === selected.t);
    return lane.props.some((p) => p.prop === selected.prop && p.keys.some((k) => k.t === selected.t));
  }, [lanes, selected]);

  const isSelected = (group: string, prop: string | null, t: number) =>
    selected !== null && selected.group === group && selected.prop === prop && selected.t === t;

  // Capture phase, so a selected key claims Delete/Backspace before anything else.
  useEffect(() => {
    if (!selected || !selectionLive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      e.preventDefault();
      removeKey(selected.group, selected.prop, selected.t);
      setSelected(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [selected, selectionLive]);

  const keyMark = (group: string, prop: string | null, t: number, ease: Easing, title: string) => (
    <span
      key={t}
      className="pp-tl-key"
      data-ease={ease}
      aria-selected={isSelected(group, prop, t)}
      title={title}
      style={vars({ '--t': frac(t) })}
      onPointerDown={(e) => startKeyDrag(e, group, prop, t)}
    />
  );

  const namesId = `${useId()}-names`;
  const zoomLabel = `${(duration / span).toFixed(1)}×`;

  // Folded, the items the app asked to hide leave the bar and the ⋯ sheet alike.
  const hidden = new Set<string>(collapsed ? (hideWhenCollapsed ?? []) : []);
  const shown = (key: string) => !hidden.has(key);
  const barTools = hidden.has('tools')
    ? null
    : hidden.size === 0
      ? tools
      : Children.toArray(tools).filter((t) => !(isValidElement(t) && t.key !== null && hidden.has(String(t.key).replace(/^\.\$/, ''))));

  const focus = focusProp && graphLanes.some((l) => l.prop === focusProp) ? focusProp : (graphLanes[0]?.prop ?? null);

  return (
    <div className={`pp-tl${retiming ? ' is-retiming' : ''}`}>
      {/* local: the kit's Toolbar, folding what a narrow bar has no room for —
          the tools, then Graph, then Loop, then the transport — into a ⋯
          sheet. The timecode and the fold button are `end`, which never folds.
          The sheet opens upward, over the stage: below, the plate's own lanes
          and the window's foot would crop it. */}
      <Toolbar
        className="pp-tl-bar"
        overflow
        overflowLabel="More timeline controls"
        overflowSide="top"
        end={
          <>
          {/* Folded, play stays on the bar even once the transport is in the ⋯. */}
          {collapsed && <PlayButton className="pp-tl-end-play" />}
          <Scrubber />
          <Readout />
          <button
            className="pp-tl-btn pp-tl-collapse"
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand timeline' : 'Collapse timeline'}
            title={collapsed ? 'Expand timeline' : 'Collapse timeline'}
            onClick={onToggleCollapsed}
          >
            <SectionChevronIcon />
          </button>
          </>
        }
      >
        {shown('transport') && <div key="transport" className="pp-tl-transport">
          <button className="pp-tl-btn" aria-label="Go to start" title="Go to start" onClick={goStart}>
            <SkipStartIcon />
          </button>
          <PlayButton />
          <button className="pp-tl-btn" aria-label="Go to end" title="Go to end" onClick={goEnd}>
            <SkipEndIcon />
          </button>
        </div>}
        {shown('names') && <button
          key="names"
          className="pp-tl-btn pp-tl-chip"
          aria-expanded={namesOpen}
          aria-controls={namesId}
          aria-label={namesOpen ? 'Hide channel names' : 'Show channel names'}
          title={namesOpen ? 'Hide channel names' : 'Show channel names'}
          onClick={() => setNamesOpen((v) => !v)}
        >
          <Icon name="sidebar" size={15} />
          <span className="pp-tl-sheet-label">Names</span>
        </button>}
        {shown('loop') && <button key="loop" className="pp-tl-btn pp-tl-chip" aria-pressed={loop} aria-label="Loop the work area" title="Loop the work area" onClick={() => setLoop(!loop)}>
          <LoopIcon />
          {/* Shown only once folded into the sheet, where an icon alone says less. */}
          <span className="pp-tl-sheet-label">Loop</span>
        </button>}
        {shown('graph') && <button
          key="graph"
          className="pp-tl-btn pp-tl-chip"
          aria-pressed={graph}
          title={graph ? 'Show keyframe lanes' : 'Show the value graph'}
          onClick={() => setGraph((v) => !v)}
        >
          Graph
        </button>}
        {barTools}
      </Toolbar>

      <div className={`pp-tl-body${namesOpen ? '' : ' is-names-hidden'}`} ref={bodyRef}>
        {graph ? (
          <div className="pp-tl-names pp-tl-graph-names" id={namesId}>
            {groups.map((g) => (
              <button
                key={g.id}
                className={`pp-tl-name pp-tl-graph-group${graphGroup === g.id ? ' is-selected' : ''}`}
                aria-pressed={graphGroup === g.id}
                onClick={() => setGraphGroup(g.id)}
              >
                <span className="pp-tl-graph-text">{g.name}</span>
              </button>
            ))}
            {graphLanes.map(({ prop, label }, i) => (
              <button
                key={prop}
                className={`pp-tl-name pp-tl-graph-name${focus === prop ? ' is-selected' : ''}`}
                aria-pressed={focus === prop}
                title={`Shape ${label}`}
                onClick={() => setFocusProp(prop)}
              >
                <span className="pp-tl-graph-swatch" style={vars({ '--n': i })} />
                <span className="pp-tl-graph-text">{label}</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="pp-tl-names" id={namesId}>
            {lanes.map(({ group, props }) => {
              const open = expanded.has(group.id) && props.length > 0;
              const isMuted = muted.includes(group.id);
              const isLocked = locked.includes(group.id);
              return (
                <div key={group.id} className="pp-tl-group">
                  <div className={`pp-tl-name${isMuted ? ' is-off' : ''}${isLocked ? ' is-locked' : ''}${graphGroup === group.id ? ' is-selected' : ''}`}>
                    <button
                      className="pp-tl-twisty"
                      aria-expanded={open}
                      disabled={props.length === 0}
                      aria-label={open ? 'Hide channels' : 'Show channels'}
                      title={props.length === 0 ? 'No keyed channels' : open ? 'Hide channels' : 'Show channels'}
                      onClick={() => toggleExpanded(group.id)}
                    >
                      <ChevronDownIcon size={11} />
                    </button>
                    <button
                      className="pp-tl-dot"
                      aria-pressed={!isMuted}
                      aria-label={isMuted ? `Enable ${group.name} animation` : `Mute ${group.name} animation`}
                      title={isMuted ? 'Muted — the stage uses the static values' : 'Mute this group’s animation'}
                      onClick={() => toggleMuted(group.id)}
                    />
                    <button
                      className={`pp-tl-lock${isLocked ? ' is-on' : ''}`}
                      aria-pressed={isLocked}
                      aria-label={isLocked ? `Unlock ${group.name}` : `Lock ${group.name}`}
                      title={isLocked ? `${group.name} is locked — its keys take no edits` : `Lock ${group.name}`}
                      onClick={() => toggleLocked(group.id)}
                    >
                      <LockIcon open={!isLocked} />
                    </button>
                    <button className="pp-tl-label" title={`Select ${group.name} for the graph`} onClick={() => setGraphGroup(group.id)}>
                      {group.name}
                    </button>
                  </div>
                  <div className={`collapsible pp-tl-props${open ? '' : ' is-collapsed'}`}>
                    <div className="collapsible-clip">
                      {props.map(({ prop, label }) => (
                        <div key={prop} className="pp-tl-prop-name">
                          {label}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div
          className={`pp-tl-canvas${overEdge ? ' is-over-edge' : ''}${graph ? ' is-graph' : ''}`}
          ref={canvasRef}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endTouch(e, false) || endDrag()}
          onPointerCancel={(e) => endTouch(e, true) || endDrag()}
          onPointerLeave={() => setOverEdge(false)}
          onDoubleClick={fitView}
          role="slider"
          aria-label="Playhead"
          aria-valuemin={0}
          aria-valuemax={duration}
        >
          <div className="pp-tl-ruler">
            {ticks.map(({ t, major, label }) => (
              <span key={t} className={`pp-tl-tick${major ? ' is-major' : ''}`} style={vars({ '--t': frac(t) })}>
                {major && frac(t) < 0.985 && <i>{label}</i>}
              </span>
            ))}
          </div>

          {graph ? (
            <GraphEditor
              lanes={graphLanes}
              focus={focus}
              viewIn={viewIn}
              viewOut={viewOut}
              frac={frac}
              timeAt={timeAt}
              fps={FPS}
              duration={duration}
              onSetCurve={setCurve}
              onMoveKeyTo={moveKeyTo}
              onSelectKey={(prop, t) => {
                setFocusProp(prop);
                setSelected({ group: graphGroup, prop, t });
                seek(t);
              }}
              selected={selected && selected.group === graphGroup ? { prop: selected.prop, t: selected.t } : null}
            />
          ) : (
            <div className="pp-tl-lanes">
              {lanes.map(({ group, keys, props }) => {
                const open = expanded.has(group.id) && props.length > 0;
                const off = muted.includes(group.id) ? ' is-off' : '';
                return (
                  <div key={group.id} className="pp-tl-lane-group">
                    <div className={`pp-tl-lane${off}`}>
                      {keys.map((key) =>
                        keyMark(
                          group.id,
                          null,
                          key.t,
                          key.ease,
                          `${group.name} · ${key.props.map(laneLabel).join(', ')} · ${timecode(key.t, FPS)}`,
                        ),
                      )}
                    </div>
                    <div className={`collapsible pp-tl-prop-lanes${open ? '' : ' is-collapsed'}`}>
                      <div className="collapsible-clip">
                        {props.map(({ prop, label, keys: propKeys }) => (
                          <div key={prop} className={`pp-tl-prop-lane${off}`}>
                            {propKeys.map((key) =>
                              keyMark(group.id, prop, key.t, key.ease ?? 'linear', `${label} · ${timecode(key.t, FPS)}`),
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className={`pp-tl-range${edgeDrag ? ' is-dragging' : ''}`} style={vars({ '--in': frac(work.in), '--out': frac(work.out) })} />
          <Playhead viewIn={viewIn} span={span} />
          {zoomed && (
            <button
              type="button"
              className="pp-tl-zoom"
              aria-label={`Zoomed ${zoomLabel} — fit the whole timeline`}
              title="Fit the whole timeline (or double-click the seeker)"
              onPointerDown={(e) => e.stopPropagation()} // not a scrub
              onDoubleClick={(e) => e.stopPropagation()}
              onClick={fitView}
            >
              {zoomLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---- The dock ------------------------------------------------------------ */

const MIN_BODY = 48;
const MIN_STAGE = 220;
const FOLD_TIMEOUT_MS = 600;

/** A bar item `hideWhenCollapsed` can name: one of the dock's own, `tools`
 *  for every extra button, or the React key of a single one of them. */
export type TimelineBarItem = 'transport' | 'names' | 'loop' | 'graph' | 'tools' | (string & {});

export interface TimelineDockProps<P extends string = string> {
  /** The timeline it shows and edits, from `createTimeline`. */
  timeline: TimelineController<P>;
  /** The rows, top to bottom: each a merged lane with its keyed channels
   *  folded under it. */
  groups: readonly TimelineGroup<P>[];
  /** Extra buttons for the bar, after Graph. They fold into the ⋯ first. */
  tools?: ReactNode;
  /** Folded to the transport bar (controlled). Pair with onCollapsedChange. */
  collapsed?: boolean;
  /** Start folded (uncontrolled). */
  defaultCollapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Bar items to take off the bar (and out of its ⋯ sheet) while folded:
   *  `'transport'`, `'names'`, `'loop'`, `'graph'`, `'tools'`, or a tool's
   *  key. The timecode, scrubber and fold button always stay; with the
   *  transport hidden, play stays too. */
  hideWhenCollapsed?: readonly TimelineBarItem[];
  className?: string;
  style?: CSSProperties;
}

/**
 * The full-width dock along the bottom: the timeline, a grip on its top edge
 * that sizes the lane area (double-click to fit), and a fold down to just the
 * transport bar. The stage above measures its own box and refits either way.
 */
export function TimelineDock<P extends string = string>({
  timeline,
  groups,
  tools,
  collapsed: collapsedProp,
  defaultCollapsed = true,
  onCollapsedChange,
  hideWhenCollapsed,
  className,
  style,
}: TimelineDockProps<P>) {
  const [collapsedState, setCollapsedState] = useState(defaultCollapsed);
  const collapsed = collapsedProp ?? collapsedState;
  const setCollapsed = (fn: (v: boolean) => boolean) => {
    const next = fn(collapsed);
    if (collapsedProp === undefined) setCollapsedState(next);
    onCollapsedChange?.(next);
  };
  const [folding, setFolding] = useState(false);
  const [resizing, setResizing] = useState(false);
  const [bodyH, setBodyH] = useState<number | null>(null);
  const [overflowing, setOverflowing] = useState(false);
  /** The width the body's scrollbar gutter actually takes: none with overlay
   *  scrollbars, so the body hangs out into the padding only as far as that. */
  const [gutter, setGutter] = useState<number | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const grab = useRef<{ y0: number; h0: number; scale: number; max: number } | null>(null);
  const foldTimer = useRef(0);

  const toggleCollapsed = () => {
    setCollapsed((v) => !v);
    // `is-folding` keeps the body's scrollbar off while its height animates.
    setFolding(true);
    window.clearTimeout(foldTimer.current);
    foldTimer.current = window.setTimeout(() => setFolding(false), FOLD_TIMEOUT_MS);
  };

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    const done = (e: TransitionEvent) => {
      if (e.target === el && e.propertyName === 'height') setFolding(false);
    };
    el.addEventListener('transitionend', done);
    return () => {
      el.removeEventListener('transitionend', done);
      window.clearTimeout(foldTimer.current);
    };
  }, []);

  // Whether the lanes outrun the body, so the scrollbar can ease in and out
  // rather than snap. Watches the body (the grip, the window) and whatever is
  // inside it (rows added, groups expanded, lanes ↔ graph), re-observing the
  // children whenever React swaps them.
  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    // How much of the canvas the scrolled body hides above and below, written
    // as --pp-tl-clip-top / -bottom for the canvas's rounded clip-path — so the
    // edge where the scroll cuts it reads as the canvas's own rounded corner
    // rather than a square crop. Set straight on the element: it changes on
    // every scroll frame, which shouldn't re-render the dock.
    const clip = () => {
      const canvas = el.querySelector<HTMLElement>('.pp-tl-canvas');
      if (!canvas) return;
      const body = el.getBoundingClientRect();
      const box = canvas.getBoundingClientRect();
      // local: the dock's own px, which differ from the screen's under a CSS zoom.
      const scale = el.offsetHeight ? body.height / el.offsetHeight : 1;
      const top = Math.max(0, body.top - box.top) / scale;
      el.style.setProperty('--pp-tl-clip-top', `${top}px`);
      // Lanes under the sticky ruler: its feather shows. A data attribute, as
      // React owns the class list and would drop a class set here.
      el.toggleAttribute('data-scrolled', top > 0.5);
      el.style.setProperty('--pp-tl-clip-bottom', `${Math.max(0, box.bottom - body.bottom) / scale}px`);
    };
    const measure = () => {
      setOverflowing(el.scrollHeight > el.clientHeight + 1);
      setGutter(el.offsetWidth - el.clientWidth);
      clip();
    };
    el.addEventListener('scroll', clip, { passive: true });
    const sizes = new ResizeObserver(measure);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(el);
      for (const child of el.children) sizes.observe(child);
      measure();
    };
    const swaps = new MutationObserver(watch);
    swaps.observe(el, { childList: true });
    watch();
    return () => {
      el.removeEventListener('scroll', clip);
      sizes.disconnect();
      swaps.disconnect();
    };
  }, []);

  const endResize = () => {
    grab.current = null;
    setResizing(false);
  };

  return (
    <div
      ref={dockRef}
      className={`pp-timeline${collapsed ? ' is-collapsed' : ''}${resizing ? ' is-resizing' : ''}${folding ? ' is-folding' : ''}${overflowing ? ' is-overflowing' : ''}${className ? ` ${className}` : ''}`}
      style={
        {
          ...style,
          ...(bodyH === null ? null : { '--pp-tl-body-h': `${bodyH}px` }),
          ...(gutter === null ? null : { '--pp-tl-gutter': `${gutter}px` }),
        } as CSSProperties
      }
    >
      <div
        className="pp-timeline-grip"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize timeline"
        title="Drag to resize · double-click to fit"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          const h0 = bodyRef.current?.offsetHeight ?? 0;
          const dock = dockRef.current;
          const chrome = (dock?.offsetHeight ?? h0) - h0;
          // local: the pointer and the window are in screen pixels, the dock's
          // heights in its own — which differ when it is zoomed (a CSS zoom on
          // the dock, as a phone layout may set). Screen lengths are divided by
          // the ratio to match.
          const scale = dock?.offsetHeight ? dock.getBoundingClientRect().height / dock.offsetHeight : 1;
          grab.current = { y0: e.clientY, h0, scale, max: Math.max(MIN_BODY, (window.innerHeight - MIN_STAGE) / scale - chrome) };
          setResizing(true);
        }}
        onPointerMove={(e) => {
          const g = grab.current;
          if (!g) return;
          if (e.buttons === 0) return endResize();
          setBodyH(Math.max(MIN_BODY, Math.min(g.max, g.h0 + (g.y0 - e.clientY) / g.scale)));
        }}
        onPointerUp={endResize}
        onPointerCancel={endResize}
        onDoubleClick={() => setBodyH(null)}
      />
      {/* The controller is generic in its channel names; the pieces inside
          only ever hand them back, so they treat them as plain strings. */}
      <TimelineContext.Provider value={timeline as unknown as TimelineController}>
        <Timeline groups={groups as readonly TimelineGroup[]} collapsed={collapsed} onToggleCollapsed={toggleCollapsed} tools={tools} hideWhenCollapsed={hideWhenCollapsed} bodyRef={bodyRef} />
      </TimelineContext.Provider>
    </div>
  );
}
