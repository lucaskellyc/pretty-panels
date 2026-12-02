import { createTimeline } from '../../../src';
import type { FontProject } from '../font/model';
import { baseOf, groupOf, isAnimProp, laneLabel, withBase, type AnimProp } from './channels';

/**
 * The studio's timeline: the kit's `createTimeline`, over the font's channels
 * (channels.ts). Its actions are re-exported one by one so the studio calls
 * `seek(t)` and `setValue(prop, v)` as it always has.
 *
 * The static (base) values are the project's own fields, held by the studio
 * in React state; `bindProject` hands them over.
 */

export const FPS = 30;
/** A new comp's length, in seconds. Set per document from the canvas. */
export const DURATION = 10;
export const DURATION_MIN = 1;
export const DURATION_MAX = 120;

export type { WorkRange } from '../../../src';

export const timeline = createTimeline<AnimProp>({
  fps: FPS,
  duration: DURATION,
  minDuration: DURATION_MIN,
  maxDuration: DURATION_MAX,
  groupOf,
  label: laneLabel,
  storageKey: 'pillotalk-studio:anim',
  isProp: isAnimProp,
});

export const {
  anim,
  transport,
  clock,
  clampDuration,
  seek,
  setDuration,
  setWork,
  setValue,
  toggle,
  toggleArmed,
  keyAtPlayhead,
  unkeyAtPlayhead,
} = timeline;

/** Start over on another document's timeline: its tracks, mutes and locks,
 *  with no undo back into the one it replaces. */
export const replaceAnim = timeline.replace;

/** The studio hands over its project: how to read it, and how to edit it. */
export function bindProject(project: { get: () => FontProject; update: (fn: (p: FontProject) => FontProject) => void }) {
  return timeline.bind({
    get: (prop) => baseOf(project.get(), prop),
    set: (prop, v) => project.update((p) => withBase(p, prop, v)),
  });
}
