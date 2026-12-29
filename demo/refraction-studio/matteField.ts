import { PAD, type Matte } from './matte';
import { link, type Linked } from './renderer';

/**
 * Turns a matte's frame into what the glass is built from: at every texel, the
 * distance to the shape's edge (negative inside) and which way it grows. It
 * finds the edge to a fraction of a texel, spreads the nearest edge point
 * outwards by jump flooding, then smooths the result so ridges and corners round
 * off like liquid. All on the GPU, and only when something changes.
 */
const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uSrc;
out vec4 o;
ivec2 at() { return ivec2(gl_FragCoord.xy); }
vec4 get(ivec2 p) { return texelFetch(uSrc, clamp(p, ivec2(0), textureSize(uSrc, 0) - 1), 0); }
`;

/** Brightness less the threshold, softened a touch against compression noise. */
const LEVEL = `${HEAD}
uniform float uThreshold;
uniform bool uInvert;
uniform int uPad;
float v(ivec2 p) {
  // The padding is always empty, inverted or not.
  if (any(lessThan(p, ivec2(uPad))) || any(greaterThanEqual(p, textureSize(uSrc, 0) - uPad))) return 0.0;
  float b = get(p).r;
  return uInvert ? 1.0 - b : b;
}
void main() {
  float sum = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) sum += v(at() + ivec2(x, y)) * float((2 - abs(x)) * (2 - abs(y)));
  o = vec4(sum / 16.0 - uThreshold);
}`;

/** xy: the way to the nearest edge point; z: whether one is known; w: side. */
const SEED = `${HEAD}
void main() {
  float c = get(at()).r;
  float l = get(at() - ivec2(1, 0)).r, r = get(at() + ivec2(1, 0)).r;
  float t = get(at() - ivec2(0, 1)).r, b = get(at() + ivec2(0, 1)).r;
  bool in_ = c > 0.0;
  bool edge = (l > 0.0) != in_ || (r > 0.0) != in_ || (t > 0.0) != in_ || (b > 0.0) != in_;
  vec2 g = vec2(r - l, b - t) * 0.5;
  vec2 to = -c * g / max(dot(g, g), 1e-5);
  to *= min(1.0, 1.5 / max(length(to), 1e-5));
  o = vec4(edge ? to : vec2(0), edge ? 1.0 : 0.0, in_ ? -1.0 : 1.0);
}`;

const FLOOD = `${HEAD}
uniform int uStep;
void main() {
  ivec2 size = textureSize(uSrc, 0);
  vec4 best = get(at());
  float d = best.z > 0.0 ? dot(best.xy, best.xy) : 1e9;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 step_ = ivec2(x, y) * uStep;
    ivec2 p = at() + step_;
    if (any(lessThan(p, ivec2(0))) || any(greaterThanEqual(p, size))) continue;
    vec4 s = get(p);
    if (s.z == 0.0) continue;
    vec2 to = s.xy + vec2(step_);
    float e = dot(to, to);
    if (e < d) { d = e; best.xyz = vec3(to, 1); }
  }
  o = best;
}`;

const DISTANCE = `${HEAD}
void main() {
  vec4 s = get(at());
  // No edge anywhere: an empty frame.
  o = vec4(s.w * (s.z > 0.0 ? length(s.xy) : 1000.0));
}`;

const BLUR = `${HEAD}
uniform ivec2 uDir;
uniform float uSigma;
void main() {
  float sum = 0.0, weight = 0.0;
  int n = min(48, int(ceil(uSigma * 2.5)));
  for (int i = -n; i <= n; i++) {
    float w = exp(-0.5 * float(i * i) / (uSigma * uSigma));
    sum += w * get(at() + uDir * i).r;
    weight += w;
  }
  o = vec4(sum / weight);
}`;

const SLOPE = `${HEAD}
void main() {
  float x = get(at() + ivec2(1, 0)).r - get(at() - ivec2(1, 0)).r;
  float y = get(at() + ivec2(0, 1)).r - get(at() - ivec2(0, 1)).r;
  o = vec4(get(at()).r, vec2(x, y) * 0.5, 1);
}`;

/** A finished field, and which frame it is of. */
interface Slot {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  matte: Matte | null;
  key: string;
  /** When it was last asked for, to pick the one to overwrite. */
  used: number;
}

export class MatteField {
  private gl: WebGL2RenderingContext;
  private passes: Record<'level' | 'seed' | 'flood' | 'distance' | 'blur' | 'slope', Linked>;
  private source: WebGLTexture;
  private targets: { tex: WebGLTexture; fbo: WebGLFramebuffer }[];
  private full: boolean;
  private size = '';
  /** Two, so a blend between neighbouring frames builds one new field per frame. */
  private slots: Slot[];
  private clock = 0;

  constructor(gl: WebGL2RenderingContext) {
    // Half floats round a deep distance to 1/32 of a texel, which the reflections
    // show as ragged edges. Work in full ones; the slopes that come out fit in half.
    this.full = !!gl.getExtension('EXT_color_buffer_float');
    if (!this.full && !gl.getExtension('EXT_color_buffer_half_float'))
      throw new Error("This graphics card can't draw a matte.");
    this.gl = gl;
    this.passes = {
      level: link(gl, LEVEL),
      seed: link(gl, SEED),
      flood: link(gl, FLOOD),
      distance: link(gl, DISTANCE),
      blur: link(gl, BLUR),
      slope: link(gl, SLOPE),
    };
    this.source = this.texture();
    // Two to work between, then the results.
    this.targets = [0, 1].map(() => ({ tex: this.texture(), fbo: gl.createFramebuffer()! }));
    this.slots = [0, 1].map(() => ({ tex: this.texture(), fbo: gl.createFramebuffer()!, matte: null, key: '', used: 0 }));
  }

  private texture() {
    const { gl } = this;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
    for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.CLAMP_TO_EDGE);
    return tex;
  }

  /** The field for a frame, in texels. `smooth` is in texels too. `keep` is a
   *  field still wanted, not to be written over. */
  update(m: Matte, frame: number, threshold: number, invert: boolean, smooth: number, keep: WebGLTexture | null = null): WebGLTexture {
    const { gl, passes } = this;
    const key = [frame, threshold, invert, smooth].join();
    const used = ++this.clock;
    const hit = this.slots.find((s) => s.matte === m && s.key === key);
    if (hit) {
      hit.used = used;
      return hit.tex;
    }

    gl.activeTexture(gl.TEXTURE0);
    const size = `${m.width}x${m.height}`;
    if (size !== this.size) {
      this.size = size;
      for (const s of this.slots) s.matte = null;
      for (const [i, { tex, fbo }] of [...this.targets, ...this.slots].entries()) {
        const full = this.full && i < 2;
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, full ? gl.RGBA32F : gl.RGBA16F, m.width, m.height, 0, gl.RGBA, full ? gl.FLOAT : gl.HALF_FLOAT, null);
        // Full floats can't be filtered everywhere, and the passes fetch exact texels.
        if (i < 2) for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.NEAREST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      }
    }
    const bytes = m.width * m.height;
    gl.bindTexture(gl.TEXTURE_2D, this.source);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, m.width, m.height, 0, gl.RED, gl.UNSIGNED_BYTE, m.data.subarray(frame * bytes, (frame + 1) * bytes));
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.viewport(0, 0, m.width, m.height);

    let from = this.source;
    let to = 0;
    const run = ({ program, at }: Linked, set?: (at: Linked['at']) => void) => {
      gl.useProgram(program);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.targets[to].fbo);
      gl.bindTexture(gl.TEXTURE_2D, from);
      gl.uniform1i(at('uSrc'), 0);
      set?.(at);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      from = this.targets[to].tex;
      to = 1 - to;
    };

    const blur = (sigma: number) => {
      for (const [x, y] of [[1, 0], [0, 1]])
        run(passes.blur, (at) => {
          gl.uniform2i(at('uDir'), x, y);
          gl.uniform1f(at('uSigma'), sigma);
        });
    };

    run(passes.level, (at) => {
      gl.uniform1f(at('uThreshold'), threshold);
      gl.uniform1i(at('uInvert'), invert ? 1 : 0);
      gl.uniform1i(at('uPad'), PAD);
    });
    // Iron the outline first: a stair-step left in it runs inwards as a ripple.
    if (smooth > 0.25) blur(smooth * 0.75);
    run(passes.seed);
    // Halving strides, then one more at 1 to mend what the flood misses.
    const strides = [1];
    for (let s = 1; s < Math.max(m.width, m.height); s *= 2) strides.unshift(s);
    for (const stride of strides) run(passes.flood, (at) => gl.uniform1i(at('uStep'), stride));
    run(passes.distance);
    if (smooth > 0.25) blur(smooth);
    const slot = this.slots.filter((s) => s.tex !== keep).sort((a, b) => a.used - b.used)[0];
    Object.assign(slot, { matte: m, key, used });
    gl.useProgram(passes.slope.program);
    gl.bindFramebuffer(gl.FRAMEBUFFER, slot.fbo);
    gl.bindTexture(gl.TEXTURE_2D, from);
    gl.uniform1i(passes.slope.at('uSrc'), 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return slot.tex;
  }
}
