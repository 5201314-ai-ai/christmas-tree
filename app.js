/* ============================================================================
 * 3D 精致粒子圣诞树与小圣诞老人专属网站主控逻辑
 * ============================================================================ */
import { ParticleWebGLEngine } from "./engine.js";
import { buildChristmasTreeScene } from "./tree-scene.js";

const canvas = document.getElementById("gl-canvas");
const loadingEl = document.getElementById("loading");
const btnLights = document.getElementById("btn-lights");
const btnReplay = document.getElementById("btn-replay");

const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || window.innerWidth < 768;
const DENSITY = isMobile ? 0.55 : 1.0;

const engine = new ParticleWebGLEngine(canvas);
const cache = { warm: null, rainbow: null };

let lightStyle = "warm";
let showBox = false;
let rotatePaused = false;

let yaw = -0.25;
let pitch = 0.06;
let zoom = isMobile ? 0.92 : 1.0;
let introRemain = 2.6;
const INTRO_DUR = 2.6;

// 12 节点光标三维散开与平滑复原力场
const scatterNodes = new Float32Array(12 * 4);
let trailCursor = 1;
let lastTrail = [9.0, 9.0];
let mouseNdc = [9.0, 9.0];
let dragging = false;
let dragLast = [0, 0];

function loadTree(style) {
  lightStyle = style;
  if (!cache[style]) cache[style] = buildChristmasTreeScene(DENSITY, style);
  engine.uploadScene(cache[style]);
}

function isCursorOnTree(nx, ny) {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (ny < -0.60 * zoom || ny > 0.62 * zoom) return false;
  const h = Math.max(0, Math.min(1, (ny + 0.58 * zoom) / (1.16 * zoom)));
  return Math.abs(nx) * aspect <= (0.48 * (1 - 0.78 * h) + 0.14) * zoom;
}

btnLights.addEventListener("click", () => {
  loadTree(lightStyle === "warm" ? "rainbow" : "warm");
});

btnReplay.addEventListener("click", () => {
  introRemain = INTRO_DUR;
});

function updatePointer(clientX, clientY) {
  const nx = (clientX / Math.max(1, window.innerWidth)) * 2.0 - 1.0;
  const ny = 1.0 - (clientY / Math.max(1, window.innerHeight)) * 2.0;
  mouseNdc = [nx, ny];
  if (!dragging && isCursorOnTree(nx, ny)) {
    const dx = nx - lastTrail[0];
    const dy = ny - lastTrail[1];
    if (dx * dx + dy * dy > 0.0022) {
      const base = trailCursor * 4;
      scatterNodes[base + 0] = nx;
      scatterNodes[base + 1] = ny;
      scatterNodes[base + 2] = 0.85;
      scatterNodes[base + 3] = 0.12;
      trailCursor = 1 + (trailCursor % 11);
      lastTrail = [nx, ny];
    }
  }
}

canvas.addEventListener("pointermove", (e) => {
  updatePointer(e.clientX, e.clientY);
  if (dragging) {
    const dx = e.clientX - dragLast[0];
    const dy = e.clientY - dragLast[1];
    yaw += dx * 0.007;
    pitch = Math.max(-1.1, Math.min(1.1, pitch + dy * 0.006));
    dragLast = [e.clientX, e.clientY];
  }
});

canvas.addEventListener("pointerdown", (e) => {
  dragging = true;
  dragLast = [e.clientX, e.clientY];
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener("pointerup", () => { dragging = false; });
canvas.addEventListener("pointerleave", () => {
  dragging = false;
  mouseNdc = [9.0, 9.0];
  lastTrail = [9.0, 9.0];
});

canvas.addEventListener("dblclick", () => {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
});

canvas.addEventListener("wheel", (e) => {
  e.preventDefault();
  const factor = e.deltaY < 0 ? 1.08 : 1 / 1.08;
  zoom = Math.max(0.45, Math.min(2.6, zoom * factor));
}, { passive: false });

window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (k === " ") rotatePaused = !rotatePaused;
  else if (k === "g") introRemain = INTRO_DUR;
  else if (k === "b") showBox = !showBox;
  else if (k === "l") loadTree(lightStyle === "warm" ? "rainbow" : "warm");
});

requestAnimationFrame(() => {
  loadTree("warm");
  loadingEl.classList.add("done");

  let lastT = performance.now();
  let elapsed = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - lastT) * 0.001);
    lastT = now;
    elapsed += dt;

    if (introRemain > 0) introRemain = Math.max(0, introRemain - dt);
    if (!rotatePaused && !dragging) yaw += 0.30 * dt;

    const onSubj = !dragging && isCursorOnTree(mouseNdc[0], mouseNdc[1]);
    if (onSubj) {
      scatterNodes[0] = mouseNdc[0];
      scatterNodes[1] = mouseNdc[1];
      scatterNodes[2] = Math.min(1.0, scatterNodes[2] + dt * 8.0);
      scatterNodes[3] = 0.12;
    } else {
      scatterNodes[2] *= Math.exp(-dt * 1.8);
      if (scatterNodes[2] < 0.002) scatterNodes[2] = 0;
      lastTrail = [9.0, 9.0];
    }
    const decay = Math.exp(-dt * (onSubj ? 1.65 : 2.2));
    for (let i = 1; i < 12; i++) {
      const idx = i * 4 + 2;
      scatterNodes[idx] *= decay;
      if (scatterNodes[idx] < 0.002) scatterNodes[idx] = 0;
    }

    engine.render({
      yaw,
      pitch,
      zoom,
      elapsed,
      intro: introRemain / INTRO_DUR,
      xShift: 0.0,
      showBox,
      scatterFlat: scatterNodes,
      scatterScale: 0.72,
    });

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
});
