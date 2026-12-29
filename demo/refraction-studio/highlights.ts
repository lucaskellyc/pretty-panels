import type { Metaball } from './model';

/**
 * Drawn highlights: a bar with round ends on the lit side of every lobe, set in
 * from the edge and bent along it, the way they are drawn by hand. Each is an arc
 * of a circle. A metaball's is known outright; a matte's is found on its traced
 * outline, wherever that faces the light and bulges towards it, so necks and
 * hollows get none. Sizes fade to nothing rather than switching off, so a lobe
 * can come and go in a moving matte.
 */
export const MAX_HIGHLIGHTS = 32;

export interface HighlightLook {
  /** Towards the light, a unit vector. */
  light: [number, number];
  width: number;
  /** From the edge to the middle of the bar. */
  inset: number;
  /** How much of the edge it runs along, in radians of the lobe. */
  length: number;
}

/** Per highlight, eight numbers: the arc's centre, its direction from there, its
 *  radius, half its angle, half its width, 0. */
export interface Highlights {
  count: number;
  data: Float32Array;
}

const TAU = Math.PI * 2;
const step = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The bar for a lobe of radius `r` whose edge faces the light at x, y. `run` is
 *  the length of edge it follows, `deep` how far it is to the shape's other side. */
function bar(x: number, y: number, r: number, run: number, deep: number, size: number, look: HighlightLook): number[] {
  // A small or thin lobe has a small bar, not one across it.
  const inset = Math.min(look.inset, r * 0.5, deep * 0.45);
  const width = Math.min(look.width, r * 0.5, deep * 0.35) * size;
  const [lx, ly] = look.light;
  const radius = r - inset;
  return [x - lx * r, y - ly * r, lx, ly, radius, Math.min(run / 2 / radius, 3), width / 2, 0];
}

function onMetaballs(metaballs: Metaball[], look: HighlightLook): number[][] {
  const [lx, ly] = look.light;
  return metaballs.map((b) => {
    const x = b.x + lx * b.r, y = b.y + ly * b.r;
    // Its lit edge may be buried in another metaball.
    let clear = Infinity;
    for (const o of metaballs) if (o !== b) clear = Math.min(clear, Math.hypot(x - o.x, y - o.y) - o.r);
    return bar(x, y, b.r, look.length * b.r, b.r * 2, step(-0.2, 0.05, clear / b.r), look);
  });
}

/** An outline ironed smooth, its points `gap` or so apart. */
function iron(loop: number[], sigma: number): { x: Float64Array; y: Float64Array; gap: number } {
  const len = loop.length / 2;
  // Evenly spaced first: marching squares leaves its points bunched.
  let total = 0;
  const upto = new Float64Array(len + 1);
  for (let i = 0; i < len; i++) {
    const j = (i + 1) % len;
    upto[i + 1] = total += Math.hypot(loop[2 * j] - loop[2 * i], loop[2 * j + 1] - loop[2 * i + 1]);
  }
  const n = Math.max(16, Math.round(total));
  const gap = total / n;
  const ex = new Float64Array(n), ey = new Float64Array(n);
  for (let k = 0, i = 0; k < n; k++) {
    while (i < len - 1 && upto[i + 1] < k * gap) i++;
    const t = (k * gap - upto[i]) / Math.max(1e-9, upto[i + 1] - upto[i]);
    const j = (i + 1) % len;
    ex[k] = loop[2 * i] + (loop[2 * j] - loop[2 * i]) * t;
    ey[k] = loop[2 * i + 1] + (loop[2 * j + 1] - loop[2 * i + 1]) * t;
  }
  const reach = Math.min(Math.floor((n - 1) / 2), Math.ceil(sigma * 2.5));
  const x = new Float64Array(n), y = new Float64Array(n);
  let weight = 0;
  for (let k = -reach; k <= reach; k++) {
    const w = Math.exp((-0.5 * k * k) / (sigma * sigma));
    weight += w;
    for (let i = 0; i < n; i++) {
      const j = (i + k + n) % n;
      x[i] += w * ex[j];
      y[i] += w * ey[j];
    }
  }
  for (let i = 0; i < n; i++) (x[i] /= weight), (y[i] /= weight);
  return { x, y, gap };
}

/** How far in from an edge point, away from the light, the shape ends. */
function depth(loops: number[][], x: number, y: number, [lx, ly]: [number, number]): number {
  let best = Infinity;
  for (const loop of loops)
    for (let i = 0, j = loop.length - 2; i < loop.length; j = i, i += 2) {
      // Each segment's ends, across and along the way in.
      const a = (loop[j] - x) * -ly + (loop[j + 1] - y) * lx, b = (loop[i] - x) * -ly + (loop[i + 1] - y) * lx;
      if (a > 0 === b > 0) continue;
      const u = -(loop[j] - x) * lx - (loop[j + 1] - y) * ly, v = -(loop[i] - x) * lx - (loop[i + 1] - y) * ly;
      const at = u + ((v - u) * a) / (a - b);
      // The edge it starts from is a texel or so off, being smoothed here.
      if (at > 4) best = Math.min(best, at);
    }
  return best;
}

/** `loops` in texels, the shape's inside always on the same hand (corners.ts). */
function onOutline(loops: number[][], texel: number, smooth: number, look: HighlightLook): number[][] {
  const out: number[][] = [];
  const facing = Math.atan2(look.light[1], look.light[0]);
  for (const loop of loops) {
    const { x, y, gap } = iron(loop, Math.max(4, smooth / texel));
    const n = x.length;
    // How far the edge's outward direction is turned from the light, at each point.
    const off = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n;
      const dx = x[b] - x[a], dy = y[b] - y[a];
      const t = Math.atan2(-dx, dy) - facing;
      off[i] = t - TAU * Math.round(t / TAU);
    }
    const turn = (i: number) => {
      const t = off[(i + 1) % n] - off[((i % n) + n) % n];
      return t - TAU * Math.round(t / TAU);
    };
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      // Through the light's direction, and turning the way a bulge does.
      if (!(off[i] <= 0 && off[j] > 0 && off[j] - off[i] < Math.PI)) continue;
      const t = -off[i] / (off[j] - off[i]);
      // Out both ways to the bar's ends, and on to where the lobe stops bulging.
      const walk = (way: 1 | -1) => {
        let turned = 0, run = 0, most = 0;
        let end = -1;
        for (let k = 0; k < n; k++) {
          const at = way > 0 ? i + k : i - k;
          turned += turn(((at % n) + n) % n);
          run += gap;
          most = Math.max(most, turned);
          if (end < 0 && (turned >= look.length / 2 || run >= n * gap * 0.08)) end = k;
          if (turned < most - 0.1 || turned > 1) break;
          if (end === k) ends.push([Math.max(turned, 1e-3), run]);
        }
        return most;
      };
      const ends: [number, number][] = [];
      const bulge = Math.min(walk(1), walk(-1));
      const size = step(0.15, 0.55, bulge);
      if (!size || ends.length < 2) continue;
      const run = (ends[0][1] + ends[1][1]) * texel;
      const r = Math.min(1e4, run / (ends[0][0] + ends[1][0]));
      const ax = x[i] + (x[j] - x[i]) * t, ay = y[i] + (y[j] - y[i]) * t;
      out.push(bar(ax * texel, ay * texel, r, run, depth(loops, ax, ay, look.light) * texel, size, look));
    }
  }
  return out;
}

export function findHighlights(
  metaballs: Metaball[],
  outline: { loops: number[][]; texel: number; smooth: number } | null,
  look: HighlightLook,
): Highlights {
  const all = [...onMetaballs(metaballs, look), ...(outline ? onOutline(outline.loops, outline.texel, outline.smooth, look) : [])]
    .filter((h) => h[6] > 0.25)
    .sort((a, b) => b[4] - a[4])
    .slice(0, MAX_HIGHLIGHTS);
  const data = new Float32Array(MAX_HIGHLIGHTS * 8);
  all.forEach((h, i) => data.set(h, i * 8));
  return { count: all.length, data };
}
