import type { ReactNode } from 'react';
import type { TimelineController } from './controller';
import { frameAt, timecode } from './timecode';

export interface KeyRowProps<P extends string = string> {
  /** The channel the control beside the gutter edits. */
  prop: P;
  /** The timeline to key it on. Without one the control stands alone, so an
   *  inspector can render the same rows before there's anything to key. */
  timeline?: TimelineController<P> | null;
  /** The control: a Slider, Stepper or the like, editing through
   *  `timeline.setValue(prop, v)`. */
  children: ReactNode;
}

/**
 * A channel's keyframe gutter, after open-action's (itself motion-studio's
 * inspector): a circle that decides whether the setting is animated at all
 * and, once it is, a diamond for the frame under the playhead — filled when a
 * key sits on it (click to remove), hollow when one could go there (click to
 * add). The diamond is drawn as the timeline draws a key, so it reads as one
 * idiom across both, and stays (inert) on a static setting so arming doesn't
 * shift the row.
 */
function KeyGutter<P extends string>({ prop, timeline: tl }: { prop: P; timeline: TimelineController<P> }) {
  const keys = tl.anim.useSelect((s) => s.doc.tracks[prop]);
  const locked = tl.anim.useSelect((s) => s.locked.includes(tl.groupOf(prop)));
  // The frame, not the time: a row re-renders once per frame at most, and not
  // at all while the playhead sits still.
  const frame = tl.transport.useSelect((s) => frameAt(s.time, tl.fps));
  const armed = !!keys;
  const keyed = !!keys?.some((k) => frameAt(k.t, tl.fps) === frame);
  const stamp = timecode(frame / tl.fps, tl.fps);
  return (
    <div className="pp-key-gutter">
      <button
        type="button"
        className="pp-key-arm"
        aria-pressed={armed}
        aria-label={armed ? 'Stop animating' : 'Animate'}
        disabled={locked}
        title={locked ? 'Locked in the timeline' : armed ? 'Stop animating (keeps the current value)' : 'Animate this setting'}
        onClick={() => tl.toggleArmed(prop)}
      />
      <button
        type="button"
        className="pp-key-diamond"
        aria-pressed={keyed}
        aria-label={keyed ? 'Remove keyframe' : 'Add keyframe'}
        disabled={!armed || locked}
        title={!armed ? 'Animate this setting to place keyframes' : keyed ? `Remove keyframe at ${stamp}` : `Add keyframe at ${stamp}`}
        onClick={() => (keyed ? tl.unkeyAtPlayhead(prop) : tl.keyAtPlayhead(prop))}
      />
    </div>
  );
}

/** One keyable control, its keyframe gutter beside it. */
export function KeyRow<P extends string = string>({ prop, timeline, children }: KeyRowProps<P>) {
  if (!timeline) return <>{children}</>;
  return <GutteredRow prop={prop} timeline={timeline}>{children}</GutteredRow>;
}

/** Split out so the hooks only run with a timeline to subscribe to. */
function GutteredRow<P extends string>({ prop, timeline, children }: { prop: P; timeline: TimelineController<P>; children: ReactNode }) {
  const locked = timeline.anim.useSelect((s) => s.locked.includes(timeline.groupOf(prop)));
  return (
    <div className={`pp-key-row${locked ? ' is-locked' : ''}`}>
      <KeyGutter prop={prop} timeline={timeline} />
      <div className="pp-key-ctl">{children}</div>
    </div>
  );
}
