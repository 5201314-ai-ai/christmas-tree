/* ============================================================================
 * 3D 精致粒子圣诞树 + 树下挥手提灯小圣诞老人模块
 * ============================================================================ */
import { createSeededRng } from "./engine.js";

const FLOOR_Y = -0.82;
const TREE_Y_BASE = -0.76;
const TREE_Y_TIP = 0.78;
const TREE_R_MAX = 0.62;
const STAR_Y = 0.845;
const SANTA_POS = [-0.47, FLOOR_Y + 0.003, 0.43];

function treeRadius(h) {
  return TREE_R_MAX * Math.pow(Math.max(0, 1 - h), 0.90);
}

function surfY(h) {
  return TREE_Y_BASE + h * (TREE_Y_TIP - TREE_Y_BASE);
}

export function buildChristmasTreeScene(density = 1.0, lightStyle = "warm") {
  const rng = createSeededRng(20261225);
  const core = [];
  const lit = [];
  const glow = [];
  const branchTips = [];

  const pushCore = (x, y, z, r, g, b, sz, seed, mob, kind = 0.0) => {
    core.push(
      x, y, z,
      Math.max(0, Math.min(1, r)),
      Math.max(0, Math.min(1, g)),
      Math.max(0, Math.min(1, b)),
      sz, seed, mob, kind
    );
  };

  const pushLit = (x, y, z, r, g, b, nx, ny, nz, sz, seed, mat, swing = 0.0) => {
    const nl = Math.hypot(nx, ny, nz) || 1;
    lit.push(
      x, y, z,
      Math.max(0, Math.min(1, r)),
      Math.max(0, Math.min(1, g)),
      Math.max(0, Math.min(1, b)),
      nx / nl, ny / nl, nz / nl,
      sz, seed, mat, swing
    );
  };

  const pushGlow = (x, y, z, r, g, b, sz, seed, alpha, kind) => {
    glow.push(
      x, y, z,
      Math.max(0, Math.min(1, r)),
      Math.max(0, Math.min(1, g)),
      Math.max(0, Math.min(1, b)),
      sz, seed, alpha, kind
    );
  };

  // 1. 14 层浓密松针 + 枝头积雪
  const nTiers = 14;
  for (let tier = 0; tier < nTiers; tier++) {
    const h = 0.02 + (tier / (nTiers - 1)) * 0.91;
    const R = treeRadius(h);
    const y0 = surfY(h);
    const nBranches = Math.max(5, Math.round(6 + 15 * (1 - h)));
    const azOff = tier * 0.618 * Math.PI * 2;
    const ptsPerBranch = Math.round((420 + 620 * (1 - h)) * density);

    for (let bi = 0; bi < nBranches; bi++) {
      const az = azOff + (bi / nBranches) * Math.PI * 2 + rng.normal(0, 0.08);
      const bLen = R * rng.uniform(0.90, 1.08);
      const droop = (0.04 + 0.14 * (1 - h)) * rng.uniform(0.85, 1.15);
      const ca = Math.cos(az), sa = Math.sin(az);

      // 记录枝尖用于挂彩球
      if (tier >= 1 && tier <= nTiers - 2 && bi % 2 === 0) {
        const tx = ca * bLen * 0.92;
        const ty = y0 - droop * 0.85;
        const tz = sa * bLen * 0.92;
        branchTips.push([tx, ty, tz, h, az]);
      }

      for (let i = 0; i < ptsPerBranch; i++) {
        const s = Math.pow(rng.next(), 0.72);
        const side = rng.uniform(-1, 1);
        const spreadW = (0.02 + 0.13 * (1 - h * 0.6)) * Math.sin(Math.PI * Math.min(1, 0.12 + 0.84 * s));
        const r = (0.03 + s * bLen);
        const w = side * spreadW;
        const y = y0 - droop * Math.pow(s, 1.45) + 0.032 * Math.sin(s * Math.PI) + rng.normal(0, 0.015);
        const px = r * ca - w * sa + rng.normal(0, 0.008);
        const pz = r * sa + w * ca + rng.normal(0, 0.008);

        // 枝头自然覆雪
        const isSnow = s > 0.70 && rng.next() < (0.28 + 0.25 * (s - 0.70) / 0.30);
        if (isSnow) {
          const sh = rng.uniform(0.86, 1.0);
          pushCore(px, y + 0.012, pz, 0.92 * sh, 0.95 * sh, 1.0 * sh, rng.uniform(2.0, 3.1), rng.next(), 0.25 + 0.55 * s, 0.0);
        } else {
          const shade = (0.34 + 0.66 * Math.pow(s, 0.85)) * rng.uniform(0.86, 1.12);
          const cr = (0.03 + 0.08 * s) * shade;
          const cg = (0.20 + 0.36 * s + 0.06 * h) * shade;
          const cb = (0.09 + 0.14 * s) * shade;
          pushCore(px, y, pz, cr, cg, cb, rng.uniform(2.0, 3.2), rng.next(), 0.18 + 0.72 * s, 0.0);
        }
      }
    }
  }

  // 树干 + 内部深绿核心填充
  const nInner = Math.round(12000 * density);
  for (let i = 0; i < nInner; i++) {
    const h = rng.next() * 0.94;
    const R = treeRadius(h) * rng.uniform(0.10, 0.72);
    const th = rng.uniform(0, Math.PI * 2);
    const y = surfY(h);
    pushCore(R * Math.cos(th), y, R * Math.sin(th), 0.02, rng.uniform(0.12, 0.24), 0.06, rng.uniform(2.8, 4.2), rng.next(), 0.10, 0.0);
  }
  const nTrunk = Math.round(1600 * density);
  for (let i = 0; i < nTrunk; i++) {
    const y = rng.uniform(FLOOR_Y, TREE_Y_BASE + 0.16);
    const th = rng.uniform(0, Math.PI * 2);
    const r = rng.uniform(0.04, 0.065);
    pushCore(r * Math.cos(th), y, r * Math.sin(th), 0.24, 0.14, 0.08, 2.5, rng.next(), 0.0, 0.0);
  }

  // 2. 螺旋暖金/七彩追光灯串
  const palette = lightStyle === "rainbow"
    ? [[1.0, 0.22, 0.24], [1.0, 0.78, 0.22], [0.22, 0.92, 0.48], [0.28, 0.68, 1.0], [1.0, 0.42, 0.85]]
    : [[1.0, 0.88, 0.56], [1.0, 0.80, 0.42], [1.0, 0.94, 0.78], [1.0, 0.68, 0.34]];
  const nBulbs = 420;
  for (let i = 0; i < nBulbs; i++) {
    const h = 0.04 + (i / nBulbs) * 0.91;
    const th = h * 8.5 * Math.PI * 2 + rng.normal(0, 0.09);
    const r = treeRadius(h) * rng.uniform(0.95, 1.05);
    const px = r * Math.cos(th), py = surfY(h) + rng.normal(0, 0.012), pz = r * Math.sin(th);
    const col = palette[i % palette.length];
    const sd = rng.next();
    pushCore(px, py, pz, col[0], col[1], col[2], rng.uniform(3.0, 4.2), sd, 0.25, 1.0);
    pushGlow(px, py, pz, col[0], col[1], col[2], rng.uniform(14, 22), sd, rng.uniform(0.32, 0.52), 1.0);
    pushGlow(px, py, pz, col[0], col[1], col[2], rng.uniform(6, 9.5), sd, rng.uniform(0.48, 0.70), 1.0);
  }

  // 3. 香槟金丝带
  const nRib = Math.round(14000 * density);
  for (let i = 0; i < nRib; i++) {
    const h = Math.pow(rng.next(), 0.86) * 0.92 + 0.03;
    const w = rng.uniform(-1, 1);
    const th = h * 5.2 * Math.PI * 2 + 0.4;
    const r = treeRadius(h) * 1.03 + 0.016;
    const px = r * Math.cos(th), py = surfY(h) + w * 0.022, pz = r * Math.sin(th);
    const edge = Math.abs(w) > 0.76 ? 1.15 : 0.95;
    pushLit(px, py, pz, 0.95 * edge, 0.76 * edge, 0.36 * edge, Math.cos(th), 0.2, Math.sin(th), rng.uniform(2.2, 3.0), rng.next(), 2.0, 0.35);
  }

  // 4. 挂球（亮面红/金属金/闪粉香槟/祖母绿/宝蓝）
  const baubleCols = [
    [[0.85, 0.08, 0.12], 1.0],
    [[0.96, 0.76, 0.30], 2.0],
    [[0.95, 0.86, 0.72], 3.0],
    [[0.10, 0.48, 0.32], 1.0],
    [[0.16, 0.32, 0.76], 1.0],
    [[0.88, 0.34, 0.48], 3.0],
  ];
  const nBaubles = Math.min(branchTips.length, 46);
  const ptsBauble = Math.round(220 * density);
  for (let bi = 0; bi < nBaubles; bi++) {
    const [bx, by, bz, h] = branchTips[bi];
    const br = rng.uniform(0.032, 0.048) * (1.0 - 0.25 * h);
    const [col, mat] = baubleCols[bi % baubleCols.length];
    const sd = rng.next();
    for (let i = 0; i < ptsBauble; i++) {
      let ux = rng.normal(), uy = rng.normal(), uz = rng.normal();
      const ul = Math.hypot(ux, uy, uz) || 1;
      ux /= ul; uy /= ul; uz /= ul;
      pushLit(bx + ux * br, by - br + uy * br, bz + uz * br, col[0], col[1], col[2], ux, uy, uz, rng.uniform(2.4, 3.1), sd, mat, 0.6);
    }
    pushGlow(bx, by - br, bz, 1.0, 0.96, 0.85, 16.0, sd, 0.65, 4.0);
  }

  // 5. 树顶金色立体五角星 + 耀眼光晕
  const nStar = Math.round(3200 * density);
  for (let i = 0; i < nStar; i++) {
    const arm = Math.floor(rng.next() * 5);
    const a0 = (arm / 5) * Math.PI * 2 + Math.PI / 2;
    const a1 = ((arm + 0.5) / 5) * Math.PI * 2 + Math.PI / 2;
    const s = rng.next(), t = rng.next() * (1 - s);
    const rOut = 0.115, rIn = 0.046;
    const side = rng.next() < 0.5 ? 1 : -1;
    const ox = Math.cos(a0) * rOut, oy = Math.sin(a0) * rOut;
    const ix = Math.cos(a1) * rIn, iy = Math.sin(a1) * rIn;
    const px = s * ox + t * ix;
    const py = STAR_Y + s * oy + t * iy;
    const pz = side * (1 - s - t) * 0.032;
    pushLit(px, py, pz, 1.0, 0.86, 0.36, px, py - STAR_Y, side * 0.8, rng.uniform(2.5, 3.4), rng.next(), 4.0, 0.0);
  }
  pushGlow(0, STAR_Y, 0, 1.0, 0.92, 0.65, 86.0, 0.1, 0.55, 0.0);
  pushGlow(0, STAR_Y, 0, 1.0, 0.98, 0.88, 42.0, 0.2, 0.85, 4.0);

  // 6. 底座红色丝绒树裙 + 雪地 + 6 个礼物盒
  const nSkirt = Math.round(6500 * density);
  for (let i = 0; i < nSkirt; i++) {
    const r = Math.sqrt(rng.next()) * 0.54;
    const th = rng.uniform(0, Math.PI * 2);
    const isTrim = r > 0.49;
    const col = isTrim ? [0.96, 0.94, 0.90] : [0.62, 0.05, 0.09];
    pushLit(r * Math.cos(th), FLOOR_Y + 0.005 * Math.sin(th * 6), r * Math.sin(th), col[0], col[1], col[2], 0, 1, 0, 2.6, rng.next(), 0.0, 0.0);
  }
  const nGround = Math.round(6000 * density);
  for (let i = 0; i < nGround; i++) {
    const r = 0.42 + rng.next() * 0.48;
    const th = rng.uniform(0, Math.PI * 2);
    const sh = rng.uniform(0.75, 1.0);
    pushCore(r * Math.cos(th), FLOOR_Y + rng.normal(0, 0.004), r * Math.sin(th), 0.90 * sh, 0.94 * sh, sh, rng.uniform(1.8, 2.8), rng.next(), 0.0, 0.0);
  }

  // 礼物盒
  const gifts = [
    [0.30, 0.28, 0.17, 0.12, 0.15, 0.45, [0.70, 0.05, 0.09], [1.0, 0.78, 0.35]],
    [-0.33, 0.22, 0.13, 0.14, 0.13, -0.35, [0.93, 0.90, 0.83], [0.80, 0.06, 0.12]],
    [0.04, 0.43, 0.12, 0.085, 0.11, 0.95, [0.04, 0.38, 0.22], [1.0, 0.78, 0.35]],
    [-0.12, -0.38, 0.16, 0.11, 0.14, 0.25, [0.90, 0.70, 0.32], [0.80, 0.06, 0.12]],
    [0.36, -0.18, 0.11, 0.125, 0.11, -0.65, [0.08, 0.12, 0.32], [0.85, 0.87, 0.92]],
    [-0.40, -0.10, 0.10, 0.075, 0.10, 0.70, [0.42, 0.04, 0.12], [1.0, 0.78, 0.35]],
  ];
  for (const [cx, cz, w, hgt, d, yaw, wCol, rCol] of gifts) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const nPts = Math.round(950 * density);
    for (let i = 0; i < nPts; i++) {
      const face = Math.floor(rng.next() * 5);
      const a = rng.uniform(-0.5, 0.5), b = rng.uniform(-0.5, 0.5);
      let lx, ly, lz, nx, ny, nz, isRib;
      if (face === 0) {
        lx = a * w; ly = hgt; lz = b * d; nx = 0; ny = 1; nz = 0;
        isRib = Math.abs(lx) < 0.013 || Math.abs(lz) < 0.013;
      } else if (face === 1 || face === 2) {
        const sg = face === 1 ? 1 : -1;
        lx = sg * w * 0.5; ly = (b + 0.5) * hgt; lz = a * d; nx = sg; ny = 0; nz = 0;
        isRib = Math.abs(lz) < 0.013;
      } else {
        const sg = face === 3 ? 1 : -1;
        lx = a * w; ly = (b + 0.5) * hgt; lz = sg * d * 0.5; nx = 0; ny = 0; nz = sg;
        isRib = Math.abs(lx) < 0.013;
      }
      const rx = lx * cy - lz * sy + cx, rz = lx * sy + lz * cy + cz;
      const rnx = nx * cy - nz * sy, rnz = nx * sy + nz * cy;
      const col = isRib ? rCol : wCol;
      pushLit(rx, FLOOR_Y + 0.004 + ly, rz, col[0], col[1], col[2], rnx, ny, rnz, 2.6, rng.next(), isRib ? 2.0 : 0.0, 0.0);
    }
  }

  // 7. 圣诞树下可爱小圣诞老人（右手挥手 + 左手提发光暖金小提灯 + 礼物袋 + 翘胡子歪帽）
  const santaYaw = 0.52;
  const scy = Math.cos(santaYaw), ssy = Math.sin(santaYaw);
  const addSantaEllipsoid = (cx, cy, cz, rx, ry, rz, col, cnt, mat = 0.0, swing = 0.0, sz = 2.6) => {
    const n = Math.max(20, Math.round(cnt * density));
    for (let i = 0; i < n; i++) {
      let ux = rng.normal(), uy = rng.normal(), uz = rng.normal();
      const ul = Math.hypot(ux, uy, uz) || 1;
      ux /= ul; uy /= ul; uz /= ul;
      const lx = cx + ux * rx, ly = cy + uy * ry, lz = cz + uz * rz;
      const wx = lx * scy + lz * ssy + SANTA_POS[0];
      const wy = ly + SANTA_POS[1];
      const wz = -lx * ssy + lz * scy + SANTA_POS[2];
      const wnx = (ux / rx) * scy + (uz / rz) * ssy;
      const wny = uy / ry;
      const wnz = -(ux / rx) * ssy + (uz / rz) * scy;
      pushLit(wx, wy, wz, col[0], col[1], col[2], wnx, wny, wnz, sz, rng.next(), mat, swing);
    }
  };
  const redCoat = [0.84, 0.07, 0.11], furWhite = [0.97, 0.96, 0.94], skin = [0.98, 0.80, 0.69];
  const cheek = [0.96, 0.48, 0.48], bootBlk = [0.10, 0.10, 0.12], goldCol = [0.98, 0.78, 0.24];
  const greenMit = [0.09, 0.42, 0.20], sackBrn = [0.58, 0.37, 0.20];

  // 靴子、圆滚滚红棉袍、白毛边、黑腰带金扣
  addSantaEllipsoid(-0.025, 0.017, 0.008, 0.019, 0.016, 0.024, bootBlk, 320, 1.0);
  addSantaEllipsoid(0.025, 0.017, 0.008, 0.019, 0.016, 0.024, bootBlk, 320, 1.0);
  addSantaEllipsoid(0.0, 0.112, 0.0, 0.064, 0.078, 0.060, redCoat, 2200, 0.0);
  addSantaEllipsoid(0.0, 0.044, 0.0, 0.066, 0.013, 0.062, furWhite, 520, 0.0);
  addSantaEllipsoid(0.0, 0.102, 0.0, 0.065, 0.012, 0.061, bootBlk, 480, 1.0);
  addSantaEllipsoid(0.0, 0.102, 0.061, 0.017, 0.015, 0.007, goldCol, 240, 2.0);
  // 脸、红晕、眼睛、红鼻子、大白胡子
  addSantaEllipsoid(0.0, 0.214, 0.004, 0.044, 0.043, 0.043, skin, 1100, 0.0);
  addSantaEllipsoid(-0.020, 0.206, 0.041, 0.010, 0.007, 0.006, cheek, 90, 0.0);
  addSantaEllipsoid(0.020, 0.206, 0.041, 0.010, 0.007, 0.006, cheek, 90, 0.0);
  addSantaEllipsoid(-0.015, 0.222, 0.042, 0.0055, 0.006, 0.005, bootBlk, 80, 1.0, 0.0, 2.3);
  addSantaEllipsoid(0.015, 0.222, 0.042, 0.0055, 0.006, 0.005, bootBlk, 80, 1.0, 0.0, 2.3);
  addSantaEllipsoid(0.0, 0.211, 0.047, 0.0085, 0.0075, 0.0075, [0.92, 0.30, 0.28], 100, 1.0);
  addSantaEllipsoid(0.0, 0.174, 0.042, 0.036, 0.032, 0.022, furWhite, 900, 0.0);
  // 圣诞帽 + 帽檐 + 大白绒球
  addSantaEllipsoid(0.0, 0.242, 0.002, 0.048, 0.012, 0.048, furWhite, 550, 0.0);
  addSantaEllipsoid(-0.016, 0.278, -0.006, 0.038, 0.036, 0.036, redCoat, 900, 0.0, 0.4);
  addSantaEllipsoid(-0.056, 0.294, -0.018, 0.017, 0.017, 0.017, furWhite, 280, 0.0, 1.4);
  // 挥手右臂 + 提灯左臂 + 礼物袋
  addSantaEllipsoid(-0.075, 0.186, 0.022, 0.026, 0.022, 0.018, redCoat, 420, 0.0, 2.1);
  addSantaEllipsoid(-0.102, 0.216, 0.034, 0.015, 0.015, 0.014, greenMit, 220, 0.0, 2.2);
  addSantaEllipsoid(0.072, 0.144, 0.028, 0.024, 0.018, 0.018, redCoat, 360, 0.0);
  addSantaEllipsoid(0.098, 0.128, 0.046, 0.014, 0.014, 0.014, greenMit, 180, 0.0);
  addSantaEllipsoid(0.026, 0.112, -0.058, 0.048, 0.058, 0.042, sackBrn, 850, 0.0);
  // 左手暖金提灯
  const lx = 0.102, ly = 0.086, lz = 0.050;
  const lanWx = lx * scy + lz * ssy + SANTA_POS[0];
  const lanWy = ly + SANTA_POS[1];
  const lanWz = -lx * ssy + lz * scy + SANTA_POS[2];
  addSantaEllipsoid(lx, ly + 0.018, lz, 0.015, 0.005, 0.015, goldCol, 90, 2.0, 0.6);
  addSantaEllipsoid(lx, ly - 0.018, lz, 0.014, 0.005, 0.014, goldCol, 90, 2.0, 0.6);
  pushCore(lanWx, lanWy, lanWz, 1.0, 0.90, 0.55, 5.2, 0.37, 0.2, 1.0);
  pushGlow(lanWx, lanWy, lanWz, 1.0, 0.86, 0.48, 34.0, 0.37, 0.68, 1.0);

  // 8. 飘雪 + 4 条盘旋上升汇入顶星的金色星尘流 + 内部暖光
  const nSnow = Math.round(2800 * density);
  for (let i = 0; i < nSnow; i++) {
    const big = rng.next() < 0.14;
    pushGlow(
      rng.uniform(-0.86, 0.86), rng.uniform(-0.96, 0.96), rng.uniform(-0.86, 0.86),
      0.92, 0.95, 1.0,
      big ? rng.uniform(3.6, 4.8) : rng.uniform(1.8, 3.0),
      rng.next(), rng.uniform(0.30, 0.70), 3.0
    );
  }
  const perStream = Math.round(1800 * density);
  for (let c = 0; c < 4; c++) {
    for (let i = 0; i < perStream; i++) {
      const f = Math.pow(rng.next(), 1.4);
      const sd = ((c / 4.0 - f * 0.13) % 1.0 + 1.0) % 1.0;
      const sp = 0.003 + 0.010 * f;
      pushGlow(
        rng.normal(0, sp), rng.normal(0, sp), rng.normal(0, sp),
        1.0, 0.95 * (1 - f) + 0.78 * f, 0.80 * (1 - f) + 0.42 * f,
        1.4 + 3.6 * Math.pow(1 - f, 2), sd, 0.15 + 0.80 * Math.pow(1 - f, 1.5), 2.0
      );
    }
  }
  const nWarm = Math.round(2200 * density);
  for (let i = 0; i < nWarm; i++) {
    const h = rng.next() * 0.92;
    const r = treeRadius(h) * rng.uniform(0.6, 0.95);
    const th = rng.uniform(0, Math.PI * 2);
    pushGlow(r * Math.cos(th), surfY(h) + rng.uniform(0, 0.08), r * Math.sin(th), 1.0, 0.72, 0.38, 18.0, rng.next(), 0.018, 0.0);
  }

  return {
    core: new Float32Array(core),
    lit: new Float32Array(lit),
    glow: new Float32Array(glow),
    spiralMode: 1.0,
  };
}
