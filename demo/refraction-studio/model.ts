/**
 * The document: a background layer and a glass layer over it. The glass is
 * a set of metaballs that merge into one surface. One plain JSON object, edited
 * immutably. Lengths are composition pixels; a metaball's x and y are measured from
 * the composition's centre, so changing the frame keeps the layout.
 */
export type BgKind = 'stripes' | 'gradient' | 'dots' | 'grid' | 'image' | 'video';
/** Whether the fill is a picked file, not a pattern drawn from the colors. */
export const isPicture = (kind: BgKind) => kind === 'image' || kind === 'video';
/** What the glass is shaped by: its metaballs, a matte, or the two run together. */
export type GlassSource = 'metaballs' | 'matte' | 'both';
/** How the shadow darkens the background. The shader takes the index. */
export const SHADOW_BLENDS = ['multiply', 'colorBurn', 'linearBurn', 'overlay', 'softLight'] as const;
export type ShadowBlend = (typeof SHADOW_BLENDS)[number];

/** How the glass's fill mixes with what shows through it. The shader takes the index. */
export const FILL_BLENDS = [
  'normal', 'multiply', 'screen', 'overlay', 'softLight', 'hardLight',
  'colorDodge', 'colorBurn', 'linearBurn', 'difference',
] as const;
export type FillBlend = (typeof FILL_BLENDS)[number];

/** How the fill's color is laid out: one color, or a gradient from the first
 *  color to the second. Linear runs across the frame at an angle; radial runs
 *  out from the frame's centre to its corners; edge runs out from where the
 *  glass's roundness begins to its rim. The shader takes the index. */
export const FILL_STYLES = ['solid', 'linear', 'radial', 'edge'] as const;
export type FillStyle = (typeof FILL_STYLES)[number];

/** The lights as the glass would reflect them, or bars with round ends. */
export type HighlightStyle = 'reflection' | 'rounded';

export interface Metaball {
  id: string;
  name: string;
  x: number;
  y: number;
  r: number;
  /** How much of the document's drift this metaball takes: 0 pins it. */
  wander: number;
}

export interface Project {
  width: number;
  height: number;
  bgKind: BgKind;
  /** Stripes and gradients cycle through all four; dots sit on the first.
   *  A grid fills with the first and strokes with the second. */
  bgColors: string[];
  bgScale: number;
  /** The grid's line thickness. */
  bgLine: number;
  bgAngle: number;
  /** Travel along the pattern. A whole number is a seamless loop. */
  bgShift: number;
  /** Softens and darkens the background around the glass, never through it. */
  bgBlur: number;
  bgDim: number;

  glassSource: GlassSource;
  /** How bright the matte must be to be glass. */
  matteThreshold: number;
  matteInvert: boolean;
  /** Rounds off the matte's corners and ridges. */
  matteSmooth: number;
  /** 1 fits the whole matte in the frame. */
  matteScale: number;
  /** Times the matte plays per timeline, stretched to fit so it loops with the
   *  goo. 0 plays it at its own speed. */
  matteLoops: number;

  metaballs: Metaball[];
  /** How far apart metaballs reach for each other. */
  goo: number;
  drift: number;
  waveHeight: number;
  waveLength: number;
  /** Whole cycles of drift and waves over the timeline, so it always loops. */
  cycles: number;

  /** Zoom of the background through the glass, about each metaball's own centre
   *  (a matte's is the frame's). 1 is none. */
  magnify: number;
  ior: number;
  thickness: number;
  bevel: number;
  gap: number;
  dispersion: number;
  frost: number;
  tint: string;
  tintAmount: number;
  /** A flat layer of color in the glass, under its reflections. Where the tint
   *  filters the light coming through, this covers it: the amount is its opacity. */
  fillColor: string;
  fillAmount: number;
  fillBlend: FillBlend;
  fillStyle: FillStyle;
  /** Where a gradient fill ends; it starts at fillColor. */
  fillColor2: string;
  /** Which way a linear gradient runs, in degrees, like the background's. */
  fillAngle: number;
  /** The edge's shadow on the glass itself, from the side the light is on. Lies
   *  over the fill and under the reflections; the amount is its opacity. */
  innerShadow: number;
  innerShadowColor: string;
  innerShadowBlur: number;
  innerShadowDistance: number;
  highlight: number;
  highlightStyle: HighlightStyle;
  /** A drawn highlight's look; its length is in degrees of the lobe it sits on. */
  highlightColor: string;
  highlightWidth: number;
  highlightInset: number;
  highlightLength: number;
  lightAngle: number;
  shadow: number;
  /** How far the shadow falls, away from the light. */
  shadowDistance: number;
  shadowBlend: ShadowBlend;

  /** An outline along the glass's edge, centred on it. This is its full width;
   *  0 is none. */
  stroke: number;
  strokeColor: string;
  /** How far the width falls away at random along the edge: 0 is an even line,
   *  1 thins to nothing in places, leaving strokes that end in points. */
  strokeTaper: number;
  /** Roughly how long each swell of the taper is. */
  strokeLength: number;
  /** How the stroke turns a matte's corners: 0 is round, 1 comes to a point. */
  strokeCorner: number;
  /** Picks the random pattern. */
  strokeSeed: number;
}

export const MAX_METABALLS = 32;

export const FRAME_PRESETS = [
  { label: 'Square', width: 1080, height: 1080 },
  { label: 'Portrait', width: 1080, height: 1350 },
  { label: 'Story', width: 1080, height: 1920 },
  { label: 'Wide', width: 1920, height: 1080 },
];

const metaball = (n: number, x: number, y: number, r: number, wander = 1): Metaball => ({ id: `b${n}`, name: `Metaball ${n}`, x, y, r, wander });

/** A project saved before balls were called metaballs, brought up to date:
 *  `balls` becomes `metaballs`, the glass source of that name follows, and
 *  default names ("Ball 3") are renamed. Anything else passes through. */
export function migrateProject<T>(raw: T): T {
  if (!raw || typeof raw !== 'object') return raw;
  const { balls, ...rest } = raw as Record<string, unknown>;
  const p: Record<string, unknown> = Array.isArray(balls) && !('metaballs' in rest) ? { ...rest, metaballs: balls } : { ...(raw as Record<string, unknown>) };
  if (p.glassSource === 'balls') p.glassSource = 'metaballs';
  if (Array.isArray(p.metaballs)) {
    p.metaballs = p.metaballs.map((b: { name?: unknown }) =>
      typeof b?.name === 'string' && /^Ball \d+$/.test(b.name) ? { ...b, name: `Meta${b.name.toLowerCase()}` } : b,
    );
  }
  return p as T;
}

export const createProject = (): Project => ({
  width: 1080,
  height: 1080,
  bgKind: 'stripes',
  bgColors: ['#f3eadb', '#e4572e', '#17324d', '#f2b134'],
  bgScale: 360,
  bgLine: 6,
  bgAngle: 35,
  bgShift: 0,
  bgBlur: 0,
  bgDim: 0,
  glassSource: 'metaballs',
  matteThreshold: 0.5,
  matteInvert: false,
  matteSmooth: 20,
  matteScale: 1,
  matteLoops: 0,
  metaballs: [
    metaball(1, -250, -70, 175),
    metaball(2, 10, 60, 210),
    metaball(3, 270, -60, 150),
    metaball(4, 150, 290, 95, 1.6),
    metaball(5, -160, -320, 80, 1.8),
  ],
  goo: 45,
  drift: 80,
  waveHeight: 28,
  waveLength: 420,
  cycles: 1,
  magnify: 1,
  ior: 1.45,
  thickness: 130,
  bevel: 85,
  gap: 60,
  dispersion: 0.12,
  frost: 0,
  tint: '#bfe6ff',
  tintAmount: 0.2,
  fillColor: '#e4572e',
  fillAmount: 0,
  fillBlend: 'normal',
  fillStyle: 'solid',
  fillColor2: '#17324d',
  fillAngle: 90,
  innerShadow: 0,
  innerShadowColor: '#000000',
  innerShadowBlur: 40,
  innerShadowDistance: 20,
  highlight: 0.8,
  highlightStyle: 'reflection',
  highlightColor: '#ffffff',
  highlightWidth: 32,
  highlightInset: 48,
  highlightLength: 32,
  lightAngle: 120,
  shadow: 0.35,
  shadowDistance: 31,
  shadowBlend: 'multiply',
  stroke: 0,
  strokeColor: '#111111',
  strokeTaper: 1,
  strokeLength: 300,
  strokeCorner: 0,
  strokeSeed: 1,
});

/** A new metaball at a point, numbered past every one there is. */
export function newMetaball(p: Project, x = 0, y = 0): Metaball {
  const n = 1 + Math.max(0, ...p.metaballs.map((b) => Number(b.id.slice(1)) || 0));
  return metaball(n, Math.round(x), Math.round(y), 120);
}
