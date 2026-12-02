import {
  armProp,
  disarmProp,
  keyTimes,
  moveKeyTo as moveKeyToDoc,
  propsKeyedAt,
  removeKeyAt,
  sampleTrack,
  setKey,
  setKeyCurve,
  type AnimDoc,
  type Curve,
  type Keyframe,
} from './anim';
import { Clock } from './clock';
import { createStore, type Store } from './store';
import { snapToFrame } from './timecode';

/**
 * A timeline's state and every action on it, after Pillotalk Studio's (itself
 * open-action's).
 *
 * The timeline animates named numeric channels — `P`, any string union the app
 * likes. A channel with no track reads its static (base) value; arming it
 * gives it a track of keys that overrides the base over time. The base values
 * aren't held here: they live in the app's own document, handed over with
 * `bind`, so an edit to a static channel lands where it always did.
 *
 * Two stores, split by how often they change:
 *  - `transport` — playhead + playing, updated every frame during playback.
 *    Only the playhead, the readouts and what an animated channel draws
 *    should subscribe to it.
 *  - `anim` — the keyframe document plus group mute/lock. Changes on edits.
 *
 * The clock is the source of truth for time: never write `transport.time`
 * directly, go through `seek` / `toggle`. The playhead snaps to the frame grid
 * on every seek; time is seconds everywhere.
 */

/** A row of the timeline: one merged lane, its keyed channels folded under it. */
export interface TimelineGroup<P extends string = string> {
  id: string;
  name: string;
  props: readonly P[];
}

export type WorkRange = { in: number; out: number };

export interface AnimState<P extends string = string> {
  doc: AnimDoc<P>;
  /** Groups whose tracks are ignored: their channels read their base values. */
  muted: readonly string[];
  /** Groups whose keys take no edits. */
  locked: readonly string[];
}

export interface TransportState {
  time: number;
  playing: boolean;
  loop: boolean;
  work: WorkRange;
}

/** Where the static values live: read one, or write one (an edit to an
 *  unarmed channel, or the value a disarmed track leaves behind). */
export interface TimelineBase<P extends string = string> {
  get: (prop: P) => number;
  set: (prop: P, value: number) => void;
}

export interface TimelineOptions<P extends string = string> {
  /** Frames per second: the grid the playhead and keys snap to. */
  fps?: number;
  /** A new comp's length, in seconds. */
  duration?: number;
  /** The shortest and longest the comp can be set to, in seconds. */
  minDuration?: number;
  maxDuration?: number;
  /** Which group a channel belongs to — what mute and lock act on. */
  groupOf: (prop: P) => string;
  /** A channel's name in the lanes and the graph. Defaults to the channel. */
  label?: (prop: P) => string;
  /** Persist the keys, mutes and locks to localStorage under this key. */
  storageKey?: string;
  /** Whether a saved channel still exists, so a track left by an older build
   *  is dropped rather than break the timeline. */
  isProp?: (prop: string) => boolean;
}

export interface TimelineController<P extends string = string> {
  readonly fps: number;
  readonly minDuration: number;
  readonly maxDuration: number;
  readonly groupOf: (prop: P) => string;
  readonly label: (prop: P) => string;
  readonly transport: Store<TransportState>;
  readonly anim: Store<AnimState<P>>;
  readonly clock: Clock;

  /** Hand over the base values. Returns an unbind. */
  bind: (base: TimelineBase<P>) => () => void;
  /** A channel's value at `t`: its track if armed and unmuted, else its base. */
  valueAt: (prop: P, t: number) => number;
  /** A length within bounds, on the frame grid. */
  clampDuration: (seconds: number) => number;

  seek: (t: number) => void;
  /** Move the playhead by whole frames. */
  step: (frames: number) => void;
  toggle: () => void;
  goStart: () => void;
  goEnd: () => void;
  setLoop: (loop: boolean) => void;
  setDuration: (seconds: number) => void;
  setWork: (work: WorkRange) => void;
  /** Jump to the previous (-1) or next (1) key on any channel. */
  jumpKey: (dir: -1 | 1) => void;

  /** An inspector edit: keys an armed channel at the playhead, moves a static
   *  one's base value — the stopwatch's distinction. */
  setValue: (prop: P, value: number) => void;
  /** Several edits as one undo step — a drag that sets x and y together. */
  setValues: (values: [P, number][], tag: string) => void;
  /** Arm a channel (a key at the playhead holding its value), or disarm it
   *  (its value at the playhead frozen into the base). */
  toggleArmed: (prop: P) => void;
  keyAtPlayhead: (prop: P) => void;
  unkeyAtPlayhead: (prop: P) => void;
  /** Delete a key. `prop: null` is a merged group mark: every channel keyed there. */
  removeKey: (group: TimelineGroup<P>, prop: P | null, t: number) => void;
  /** Retime a key. `prop: null` moves a whole merged mark. */
  moveKey: (group: TimelineGroup<P>, prop: P | null, from: number, to: number) => void;
  /** Retime and revalue a key in one edit (the graph editor's drag). */
  moveKeyTo: (prop: P, from: number, to: number, value: number) => void;
  setCurve: (prop: P, t: number, curve: Curve | null) => void;
  toggleMuted: (group: string) => void;
  toggleLocked: (group: string) => void;

  /** Start over on another document's timeline, with no undo back into the
   *  one it replaces. */
  replace: (next: { tracks: AnimDoc<P>['tracks']; muted?: readonly string[]; locked?: readonly string[]; duration: number }) => void;
  undo: () => void;
  redo: () => void;
  /** Stop the clock, for a timeline that is going away. */
  dispose: () => void;
}

// Snapshots of the doc. A drag writes the model on every pointer move, so edits
// carrying the same tag in quick succession coalesce into one undo step.
const COALESCE_MS = 600;
const HISTORY_LIMIT = 200;

const toggleIn = (list: readonly string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** A new timeline. Make one per document: it owns its clock and stores. */
export function createTimeline<P extends string = string>(options: TimelineOptions<P>): TimelineController<P> {
  const fps = options.fps ?? 30;
  const minDuration = options.minDuration ?? 1;
  const maxDuration = options.maxDuration ?? 120;
  const { groupOf, storageKey, isProp } = options;
  const label = options.label ?? ((p: P) => p);

  const clampDuration = (d: number) =>
    snapToFrame(Math.max(minDuration, Math.min(maxDuration, Number.isFinite(d) ? d : (options.duration ?? 10))), fps);
  const fresh: AnimState<P> = { doc: { fps, duration: clampDuration(options.duration ?? 10), tracks: {} }, muted: [], locked: [] };

  function load(): AnimState<P> {
    if (!storageKey) return fresh;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const a = JSON.parse(saved) as Partial<AnimState<P>>;
        const tracks = Object.entries(a.doc?.tracks ?? {}).filter(([p]) => !isProp || isProp(p));
        return {
          doc: { fps, duration: clampDuration(a.doc?.duration ?? fresh.doc.duration), tracks: Object.fromEntries(tracks) as AnimDoc<P>['tracks'] },
          muted: a.muted ?? [],
          locked: a.locked ?? [],
        };
      }
    } catch {
      /* storage unavailable or corrupt: start empty */
    }
    return fresh;
  }

  const anim = createStore<AnimState<P>>(load());
  if (storageKey)
    anim.subscribe(() => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(anim.get()));
      } catch {
        /* ignore */
      }
    });

  const initialDuration = anim.get().doc.duration;
  const transport = createStore<TransportState>({ time: 0, playing: false, loop: true, work: { in: 0, out: initialDuration } });
  const clock = new Clock(initialDuration, (time, playing) => transport.set({ time, playing }));

  /* ---- Base values ---- */

  let base: TimelineBase<P> | null = null;
  const baseOf = (prop: P) => base?.get(prop) ?? 0;
  /** Freeze a channel's base to `v` — where a removed track's last value lands. */
  const freeze = (prop: P, v: number) => base?.set(prop, v);

  const valueAt = (prop: P, t: number) => {
    const { doc, muted } = anim.get();
    const keys = doc.tracks[prop];
    const b = baseOf(prop);
    return !keys || muted.includes(groupOf(prop)) ? b : sampleTrack(keys as Keyframe[], t, b);
  };

  /* ---- Transport ---- */

  const seek = (t: number) => clock.seek(snapToFrame(t, fps));

  const setWork = (work: WorkRange) => {
    clock.rangeIn = work.in;
    clock.rangeOut = work.out;
    transport.set({ work });
  };

  const setDuration = (seconds: number) => {
    const duration = clampDuration(seconds);
    const { doc } = anim.get();
    if (duration === doc.duration) return;
    // A work area that ran to the old end runs to the new one, and one past it
    // is cut back; keys beyond the end are kept, so lengthening brings them back.
    const { work } = transport.get();
    const out = work.out >= doc.duration || work.out > duration ? duration : work.out;
    clock.duration = duration;
    anim.set({ doc: { ...doc, duration } });
    setWork({ in: Math.min(work.in, out - 1 / fps), out });
    if (clock.time > duration) seek(duration);
  };

  /* ---- Undo ---- */

  let past: AnimDoc<P>[] = [];
  let future: AnimDoc<P>[] = [];
  let lastTag = '';
  let lastAt = 0;

  function commit(next: AnimDoc<P>, tag: string) {
    const prev = anim.get().doc;
    if (next === prev) return;
    const now = performance.now();
    if (!(tag === lastTag && now - lastAt < COALESCE_MS)) {
      past.push(prev);
      if (past.length > HISTORY_LIMIT) past.shift();
    }
    future = [];
    lastTag = tag;
    lastAt = now;
    anim.set({ doc: next });
  }

  /* ---- Edits ---- */

  const isLocked = (prop: P) => anim.get().locked.includes(groupOf(prop));

  return {
    fps,
    minDuration,
    maxDuration,
    groupOf,
    label,
    transport,
    anim,
    clock,

    bind(next) {
      base = next;
      return () => {
        if (base === next) base = null;
      };
    },
    valueAt,
    clampDuration,

    seek,
    step: (frames) => seek(clock.time + frames / fps),
    toggle: () => clock.toggle(),
    goStart: () => seek(transport.get().work.in),
    goEnd: () => seek(transport.get().work.out),
    setLoop(loop) {
      clock.loop = loop;
      transport.set({ loop });
    },
    setDuration,
    setWork,
    jumpKey(dir) {
      const { doc } = anim.get();
      const times = keyTimes(doc, Object.keys(doc.tracks) as P[]);
      const now = snapToFrame(clock.time, fps);
      const eps = 0.5 / fps;
      const t = dir > 0 ? times.find((k) => k > now + eps) : [...times].reverse().find((k) => k < now - eps);
      if (t !== undefined) seek(t);
    },

    setValue(prop, v) {
      if (isLocked(prop)) return;
      const { doc } = anim.get();
      if (doc.tracks[prop]) commit(setKey(doc, prop, clock.time, v), `value:${prop}`);
      else freeze(prop, v);
    },
    setValues(values, tag) {
      let doc = anim.get().doc;
      for (const [prop, v] of values) {
        if (isLocked(prop)) continue;
        if (doc.tracks[prop]) doc = setKey(doc, prop, clock.time, v);
        else freeze(prop, v);
      }
      commit(doc, tag);
    },
    toggleArmed(prop) {
      if (isLocked(prop)) return;
      const { doc } = anim.get();
      if (doc.tracks[prop]) {
        freeze(prop, valueAt(prop, clock.time));
        commit(disarmProp(doc, prop), 'arm');
      } else {
        commit(armProp(doc, prop, clock.time, baseOf(prop)), 'arm');
      }
    },
    keyAtPlayhead(prop) {
      if (isLocked(prop) || !anim.get().doc.tracks[prop]) return;
      commit(setKey(anim.get().doc, prop, clock.time, valueAt(prop, clock.time)), 'key');
    },
    unkeyAtPlayhead(prop) {
      if (isLocked(prop)) return;
      commit(removeKeyAt(anim.get().doc, prop, clock.time, freeze), 'key');
    },
    removeKey(group, prop, t) {
      if (anim.get().locked.includes(group.id)) return;
      let doc = anim.get().doc;
      for (const p of prop ? [prop] : propsKeyedAt(doc, group.props, t)) doc = removeKeyAt(doc, p, t, freeze);
      commit(doc, 'remove');
    },
    moveKey(group, prop, from, to) {
      if (anim.get().locked.includes(group.id)) return;
      let doc = anim.get().doc;
      for (const p of prop ? [prop] : propsKeyedAt(doc, group.props, from)) doc = moveKeyToDoc(doc, p, from, to);
      commit(doc, `move:${group.id}:${prop}`);
    },
    moveKeyTo(prop, from, to, v) {
      if (isLocked(prop)) return;
      commit(moveKeyToDoc(anim.get().doc, prop, from, to, v), `drag:${prop}`);
    },
    setCurve(prop, t, curve) {
      if (isLocked(prop)) return;
      commit(setKeyCurve(anim.get().doc, prop, t, curve), `curve:${prop}:${t}`);
    },
    toggleMuted: (id) => anim.set({ muted: toggleIn(anim.get().muted, id) }),
    toggleLocked: (id) => anim.set({ locked: toggleIn(anim.get().locked, id) }),

    replace(next) {
      past = [];
      future = [];
      lastTag = '';
      const duration = clampDuration(next.duration);
      clock.duration = duration;
      anim.set({ doc: { fps, duration, tracks: next.tracks }, muted: next.muted ?? [], locked: next.locked ?? [] });
    },
    undo() {
      const prev = past.pop();
      if (!prev) return;
      future.push(anim.get().doc);
      lastTag = '';
      // The length isn't an undo step: keep it as it is now.
      anim.set({ doc: { ...prev, duration: anim.get().doc.duration } });
    },
    redo() {
      const next = future.pop();
      if (!next) return;
      past.push(anim.get().doc);
      lastTag = '';
      anim.set({ doc: { ...next, duration: anim.get().doc.duration } });
    },
    dispose: () => clock.dispose(),
  };
}
