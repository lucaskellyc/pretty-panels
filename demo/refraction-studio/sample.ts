import type { AnimDoc } from '../../src';
import type { AnimProp } from './channels';
import type { Project } from './model';

/** "Start with sample": frosted, outlined glass over a blue grid that slides one
 *  whole cell per loop. Made in the studio and saved from it. Earlier samples are
 *  kept in samples/, as documents the studio opens. */
export const sampleProject = (): Project => ({
  width: 1080,
  height: 1080,
  bgKind: 'grid',
  bgColors: ['#00a3d7', '#00c7fc', '#17324d', '#f2b134'],
  bgScale: 732,
  bgLine: 16,
  bgAngle: 0,
  bgShift: -4,
  bgBlur: 0,
  bgDim: 0.13,
  glassSource: 'metaballs',
  matteThreshold: 0.65,
  matteInvert: true,
  matteSmooth: 17,
  matteScale: 0.87,
  matteLoops: 0,
  metaballs: [
    { id: 'b1', name: 'Metaball 1', x: 207, y: 100, r: 224, wander: 1.09 },
    { id: 'b2', name: 'Metaball 2', x: -110, y: -173, r: 213, wander: 0.98 },
    { id: 'b5', name: 'Metaball 5', x: -251, y: 262, r: 80, wander: 1.23 },
  ],
  goo: 53,
  drift: 59,
  waveHeight: 21,
  waveLength: 1005,
  cycles: 2,
  magnify: 1.04,
  ior: 1.56,
  thickness: 106,
  bevel: 98,
  gap: 86,
  dispersion: 0.6,
  frost: 10,
  tint: '#ffffff',
  tintAmount: 1,
  fillColor: '#ffffff',
  fillAmount: 0.15,
  fillBlend: 'overlay',
  innerShadow: 0.43,
  innerShadowColor: '#05437b',
  innerShadowBlur: 80,
  innerShadowDistance: 43,
  highlight: 0.79,
  highlightStyle: 'rounded',
  highlightColor: '#ffffff',
  highlightWidth: 35,
  highlightInset: 65,
  highlightLength: 26,
  lightAngle: 48,
  shadow: 0.37,
  shadowDistance: 52,
  shadowBlend: 'multiply',
  stroke: 25,
  strokeColor: '#aaeeff',
  strokeTaper: 0.6,
  strokeLength: 813,
  strokeCorner: 0,
  strokeSeed: 644580,
});

export const sampleAnim = (): Pick<AnimDoc<AnimProp>, 'duration' | 'tracks'> => ({
  duration: 10,
  tracks: {
    bgShift: [
      { t: 0, v: -2, ease: 'ease', curve: { ox: 0.4827195631970261, oy: 0.43174592391304367, ix: 0.4810786477695167, iy: 0.41419157608695656 } },
      { t: 10, v: -3, ease: 'ease' },
    ],
  },
});
