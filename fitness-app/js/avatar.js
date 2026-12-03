// Procedural pixel-art avatar. Every muscle group has a "level" (0-5) that
// changes the sprite: wider chest/back, bigger delts, thicker arms and legs.
import { EXERCISES, MUSCLES } from './science.js';

export const W = 40, H = 56;
const OUTLINE = '#1b1324';

export const SKINS = ['#f6d1b5', '#e8b48f', '#c98b5e', '#a86b43', '#7a4a2c', '#4f2f1c'];
export const HAIRS = ['#1a1a1a', '#4a2e1a', '#8a5a2b', '#d8b36a', '#c0392b', '#e8e8e8', '#5b6ee1', '#2ecc71'];
export const CLOTHES = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#9b59b6', '#ecf0f1', '#2c3e50', '#e67e22', '#ff6fb5'];
export const HAIR_STYLES = ['buzz', 'short', 'afro', 'locs', 'mohawk', 'long', 'bald'];
export const SHIRT_STYLES = ['tank', 'tee', 'none'];

// Unlockable cosmetics (bought with coins)
export const SHOP = [
  { id: 'hat:cap',      name: 'Snapback',      cost: 60 },
  { id: 'hat:beanie',   name: 'Beanie',        cost: 60 },
  { id: 'hat:headband', name: 'Sweatband',     cost: 40 },
  { id: 'hat:crown',    name: 'Gym King Crown',cost: 400 },
  { id: 'acc:chain',    name: 'Gold Chain',    cost: 150 },
  { id: 'acc:shades',   name: 'Shades',        cost: 120 },
  { id: 'acc:belt',     name: 'Lifting Belt',  cost: 200 },
  { id: 'bg:gym',       name: 'Gym Background',cost: 100 },
  { id: 'bg:beach',     name: 'Beach Background', cost: 150 },
  { id: 'bg:city',      name: 'City at Night', cost: 150 },
];

// Muscle "gains points" from logged sets, with slow decay (~4 month half-life-ish)
// so neglected muscles visibly shrink over time.
export function muscleLevels(workouts) {
  const now = Date.now();
  const pts = Object.fromEntries(Object.keys(MUSCLES).map(k => [k, 0]));
  for (const w of workouts) {
    const ageDays = (now - w.ts) / 864e5;
    const decay = Math.exp(-ageDays / 120);
    const ex = EXERCISES[w.exercise];
    const m = ex ? ex.m : { [w.muscle]: 1 };
    for (const [mus, f] of Object.entries(m)) pts[mus] += w.sets * f * decay;
  }
  const lv = {};
  for (const k in pts) lv[k] = Math.min(5, Math.sqrt(pts[k] / 12));
  return lv;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) + amt, g = ((n >> 8) & 255) + amt, b = (n & 255) + amt;
  r = Math.max(0, Math.min(255, r)); g = Math.max(0, Math.min(255, g)); b = Math.max(0, Math.min(255, b));
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}

export function drawAvatar(canvas, cfg, opts = {}) {
  const { levels = {}, mood = 'ok', frame = 0, highlight = null, flex = false } = opts;
  const grid = Array.from({ length: H }, () => Array(W).fill(null));
  const tag = Array.from({ length: H }, () => Array(W).fill(null));
  const put = (x, y, c, t) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && x < W && y >= 0 && y < H) { grid[y][x] = c; if (t !== undefined) tag[y][x] = t; } };
  const rect = (x, y, w, h, c, t) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put(x + i, y + j, c, t); };
  const oval = (cx, cy, rx, ry, c, t) => {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
        if (((x - cx) / (rx + 0.35)) ** 2 + ((y - cy) / (ry + 0.35)) ** 2 <= 1) put(x, y, c, t);
  };

  const L = k => levels[k] || 0;
  const skin = cfg.skin, skinD = shade(skin, -28), skinL = shade(skin, 22);
  const shirt = cfg.shirt, shirtD = shade(shirt, -35);
  const shorts = cfg.shorts, shortsD = shade(shorts, -35);
  const hl = k => (highlight && highlight[k]) || null;
  const bob = frame % 2;
  const cx = 20;

  // ---- dimensions driven by muscle levels ----
  const chestHalf = 5 + (L('chest') * 0.45 + L('back') * 0.5);      // 5..~9.75
  const waistHalf = 4 + L('abs') * 0.1 + L('back') * 0.15;
  const deltR = 1.5 + L('shoulders') * 0.45;
  const armW = 2 + (L('biceps') + L('triceps')) * 0.22;
  const thighHalf = 1.8 + (L('quads') * 0.3 + L('hamstrings') * 0.15 + L('glutes') * 0.1);
  const calfHalf = 1.3 + L('calves') * 0.25;
  const trap = L('back') * 0.3;

  const y0 = 6 + (flex ? 0 : bob);
  const headY = y0 + 2, torsoY = y0 + 14, hipY = y0 + 27, legY = y0 + 31, footY = y0 + 43;

  // ---- legs ----
  for (const side of [-1, 1]) {
    const lx = cx - 0.5 + side * (thighHalf + 1.1);
    for (let y = legY; y < footY; y++) {
      const t = (y - legY) / (footY - legY);
      const half = t < 0.5 ? thighHalf * (1 - t * 0.35) : calfHalf + (t > 0.62 && t < 0.85 ? 0.6 : 0);
      const muscle = t < 0.5 ? (y - legY < 3 ? 'glutes' : 'quads') : 'calves';
      for (let x = Math.round(lx - half); x <= Math.round(lx + half); x++) {
        const edge = side > 0 ? x >= Math.round(lx + half) : x <= Math.round(lx - half);
        put(x, y, hl(muscle) || (edge ? skinD : skin), muscle);
      }
    }
    // shoes
    rect(Math.round(lx - calfHalf - 1), footY, Math.round(calfHalf * 2 + 3), 2, cfg.shoes || '#ecf0f1');
    rect(Math.round(lx - calfHalf - 1), footY + 1, Math.round(calfHalf * 2 + 3), 1, shade(cfg.shoes || '#ecf0f1', -60));
  }

  // ---- shorts ----
  const shortHalf = Math.max(waistHalf + 0.5, thighHalf * 2 + 1.6);
  for (let y = hipY; y < legY + 4; y++) {
    const half = y < legY ? shortHalf : shortHalf;
    for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half - 1); x++) {
      if (y >= legY && Math.abs(x - cx + 0.5) < 1) continue; // gap between legs
      put(x, y, hl('glutes') && y >= legY - 1 ? hl('glutes') : (y === legY + 3 ? shortsD : shorts), 'glutes');
    }
  }

  // ---- torso ----
  for (let y = torsoY; y < hipY; y++) {
    const t = (y - torsoY) / (hipY - torsoY);
    const half = chestHalf + (waistHalf - chestHalf) * Math.min(1, t * 1.25);
    for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half - 1); x++) {
      const muscle = t < 0.45 ? 'chest' : 'abs';
      const edge = x <= cx - half + 0.5 || x >= cx + half - 1.5;
      let c = muscle === 'chest' ? skin : skin;
      if (edge) c = skinD;
      put(x, y, hl(muscle) || hl(edge ? 'back' : '') || c, edge ? 'back' : muscle);
    }
  }
  // pec line + abs (shirtless only, visible with levels)
  if (cfg.shirtStyle === 'none' && !highlight) {
    if (L('chest') > 0.8) for (let x = Math.floor(cx - chestHalf + 2); x < cx + chestHalf - 2; x++) if (Math.abs(x - cx + 0.5) > 0.6) put(x, torsoY + 5, skinD);
    put(cx - 1, torsoY + 3, skinD); put(cx, torsoY + 3, skinD); put(cx - 1, torsoY + 4, skinD); put(cx, torsoY + 4, skinD);
    if (L('abs') > 1) for (let r = 0; r < Math.min(3, Math.floor(L('abs'))); r++) {
      const yy = torsoY + 7 + r * 2; put(cx - 3, yy, skinD); put(cx - 2, yy, skinD); put(cx + 1, yy, skinD); put(cx + 2, yy, skinD);
    }
    for (let y = torsoY + 6; y < hipY - 1; y++) put(cx - 0.5, y, skinD);
  }

  // ---- shirt ----
  if (cfg.shirtStyle !== 'none' && !highlight) {
    for (let y = torsoY; y < hipY + 1; y++) {
      const t = (y - torsoY) / (hipY - torsoY);
      const half = chestHalf + (waistHalf - chestHalf) * Math.min(1, t * 1.25) + 0.3;
      const tank = cfg.shirtStyle === 'tank';
      for (let x = Math.floor(cx - half); x <= Math.ceil(cx + half - 1); x++) {
        if (tank && y < torsoY + 4) {
          const inset = Math.abs(x - cx + 0.5);
          if (inset < 3 - (y - torsoY) * 0.4 + 1.2 && y < torsoY + 2) continue; // neckline
          if (inset > half - 2.2) continue; // armholes
        }
        if (!tank && y === torsoY && Math.abs(x - cx + 0.5) < 2) continue;
        put(x, y, x >= cx + half - 1.5 ? shirtD : shirt);
      }
    }
  }

  // ---- arms + delts ----
  const armTop = torsoY + 1;
  for (const side of [-1, 1]) {
    const sx = cx + side * (chestHalf + armW / 2 + 0.2) - (side < 0 ? 1 : 0);
    if (flex) {
      // double biceps pose: upper arm out, forearm up
      for (let i = 0; i < 6; i++) for (let j = 0; j < armW + 1; j++) put(sx + side * i, armTop + 1 + j - (i > 3 ? 0 : 0), hl('triceps') || skin, 'triceps');
      oval(sx + side * 3, armTop, armW * 0.75 + 0.6, armW * 0.6 + 0.4, hl('biceps') || skinL, 'biceps');
      for (let k = 0; k < 6; k++) rect(sx + side * 6 - (side < 0 ? armW : 0), armTop - k, Math.ceil(armW), 1, skin);
      oval(sx + side * 6 + (side > 0 ? 0.5 : -0.5), armTop - 6, 1.3, 1.1, skin);
    } else {
      for (let y = armTop; y < hipY + 2; y++) {
        const t = (y - armTop) / (hipY + 2 - armTop);
        const w = t < 0.45 ? armW : Math.max(1.6, armW * 0.8);
        const muscle = t < 0.45 ? (side < 0 ? 'biceps' : 'triceps') : null;
        for (let x = Math.floor(sx - w / 2); x <= Math.ceil(sx + w / 2 - 1); x++) {
          const edge = side > 0 ? x >= sx + w / 2 - 1 : x <= sx - w / 2;
          put(x, y, (muscle && (hl('biceps') || hl('triceps'))) || (edge ? skinD : skin), muscle || undefined);
        }
      }
      // hands
      oval(sx - 0.5, hipY + 2.5, 1.2, 1.2, skin);
    }
    // deltoid cap
    oval(sx - 0.5 + side * 0.3, armTop + 0.5, deltR, deltR * 0.9, hl('shoulders') || (cfg.shirtStyle === 'tee' && !highlight ? shirt : skin), 'shoulders');
  }

  // ---- neck + traps ----
  rect(cx - 2, torsoY - 3, 4, 3, skinD);
  if (trap > 0.5) for (let i = 1; i <= Math.round(trap * 2); i++) { put(cx - 2 - i, torsoY - 1, hl('back') || skin); put(cx + 1 + i, torsoY - 1, hl('back') || skin); }

  // ---- head ----
  oval(cx - 0.5, headY + 5, 4.6, 5.2, skin);
  for (let y = headY + 2; y < headY + 10; y++) put(cx + 4, y, skinD);
  put(cx - 6, headY + 5, skin); put(cx + 5, headY + 5, skin); // ears

  // hair
  const hair = cfg.hair, hairD = shade(hair, -30);
  const hs = cfg.hairStyle;
  if (hs === 'buzz') { for (let x = cx - 4; x < cx + 4; x++) put(x, headY + 0.5, hair); rect(cx - 5, headY + 1, 10, 1, hair); }
  if (hs === 'short') { oval(cx - 0.5, headY + 1.5, 5, 2.2, hair); rect(cx - 5, headY + 2, 2, 3, hair); rect(cx + 3, headY + 2, 2, 2, hair); }
  if (hs === 'afro') { oval(cx - 0.5, headY + 1.5, 7, 4.5, hair); for (let i = 0; i < 6; i++) put(cx - 5 + i * 2, headY - 2 + (i % 2), hairD); }
  if (hs === 'locs') { oval(cx - 0.5, headY + 1.5, 5.5, 2.6, hair); for (let i = 0; i < 5; i++) rect(cx - 6 + i * 3 - (i > 2 ? 0 : 0), headY + 2, 1, 9 - (i === 2 ? 6 : 0), i % 2 ? hairD : hair); }
  if (hs === 'mohawk') { rect(cx - 2, headY - 3, 3, 5, hair); rect(cx - 2, headY - 3, 1, 5, hairD); }
  if (hs === 'long') { oval(cx - 0.5, headY + 1.5, 5.5, 2.6, hair); rect(cx - 6, headY + 2, 2, 11, hair); rect(cx + 4, headY + 2, 2, 11, hairD); }

  // face
  const ey = headY + 5;
  if (mood === 'tired') { rect(cx - 3, ey, 2, 1, OUTLINE); rect(cx + 1, ey, 2, 1, OUTLINE); }
  else { put(cx - 2, ey, OUTLINE); put(cx + 1, ey, OUTLINE); put(cx - 2, ey - 1, '#ffffff'); put(cx + 1, ey - 1, '#ffffff'); }
  const my = headY + 8;
  if (mood === 'happy') { put(cx - 2, my - 1, OUTLINE); rect(cx - 1, my, 2, 1, OUTLINE); put(cx + 1, my - 1, OUTLINE); }
  else if (mood === 'sad') { put(cx - 2, my, OUTLINE); rect(cx - 1, my - 1, 2, 1, OUTLINE); put(cx + 1, my, OUTLINE); }
  else if (mood === 'tired') { rect(cx - 1, my, 2, 1, OUTLINE); }
  else rect(cx - 1, my, 2, 1, OUTLINE);
  if (mood === 'happy') { put(cx - 4, my - 1, '#ff9aa2'); put(cx + 3, my - 1, '#ff9aa2'); }

  // ---- cosmetics ----
  const owned = id => cfg.equipped && cfg.equipped.includes(id);
  if (owned('acc:shades')) { rect(cx - 4, ey - 1, 3, 2, OUTLINE); rect(cx, ey - 1, 3, 2, OUTLINE); put(cx - 1, ey - 1, OUTLINE); put(cx - 3, ey - 1, '#5dade2'); put(cx + 1, ey - 1, '#5dade2'); }
  if (owned('acc:chain')) { for (let x = cx - 3; x <= cx + 2; x++) put(x, torsoY + 1 + (Math.abs(x - cx + 0.5) < 2 ? 1 : 0), '#f4d03f'); put(cx - 1, torsoY + 3, '#f9e79f'); }
  if (owned('acc:belt')) { rect(Math.floor(cx - waistHalf - 0.5), hipY - 1, Math.ceil(waistHalf * 2 + 1), 2, '#6e2c00'); rect(cx - 1, hipY - 1, 2, 2, '#bdc3c7'); }
  if (owned('hat:cap')) { oval(cx - 0.5, headY + 1, 5.2, 2.3, cfg.shirt); rect(cx - 5, headY + 2, 13, 1, shade(cfg.shirt, -40)); }
  if (owned('hat:beanie')) { oval(cx - 0.5, headY + 1, 5.4, 3, '#34495e'); rect(cx - 5, headY + 2, 10, 2, '#2c3e50'); put(cx - 1, headY - 2, '#ecf0f1'); put(cx, headY - 2, '#ecf0f1'); }
  if (owned('hat:headband')) rect(cx - 5, headY + 2, 10, 1, '#e74c3c');
  if (owned('hat:crown')) { rect(cx - 4, headY - 1, 8, 2, '#f4d03f'); put(cx - 4, headY - 2, '#f4d03f'); put(cx - 1, headY - 3, '#f4d03f'); put(cx, headY - 3, '#f4d03f'); put(cx + 3, headY - 2, '#f4d03f'); put(cx - 1, headY - 1, '#e74c3c'); }

  if (mood === 'tired') { put(cx + 6, headY, '#ffffff'); put(cx + 7, headY - 2, '#ffffff'); put(cx + 8, headY - 4, '#ffffff'); }

  // ---- outline pass ----
  const out = grid.map(r => r.slice());
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (grid[y][x]) continue;
    if ((grid[y - 1]?.[x]) || (grid[y + 1]?.[x]) || grid[y][x - 1] || grid[y][x + 1]) out[y][x] = OUTLINE;
  }

  // ---- render ----
  const scale = Math.max(1, Math.min(Math.floor(canvas.width / W), Math.floor(canvas.height / H)));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawBackground(ctx, cfg, canvas.width, canvas.height, scale);
  const offX = Math.floor((canvas.width - W * scale) / 2);
  const offY = canvas.height - H * scale - Math.floor(canvas.height * 0.04);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!out[y][x]) continue;
    ctx.fillStyle = out[y][x];
    ctx.fillRect(offX + x * scale, offY + y * scale, scale, scale);
  }
  return tag;
}

function drawBackground(ctx, cfg, w, h, s) {
  const bg = (cfg.equipped || []).find(e => e.startsWith('bg:') && e === cfg.bg) || null;
  if (bg === 'bg:gym') {
    ctx.fillStyle = '#3d3d5c'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2b2b40'; ctx.fillRect(0, h * 0.72, w, h);
    ctx.fillStyle = '#7f8c8d'; ctx.fillRect(s * 1, s * 30, s * 6, s);       // barbell
    ctx.fillStyle = '#c0392b'; ctx.fillRect(s * 1, s * 28, s, s * 5); ctx.fillRect(s * 6, s * 28, s, s * 5);
    ctx.fillStyle = '#95a5a6'; ctx.fillRect(w - s * 6, s * 10, s * 4, s * 20); // mirror
    ctx.fillStyle = '#bdc3c7'; ctx.fillRect(w - s * 5, s * 11, s * 2, s * 18);
  } else if (bg === 'bg:beach') {
    ctx.fillStyle = '#7fd3f7'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fceea7'; ctx.beginPath(); ctx.arc(w - s * 5, s * 5, s * 3, 0, 7); ctx.fill();
    ctx.fillStyle = '#2e86c1'; ctx.fillRect(0, h * 0.62, w, s * 4);
    ctx.fillStyle = '#f5cba7'; ctx.fillRect(0, h * 0.62 + s * 4, w, h);
  } else if (bg === 'bg:city') {
    ctx.fillStyle = '#1b1035'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2d1b55';
    [[0, 20, 5], [5, 14, 4], [24, 12, 5], [29, 22, 4]].forEach(([x, y, ww]) => ctx.fillRect(x * s, y * s, ww * s, h));
    ctx.fillStyle = '#f7dc6f';
    for (let i = 0; i < 14; i++) ctx.fillRect(((i * 7) % 33) * s, (16 + (i * 5) % 26) * s, s, s);
  } else {
    ctx.fillStyle = '#26213a'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2f2948'; ctx.fillRect(0, h * 0.9, w, h);
  }
}

// Turn a food photo into a small pixel-art sprite (data URL).
export async function pixelateImage(file, size = 28, colors = 5) {
  const img = await loadImage(file);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const side = Math.min(img.width, img.height);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size);
  const d = data.data;
  const step = 255 / (colors - 1);
  for (let i = 0; i < d.length; i += 4) {
    // boost saturation a bit so it reads like game art
    const avg = (d[i] + d[i + 1] + d[i + 2]) / 3;
    for (let k = 0; k < 3; k++) {
      const v = avg + (d[i + k] - avg) * 1.35;
      d[i + k] = Math.round(Math.max(0, Math.min(255, v)) / step) * step;
    }
    d[i + 3] = 255;
  }
  // round mask = "plate" look
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.hypot(x - size / 2 + 0.5, y - size / 2 + 0.5);
    const i = (y * size + x) * 4;
    if (r > size / 2) d[i + 3] = 0;
    else if (r > size / 2 - 1.2) { d[i] = 27; d[i + 1] = 19; d[i + 2] = 36; }
  }
  ctx.putImageData(data, 0, 0);
  return c.toDataURL('image/png');
}

// Downscaled JPEG (base64, no prefix) for sending to the AI.
export async function imageForAI(file, max = 1024) {
  const img = await loadImage(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}

function loadImage(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); res(img); };
    img.onerror = rej;
    img.src = url;
  });
}
