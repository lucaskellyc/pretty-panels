import type { Metaball, Project } from './model';

/**
 * The goo's own motion, on top of any keyframes. Everything is a sine that
 * turns a whole number of times over the timeline, so the last frame always
 * meets the first. Pure functions of time: scrubbing and playing agree.
 */
const TAU = Math.PI * 2;

/** A steady pseudo-random number in 0–1 for a metaball, `k` picking which. */
function seed(id: string, k: number): number {
  let h = 2166136261 ^ (k * 374761393);
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const phaseAt = (p: Project, t: number, duration: number) => (TAU * Math.round(p.cycles) * t) / duration;

/** The metaballs where they are at `phase`: their placed positions plus drift. */
export function liveMetaballs(p: Project, phase: number): Metaball[] {
  return p.metaballs.map((b) => {
    const amp = p.drift * b.wander;
    if (!amp) return b;
    const s = (k: number) => seed(b.id, k) * TAU;
    const turn = seed(b.id, 9) < 0.5 ? -1 : 1;
    return {
      ...b,
      x: b.x + amp * (0.7 * Math.sin(turn * phase + s(1)) + 0.3 * Math.sin(2 * phase + s(2))),
      y: b.y + amp * (0.7 * Math.cos(turn * phase + s(1) + 0.6) + 0.3 * Math.sin(2 * phase + s(3))),
      r: b.r * (1 + Math.min(0.12, amp / 1000) * Math.sin(phase + s(4))),
    };
  });
}

/** Three travelling waves that bend the surface: direction × wavenumber,
 *  phase and height, packed for the shader. */
export function waves(p: Project, phase: number): Float32Array {
  const spec = [
    { deg: 20, k: 1, amp: 0.5, turn: 1 },
    { deg: 105, k: 1.31, amp: 0.35, turn: -2 },
    { deg: -50, k: 0.77, amp: 0.4, turn: 1 },
  ];
  const k0 = TAU / Math.max(1, p.waveLength);
  return new Float32Array(
    spec.flatMap(({ deg, k, amp, turn }, i) => {
      const a = (deg * Math.PI) / 180;
      return [Math.cos(a) * k * k0, Math.sin(a) * k * k0, turn * phase + i * 2.1, amp * p.waveHeight];
    }),
  );
}
