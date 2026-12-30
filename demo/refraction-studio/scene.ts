import { resolveProject } from './channels';
import type { Matte } from './matte';
import type { Project } from './model';
import { liveMetaballs, phaseAt, waves } from './motion';
import { frameAt, stretchedFrameAt } from './video';

type Anim = Parameters<typeof resolveProject>[1] & { duration: number };

/** Everything the renderer needs for the composition at `time`: what the stage
 *  draws and what MP4 export writes, so the two can't drift apart. */
export function sceneAt(project: Project, anim: Anim, time: number, matte: Matte | null) {
  const shown = resolveProject(project, anim, time);
  const phase = phaseAt(shown, time, anim.duration);
  /** The matte shaping the glass. Asked for but not there, the metaballs stand in. */
  const shape = shown.glassSource === 'metaballs' ? null : matte;
  const metaballs = shape && shown.glassSource === 'matte' ? [] : liveMetaballs(shown, phase);
  const matteAt = shape && {
    matte: shape,
    ...(shown.matteLoops > 0 ? stretchedFrameAt(shape, time, anim.duration, shown.matteLoops) : { frame: frameAt(shape, time) }),
  };
  return { shown, shape, metaballs, waves: waves(shown, phase), matteAt };
}
