import { createTimeline } from '../../src';
import { channelOf, groupOf, isAnimProp, type AnimProp } from './channels';

export const STORAGE_PREFIX = 'refraction-studio';

/** One per app, at module scope: it owns its clock. The base (static) values
 *  are the document's own fields; App binds them. */
export const timeline = createTimeline<AnimProp>({
  fps: 30,
  duration: 6,
  minDuration: 1,
  maxDuration: 120,
  groupOf,
  label: (prop) => channelOf(prop).label,
  storageKey: `${STORAGE_PREFIX}:anim`,
  isProp: isAnimProp,
});
