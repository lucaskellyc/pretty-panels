import { FILL_BLENDS, FILL_STYLES, isPicture, SHADOW_BLENDS, type Metaball, type BgKind, type Project } from './model';
import { findCorners, trace, type Corners } from './corners';
import { findHighlights } from './highlights';
import { PAD, type Matte } from './matte';
import { MatteField } from './matteField';
import { BG_FRAG, GLASS_FRAG, VERT } from './shaders';

/** Where the composition sits on the canvas, in device pixels. */
export interface Placement {
  width: number;
  height: number;
  originX: number;
  originY: number;
  scale: number;
}

const KINDS: BgKind[] = ['stripes', 'gradient', 'dots', 'grid', 'image', 'video'];

const linear = (hex: string): number[] =>
  [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });

export type Linked = ReturnType<typeof link>;
export function link(gl: WebGL2RenderingContext, frag: string) {
  const program = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as const) {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh) ?? 'shader');
    gl.attachShader(program, sh);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program) ?? 'link');
  const cache = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!cache.has(name)) cache.set(name, gl.getUniformLocation(program, name));
    return cache.get(name)!;
  };
  return { program, at };
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (l: number) => (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055);

/** A background's average color (sRGB bytes), dimmed as it is round the glass,
 *  as CSS. */
export function groundColor(mean: ArrayLike<number>, bgDim: number): string {
  const dim = Math.pow(1 - Math.min(1, Math.max(0, bgDim)), 2.2);
  const [r, g, b] = [0, 1, 2].map((i) => Math.round(toSrgb(toLinear(mean[i] / 255) * dim) * 255));
  return `rgb(${r} ${g} ${b})`;
}

/** A picture's average color, as sRGB bytes, taken in light like the
 *  background's mip. Read off a small copy, which is plenty for a mean. */
export async function pictureMean(picture: Blob): Promise<number[]> {
  const bitmap = await createImageBitmap(picture, { resizeWidth: 32, resizeHeight: 32, resizeQuality: 'medium' });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const px = ctx.getImageData(0, 0, 32, 32).data;
  const sum = [0, 0, 0];
  for (let i = 0; i < px.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += toLinear(px[i + c] / 255);
  return sum.map((s) => Math.round(toSrgb(s / (px.length / 4)) * 255));
}

/** Draws the composition. The background keeps its own texture, redrawn only
 *  when something about it changes. */
export class Renderer {
  private gl: WebGL2RenderingContext;
  private bg;
  private glass;
  private bgTex: WebGLTexture;
  private bgFbo: WebGLFramebuffer;
  /** Reads the background's last mip level: its average. */
  private meanFbo: WebGLFramebuffer;
  /** The background's average color, sRGB bytes. */
  private mean = new Uint8Array([255, 255, 255, 255]);
  private imageTex: WebGLTexture;
  /** Made on the first matte. */
  private field: MatteField | null = null;
  private outline: { matte: Matte; key: string; loops: number[][]; corners: Corners | null } | null = null;
  private bgKey = '';
  private bgSize = '';
  private image: ImageBitmap | null = null;
  /** The image's size, kept because a video's frames are closed once passed. */
  private imageSize = [1, 1];
  private imageRev = 0;

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: true });
    if (!gl) throw new Error('WebGL 2 is unavailable.');
    this.gl = gl;
    this.bg = link(gl, BG_FRAG);
    this.glass = link(gl, GLASS_FRAG);
    this.bgTex = this.texture();
    this.imageTex = this.texture();
    this.bgFbo = gl.createFramebuffer()!;
    this.meanFbo = gl.createFramebuffer()!;
    gl.bindVertexArray(gl.createVertexArray());
  }

  private texture() {
    const { gl } = this;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    return tex;
  }

  /** The picture behind the glass: an image, or a video's current frame. */
  setImage(image: ImageBitmap | null) {
    if (image === this.image) return;
    const { gl } = this;
    this.image = image;
    this.imageRev++;
    if (!image) return;
    gl.bindTexture(gl.TEXTURE_2D, this.imageTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    this.imageSize = [image.width, image.height];
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  private drawBackground(p: Project): number {
    const { gl } = this;
    const res = Math.min(2, Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)) / Math.max(p.width, p.height));
    const w = Math.round(p.width * res);
    const h = Math.round(p.height * res);
    // A picture background with no picture yet shows the gradient.
    const kind = isPicture(p.bgKind) && !this.image ? 'gradient' : p.bgKind;
    const key = JSON.stringify([w, h, kind, p.bgColors, p.bgScale, p.bgLine, p.bgAngle, p.bgShift, isPicture(kind) && this.imageRev]);
    if (key === this.bgKey) return res;
    this.bgKey = key;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.bgFbo);
    if (this.bgSize !== `${w}x${h}`) {
      this.bgSize = `${w}x${h}`;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bgTex, 0);
    }
    const { program, at } = this.bg;
    gl.useProgram(program);
    gl.viewport(0, 0, w, h);
    gl.bindTexture(gl.TEXTURE_2D, isPicture(kind) ? this.imageTex : null);
    gl.uniform1i(at('uImage'), 0);
    gl.uniform2f(at('uImageSize'), this.imageSize[0], this.imageSize[1]);
    gl.uniform2f(at('uTarget'), w, h);
    gl.uniform2f(at('uSize'), p.width, p.height);
    gl.uniform1i(at('uKind'), KINDS.indexOf(kind));
    gl.uniform3fv(at('uCol'), p.bgColors.flatMap(linear));
    gl.uniform1f(at('uScale'), Math.max(1, p.bgScale));
    gl.uniform1f(at('uLine'), p.bgLine);
    gl.uniform1f(at('uAngle'), (p.bgAngle * Math.PI) / 180);
    gl.uniform1f(at('uShift'), p.bgShift);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.generateMipmap(gl.TEXTURE_2D);
    // The 1×1 mip is the average, filtered in light since the texture is sRGB.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.meanFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.bgTex, Math.floor(Math.log2(Math.max(w, h))));
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, this.mean);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return res;
  }

  /** The composition's average color, as CSS: the background's, dimmed as it is
   *  around the glass. Up to date after draw(). */
  average(p: Project): string {
    return groundColor(this.mean, p.bgDim);
  }

  /** The matte's outline, and its corners once asked for. */
  private outlineOf(m: Matte, frame: number, p: Project) {
    const key = [frame, p.matteThreshold, p.matteInvert].join();
    if (this.outline?.matte !== m || this.outline.key !== key)
      this.outline = { matte: m, key, loops: trace(m, frame, p.matteThreshold, p.matteInvert), corners: null };
    return this.outline;
  }

  /** `metaballs` and `waves` are the goo at this moment (motion.ts); `matte` is the
   *  one shaping the glass, if any, and which of its frames. A `blend` over 0 moves
   *  that far on towards the next frame, its edges morphing across. */
  draw(p: Project, metaballs: Metaball[], waves: Float32Array, matte: { matte: Matte; frame: number; blend?: number } | null, place: Placement) {
    const { gl } = this;
    if (gl.isContextLost()) return;
    const res = this.drawBackground(p);
    let field: WebGLTexture | null = null;
    let next: WebGLTexture | null = null;
    const blend = matte && matte.matte.count > 1 ? Math.min(1, Math.max(0, matte.blend ?? 0)) : 0;
    /** Composition pixels to one of the matte's. */
    let texel = 1;
    if (matte) {
      const { matte: m, frame } = matte;
      texel = Math.max(1e-3, Math.min(p.width / (m.width - PAD * 2), p.height / (m.height - PAD * 2)) * p.matteScale);
      this.field ??= new MatteField(gl);
      const smooth = p.matteSmooth / 2 / texel;
      field = this.field.update(m, frame, p.matteThreshold, p.matteInvert, smooth);
      if (blend > 1e-3) next = this.field.update(m, (frame + 1) % m.count, p.matteThreshold, p.matteInvert, smooth, field);
    }
    const { program, at } = this.glass;
    const f = (name: string, v: number) => gl.uniform1f(at(name), v);
    const live = metaballs.filter((b) => b.r >= 1);
    gl.useProgram(program);
    gl.viewport(0, 0, place.width, place.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.bgTex);
    gl.uniform1i(at('uBg'), 0);
    if (field) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, field);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, next ?? field);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(at('uMatteSize'), matte!.matte.width, matte!.matte.height);
      f('uMatteTexel', texel);
    }
    gl.uniform1i(at('uMatte'), field ? 1 : 0);
    gl.uniform1i(at('uMatteNext'), field ? 2 : 0);
    f('uMatteBlend', next ? blend : 0);
    gl.uniform1i(at('uHasMatte'), field ? 1 : 0);
    gl.uniform2f(at('uRes'), place.width, place.height);
    gl.uniform2f(at('uOrigin'), place.originX, place.originY);
    gl.uniform2f(at('uSize'), p.width, p.height);
    f('uPx', place.scale);
    f('uBgRes', res);
    f('uBlur', p.bgBlur);
    f('uDim', p.bgDim);
    gl.uniform1i(at('uCount'), live.length);
    if (live.length) gl.uniform4fv(at('uMetaballs'), live.flatMap((b) => [b.x, b.y, b.r, 0]));
    gl.uniform4fv(at('uWaves'), waves);
    f('uGoo', Math.max(1, p.goo));
    f('uMagnify', Math.max(0.1, p.magnify));
    f('uIor', p.ior);
    f('uThickness', p.thickness);
    f('uBevel', Math.max(1, p.bevel));
    f('uGap', p.gap);
    f('uDispersion', p.dispersion);
    f('uFrost', p.frost);
    gl.uniform3fv(at('uTint'), linear(p.tint));
    f('uTintAmount', p.tintAmount);
    gl.uniform3fv(at('uFill'), linear(p.fillColor));
    f('uFillAmount', p.fillAmount);
    gl.uniform1i(at('uFillBlend'), Math.max(0, FILL_BLENDS.indexOf(p.fillBlend)));
    gl.uniform1i(at('uFillStyle'), Math.max(0, FILL_STYLES.indexOf(p.fillStyle)));
    gl.uniform3fv(at('uFill2'), linear(p.fillColor2));
    const fillAngle = (p.fillAngle * Math.PI) / 180;
    gl.uniform2f(at('uFillDir'), Math.cos(fillAngle), Math.sin(fillAngle));
    f('uHighlight', p.highlight);
    f('uShadow', p.shadow);
    f('uShadowDistance', p.shadowDistance);
    gl.uniform1i(at('uShadowBlend'), Math.max(0, SHADOW_BLENDS.indexOf(p.shadowBlend)));
    f('uStroke', p.stroke);
    gl.uniform3fv(at('uStrokeCol'), linear(p.strokeColor));
    f('uStrokeTaper', p.strokeTaper);
    f('uStrokeLength', Math.max(1, p.strokeLength));
    const drawn = p.highlightStyle === 'rounded';
    const cornered = p.stroke > 0 && p.strokeCorner > 0;
    const outline = matte && (drawn || cornered) ? this.outlineOf(matte.matte, blend >= 0.5 ? (matte.frame + 1) % matte.matte.count : matte.frame, p) : null;
    const corners = outline && cornered ? (outline.corners ??= findCorners(outline.loops)) : null;
    f('uStrokeCorner', corners ? p.strokeCorner : 0);
    f('uCornerSoft', p.matteSmooth);
    gl.uniform1i(at('uCornerCount'), corners?.count ?? 0);
    if (corners?.count) gl.uniform4fv(at('uCorners'), corners.data);
    gl.uniform3fv(at('uInnerCol'), linear(p.innerShadowColor));
    f('uInner', p.innerShadow);
    f('uInnerBlur', p.innerShadowBlur);
    f('uInnerDistance', p.innerShadowDistance);
    gl.uniform1i(at('uStrokeSeed'), p.strokeSeed);
    const light = (p.lightAngle * Math.PI) / 180;
    gl.uniform2f(at('uLight'), Math.cos(light), -Math.sin(light));
    gl.uniform1i(at('uDrawn'), drawn ? 1 : 0);
    if (drawn) {
      const bars = findHighlights(live, outline && { loops: outline.loops, texel, smooth: p.matteSmooth }, {
        light: [Math.cos(light), -Math.sin(light)],
        width: p.highlightWidth,
        inset: p.highlightInset,
        length: (p.highlightLength * Math.PI) / 180,
      });
      gl.uniform1i(at('uBarCount'), bars.count);
      if (bars.count) gl.uniform4fv(at('uBars'), bars.data);
      gl.uniform3fv(at('uBarCol'), linear(p.highlightColor));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
