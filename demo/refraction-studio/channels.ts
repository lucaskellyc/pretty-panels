import { sampleTrack, type Keyframe } from '../../src';
import type { Metaball, Project } from './model';

/**
 * Which document values the timeline can key. A document-wide channel is the
 * field's own name; a metaball's is `field:metaballId`, so the two never collide.
 */
export type MetaballField = 'x' | 'y' | 'r' | 'wander';
export type DocField =
  | 'bgScale' | 'bgLine' | 'bgAngle' | 'bgShift' | 'bgBlur' | 'bgDim'
  | 'goo' | 'drift' | 'waveHeight' | 'waveLength'
  | 'matteThreshold' | 'matteSmooth' | 'matteScale'
  | 'magnify' | 'ior' | 'thickness' | 'bevel' | 'gap' | 'dispersion' | 'frost'
  | 'tintAmount' | 'fillAmount' | 'fillAngle' | 'highlight' | 'lightAngle' | 'shadow' | 'shadowDistance'
  | 'stroke' | 'strokeTaper' | 'strokeLength' | 'strokeCorner'
  | 'highlightWidth' | 'highlightInset' | 'highlightLength'
  | 'innerShadow' | 'innerShadowBlur' | 'innerShadowDistance';
export type AnimProp = DocField | `${MetaballField}:${string}`;

export interface Channel {
  label: string;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
}

const px = (v: number) => `${v.toFixed(0)} px`;
const pct = (v: number) => `${(v * 100).toFixed(0)}%`;
const deg = (v: number) => `${v.toFixed(0)}°`;
const fixed = (v: number) => v.toFixed(2);

export const DOC_CHANNELS: Record<DocField, Channel> = {
  bgScale: { label: 'Scale', min: 40, max: 1200, step: 1, format: px },
  bgLine: { label: 'Line thickness', min: 0, max: 100, step: 0.5, format: (v) => `${v.toFixed(1)} px` },
  bgAngle: { label: 'Angle', min: -180, max: 180, step: 1, format: deg },
  bgShift: { label: 'Shift', min: -4, max: 4, step: 0.01, format: fixed },
  bgBlur: { label: 'Blur', min: 0, max: 100, step: 1, format: px },
  bgDim: { label: 'Dim', min: 0, max: 1, step: 0.01, format: pct },
  goo: { label: 'Stickiness', min: 4, max: 160, step: 1, format: px },
  drift: { label: 'Drift', min: 0, max: 300, step: 1, format: px },
  waveHeight: { label: 'Wave height', min: 0, max: 120, step: 1, format: px },
  waveLength: { label: 'Wave length', min: 80, max: 1200, step: 1, format: px },
  matteThreshold: { label: 'Threshold', min: 0.05, max: 0.95, step: 0.01, format: pct },
  matteSmooth: { label: 'Smoothing', min: 0, max: 60, step: 1, format: px },
  matteScale: { label: 'Matte size', min: 0.1, max: 3, step: 0.01, format: pct },
  magnify: { label: 'Magnification', min: 0.5, max: 4, step: 0.01, format: (v) => `${v.toFixed(2)}×` },
  ior: { label: 'Refraction', min: 1, max: 2.5, step: 0.01, format: fixed },
  thickness: { label: 'Thickness', min: 0, max: 400, step: 1, format: px },
  bevel: { label: 'Roundness', min: 4, max: 200, step: 1, format: px },
  gap: { label: 'Lift', min: 0, max: 400, step: 1, format: px },
  dispersion: { label: 'Dispersion', min: 0, max: 0.6, step: 0.01, format: fixed },
  frost: { label: 'Frost', min: 0, max: 80, step: 1, format: px },
  tintAmount: { label: 'Tint', min: 0, max: 1, step: 0.01, format: pct },
  fillAmount: { label: 'Fill', min: 0, max: 1, step: 0.01, format: pct },
  fillAngle: { label: 'Gradient angle', min: -180, max: 180, step: 1, format: deg },
  highlight: { label: 'Highlight', min: 0, max: 2, step: 0.01, format: pct },
  highlightWidth: { label: 'Highlight width', min: 1, max: 120, step: 1, format: px },
  highlightInset: { label: 'Highlight inset', min: 0, max: 200, step: 1, format: px },
  highlightLength: { label: 'Highlight length', min: 0, max: 180, step: 1, format: deg },
  lightAngle: { label: 'Light angle', min: -180, max: 180, step: 1, format: deg },
  shadow: { label: 'Shadow', min: 0, max: 1, step: 0.01, format: pct },
  shadowDistance: { label: 'Shadow distance', min: 0, max: 400, step: 1, format: px },
  stroke: { label: 'Width', min: 0, max: 80, step: 0.5, format: (v) => `${v.toFixed(1)} px` },
  strokeTaper: { label: 'Random taper', min: 0, max: 1, step: 0.01, format: pct },
  strokeLength: { label: 'Taper length', min: 40, max: 1200, step: 1, format: px },
  strokeCorner: { label: 'Corner sharpness', min: 0, max: 1, step: 0.01, format: pct },
  innerShadow: { label: 'Inner shadow', min: 0, max: 1, step: 0.01, format: pct },
  innerShadowBlur: { label: 'Inner shadow blur', min: 0, max: 200, step: 1, format: px },
  innerShadowDistance: { label: 'Inner shadow distance', min: 0, max: 200, step: 1, format: px },
};
export const METABALL_CHANNELS: Record<MetaballField, Channel> = {
  x: { label: 'X', min: -1200, max: 1200, step: 1, format: px },
  y: { label: 'Y', min: -1200, max: 1200, step: 1, format: px },
  r: { label: 'Size', min: 0, max: 500, step: 1, format: px },
  wander: { label: 'Drift', min: 0, max: 3, step: 0.01, format: pct },
};

export const metaballProp = (field: MetaballField, id: string): AnimProp => `${field}:${id}`;

const parse = (prop: string): { field: string; id: string | null } => {
  const at = prop.indexOf(':');
  return at < 0 ? { field: prop, id: null } : { field: prop.slice(0, at), id: prop.slice(at + 1) };
};

/** Whether a saved track's name is still a channel (an older build's is dropped). */
export function isAnimProp(prop: string): prop is AnimProp {
  const { field, id } = parse(prop);
  return Object.prototype.hasOwnProperty.call(id === null ? DOC_CHANNELS : METABALL_CHANNELS, field);
}

export function channelOf(prop: AnimProp): Channel {
  const { field, id } = parse(prop);
  return id === null ? DOC_CHANNELS[field as DocField] : METABALL_CHANNELS[field as MetaballField];
}

/* ---- Base values: the document's own fields ------------------------------- */

export function baseOf(p: Project, prop: AnimProp): number {
  const { field, id } = parse(prop);
  if (id === null) return p[field as DocField];
  return p.metaballs.find((b) => b.id === id)?.[field as MetaballField] ?? 0;
}

export function withBase(p: Project, prop: AnimProp, v: number): Project {
  const { field, id } = parse(prop);
  if (id === null) return { ...p, [field]: v };
  return { ...p, metaballs: p.metaballs.map((b): Metaball => (b.id === id ? { ...b, [field]: v } : b)) };
}

/* ---- Timeline rows ---------------------------------------------------------- */

const DOC_GROUPS: { id: string; name: string; props: DocField[] }[] = [
  { id: 'goo', name: 'Goo', props: ['goo', 'drift', 'waveHeight', 'waveLength'] },
  { id: 'matte', name: 'Matte', props: ['matteThreshold', 'matteSmooth', 'matteScale'] },
  {
    id: 'glass',
    name: 'Glass',
    props: ['magnify', 'ior', 'thickness', 'bevel', 'gap', 'dispersion', 'frost', 'tintAmount', 'fillAmount', 'fillAngle', 'highlight', 'highlightWidth', 'highlightInset', 'highlightLength', 'lightAngle', 'shadow', 'shadowDistance', 'innerShadow', 'innerShadowBlur', 'innerShadowDistance'],
  },
  { id: 'stroke', name: 'Stroke', props: ['stroke', 'strokeTaper', 'strokeLength', 'strokeCorner'] },
  { id: 'background', name: 'Background', props: ['bgScale', 'bgLine', 'bgAngle', 'bgShift', 'bgBlur', 'bgDim'] },
];

export const groupOf = (prop: AnimProp): string =>
  parse(prop).id ?? DOC_GROUPS.find((g) => (g.props as string[]).includes(prop))!.id;

/** The document's rows, plus one for each metaball that is animated or selected. */
export function groupsFor(p: Project, tracks: Partial<Record<AnimProp, Keyframe[]>>, selected: string | null) {
  const animated = new Set(Object.keys(tracks).map((k) => parse(k).id));
  const metaballs = p.metaballs
    .filter((b) => b.id === selected || animated.has(b.id))
    .map((b) => ({
      id: b.id,
      name: b.name,
      props: (Object.keys(METABALL_CHANNELS) as MetaballField[]).map((f) => metaballProp(f, b.id)),
    }));
  return [...metaballs, ...DOC_GROUPS];
}

/** The document at time `t`: every armed, unmuted channel sampled. */
export function resolveProject(
  p: Project,
  anim: { tracks: Partial<Record<AnimProp, Keyframe[]>>; muted: readonly string[] },
  t: number,
): Project {
  let out = p;
  for (const [prop, keys] of Object.entries(anim.tracks) as [AnimProp, Keyframe[]][]) {
    if (!keys?.length || anim.muted.includes(groupOf(prop))) continue;
    out = withBase(out, prop, sampleTrack(keys, t, baseOf(p, prop)));
  }
  return out;
}
