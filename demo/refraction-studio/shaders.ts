export const VERT = `#version 300 es
void main() {
  // One triangle over the whole target.
  gl_Position = vec4(vec2(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1), 0, 1);
}`;

/** The background layer, drawn to an sRGB texture in composition space (row 0
 *  is the top). Colors in and out are linear. */
export const BG_FRAG = `#version 300 es
precision highp float;
uniform vec2 uTarget;
uniform vec2 uSize;
uniform int uKind;
uniform vec3 uCol[4];
uniform float uScale, uLine, uAngle, uShift;
uniform sampler2D uImage;
uniform vec2 uImageSize;
out vec4 o;

void main() {
  vec2 p = (gl_FragCoord.xy / uTarget - 0.5) * uSize;
  vec2 dir = vec2(cos(uAngle), sin(uAngle));
  vec2 q = vec2(dot(p, dir), dot(p, vec2(-dir.y, dir.x)));
  vec3 c;
  if (uKind == 0) {
    // Four bands to a period, each edge softened over one texel.
    float u = (q.x / uScale + uShift) * 4.0;
    float w = fwidth(u);
    int i = int(mod(floor(u), 4.0));
    c = mix(uCol[i], uCol[(i + 1) % 4], smoothstep(1.0 - w, 1.0, fract(u)));
  } else if (uKind == 1) {
    float u = (q.x / (uScale * 4.0) + uShift) * 4.0;
    int i = int(mod(floor(u), 4.0));
    c = mix(uCol[i], uCol[(i + 1) % 4], smoothstep(0.0, 1.0, fract(u)));
  } else if (uKind == 2) {
    vec2 g = q / uScale * 3.0 + vec2(uShift * 3.0, 0.0);
    vec2 cell = floor(g);
    float d = length(g - cell - 0.5) - 0.32;
    float w = 3.0 / uScale * uSize.x / uTarget.x;
    c = mix(uCol[1 + int(mod(cell.x + cell.y, 3.0))], uCol[0], smoothstep(-w, w, d));
  } else if (uKind == 3) {
    // Cells the size of the dots', so whole shifts loop; they run
    // corner to corner, so both sets of lines move. Distance to the
    // nearest line each way, in composition pixels.
    float cell = uScale / 3.0;
    vec2 d = abs(fract(q / cell + uShift * 3.0 + 0.5) - 0.5) * cell;
    // A line under a texel wide fades rather than breaking up.
    float w = uSize.x / uTarget.x;
    vec2 on = clamp((max(uLine, w) * 0.5 - d) / w + 0.5, 0.0, 1.0) * min(1.0, uLine / w);
    c = mix(uCol[0], uCol[1], max(on.x, on.y));
  } else {
    // Cover the frame, then zoom and turn about its centre.
    float cover = max(uSize.x / uImageSize.x, uSize.y / uImageSize.y) * uScale / 360.0;
    c = texture(uImage, q / (uImageSize * cover) + 0.5).rgb;
  }
  o = vec4(c, 1);
}`;

/**
 * The composition: the background, and the glass over it.
 *
 * Each metaball is a paraboloid that is about a distance near its rim and smooth at
 * its centre. A matte, if there is one, brings its own distances (matteField.ts).
 * A soft minimum joins them all into one field (negative inside), and
 * that field's depth drives a rounded height profile. Its slope gives the
 * surface normal; a ray straight down is refracted there and lands on the
 * background some way off.
 */
export const GLASS_FRAG = `#version 300 es
precision highp float;
precision highp int;
const int TAPS = 24;
uniform vec2 uRes, uOrigin, uSize;
uniform float uPx;             // device pixels per composition pixel
uniform sampler2D uBg;
uniform float uBgRes;          // background texels per composition pixel
uniform float uBlur, uDim;     // the background around the glass only
uniform int uCount;
uniform vec4 uMetaballs[32];
uniform vec4 uWaves[3];
uniform bool uHasMatte;
uniform sampler2D uMatte;      // distance and its gradient, in texels
uniform sampler2D uMatteNext;  // the same for the next frame,
uniform float uMatteBlend;     // mixed in this far
uniform vec2 uMatteSize;
uniform float uMatteTexel;     // composition pixels per texel
uniform float uGoo, uMagnify, uIor, uThickness, uBevel, uGap, uDispersion, uFrost;
uniform vec3 uTint;
uniform vec3 uFill;
uniform float uFillAmount;
uniform int uFillBlend;         // FILL_BLENDS, model.ts
uniform int uFillStyle;         // FILL_STYLES, model.ts
uniform vec3 uFill2;            // a gradient's far end
uniform vec2 uFillDir;          // a linear gradient's way
uniform float uTintAmount, uHighlight, uShadow, uShadowDistance;
uniform vec2 uLight;
uniform int uShadowBlend;       // SHADOW_BLENDS, model.ts
uniform float uStroke, uStrokeTaper, uStrokeLength, uStrokeCorner, uCornerSoft;
uniform bool uDrawn;            // highlights drawn, not reflected
uniform int uBarCount;
uniform vec4 uBars[64];         // highlights.ts, two each
uniform vec3 uBarCol;
uniform int uCornerCount;
uniform vec4 uCorners[128];     // corners.ts, two each
uniform vec3 uInnerCol;
uniform float uInner, uInnerBlur, uInnerDistance;
uniform vec3 uStrokeCol;
uniform int uStrokeSeed;
out vec4 o;

// Where the waves move p to.
vec2 bent(vec2 p) {
  vec2 q = p;
  for (int i = 0; i < 3; i++) {
    vec4 w = uWaves[i];
    q += normalize(vec2(-w.y, w.x)) * w.w * sin(dot(p, w.xy) + w.z);
  }
  return q;
}

// The surface field at p, and its gradient. 'centre' is what the glass here
// magnifies about: the metaballs' centres (a matte's is the frame's), mixed as the
// surface is, so the zoom flows across a merge without a seam.
vec3 field(vec2 p, out vec2 centre) {
  vec2 q = bent(p);
  float lo = 1e9;
  for (int i = 0; i < uCount; i++) {
    vec2 d = q - uMetaballs[i].xy;
    float r = uMetaballs[i].z;
    lo = min(lo, 0.5 * (dot(d, d) / r - r));
  }
  vec3 matte = vec3(0);
  if (uHasMatte) {
    vec2 t = q / uMatteTexel + uMatteSize * 0.5;
    vec2 in_ = clamp(t, vec2(0.5), uMatteSize - 0.5);
    matte = textureLod(uMatte, in_ / uMatteSize, 0.0).xyz;
    // Distances mix into a morph: the edge glides between frames.
    if (uMatteBlend > 0.0) matte = mix(matte, textureLod(uMatteNext, in_ / uMatteSize, 0.0).xyz, uMatteBlend);
    // Past the matte's edge, carry on from it.
    float past = length(t - in_);
    if (past > 0.0) matte = vec3(matte.x + past, (t - in_) / past);
    matte.x *= uMatteTexel;
    lo = min(lo, matte.x);
  }
  float sum = 0.0;
  vec2 g = vec2(0);
  centre = vec2(0);
  if (uHasMatte) {
    sum = exp((lo - matte.x) / uGoo);
    g = sum * matte.yz;
  }
  for (int i = 0; i < uCount; i++) {
    vec2 d = q - uMetaballs[i].xy;
    float r = uMetaballs[i].z;
    float e = exp((lo - 0.5 * (dot(d, d) / r - r)) / uGoo);
    sum += e;
    g += e * d / r;
    centre += e * uMetaballs[i].xy;
  }
  g /= max(sum, 1e-6);
  centre /= max(sum, 1e-6);
  // Back through the waves' bend (its transposed Jacobian).
  vec2 grad = g;
  for (int i = 0; i < 3; i++) {
    vec4 w = uWaves[i];
    grad += w.xy * w.w * cos(dot(p, w.xy) + w.z) * dot(normalize(vec2(-w.y, w.x)), g);
  }
  return vec3(lo - uGoo * log(max(sum, 1e-6)), grad);
}

float noise(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

// A steady random direction for a lattice point.
vec2 spoke(ivec2 i) {
  uint h = uint(i.x) * 374761393u + uint(i.y) * 668265263u + uint(uStrokeSeed) * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h = (h ^ (h >> 16)) * 2654435761u;
  float a = float(h >> 16) / 65536.0 * 6.2831853;
  return vec2(cos(a), sin(a));
}

// Smooth gradient noise, about -0.7 to 0.7.
float swell(vec2 p) {
  ivec2 i = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(dot(spoke(i), f), dot(spoke(i + ivec2(1, 0)), f - vec2(1, 0)), u.x),
    mix(dot(spoke(i + ivec2(0, 1)), f - vec2(0, 1)), dot(spoke(i + ivec2(1, 1)), f - vec2(1, 1)), u.x),
    u.y);
}

// The distance to the edge with the matte's corners drawn out to points: past a
// corner, the distance to the lines of its two sides rather than to its tip.
float corner(vec2 c, float d) {
  // A needle-thin tip is cut off here (a miter limit of 4).
  if (abs(d) > uStroke * 2.0 + 1.0) return d;
  vec2 q = bent(c);
  int near = -1;
  float best = 1e9;
  for (int i = 0; i < uCornerCount; i++) {
    float e = distance(q, uCorners[i * 2].xy * uMatteTexel);
    if (e < best) { best = e; near = i; }
  }
  if (near < 0) return d;
  vec4 at = uCorners[near * 2];
  vec4 n = uCorners[near * 2 + 1];
  // One that cuts in is one that juts out, seen from the other side.
  float juts = sign(at.z);
  n *= juts;
  vec2 v = q - at.xy * uMatteTexel;
  float a = dot(v, n.xy), b = dot(v, n.zw);
  float along = dot(n.xy, n.zw);
  float sharp = max(a, b);
  // Beyond the ends of both sides, a true distance is to the tip.
  bool past = b - along * a > 0.0 && a - along * b > 0.0;
  float round_ = past ? length(v) : sharp;
  // Only where this corner is what the edge here is: not by another part of the
  // shape, nor a metaball merged over it. Smoothing sets a tip back, more the thinner
  // it is, so there the match is loose; down the sides it has to be close, as
  // they may soon bend away.
  float thin = sqrt(max(0.5 + 0.5 * along, 0.03));
  float set = 3.0 + 1.5 * uMatteTexel + uCornerSoft / thin;
  float down = past ? 0.0 : sqrt(max(dot(v, v) - sharp * sharp, 0.0));
  float slack = mix(set, 1.0 + 0.5 * uMatteTexel, smoothstep(set, set * 2.0, down));
  float ours = 1.0 - smoothstep(slack, slack * 2.0, abs(d * juts - round_));
  float reach = uStroke * 0.5 / thin + set;
  ours *= 1.0 - smoothstep(reach, reach * 1.7, down);
  return mix(d, sharp * juts, ours * abs(at.z));
}

// How much of the stroke covers c, given the surface field there. The taper is
// read at the nearest point of the edge, so it varies along the line and never
// across it. It belongs to the place, not the glass: a shape that drifts and
// comes back finds the same taper, so loops still meet.
float stroke(vec2 c, vec3 f) {
  float steep = max(length(f.yz), 1e-3);
  float d = f.x / steep;
  float wide = uStroke;
  float line = uStrokeCorner > 0.0 ? mix(d, corner(c, d), uStrokeCorner) : d;
  if (uStrokeTaper > 0.0) {
    vec2 edge = c - d * f.yz / steep;
    // Turned off the frame's axes, so the lattice doesn't show.
    vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * edge / uStrokeLength * 2.0;
    wide *= 1.0 - uStrokeTaper * (1.0 - smoothstep(-0.25, 0.4, swell(q)));
  }
  // Under a pixel wide it fades, rather than breaking up.
  float px = wide * uPx;
  return clamp(0.5 + max(px, 1.0) * 0.5 - abs(line) * uPx, 0.0, 1.0) * min(px, 1.0);
}

// How much of a drawn highlight covers c: the nearest of the arcs, with round ends.
float bars(vec2 c) {
  vec2 q = bent(c);
  float d = 1e9;
  for (int i = 0; i < uBarCount; i++) {
    vec4 at = uBars[i * 2], arc = uBars[i * 2 + 1];
    vec2 v = q - at.xy;
    // In the arc's own frame: x along the way it faces, y to either side.
    vec2 w = vec2(dot(v, at.zw), abs(dot(v, vec2(-at.w, at.z))));
    vec2 end = vec2(cos(arc.y), sin(arc.y));
    bool within = end.y * w.x - end.x * w.y > 0.0;
    d = min(d, (within ? abs(length(w) - arc.x) : distance(w, end * arc.x)) - arc.z);
  }
  return clamp(0.5 - d * uPx, 0.0, 1.0);
}

vec2 bend(vec3 n, float ior, float drop) {
  vec3 r = refract(vec3(0, 0, -1), n, 1.0 / ior);
  return r.xy / max(-r.z, 0.05) * drop;
}

// The background as seen around the glass: a Gaussian of taps, each from a mip
// level coarse enough to close the gaps between them.
vec3 around(vec2 p) {
  float base = max(0.0, log2(uBgRes / uPx));
  if (uBlur <= 0.0) return textureLod(uBg, p / uSize, base).rgb;
  const int N = 40;
  float lod = max(base, log2(max(1.0, uBlur * uBgRes * 0.4)));
  vec3 sum = vec3(0);
  float weight = 0.0;
  for (int i = 0; i < N; i++) {
    float r2 = (float(i) + 0.5) / float(N);
    float a = float(i) * 2.39996323;
    float w = exp(-3.0 * r2);
    sum += w * textureLod(uBg, (p + vec2(cos(a), sin(a)) * sqrt(r2) * uBlur) / uSize, lod).rgb;
    weight += w;
  }
  return sum / weight;
}

vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

vec3 decode(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

// A rectangular light seen along r: 1 inside, 0 outside. It hangs in the
// direction 'to', 'size' its half width and height at unit distance.
float panel(vec3 r, vec3 to, vec2 size, float soften) {
  vec3 z = normalize(to);
  vec3 x = normalize(vec3(-z.y, z.x, 0));
  float facing = dot(r, z);
  if (facing <= 0.0) return 0.0;
  vec2 d = abs(vec2(dot(r, x), dot(r, cross(z, x))) / facing) - size + 0.06;
  // Slightly rounded corners.
  float edge = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.06;
  return 1.0 - smoothstep(-soften, soften, edge);
}

// The studio the glass reflects: a dim room, lighter towards the key; the key,
// a softbox; and a strip light opposite. The lights are far brighter than
// white, as glass seen face-on reflects only about 4% of them.
vec3 room(vec3 r, float soften) {
  float up = smoothstep(-1.0, 1.0, dot(r.xy, uLight));
  float key = panel(r, vec3(uLight * 0.9, 0.45), vec2(0.62, 0.3), soften);
  float strip = panel(r, vec3(-uLight, 0.25), vec2(0.7, 0.07), soften);
  return mix(vec3(0.03, 0.035, 0.045), vec3(0.55, 0.6, 0.66), up * up) + key * vec3(22, 21.5, 20.5) + strip * vec3(9, 9.5, 10.5);
}

// The background under a shadow of strength a. Multiply is done in light; the
// rest on encoded color, as design tools do. The burns take the shadow as a
// grey layer, the others as black at that opacity.
vec3 shade(vec3 c, float a) {
  if (uShadowBlend == 0) return c * (1.0 - a);
  vec3 b = encode(c);
  if (uShadowBlend == 1) b = 1.0 - (1.0 - b) / max(1.0 - a, 1e-3);
  else if (uShadowBlend == 2) b -= a;
  else if (uShadowBlend == 3) b = mix(b, max(2.0 * b - 1.0, 0.0), a);
  else b = mix(b, b * b, a);
  return decode(clamp(b, 0.0, 1.0));
}

// The fill's color at c, encoded: one color, or a gradient mixed on encoded
// color as design tools mix theirs. 'x' is how far in from the rim c is, over
// the roundness (0 at the rim, 1 past it).
vec3 fillColor(vec2 c, float x) {
  vec3 a = encode(uFill);
  if (uFillStyle == 0) return a;
  float t;
  if (uFillStyle == 1) {
    // End to end across the frame, whichever way it runs.
    float reach = dot(abs(uFillDir), uSize) * 0.5;
    t = dot(c, uFillDir) / max(reach, 1e-3) * 0.5 + 0.5;
  }
  else if (uFillStyle == 2) t = length(c) / max(length(uSize) * 0.5, 1e-3);
  else t = 1.0 - x;
  return mix(a, encode(uFill2), clamp(t, 0.0, 1.0));
}

// The fill over what shows through the glass. Blended on encoded color, as
// design tools do, so each mode looks the way it does there.
vec3 fill(vec3 under, vec2 c, float x) {
  vec3 b = encode(under), s = fillColor(c, x), m = s;
  if (uFillBlend == 1) m = b * s;
  else if (uFillBlend == 2) m = b + s - b * s;
  else if (uFillBlend == 3) m = mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, b));
  else if (uFillBlend == 4) {
    vec3 lift = mix(((16.0 * b - 12.0) * b + 4.0) * b, sqrt(b), step(0.25, b));
    m = mix(b - (1.0 - 2.0 * s) * b * (1.0 - b), b + (2.0 * s - 1.0) * (lift - b), step(0.5, s));
  }
  else if (uFillBlend == 5) m = mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, s));
  else if (uFillBlend == 6) m = min(b / max(1.0 - s, 1e-3), 1.0);
  else if (uFillBlend == 7) m = 1.0 - min((1.0 - b) / max(s, 1e-3), 1.0);
  else if (uFillBlend == 8) m = max(b + s - 1.0, 0.0);
  else if (uFillBlend == 9) m = abs(b - s);
  return decode(mix(b, m, uFillAmount));
}

void main() {
  vec2 p = (vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) - uOrigin) / uPx;
  vec2 half_ = uSize * 0.5;
  vec2 c = p - half_;

  vec2 centre;
  vec3 f = field(c, centre);
  float x = clamp(-f.x / uBevel, 0.5 / uBevel, 1.0);
  float s = sqrt(1.0 - (1.0 - x) * (1.0 - x));
  float h = uThickness * s;
  vec3 n = normalize(vec3(uThickness * (1.0 - x) / (s * uBevel) * f.yz, 1.0));
  float drop = h + uGap;
  // Where the ray would land unbent: nearer the centre, the more it magnifies.
  vec2 from = half_ + centre + (c - centre) / uMagnify;
  vec2 mid = from + bend(n, uIor, drop);
  // How much the glass shrinks what it shows here, for picking a mip level.
  vec2 dx = dFdx(mid), dy = dFdy(mid);
  float squeeze = max(length(dx), length(dy)) * uBgRes;

  // What the surface reflects, and how fast that turns from pixel to pixel:
  // the lights' edges are softened by it, so they stay smooth where it is steep.
  vec3 r = reflect(vec3(0, 0, -1), n);
  float soften = clamp(length(fwidth(r)), 0.035, 0.5);

  if (any(lessThan(p, vec2(0))) || any(greaterThan(p, uSize))) { o = vec4(0); return; }

  float grain = noise(gl_FragCoord.xy);
  bool empty = uCount == 0 && !uHasMatte;
  float cover = empty ? 0.0 : clamp(0.5 - f.x / max(length(f.yz), 1e-3) * uPx, 0.0, 1.0);
  vec3 col = vec3(0);

  if (cover < 1.0) {
    // Dimmed by eye, not by light: 50% looks half as bright.
    col = around(p) * pow(1.0 - uDim, 2.2);
    if (uShadow > 0.0 && !empty) {
      float soft = 30.0 + uGap * 0.5;
      vec2 unused;
      float d = field(c + uLight * uShadowDistance, unused).x;
      col = shade(col, uShadow * (1.0 - smoothstep(-soft, soft, d)));
    }
  }

  if (cover > 0.0) {
    vec3 sum = vec3(0), weight = vec3(0);
    float lod = clamp(log2(max(max(squeeze * 0.35, uFrost * uBgRes * 0.45), 1.0)), 0.0, 6.0);
    for (int i = 0; i < TAPS; i++) {
      float k = float(i);
      // Position in the spectrum, red to blue, and in the frost's disc.
      float t = fract(k * 0.61803399 + grain);
      vec3 w = clamp(1.5 - abs(4.0 * t - vec3(1, 2, 3)), 0.0, 1.0);
      float a = k * 2.39996323 + grain * 6.2831853;
      vec2 disc = vec2(cos(a), sin(a)) * sqrt((k + 0.5) / float(TAPS)) * uFrost;
      vec2 at = from + bend(n, max(1.0, uIor + uDispersion * (t - 0.5)), drop) + disc;
      sum += w * textureLod(uBg, at / uSize, lod).rgb;
      weight += w;
    }
    vec3 glass = sum / weight;

    glass *= mix(vec3(1), uTint, uTintAmount * (0.35 + 0.65 * s));
    if (uFillAmount > 0.0) glass = fill(glass, c, x);
    if (uInner > 0.0) {
      // Dark where, looking towards the light, the glass's edge is in the way.
      float soft = max(uInnerBlur, 0.5 / uPx);
      vec2 unused;
      float d = field(c + uLight * uInnerDistance, unused).x;
      glass = decode(mix(encode(glass), encode(uInnerCol), uInner * smoothstep(-soft, soft, d)));
    }
    // Light is traded, not added: what the surface reflects, it doesn't let
    // through. Schlick's Fresnel, from the glass's own refractive index.
    float f0 = (uIor - 1.0) / (uIor + 1.0);
    f0 *= f0;
    float fresnel = f0 + (1.0 - f0) * pow(1.0 - n.z, 5.0);
    if (uDrawn) glass = mix(glass, uBarCol, bars(c) * min(uHighlight, 1.0));
    else glass = mix(glass, room(r, soften), clamp(fresnel * uHighlight, 0.0, 1.0));

    col = mix(col, glass, cover);
  }
  if (uStroke > 0.0 && !empty) col = mix(col, uStrokeCol, stroke(c, f));
  o = vec4(encode(col) + (grain - 0.5) / 255.0, 1);
}`;
