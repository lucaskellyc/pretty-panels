import { useEffect, useRef, useState } from 'react';

/**
 * The studios' undo: snapshots of the whole document, the project and the
 * keyframe tracks together, so an edit undoes whether it landed in the
 * project (a static channel, a metaball added, a glyph imported) or in the
 * timeline (a key set, dragged, deleted).
 *
 * The timeline keeps a history of its own, but only of its keys: a static
 * value moved by the inspector isn't in it. So the studios don't call
 * `timeline.undo`; this watches both halves instead and snapshots on change.
 *
 * What counts as one step is one gesture: everything from a pointer press to
 * its release (a drag, a slider pull), or a run of keyboard edits (arrowing a
 * stepper) until they pause. Parts are compared by identity, which is what
 * every edit to them changes.
 */

/** Keyboard edits this far apart are separate steps. */
const IDLE_MS = 600;
const LIMIT = 200;

type Snapshot = Record<string, unknown>;

const same = (a: Snapshot, b: Snapshot) => Object.keys(a).every((k) => a[k] === b[k]);

/** Focus where ⌘Z is the field's own: typing, not a slider or a toggle. */
function isTextEntry(el: EventTarget | null) {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el instanceof HTMLTextAreaElement) return true;
  return el instanceof HTMLInputElement && !['range', 'checkbox', 'radio', 'button', 'color', 'file'].includes(el.type);
}

export interface History {
  undo: () => void;
  redo: () => void;
  /** Forget every step: a document opened or started afresh is the new
   *  bottom of the stack. */
  reset: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

/**
 * `doc` is the document now, as named parts; `restore` puts a snapshot of it
 * back. With `keys` on, ⌘Z / Ctrl+Z undoes and ⇧⌘Z / Ctrl+Y redoes, except
 * while typing in a field, which keeps its own undo.
 */
export function useHistory<T extends Snapshot>(doc: T, restore: (snapshot: T) => void, keys: boolean): History {
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const h = useRef({
    past: [] as T[],
    future: [] as T[],
    /** The document as last seen. */
    stable: null as T | null,
    /** A restore not yet seen whole: its parts may land over more than one render. */
    pending: null as T | null,
    /** Whether the newest step still takes changes. */
    open: false,
    down: false,
    timer: 0,
  }).current;

  const restoreRef = useRef(restore);
  restoreRef.current = restore;

  const sync = () => {
    setCanUndo(h.past.length > 0);
    setCanRedo(h.future.length > 0);
  };
  const close = () => {
    h.open = false;
    window.clearTimeout(h.timer);
  };

  // Watch the document.
  useEffect(() => {
    if (h.pending) {
      if (same(doc, h.pending)) h.pending = null;
      return;
    }
    if (!h.stable) {
      h.stable = doc;
      return;
    }
    if (same(doc, h.stable)) return;
    if (!h.open) {
      h.past.push(h.stable);
      if (h.past.length > LIMIT) h.past.shift();
      h.future = [];
      h.open = true;
      sync();
    }
    h.stable = doc;
    if (!h.down) {
      window.clearTimeout(h.timer);
      h.timer = window.setTimeout(close, IDLE_MS);
    }
  });

  // A press starts a new gesture; its release ends it.
  useEffect(() => {
    const press = () => {
      close();
      h.down = true;
    };
    const release = () => {
      h.down = false;
      close();
    };
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', release, true);
    window.addEventListener('pointercancel', release, true);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', release, true);
      window.removeEventListener('pointercancel', release, true);
      window.clearTimeout(h.timer);
    };
  }, []);

  const go = (from: T[], to: T[]) => {
    close();
    const target = from.pop();
    if (!target || !h.stable) return;
    to.push(h.stable);
    h.stable = target;
    h.pending = target;
    restoreRef.current(target);
    sync();
  };
  const undo = () => go(h.past, h.future);
  const redo = () => go(h.future, h.past);
  const reset = () => {
    close();
    h.past = [];
    h.future = [];
    h.stable = null;
    h.pending = null;
    sync();
  };

  const actions = useRef({ undo, redo });
  actions.current = { undo, redo };
  useEffect(() => {
    if (!keys) return;
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey || e.defaultPrevented || isTextEntry(e.target)) return;
      const k = e.key.toLowerCase();
      const redoing = (k === 'z' && e.shiftKey) || (k === 'y' && e.ctrlKey && !e.metaKey);
      if (!redoing && !(k === 'z' && !e.shiftKey)) return;
      e.preventDefault();
      if (redoing) actions.current.redo();
      else actions.current.undo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keys]);

  return { undo, redo, reset, canUndo, canRedo };
}
