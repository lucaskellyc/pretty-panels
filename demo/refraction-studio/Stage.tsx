import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { ClipPlayer, type Clip } from './clip';
import type { Matte } from './matte';
import type { Metaball, Project } from './model';
import { groundColor, pictureMean, Renderer } from './renderer';
import { sceneAt } from './scene';
import { timeline } from './timeline';
import { frameAt } from './video';
import { useTouchTap, type FitView } from './view';

/**
 * The full-bleed stage: the composition at the playhead, on a WebGL canvas,
 * with the metaball outlines over it. Follows the playhead itself, so playing
 * doesn't re-render the panels. Drag a metaball to move it, its rim to resize it;
 * double-click the composition to add one, or outside it to return to the fit.
 */
interface StageProps {
  project: Project;
  image: ImageBitmap | null;
  clip: Clip | null;
  /** What the studio is busy with, shown over the composition. */
  status: string;
  matte: Matte | null;
  fitView: FitView;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
  onResize: (id: string, r: number) => void;
  onAdd: (x: number, y: number) => void;
}

/** A press that travels less than this is a click, not a pan. */
const CLICK_SLOP = 3;
/** How near the selected metaball's rim, in screen pixels, a press resizes it. */
const RIM = 7;
/** The same for a finger, which lands less precisely. */
const TOUCH_RIM = 16;

type Drag =
  | { kind: 'pan'; id: number; x: number; y: number; travel: number }
  | { kind: 'move' | 'size'; id: number; x: number; y: number; metaball: Metaball; live: Metaball };

export function Stage({ project, image, clip, status, matte, fitView, selected, onSelect, onMove, onResize, onAdd }: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<Renderer | null>(null);
  const drag = useRef<Drag | null>(null);
  const [hover, setHover] = useState<{ id: string; rim: boolean } | null>(null);
  const [error, setError] = useState('');
  /** Bumped when a lost WebGL context comes back. */
  const [context, setContext] = useState(0);

  const { box, under, view, scale } = fitView;
  const { doc, muted } = timeline.anim.use();
  const time = timeline.transport.useSelect((s) => s.time);
  const scene = sceneAt(project, { tracks: doc.tracks, muted, duration: doc.duration }, time, matte);
  const { shown, shape, metaballs } = scene;
  /** The composition's centre on the stage: the room above the timeline's. */
  const cx = box.width / 2 + view.x;
  const cy = (box.height - under) / 2 + view.y;

  useEffect(() => {
    const canvas = canvasRef.current!;
    const lost = (e: Event) => e.preventDefault();
    const back = () => {
      renderer.current = null;
      setContext((n) => n + 1);
    };
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', back);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', back);
    };
  }, []);

  const player = useRef<ClipPlayer | null>(null);
  /** Bumped when a video frame the stage was waiting on is decoded. */
  const [arrived, setArrived] = useState(0);
  // Before the drawing effect, which asks it for frames.
  // Leaving, the studio's own ground comes back.
  useEffect(() => () => void document.documentElement.style.removeProperty('--stage-avg'), []);
  /** Over a video, the ground is its first frame's color, held rather than
   *  following every frame, which would flicker the page. */
  const [firstMean, setFirstMean] = useState<{ clip: Clip; mean: number[] } | null>(null);
  useEffect(() => {
    const first = clip?.frames[0];
    if (!clip || !first) return;
    let live = true;
    pictureMean(first).then(
      (mean) => live && setFirstMean({ clip, mean }),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [clip]);

  useLayoutEffect(() => {
    if (!clip) return;
    const p = new ClipPlayer(clip, () => setArrived((n) => n + 1));
    player.current = p;
    return () => {
      p.dispose();
      player.current = null;
    };
  }, [clip]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current!;
    if (!box.width || error) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(box.width * dpr);
    const h = Math.round(box.height * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    try {
      renderer.current ??= new Renderer(canvas);
      if (shown.bgKind === 'video' && clip) {
        // Until the frame is decoded, the last one drawn stays up.
        const frame = player.current?.frame(frameAt(clip, time));
        if (frame) renderer.current.setImage(frame);
      } else renderer.current.setImage(shown.bgKind === 'image' ? image : null);
      renderer.current.draw(shown, metaballs, scene.waves, scene.matteAt, {
        width: w,
        height: h,
        originX: (cx - (shown.width / 2) * scale) * dpr,
        originY: (cy - (shown.height / 2) * scale) * dpr,
        scale: scale * dpr,
      });
      // The stage, and the page round it, wear the composition's average color.
      // A video's is its first frame's, once that has been read.
      const video = shown.bgKind === 'video' && clip;
      const ground = !video
        ? renderer.current.average(shown)
        : firstMean?.clip === clip
          ? groundColor(firstMean.mean, shown.bgDim)
          : null;
      const root = document.documentElement.style;
      if (ground && root.getPropertyValue('--stage-avg') !== ground) root.setProperty('--stage-avg', ground);
    } catch (e) {
      console.error(e);
      setError(`Couldn't draw the glass. ${(e as Error).message}`);
    }
  }, [project, image, clip, firstMean, arrived, matte, doc, muted, time, box, view, scale, context, error]);

  // ---- pointer --------------------------------------------------------------

  /** A pointer event in composition pixels from the centre. */
  const toComp = (e: { clientX: number; clientY: number }) => {
    const b = canvasRef.current!.getBoundingClientRect();
    return { x: (e.clientX - b.left - cx) / scale, y: (e.clientY - b.top - cy) / scale };
  };

  /** What is under the pointer: the selected metaball's rim first, else the metaball
   *  whose centre is relatively nearest. */
  const hit = (e: { clientX: number; clientY: number }, rim = RIM): { live: Metaball; rim: boolean } | null => {
    const at = toComp(e);
    const from = (b: Metaball) => Math.hypot(at.x - b.x, at.y - b.y);
    const sel = metaballs.find((b) => b.id === selected);
    if (sel && Math.abs(from(sel) - sel.r) * scale < rim) return { live: sel, rim: true };
    const inside = metaballs.filter((b) => from(b) < b.r).sort((a, b) => from(a) / a.r - from(b) / b.r);
    return inside.length ? { live: inside[0], rim: false } : null;
  };

  const lastTouch = useRef({ clientX: 0, clientY: 0 });
  const tap = useTouchTap(() => onSelect(hit(lastTouch.current)?.live.id ?? null));

  /** A finger that landed on a metaball, taken from useFitView's pan and pinch
   *  (its native listener runs before React's) to drag the metaball instead. */
  const touchMetaball = useRef<number | null>(null);
  fitView.grab.current = (e) => {
    if (drag.current || !hit(e, TOUCH_RIM)) return false;
    touchMetaball.current = e.pointerId;
    return true;
  };

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    // One drag at a time; a second finger during it does nothing.
    if (drag.current) return;
    const touch = e.pointerType === 'touch';
    if (!(touch && touchMetaball.current === e.pointerId)) {
      lastTouch.current = { clientX: e.clientX, clientY: e.clientY };
      if (tap.down(e) || e.button !== 0) return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    const h = hit(e, touch ? TOUCH_RIM : RIM);
    if (!h) {
      drag.current = { kind: 'pan', id: e.pointerId, x: e.clientX, y: e.clientY, travel: 0 };
      return;
    }
    onSelect(h.live.id);
    const metaball = shown.metaballs.find((b) => b.id === h.live.id)!;
    drag.current = { kind: h.rim ? 'size' : 'move', id: e.pointerId, x: e.clientX, y: e.clientY, metaball, live: h.live };
  };

  const onPointerMove = (e: PointerEvent) => {
    if (drag.current?.id !== e.pointerId && tap.move(e)) return;
    const d = drag.current;
    if (!d || e.buttons === 0) {
      drag.current = null;
      const h = hit(e);
      if (h?.live.id !== hover?.id || h?.rim !== hover?.rim) setHover(h && { id: h.live.id, rim: h.rim });
      return;
    }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (d.kind === 'pan') {
      d.x = e.clientX;
      d.y = e.clientY;
      d.travel += Math.abs(dx) + Math.abs(dy);
      fitView.pan(dx, dy);
    } else if (d.kind === 'move') {
      if (dx || dy) onMove(d.metaball.id, Math.round(d.metaball.x + dx / scale), Math.round(d.metaball.y + dy / scale));
    } else {
      const at = toComp(e);
      const r = Math.hypot(at.x - d.live.x, at.y - d.live.y);
      onResize(d.metaball.id, Math.round((r * d.metaball.r) / d.live.r));
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (touchMetaball.current === e.pointerId) touchMetaball.current = null;
    if (drag.current?.id !== e.pointerId && tap.up(e)) return;
    const d = drag.current;
    drag.current = null;
    if (d?.kind === 'pan' && d.travel < CLICK_SLOP) onSelect(null);
  };

  const onDoubleClick = (e: MouseEvent) => {
    if (hit(e)) return;
    const at = toComp(e);
    // A matte alone has no metaballs to add to; outside the frame still refits.
    const inside = Math.abs(at.x) <= project.width / 2 && Math.abs(at.y) <= project.height / 2;
    if (inside && shape && shown.glassSource === 'matte') return;
    if (inside) onAdd(at.x, at.y);
    else fitView.reset();
  };

  return (
    <div
      ref={fitView.ref}
      className="st-stage"
      style={{ cursor: hover ? (hover.rim ? 'nwse-resize' : 'move') : fitView.locked ? 'default' : undefined }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={() => setHover(null)}
      onDoubleClick={onDoubleClick}
    >
      <canvas ref={canvasRef} className="st-canvas" role="img" aria-label="Composition" />
      <svg className="st-overlay" width={box.width} height={box.height} aria-hidden>
        {metaballs
          .filter((b) => b.id === selected || b.id === hover?.id)
          .map((b) => (
            <g key={b.id} className={b.id === selected ? 'st-ring is-selected' : 'st-ring'}>
              <circle className="st-ring-under" cx={cx + b.x * scale} cy={cy + b.y * scale} r={b.r * scale} />
              <circle cx={cx + b.x * scale} cy={cy + b.y * scale} r={b.r * scale} />
            </g>
          ))}
      </svg>
      {status && !error && (
        <p className="st-status" role="status">
          {status}
        </p>
      )}
      {error && <p className="st-error">{error}</p>}
    </div>
  );
}
