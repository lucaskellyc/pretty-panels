import { PAD, type Matte } from './matte';

/**
 * Finds a matte's corners, so the stroke can turn them sharply. A distance field
 * only knows how far the edge is, and rounds every corner it goes out past; here
 * the outline is traced instead, and straight lines fitted to the runs either
 * side of each bend. Where they meet is the corner, even if the matte has
 * rounded it off a little. A bend whose sides are curved is not a corner.
 */
export const MAX_CORNERS = 64;

/** Per corner, eight numbers: x, y (texels from the matte's centre), how much of
 *  a corner it is (0-1; negative where it cuts in), 0, and the two outward normals. */
export interface Corners {
  count: number;
  data: Float32Array;
}

/** Texels along the outline to skip past a bend, and how far to fit up to: tight
 *  corners, then ones the matte has rounded more. */
const SCALES = [[3, 12], [7, 22], [14, 38]];
const step = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The outline's closed loops as flat x, y lists, points about a texel apart, with
 *  the inside always on the same hand. */
export function trace(m: Matte, frame: number, threshold: number, invert: boolean): number[][] {
  const { width: w, height: h } = m;
  const src = m.data.subarray(frame * w * h, (frame + 1) * w * h);
  const level = new Float32Array(w * h).fill(-threshold);
  // As matteField.ts reads it: padding empty, softened by one texel.
  const raw = new Float32Array(w * h);
  for (let y = PAD; y < h - PAD; y++)
    for (let x = PAD; x < w - PAD; x++) raw[y * w + x] = invert ? 1 - src[y * w + x] / 255 : src[y * w + x] / 255;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      level[i] =
        (raw[i - w - 1] + raw[i - w + 1] + raw[i + w - 1] + raw[i + w + 1] + 2 * (raw[i - w] + raw[i + w] + raw[i - 1] + raw[i + 1]) + 4 * raw[i]) / 16 -
        threshold;
    }
  // Marching squares. An edge between texels is twice its first texel's index,
  // plus one if it runs down; `next` leads from the edge a cell's outline enters
  // by to the one it leaves by.
  const next = new Map<number, number>();
  for (let y = 0; y < h - 1; y++)
    for (let x = 0; x < w - 1; x++) {
      const i = y * w + x;
      const a = level[i] > 0, b = level[i + 1] > 0, c = level[i + w + 1] > 0, d = level[i + w] > 0;
      if (a === b && b === c && c === d) continue;
      // Clockwise round the cell: out of the shape on one edge, back in on the next.
      const sides = [[a, b, 2 * i], [b, c, 2 * (i + 1) + 1], [c, d, 2 * (i + w)], [d, a, 2 * i + 1]] as const;
      for (let k = 0; k < 4; k++) {
        if (!sides[k][0] || sides[k][1]) continue;
        for (let j = 1; j < 4; j++) {
          const s = sides[(k + j) % 4];
          if (!s[0] && s[1]) {
            next.set(sides[k][2], s[2]);
            break;
          }
        }
      }
    }
  const loops: number[][] = [];
  while (next.size) {
    const loop: number[] = [];
    let at: number | undefined = next.keys().next().value;
    while (at !== undefined && next.has(at)) {
      const i = at >> 1;
      const down = at & 1;
      const t = level[i] / (level[i] - level[down ? i + w : i + 1]);
      loop.push((i % w) + 0.5 + (down ? 0 : t) - w / 2, Math.floor(i / w) + 0.5 + (down ? t : 0) - h / 2);
      const to: number = next.get(at)!;
      next.delete(at);
      at = to;
    }
    if (loop.length >= 32) loops.push(loop);
  }
  return loops;
}

/** The line best through `n` of the loop's points from `from`: its middle, its
 *  direction of travel, and the furthest any point strays from it. */
function fit(loop: number[], from: number, n: number) {
  const len = loop.length / 2;
  const at = (k: number) => 2 * ((((from + k) % len) + len) % len);
  let mx = 0, my = 0;
  for (let k = 0; k < n; k++) {
    mx += loop[at(k)] / n;
    my += loop[at(k) + 1] / n;
  }
  let xx = 0, xy = 0, yy = 0;
  for (let k = 0; k < n; k++) {
    const x = loop[at(k)] - mx, y = loop[at(k) + 1] - my;
    xx += x * x;
    xy += x * y;
    yy += y * y;
  }
  const a = 0.5 * Math.atan2(2 * xy, xx - yy);
  let dx = Math.cos(a), dy = Math.sin(a);
  if (dx * (loop[at(n - 1)] - loop[at(0)]) + dy * (loop[at(n - 1) + 1] - loop[at(0) + 1]) < 0) (dx = -dx), (dy = -dy);
  let stray = 0;
  for (let k = 0; k < n; k++) stray = Math.max(stray, Math.abs((loop[at(k)] - mx) * dy - (loop[at(k) + 1] - my) * dx));
  return { mx, my, dx, dy, stray };
}

interface Corner {
  x: number;
  y: number;
  strength: number;
  normals: number[];
}

export function findCorners(loops: number[][]): Corners {
  const all: Corner[] = [];
  for (const loop of loops) {
    const len = loop.length / 2;
    const bends: { i: number; clear: number; score: number; corner: Corner }[] = [];
    for (const [scale, [skip, reach]] of SCALES.entries()) {
      if (len < reach * 2) break;
      const n = reach - skip;
      // Every run once; a point's two sides are the runs that end and start near it.
      const runs = Array.from({ length: len }, (_, i) => fit(loop, i, n));
      // How far each run itself turns, from its first half to its second.
      const half = n >> 1;
      const halves = Array.from({ length: len }, (_, i) => fit(loop, i, half));
      const curl = runs.map((_, i) => {
        const a = halves[i], b = halves[(i + n - half) % len];
        return 2 * Math.abs(Math.atan2(a.dx * b.dy - a.dy * b.dx, a.dx * b.dx + a.dy * b.dy));
      });
      for (let i = 0; i < len; i++) {
        const p = runs[(i - reach + 1 + len) % len];
        const q = runs[(i + skip) % len];
        const cross = p.dx * q.dy - p.dy * q.dx;
        const turn = Math.atan2(Math.abs(cross), p.dx * q.dx + p.dy * q.dy);
        // At a corner all the turning is at the bend; on a curve the sides share it.
        const spread = Math.max(curl[(i - reach + 1 + len) % len], curl[(i + skip) % len]) / Math.max(turn, 1e-3);
        const strength = step(0.44, 0.8, turn) * (1 - step(scale ? 0.2 : 0.3, scale ? 0.4 : 0.6, Math.max(p.stray, q.stray))) * (1 - step(2.8, 3.0, turn)) * (1 - step(0.2, 0.4, spread));
        if (strength < 0.15) continue;
        const t = ((q.mx - p.mx) * q.dy - (q.my - p.my) * q.dx) / cross;
        const x = p.mx + p.dx * t, y = p.my + p.dy * t;
        const off = Math.hypot(x - loop[2 * i], y - loop[2 * i + 1]);
        // The lines must meet ahead of one run and behind the other, not far off.
        if (t < 0 || (x - q.mx) * q.dx + (y - q.my) * q.dy > 0 || off > reach) continue;
        const juts = cross > 0 ? 1 : -1;
        bends.push({
          i,
          clear: reach,
          // The middle of the bend sits nearest where the lines meet. A wider
          // look has to be clearly surer to win: it may take in two corners.
          score: strength * turn - 0.15 * scale - 0.02 * off - 0.2 * Math.max(p.stray, q.stray),
          corner: { x, y, strength: strength * juts, normals: [p.dy, -p.dx, q.dy, -q.dx] },
        });
      }
    }
    const taken = new Uint8Array(len);
    const found: Corner[] = [];
    bends.sort((a, b) => b.score - a.score);
    for (const { i, clear, corner } of bends) {
      // A wide look finds the same corner from further along the side.
      if (taken[i] || found.some((f) => Math.hypot(f.x - corner.x, f.y - corner.y) < clear / 2)) continue;
      found.push(corner);
      for (let k = -clear + 1; k < clear; k++) taken[(i + k + len) % len] = 1;
    }
    all.push(...found);
  }
  all.sort((a, b) => Math.abs(b.strength) - Math.abs(a.strength));
  const count = Math.min(MAX_CORNERS, all.length);
  const data = new Float32Array(MAX_CORNERS * 8);
  for (let i = 0; i < count; i++) data.set([all[i].x, all[i].y, all[i].strength, 0, ...all[i].normals], i * 8);
  return { count, data };
}
