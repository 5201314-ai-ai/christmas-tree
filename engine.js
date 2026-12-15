/* ============================================================================
 * 3D 粒子浪漫双场景 WebGL 渲染引擎
 * 支持：实体不透明粒子 + 3D法线光照粒子 + 暖金串灯/星尘流/飘雪/十字星芒
 *       + 3D白色透视线框盒 + 光标三维散开与平滑复原 + 自下而上旋转聚拢开场
 * ============================================================================ */

export function perspectiveMatrix(fovDeg, aspect, near, far) {
  const f = 1.0 / Math.tan((fovDeg * Math.PI) / 360.0);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) / (near - far);
  m[11] = -1.0;
  m[14] = (2.0 * far * near) / (near - far);
  return m;
}

export function lookAtMatrix(eye, target, up) {
  let fx = target[0] - eye[0], fy = target[1] - eye[1], fz = target[2] - eye[2];
  let fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;

  let rx = fy * up[2] - fz * up[1];
  let ry = fz * up[0] - fx * up[2];
  let rz = fx * up[1] - fy * up[0];
  let rl = Math.hypot(rx, ry, rz) || 1;
  rx /= rl; ry /= rl; rz /= rl;

  const ux = ry * fz - rz * fy;
  const uy = rz * fx - rx * fz;
  const uz = rx * fy - ry * fx;

  const m = new Float32Array(16);
  m[0] = rx;  m[4] = ry;  m[8]  = rz;  m[12] = -(rx * eye[0] + ry * eye[1] + rz * eye[2]);
  m[1] = ux;  m[5] = uy;  m[9]  = uz;  m[13] = -(ux * eye[0] + uy * eye[1] + uz * eye[2]);
  m[2] = -fx; m[6] = -fy; m[10] = -fz; m[14] =  (fx * eye[0] + fy * eye[1] + fz * eye[2]);
  m[15] = 1.0;
  return m;
}

export function rotationMatrixYX(yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  // Column-major Rx * Ry
  const m = new Float32Array(16);
  m[0] = cy;       m[4] = 0;   m[8]  = sy;       m[12] = 0;
  m[1] = sp * sy;  m[5] = cp;  m[9]  = -sp * cy; m[13] = 0;
  m[2] = -cp * sy; m[6] = sp;  m[10] = cp * cy;  m[14] = 0;
  m[3] = 0;        m[7] = 0;   m[11] = 0;        m[15] = 1;
  return m;
}

export function mulMat4(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

export function mat3FromMat4(m) {
  return new Float32Array([
    m[0], m[1], m[2],
    m[4], m[5], m[6],
    m[8], m[9], m[10],
  ]);
}

export function createSeededRng(seed) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare = null;
  const normal = (mean = 0, std = 1) => {
    if (spare !== null) {
      const v = spare;
      spare = null;
      return mean + v * std;
    }
    let u = 0, v = 0;
    while (u <= 1e-7) u = next();
    v = next();
    const mag = Math.sqrt(-2.0 * Math.log(u));
    spare = mag * Math.sin(2.0 * Math.PI * v);
    return mean + mag * Math.cos(2.0 * Math.PI * v) * std;
  };
  const uniform = (a, b) => a + (b - a) * next();
  return { next, normal, uniform };
}

function buildWireframeBoxVertices(hx = 0.90, hy = 0.96, hz = 0.90) {
  const c = [
    [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
    [-hx, -hy,  hz], [hx, -hy,  hz], [hx, hy,  hz], [-hx, hy,  hz],
  ];
  const edges = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  const out = new Float32Array(edges.length * 6);
  let k = 0;
  for (const [a, b] of edges) {
    out[k++] = c[a][0]; out[k++] = c[a][1]; out[k++] = c[a][2];
    out[k++] = c[b][0]; out[k++] = c[b][1]; out[k++] = c[b][2];
  }
  return out;
}

const GLSL_COMMON = `
precision highp float;
const float TAU = 6.28318530718;

vec3 curlFlow(vec3 p, float t) {
  vec3 q1 = p * 2.8 + vec3(t * 0.62, -t * 0.78, t * 0.48);
  vec3 q2 = vec3(p.y * 0.8 - p.z * 0.6, p.z * 0.8 + p.x * 0.6, p.x * 0.8 - p.y * 0.6) * 5.6
            + vec3(-t * 1.05, t * 0.88, t * 0.72);
  vec3 v1 = vec3(sin(q1.y + cos(q1.z)), sin(q1.z + cos(q1.x)), sin(q1.x + cos(q1.y)));
  vec3 v2 = vec3(cos(q2.y - sin(q2.z)), cos(q2.z - sin(q2.x)), cos(q2.x - sin(q2.y))) * 0.52;
  return v1 + v2;
}

float bulbPulse(float seed, float y, float t) {
  float chase = 0.5 + 0.5 * sin(t * 2.4 - y * 7.0 + seed * 1.5);
  float tw = 0.5 + 0.5 * sin(t * (1.6 + 2.8 * fract(seed * 7.13)) + seed * 40.0);
  return 0.30 + 0.70 * mix(tw, chase, 0.55);
}

vec3 windSway(vec3 p, float seed, float mob, float t) {
  float gust = 0.65 + 0.35 * sin(t * 0.55 + p.y * 1.5);
  vec3 s = vec3(
    sin(t * 1.6 + p.y * 4.5 + seed * 0.4),
    0.55 * sin(t * 2.1 + p.x * 5.5 + seed * 0.4),
    cos(t * 1.4 + p.y * 3.8 + seed * 0.4)
  ) * 0.0085;
  s += curlFlow(p * 1.7, t * 0.55) * 0.0035;
  return s * mob * gust;
}

vec3 assemble(vec3 p, float seed, float intro, float t, out float k) {
  k = 0.0;
  if (intro <= 0.0005) return p;
  float hp = clamp((p.y + 0.96) / 1.92, 0.0, 1.0);
  float front = (1.0 - intro) * 1.40 - 0.15;
  k = clamp((hp - front) / 0.22, 0.0, 1.0);
  k = k * k * (3.0 - 2.0 * k);
  if (k <= 0.0) return p;
  float ang = k * (3.2 + 3.0 * seed);
  float cs = cos(ang), sn = sin(ang);
  vec3 e = vec3(p.x * (1.0 + 1.7 * k), p.y + k * (0.25 + 0.55 * seed), p.z * (1.0 + 1.7 * k));
  vec3 s = vec3(e.x * cs - e.z * sn, e.y, e.x * sn + e.z * cs);
  return s + curlFlow(p * 1.4, t * 0.8) * (0.22 * k);
}

uniform vec4 u_scatter_nodes[12];
uniform float u_aspect;
uniform float u_scatter_scale;

vec4 applyCursorScatter(vec3 p, float seed, mat4 mvp, float x_shift, float t, out float s_out) {
  vec4 clip0 = mvp * vec4(p, 1.0);
  clip0.x += x_shift * clip0.w;
  vec2 ndc0 = clip0.xy / max(clip0.w, 0.001);

  vec2 push2d = vec2(0.0);
  float energy = 0.0;
  for (int i = 0; i < 12; ++i) {
    vec4 node = u_scatter_nodes[i];
    if (node.z <= 0.002) continue;
    vec2 diff = (ndc0 - node.xy) * vec2(u_aspect, 1.0);
    float d2 = dot(diff, diff);
    float rad = max(0.04, node.w);
    float w = exp(-d2 / (rad * rad)) * node.z;
    energy += w;
    vec2 dir = diff / (sqrt(d2) + 0.04);
    push2d += dir * w;
  }

  float raw = clamp(energy, 0.0, 0.88);
  float ease = smoothstep(0.0, 1.0, raw) * u_scatter_scale;
  s_out = clamp(ease, 0.0, 1.0);
  if (ease <= 0.001) return clip0;

  float h1 = fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
  float h2 = fract(sin(dot(p, vec3(269.5, 183.3, 419.2))) * 43758.5453);
  float h3 = fract(sin(dot(p, vec3(419.2, 371.9, 128.5))) * 43758.5453);

  float a1 = h1 * TAU;
  float cz = h2 * 2.0 - 1.0;
  float sz_xy = sqrt(max(0.0, 1.0 - cz * cz));
  vec3 randDir = vec3(cos(a1) * sz_xy, cz, sin(a1) * sz_xy);
  vec3 swirl3d = curlFlow(p * 3.0 + h3 * 4.0, t * 1.35);
  float indiv = 0.45 + 0.70 * h3;
  vec3 p_scat = p + (randDir * 0.068 + swirl3d * 0.042) * (ease * indiv);

  vec4 clip1 = mvp * vec4(p_scat, 1.0);
  clip1.x += x_shift * clip1.w;

  vec2 pDir = push2d / (length(push2d) + 0.08);
  vec2 radial = vec2(pDir.x / max(u_aspect, 0.1), pDir.y) * (0.058 * ease * indiv);
  clip1.xy += radial * clip1.w;
  return clip1;
}
`;

const CORE_VS = GLSL_COMMON + `
uniform mat4 u_mvp;
uniform float u_time;
uniform float u_intro;
uniform float u_point_scale;
uniform float u_x_shift;
attribute vec3 a_pos;
attribute vec3 a_col;
attribute vec4 a_meta; // size, seed, mob, kind(0 normal, 1 bulb)
varying vec3 v_col;
void main() {
  float seed = a_meta.y;
  float mob = a_meta.z;
  vec3 p = a_pos + windSway(a_pos, seed, mob, u_time);
  float k;
  p = assemble(p, seed, u_intro, u_time, k);
  float scat;
  vec4 clip = applyCursorScatter(p, seed, u_mvp, u_x_shift, u_time, scat);
  gl_Position = clip;

  vec3 c = a_col;
  float sz = a_meta.x;
  if (a_meta.w > 0.5) {
    float pulse = bulbPulse(seed, a_pos.y, u_time);
    c = a_col * (0.55 + 0.85 * pulse);
    sz *= 0.85 + 0.30 * pulse;
  } else {
    c *= 0.94 + 0.10 * sin(u_time * 4.2 + seed * 43.0);
  }
  c *= (1.0 + 2.0 * k * (1.0 - k)) * (1.0 + 0.35 * scat);
  gl_PointSize = sz * u_point_scale * (3.40 / max(1.1, clip.w)) * (1.0 - 0.55 * k);
  v_col = c;
}
`;

const OPAQUE_FS = `
precision highp float;
varying vec3 v_col;
void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float r2 = dot(c, c);
  if (r2 > 0.25) discard;
  gl_FragColor = vec4(v_col * (1.05 - 0.64 * r2), 1.0);
}
`;

const LIT_VS = GLSL_COMMON + `
uniform mat4 u_mvp;
uniform mat3 u_model_rot;
uniform float u_time;
uniform float u_intro;
uniform float u_point_scale;
uniform float u_x_shift;
attribute vec3 a_pos;
attribute vec3 a_col;
attribute vec3 a_nrm;
attribute vec4 a_meta; // size, seed, material(0 matte, 1 glossy, 2 metal, 3 glitter, 4 star), swing
varying vec3 v_col;
void main() {
  float seed = a_meta.y;
  float mat = a_meta.z;
  float swing = a_meta.w;
  vec3 p = a_pos;
  if (swing > 1.6) {
    float wv = sin(u_time * 4.2);
    float amt = (swing - 1.5) * 0.85;
    p += vec3(wv * 0.011, abs(wv) * 0.009, cos(u_time * 4.2) * 0.004) * amt;
  } else {
    p += vec3(sin(u_time * 1.25 + seed * TAU), 0.0, cos(u_time * 1.05 + seed * TAU)) * (0.0065 * swing);
  }
  float k;
  p = assemble(p, seed, u_intro, u_time, k);
  float scat;
  vec4 clip = applyCursorScatter(p, seed, u_mvp, u_x_shift, u_time, scat);
  gl_Position = clip;

  vec3 n = normalize(u_model_rot * a_nrm);
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 L1 = normalize(vec3(-0.45, 0.65, 0.62));
  vec3 L2 = normalize(vec3(0.70, 0.15, 0.55));
  float d1 = max(dot(n, L1), 0.0);
  float d2 = max(dot(n, L2), 0.0);
  float s1 = pow(max(dot(n, normalize(L1 + V)), 0.0), 60.0);
  float s2 = pow(max(dot(n, normalize(L2 + V)), 0.0), 90.0);
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  vec3 b = a_col;
  vec3 c;
  if (mat < 0.5) {
    c = b * (0.30 + 0.80 * d1 + 0.25 * d2) + vec3(1.0, 0.85, 0.6) * 0.05 * s1;
  } else if (mat < 1.5) {
    c = b * (0.22 + 0.85 * d1 + 0.20 * d2) + vec3(1.0, 0.95, 0.88) * (1.1 * s1 + 0.6 * s2) + b * 0.35 * rim;
  } else if (mat < 2.5) {
    c = b * (0.20 + 0.65 * d1 + 0.25 * d2) + b * (1.4 * s1 + 0.8 * s2) + vec3(0.5) * s1 + b * 0.5 * rim;
  } else if (mat < 3.5) {
    float g = pow(max(0.0, sin(u_time * (3.0 + 4.0 * fract(seed * 13.1)) + dot(a_pos, vec3(311.7, 183.3, 247.1)))), 18.0);
    c = b * (0.25 + 0.70 * d1 + 0.20 * d2) + b * 0.9 * s1
        + vec3(1.0, 0.95, 0.85) * g * 1.4 * (0.3 + 0.7 * max(dot(n, V), 0.0));
  } else {
    float pulse = 0.88 + 0.12 * sin(u_time * 2.0);
    c = b * (0.65 + 0.55 * d1) * pulse + vec3(1.0, 0.95, 0.8) * (1.3 * s1 + 0.8 * s2) + b * 0.35;
  }
  c += b * vec3(1.0, 0.75, 0.45) * 0.10;
  v_col = c * (1.0 + 2.0 * k * (1.0 - k)) * (1.0 + 0.30 * scat);
  gl_PointSize = a_meta.x * u_point_scale * (3.40 / max(1.1, clip.w)) * (1.0 - 0.55 * k);
}
`;

const GLOW_VS = GLSL_COMMON + `
uniform mat4 u_mvp;
uniform float u_time;
uniform float u_intro;
uniform float u_point_scale;
uniform float u_x_shift;
uniform float u_spiral_mode; // 0 = rose bouquet, 1 = christmas tree
attribute vec3 a_pos;
attribute vec3 a_col;
attribute vec4 a_meta; // size, seed, alpha, kind(0 warm, 1 bulb halo, 2 spiral stream, 3 snow, 4 star glint)
varying vec3 v_col;
varying float v_alpha;
varying float v_soft;
varying float v_shape;

float spiralRadius(float u) {
  if (u_spiral_mode > 0.5) {
    return 0.62 * pow(1.0 - u, 0.90) * 1.12 + 0.07;
  }
  if (u < 0.28) return mix(0.28, 0.20, u / 0.28) + 0.06;
  if (u < 0.72) {
    float t = (u - 0.28) / 0.44;
    return mix(0.22, 0.80, sin(t * 1.570796)) + 0.06;
  }
  float t = (u - 0.72) / 0.28;
  return mix(0.80, 0.16, t * t) + 0.06;
}

void main() {
  float seed = a_meta.y;
  float kind = a_meta.w;
  float alpha = a_meta.z;
  float sz = a_meta.x;
  vec3 p = a_pos;
  float soft = 8.0;
  float shape = 0.0;
  float zb = 0.02;
  float k = 0.0;

  if (kind < 0.5) {
    alpha *= 0.85 + 0.15 * sin(u_time * 1.3 + seed * 30.0);
    p = assemble(p, seed, u_intro, u_time, k);
    alpha *= 1.0 - k;
    soft = 9.0;
  } else if (kind < 1.5) {
    float pulse = bulbPulse(seed, a_pos.y, u_time);
    alpha *= pulse;
    sz *= 0.72 + 0.38 * pulse;
    p = assemble(p, seed, u_intro, u_time, k);
    alpha *= 1.0 - k;
    soft = 7.5;
    zb = 0.04;
  } else if (kind < 2.5) {
    float u = fract(seed + u_time * 0.045);
    float th = u * 2.55 * TAU + 0.6;
    float r = spiralRadius(u);
    float py = (u_spiral_mode > 0.5) ? mix(-0.76, 0.84, u) : mix(-0.86, 0.78, u);
    vec3 sp = vec3(r * cos(th), py, r * sin(th));
    if (u_spiral_mode > 0.5) {
      float conv = smoothstep(0.84, 1.0, u);
      sp = mix(sp, vec3(0.0, 0.845, 0.0), conv);
      p = sp + a_pos * (1.0 + 0.8 * u) * (1.0 - 0.75 * conv);
    } else {
      p = sp + a_pos * (1.0 + 0.6 * u);
    }
    float fade = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.93, 1.0, u));
    alpha *= fade * (0.75 + 0.25 * sin(u_time * 11.0 + seed * 400.0)) * (1.0 - u_intro);
    soft = 5.5;
    zb = 0.01;
  } else if (kind < 3.5) {
    float fall = 0.065 + 0.055 * fract(seed * 7.7);
    float y = mod(a_pos.y + 0.96 - u_time * fall, 1.92) - 0.96;
    float x = a_pos.x + 0.035 * sin(u_time * 0.6 + seed * 25.0) + 0.015 * sin(u_time * 1.7 + seed * 9.0);
    float z = a_pos.z + 0.035 * cos(u_time * 0.5 + seed * 19.0);
    p = vec3(x, y, z);
    alpha *= smoothstep(-0.96, -0.86, y) * (1.0 - smoothstep(0.84, 0.96, y));
    soft = 6.0;
    zb = 0.0;
  } else {
    float g = pow(max(0.0, sin(u_time * (1.1 + 2.0 * fract(seed * 3.7)) + seed * 60.0)), 26.0);
    alpha *= g;
    sz *= 0.5 + 0.9 * g;
    p = assemble(p, seed, u_intro, u_time, k);
    alpha *= 1.0 - k;
    shape = 1.0;
    zb = 0.03;
  }

  float scat = 0.0;
  vec4 clip;
  if (kind > 2.5 && kind < 3.5) {
    clip = u_mvp * vec4(p, 1.0);
    clip.x += u_x_shift * clip.w;
  } else {
    clip = applyCursorScatter(p, seed, u_mvp, u_x_shift, u_time, scat);
  }
  clip.z -= zb * clip.w;
  gl_Position = clip;
  gl_PointSize = sz * u_point_scale * (3.35 / max(1.1, clip.w)) * (1.0 - 0.25 * scat);
  v_col = a_col;
  v_alpha = alpha * (1.0 - 0.35 * scat);
  v_soft = soft;
  v_shape = shape;
}
`;

const GLOW_FS = `
precision highp float;
varying vec3 v_col;
varying float v_alpha;
varying float v_soft;
varying float v_shape;
void main() {
  vec2 c = gl_PointCoord - vec2(0.5);
  float r2 = dot(c, c);
  if (r2 > 0.25) discard;
  float a;
  if (v_shape > 0.5) {
    float cr = exp(-abs(c.x) * 40.0) * exp(-abs(c.y) * 5.0) + exp(-abs(c.y) * 40.0) * exp(-abs(c.x) * 5.0);
    a = v_alpha * (cr + exp(-r2 * 40.0));
  } else {
    a = v_alpha * exp(-r2 * v_soft);
  }
  if (a < 0.004) discard;
  gl_FragColor = vec4(v_col, a);
}
`;

const BOX_VS = `
precision highp float;
uniform mat4 u_mvp;
uniform float u_x_shift;
attribute vec3 a_pos;
varying float v_depth;
void main() {
  vec4 clip = u_mvp * vec4(a_pos, 1.0);
  clip.x += u_x_shift * clip.w;
  v_depth = clip.w;
  gl_Position = clip;
}
`;

const BOX_FS = `
precision highp float;
varying float v_depth;
void main() {
  float fade = clamp(1.38 - 0.19 * v_depth, 0.36, 0.86);
  gl_FragColor = vec4(0.94, 0.95, 0.98, fade);
}
`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error("Shader compile error: " + gl.getShaderInfoLog(sh));
  }
  return sh;
}

function createProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error("Program link error: " + gl.getProgramInfoLog(prog));
  }
  return prog;
}

export class ParticleWebGLEngine {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext("webgl", {
      antialias: true,
      alpha: true,
      premultipliedAlpha: false,
      powerPreference: "high-performance",
    });
    if (!gl) throw new Error("当前浏览器不支持 WebGL");
    this.gl = gl;

    this.coreProg = createProgram(gl, CORE_VS, OPAQUE_FS);
    this.litProg = createProgram(gl, LIT_VS, OPAQUE_FS);
    this.glowProg = createProgram(gl, GLOW_VS, GLOW_FS);
    this.boxProg = createProgram(gl, BOX_VS, BOX_FS);

    this.boxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.boxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, buildWireframeBoxVertices(), gl.STATIC_DRAW);

    this.coreBuf = gl.createBuffer();
    this.litBuf = gl.createBuffer();
    this.glowBuf = gl.createBuffer();

    this.coreCount = 0;
    this.litCount = 0;
    this.glowCount = 0;
    this.spiralMode = 0.0;
  }

  uploadScene({ core, lit, glow, spiralMode = 0.0 }) {
    const gl = this.gl;
    this.spiralMode = spiralMode;

    gl.bindBuffer(gl.ARRAY_BUFFER, this.coreBuf);
    gl.bufferData(gl.ARRAY_BUFFER, core, gl.STATIC_DRAW);
    this.coreCount = core.length / 10;

    gl.bindBuffer(gl.ARRAY_BUFFER, this.litBuf);
    gl.bufferData(gl.ARRAY_BUFFER, lit, gl.STATIC_DRAW);
    this.litCount = lit.length / 13;

    gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuf);
    gl.bufferData(gl.ARRAY_BUFFER, glow, gl.STATIC_DRAW);
    this.glowCount = glow.length / 10;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(240, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
    return { w, h, dpr };
  }

  _bindScatter(prog, scatterFlat, aspect, scatterScale) {
    const gl = this.gl;
    gl.uniform4fv(gl.getUniformLocation(prog, "u_scatter_nodes"), scatterFlat);
    gl.uniform1f(gl.getUniformLocation(prog, "u_aspect"), aspect);
    gl.uniform1f(gl.getUniformLocation(prog, "u_scatter_scale"), scatterScale);
  }

  render({
    yaw,
    pitch,
    zoom,
    elapsed,
    intro,
    xShift,
    showBox,
    scatterFlat,
    scatterScale,
  }) {
    const gl = this.gl;
    const { w, h } = this.resize();
    const aspect = w / h;

    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const fov = aspect >= 1.25 ? 39.0 : 46.0;
    const proj = perspectiveMatrix(fov, aspect, 0.5, 18.0);
    const view = lookAtMatrix([0, 0.04, 4.48 / zoom], [0, -0.01, 0], [0, 1, 0]);
    const model = rotationMatrixYX(yaw, pitch);
    const mvp = mulMat4(proj, mulMat4(view, model));
    const modelRot = mat3FromMat4(model);

    const pointScale = (h / 768.0) * Math.pow(zoom, 0.55) * 1.16;

    // Pass 1: Opaque core particles
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);

    if (this.coreCount > 0) {
      gl.useProgram(this.coreProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.coreProg, "u_mvp"), false, mvp);
      gl.uniform1f(gl.getUniformLocation(this.coreProg, "u_time"), elapsed);
      gl.uniform1f(gl.getUniformLocation(this.coreProg, "u_intro"), intro);
      gl.uniform1f(gl.getUniformLocation(this.coreProg, "u_point_scale"), pointScale);
      gl.uniform1f(gl.getUniformLocation(this.coreProg, "u_x_shift"), xShift);
      this._bindScatter(this.coreProg, scatterFlat, aspect, scatterScale);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.coreBuf);
      const stride = 10 * 4;
      const locPos = gl.getAttribLocation(this.coreProg, "a_pos");
      const locCol = gl.getAttribLocation(this.coreProg, "a_col");
      const locMeta = gl.getAttribLocation(this.coreProg, "a_meta");
      gl.enableVertexAttribArray(locPos);
      gl.enableVertexAttribArray(locCol);
      gl.enableVertexAttribArray(locMeta);
      gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, stride, 0);
      gl.vertexAttribPointer(locCol, 3, gl.FLOAT, false, stride, 12);
      gl.vertexAttribPointer(locMeta, 4, gl.FLOAT, false, stride, 24);
      gl.drawArrays(gl.POINTS, 0, this.coreCount);
      gl.disableVertexAttribArray(locPos);
      gl.disableVertexAttribArray(locCol);
      gl.disableVertexAttribArray(locMeta);
    }

    // Pass 1b: Opaque lit particles (baubles, Santa, gifts, ribbons, star)
    if (this.litCount > 0) {
      gl.useProgram(this.litProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.litProg, "u_mvp"), false, mvp);
      gl.uniformMatrix3fv(gl.getUniformLocation(this.litProg, "u_model_rot"), false, modelRot);
      gl.uniform1f(gl.getUniformLocation(this.litProg, "u_time"), elapsed);
      gl.uniform1f(gl.getUniformLocation(this.litProg, "u_intro"), intro);
      gl.uniform1f(gl.getUniformLocation(this.litProg, "u_point_scale"), pointScale);
      gl.uniform1f(gl.getUniformLocation(this.litProg, "u_x_shift"), xShift);
      this._bindScatter(this.litProg, scatterFlat, aspect, scatterScale);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.litBuf);
      const stride = 13 * 4;
      const locPos = gl.getAttribLocation(this.litProg, "a_pos");
      const locCol = gl.getAttribLocation(this.litProg, "a_col");
      const locNrm = gl.getAttribLocation(this.litProg, "a_nrm");
      const locMeta = gl.getAttribLocation(this.litProg, "a_meta");
      gl.enableVertexAttribArray(locPos);
      gl.enableVertexAttribArray(locCol);
      gl.enableVertexAttribArray(locNrm);
      gl.enableVertexAttribArray(locMeta);
      gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, stride, 0);
      gl.vertexAttribPointer(locCol, 3, gl.FLOAT, false, stride, 12);
      gl.vertexAttribPointer(locNrm, 3, gl.FLOAT, false, stride, 24);
      gl.vertexAttribPointer(locMeta, 4, gl.FLOAT, false, stride, 36);
      gl.drawArrays(gl.POINTS, 0, this.litCount);
      gl.disableVertexAttribArray(locPos);
      gl.disableVertexAttribArray(locCol);
      gl.disableVertexAttribArray(locNrm);
      gl.disableVertexAttribArray(locMeta);
    }

    // Pass 2: 3D wireframe box
    if (showBox) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.boxProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.boxProg, "u_mvp"), false, mvp);
      gl.uniform1f(gl.getUniformLocation(this.boxProg, "u_x_shift"), xShift);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.boxBuf);
      const locPos = gl.getAttribLocation(this.boxProg, "a_pos");
      gl.enableVertexAttribArray(locPos);
      gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, 24);
      gl.disableVertexAttribArray(locPos);
    }

    // Pass 3: Additive fairy-light halos, golden stardust streams, snow, star glints
    if (this.glowCount > 0) {
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.useProgram(this.glowProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.glowProg, "u_mvp"), false, mvp);
      gl.uniform1f(gl.getUniformLocation(this.glowProg, "u_time"), elapsed);
      gl.uniform1f(gl.getUniformLocation(this.glowProg, "u_intro"), intro);
      gl.uniform1f(gl.getUniformLocation(this.glowProg, "u_point_scale"), pointScale);
      gl.uniform1f(gl.getUniformLocation(this.glowProg, "u_x_shift"), xShift);
      gl.uniform1f(gl.getUniformLocation(this.glowProg, "u_spiral_mode"), this.spiralMode);
      this._bindScatter(this.glowProg, scatterFlat, aspect, scatterScale);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuf);
      const stride = 10 * 4;
      const locPos = gl.getAttribLocation(this.glowProg, "a_pos");
      const locCol = gl.getAttribLocation(this.glowProg, "a_col");
      const locMeta = gl.getAttribLocation(this.glowProg, "a_meta");
      gl.enableVertexAttribArray(locPos);
      gl.enableVertexAttribArray(locCol);
      gl.enableVertexAttribArray(locMeta);
      gl.vertexAttribPointer(locPos, 3, gl.FLOAT, false, stride, 0);
      gl.vertexAttribPointer(locCol, 3, gl.FLOAT, false, stride, 12);
      gl.vertexAttribPointer(locMeta, 4, gl.FLOAT, false, stride, 24);
      gl.drawArrays(gl.POINTS, 0, this.glowCount);
      gl.disableVertexAttribArray(locPos);
      gl.disableVertexAttribArray(locCol);
      gl.disableVertexAttribArray(locMeta);
      gl.depthMask(true);
    }
  }
}
