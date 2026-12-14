// Painting the world: sky, sun/moon, hills, spot scenery, water with
// reflections and ripples, the dock and angler, rod and line, the bobber,
// underwater shadows, the fighting fish, particles, rain and fog.
// Decor positions come from a fixed seed so screenshots are stable.

import { SPOTS, TIMES, timeOfDay } from './spots.js';
import { drawFish, drawShadow } from './render-fish.js';
import { FISH } from './fish-data.js';

export const W = 1280;
export const H = 720;
export const WATER_Y = 438;
export const ANGLER = { x: 196, y: 512 }; // feet on the dock

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = seeded(20261213);
const STARS = Array.from({ length: 150 }, () => ({ x: rng() * W, y: rng() * 380, r: 0.6 + rng() * 1.5, tw: rng() * 6.28 }));
const CLOUDS = Array.from({ length: 8 }, (_, i) => ({ x: rng() * W, y: 64 + rng() * 150, s: 0.42 + rng() * 0.55, v: 2 + rng() * 5, i }));
const SHIMMER = Array.from({ length: 90 }, () => ({ x: rng() * W, y: WATER_Y + 14 + rng() * 250, len: 14 + rng() * 60, ph: rng() * 6.28 }));
const REEDS = Array.from({ length: 46 }, () => ({ x: rng(), h: 60 + rng() * 110, lean: rng() * 14 - 7 }));
const FIREFLIES = Array.from({ length: 26 }, () => ({ x: 120 + rng() * 1040, y: 400 + rng() * 240, ph: rng() * 6.28 }));

export function palette(state) {
  return TIMES[timeOfDay(state.clock)];
}

// Rod tip position: raised when idle, pulled back while charging, bent
// toward the fish during the fight.
export function rodTip(state, t) {
  const hand = { x: ANGLER.x + 34, y: ANGLER.y - 96 };
  let angle = -0.92; // radians from horizontal, up-right
  let bend = 0;
  if (state.mode === 'charging') { angle = -1.25 + state.power * 0.35; bend = state.power * 26; }
  else if (state.mode === 'casting') { angle = -0.35; }
  else if (state.mode === 'waiting' || state.mode === 'bite') { angle = -0.72 + Math.sin(t * 1.4) * 0.015; }
  else if (state.mode === 'fight') {
    angle = -0.55 + state.fight.tension * 0.28;
    bend = 18 + state.fight.tension * 64;
  } else if (state.mode === 'catch') { angle = -1.05; }
  const len = 235;
  return {
    hand,
    tip: { x: hand.x + Math.cos(angle) * len, y: hand.y + Math.sin(angle) * len + bend },
    angle, bend, len,
  };
}

// Where the hooked fish is on screen: far out when dist is 1, at the dock
// when dist is 0, leaping in an arc while leapT runs.
export function fightFishPos(state, t) {
  const f = state.fight;
  const x = 372 + f.dist * 700;
  let y = 606 - f.dist * 118 + Math.sin(t * 3.1) * 5;
  let angle = 0;
  let airborne = false;
  if (f.leapT > 0 && f.leapT < 0.85) {
    const p = f.leapT / 0.85;
    y -= Math.sin(p * Math.PI) * 128;
    angle = -0.75 + p * 1.5;
    airborne = true;
  }
  return { x, y, angle, airborne };
}

export function drawScene(ctx, state, t) {
  const pal = palette(state);
  const spot = SPOTS[state.spotIdx];
  const tod = timeOfDay(state.clock);

  drawSky(ctx, pal, tod, t);
  drawHills(ctx, spot, pal);
  drawSpotSceneryBack(ctx, state, spot, pal, t);
  drawWater(ctx, state, pal, tod, t);
  drawUnderwater(ctx, state, t);
  drawRipples(ctx, state);
  drawBobberAndFish(ctx, state, t);
  drawDockAndAngler(ctx, state, spot, t);
  drawLine(ctx, state, t);
  drawParticles(ctx, state);
  drawWeather(ctx, state, tod, t);
  // A wash of time-of-day light over everything.
  ctx.fillStyle = pal.light;
  ctx.fillRect(0, 0, W, H);

  // Gentle vignette to seat the scene and focus the eye mid-frame.
  const vg = ctx.createRadialGradient(W / 2, H * 0.46, H * 0.42, W / 2, H * 0.52, H * 0.95);
  vg.addColorStop(0, 'rgba(4,10,18,0)');
  vg.addColorStop(1, 'rgba(4,10,18,0.30)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

function drawSky(ctx, pal, tod, t) {
  const g = ctx.createLinearGradient(0, 0, 0, WATER_Y + 30);
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(0.55, pal.skyMid);
  g.addColorStop(1, pal.skyLow);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, WATER_Y + 2);

  if (pal.stars > 0) {
    for (const s of STARS) {
      ctx.globalAlpha = pal.stars * (0.45 + 0.55 * Math.abs(Math.sin(t * 0.8 + s.tw)));
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Sun or moon, low at dawn/dusk, high at day, a crescent at night.
  const sx = tod === 'dawn' ? 980 : tod === 'dusk' ? 900 : 1010;
  const sy = 60 + pal.sunY * 330;
  const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, tod === 'night' ? 90 : 190);
  glow.addColorStop(0, pal.sun);
  glow.addColorStop(0.25, hexA(pal.sun, 0.35));
  glow.addColorStop(1, hexA(pal.sun, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(sx - 200, sy - 200, 400, 400);
  ctx.beginPath();
  ctx.arc(sx, sy, tod === 'night' ? 34 : 42, 0, Math.PI * 2);
  ctx.fillStyle = pal.sun;
  ctx.fill();
  if (tod === 'night') {
    ctx.beginPath();
    ctx.arc(sx + 14, sy - 7, 28, 0, Math.PI * 2);
    ctx.fillStyle = pal.skyMid;
    ctx.globalAlpha = 0.92;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Clouds drift slowly; darker silhouettes after dark.
  // Solid pre-blended colours: translucent overlapping ellipses would
  // double-darken and leave visible seams between the lobes.
  ctx.fillStyle = tod === 'night' ? '#232c4a' : tod === 'day' ? '#f4f9fc' : '#f7cdb4';
  for (const c of CLOUDS) {
    const cx = ((c.x + t * c.v) % (W + 340)) - 170;
    cloud(ctx, cx, c.y, c.s);
  }

  // Birds by day, nothing at night (fireflies come later).
  if (tod === 'day' || tod === 'dawn') {
    ctx.strokeStyle = 'rgba(40,55,70,0.75)';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const bx = 240 + i * 150 + Math.sin(t * 0.35 + i * 1.7) * 26;
      const by = 120 + (i % 3) * 42 + Math.cos(t * 0.9 + i) * 6;
      const flap = Math.sin(t * 6 + i * 2.1) * 6;
      ctx.beginPath();
      ctx.moveTo(bx - 13, by + flap);
      ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
      ctx.quadraticCurveTo(bx + 4, by - 5, bx + 13, by + flap);
      ctx.stroke();
    }
  }
}

function cloud(ctx, x, y, s) {
  // One path per lobe: a single multi-ellipse path leaves crescent
  // slivers unfilled where the lobes overlap.
  for (const [dx, dy, rx, ry] of [[0, 0, 62, 20], [-38, 7, 40, 15], [42, 6, 44, 16], [4, -13, 38, 17]]) {
    ctx.beginPath();
    ctx.ellipse(x + dx * s, y + dy * s, rx * s, ry * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function hillPath(ctx, baseY, amp, seedOff) {
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y + 4);
  for (let x = 0; x <= W; x += 32) {
    const y = baseY - Math.abs(Math.sin(x * 0.0035 + seedOff)) * amp - Math.sin(x * 0.011 + seedOff * 2) * amp * 0.22;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, WATER_Y + 4);
  ctx.closePath();
}

function drawHills(ctx, spot, pal) {
  const night = pal.stars > 0.8;
  ctx.fillStyle = night ? shade(spot.hillFar, 0.45) : spot.hillFar;
  ctx.globalAlpha = 0.75;
  hillPath(ctx, WATER_Y - 66, 120, 1.3);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = night ? shade(spot.hill, 0.5) : spot.hill;
  hillPath(ctx, WATER_Y - 8, 74, 4.1);
  ctx.fill();
}

function drawSpotSceneryBack(ctx, state, spot, pal, t) {
  const night = pal.stars > 0.8;
  if (spot.scenery === 'pier') {
    // Lighthouse on the far point, lamp lit at dusk/night.
    const lx = 1152, ly = WATER_Y - 118;
    ctx.fillStyle = night ? '#3a4258' : '#e8e2d4';
    ctx.beginPath();
    ctx.moveTo(lx - 17, WATER_Y);
    ctx.lineTo(lx - 11, ly + 26);
    ctx.lineTo(lx + 11, ly + 26);
    ctx.lineTo(lx + 17, WATER_Y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c94f42';
    ctx.fillRect(lx - 14.5, ly + 62, 29, 17);
    ctx.fillRect(lx - 12.5, ly + 32, 25, 13);
    ctx.fillStyle = '#2e3a42';
    ctx.fillRect(lx - 10, ly + 8, 20, 18);
    ctx.beginPath();
    ctx.moveTo(lx - 13, ly + 8);
    ctx.lineTo(lx, ly - 10);
    ctx.lineTo(lx + 13, ly + 8);
    ctx.closePath();
    ctx.fill();
    if (pal.stars > 0.2) {
      const beam = ctx.createRadialGradient(lx, ly + 17, 2, lx, ly + 17, 120);
      beam.addColorStop(0, 'rgba(255,240,170,0.85)');
      beam.addColorStop(1, 'rgba(255,240,170,0)');
      ctx.fillStyle = beam;
      ctx.fillRect(lx - 120, ly - 103, 240, 240);
    }
  } else if (spot.scenery === 'marsh') {
    // A leaning willow on the far bank.
    ctx.strokeStyle = night ? '#24382a' : '#4a5d3a';
    ctx.lineWidth = 15;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(1096, WATER_Y + 2);
    ctx.quadraticCurveTo(1080, WATER_Y - 110, 1026, WATER_Y - 168);
    ctx.stroke();
    ctx.fillStyle = night ? 'rgba(36,64,44,0.92)' : 'rgba(96,150,92,0.92)';
    for (const [cx, cy, r] of [[1008, 262, 74], [1078, 238, 62], [1128, 282, 56], [960, 300, 48]]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = night ? 'rgba(36,64,44,0.8)' : 'rgba(96,150,92,0.75)';
    ctx.lineWidth = 4;
    for (let i = 0; i < 12; i++) {
      const x = 946 + i * 17;
      ctx.beginPath();
      ctx.moveTo(x, 292 + Math.sin(i * 2.3) * 16);
      ctx.quadraticCurveTo(x + Math.sin(t * 0.9 + i) * 6, 356, x + Math.sin(t * 0.9 + i) * 9, 408);
      ctx.stroke();
    }
  } else if (spot.scenery === 'cove') {
    // Pines on the headland.
    for (let i = 0; i < 9; i++) {
      const px = 880 + i * 44 + (i % 3) * 9;
      const ph = 86 + (i % 4) * 26;
      const py = WATER_Y - 26 - Math.abs(Math.sin(px * 0.0035 + 4.1)) * 60;
      pine(ctx, px, py + 34, ph, night ? '#1d2c33' : '#2e5747');
    }
  } else if (spot.scenery === 'deep') {
    // Cliff walls closing in on both sides.
    ctx.fillStyle = night ? '#161c33' : '#3c4468';
    ctx.beginPath();
    ctx.moveTo(W, 120);
    ctx.lineTo(1136, 300);
    ctx.lineTo(1178, WATER_Y + 130);
    ctx.lineTo(W, WATER_Y + 130);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = night ? '#1c2440' : '#4a5480';
    ctx.beginPath();
    ctx.moveTo(0, 210);
    ctx.lineTo(96, 356);
    ctx.lineTo(58, WATER_Y + 90);
    ctx.lineTo(0, WATER_Y + 90);
    ctx.closePath();
    ctx.fill();
  }
}

function pine(ctx, x, y, h, color) {
  ctx.fillStyle = '#4a3826';
  ctx.fillRect(x - 3, y - h * 0.22, 6, h * 0.22);
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i++) {
    const w = h * (0.42 - i * 0.1);
    const ty = y - h * 0.18 - i * h * 0.27;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, ty);
    ctx.lineTo(x, ty - h * 0.42);
    ctx.lineTo(x + w / 2, ty);
    ctx.closePath();
    ctx.fill();
  }
}

function drawWater(ctx, state, pal, tod, t) {
  const g = ctx.createLinearGradient(0, WATER_Y, 0, H);
  g.addColorStop(0, pal.waterTop);
  g.addColorStop(0.35, mix(pal.waterTop, pal.waterDeep, 0.55));
  g.addColorStop(1, pal.waterDeep);
  ctx.fillStyle = g;
  ctx.fillRect(0, WATER_Y, W, H - WATER_Y);

  // Sky reflection band at the horizon.
  ctx.fillStyle = hexA(pal.skyLow, 0.32);
  ctx.fillRect(0, WATER_Y, W, 16);
  ctx.fillStyle = hexA(pal.skyMid, 0.18);
  ctx.fillRect(0, WATER_Y + 16, W, 22);

  // Sun/moon glitter path.
  const sx = tod === 'dawn' ? 980 : tod === 'dusk' ? 900 : 1010;
  for (let i = 0; i < 34; i++) {
    const y = WATER_Y + 12 + i * 8.2;
    const spread = 26 + i * 4.6;
    const wob = Math.sin(t * 2.2 + i * 1.9) * 14;
    ctx.fillStyle = hexA(pal.sun, 0.34 - i * 0.008);
    const w = spread * (0.5 + 0.5 * Math.abs(Math.sin(i * 2.7 + t * 1.6)));
    roundRect(ctx, sx - w / 2 + wob, y, w, 3.4, 2);
    ctx.fill();
  }

  // General shimmer.
  ctx.lineCap = 'round';
  for (const s of SHIMMER) {
    const a = 0.05 + 0.1 * Math.abs(Math.sin(t * 1.3 + s.ph));
    ctx.strokeStyle = `rgba(255,255,255,${a.toFixed(3)})`;
    ctx.lineWidth = 2;
    const x = s.x + Math.sin(t * 0.6 + s.ph) * 9;
    ctx.beginPath();
    ctx.moveTo(x, s.y);
    ctx.lineTo(x + s.len, s.y);
    ctx.stroke();
  }

  // Pinpoint sparkles where the light catches wavelets.
  for (const s of SHIMMER) {
    const tw = Math.sin(t * 2.6 + s.ph * 3.1);
    if (tw < 0.86) continue;
    ctx.fillStyle = `rgba(255,255,255,${((tw - 0.86) * 3.2).toFixed(3)})`;
    const px = s.x + Math.sin(t * 0.6 + s.ph) * 9 + s.len * 0.5;
    ctx.beginPath();
    ctx.ellipse(px, s.y, 5.5, 1.3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Thin mist hugging the horizon line.
  const mist = ctx.createLinearGradient(0, WATER_Y - 26, 0, WATER_Y + 30);
  mist.addColorStop(0, 'rgba(255,255,255,0)');
  mist.addColorStop(0.55, hexA(pal.skyLow, 0.12));
  mist.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, WATER_Y - 26, W, 56);

  // Spot dressing on the water.
  const spot = SPOTS[state.spotIdx];
  if (spot.scenery === 'marsh') {
    ctx.fillStyle = 'rgba(70,130,80,0.85)';
    const pads = [[520, 560, 34], [640, 612, 44], [900, 574, 38], [1050, 640, 50], [430, 650, 40], [770, 668, 46]];
    for (const [px, py, r] of pads) {
      ctx.beginPath();
      ctx.ellipse(px + Math.sin(t + px) * 3, py, r, r * 0.3, 0, 0.35, Math.PI * 2 - 0.35);
      ctx.lineTo(px, py);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#f2a7c3';
    ctx.beginPath();
    ctx.arc(646, 600, 8, 0, Math.PI * 2);
    ctx.arc(1056, 626, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (spot.scenery === 'cove') {
    rock(ctx, 1156, 596, 118, 62, pal);
    rock(ctx, 1046, 648, 84, 44, pal);
    rock(ctx, 1196, 500, 66, 36, pal);
  } else if (spot.scenery === 'pier') {
    // Old mooring posts.
    ctx.fillStyle = 'rgba(70,52,36,0.9)';
    for (const [px, py, ph] of [[560, 560, 44], [1086, 536, 38], [902, 616, 52]]) {
      ctx.fillRect(px - 6, py - ph, 12, ph + 16);
      ctx.beginPath();
      ctx.ellipse(px, py + 14, 30, 6, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.fill();
      ctx.fillStyle = 'rgba(70,52,36,0.9)';
    }
  }
}

function rock(ctx, x, y, w, h, pal) {
  ctx.fillStyle = pal.stars > 0.8 ? '#232b42' : '#5a6577';
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x - w * 0.28, y - h);
  ctx.lineTo(x + w * 0.12, y - h * 0.82);
  ctx.lineTo(x + w / 2, y - h * 0.3);
  ctx.lineTo(x + w * 0.42, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.28, y - h);
  ctx.lineTo(x + w * 0.12, y - h * 0.82);
  ctx.lineTo(x + w * 0.05, y - h * 0.4);
  ctx.lineTo(x - w * 0.18, y - h * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(x, y + 4, w * 0.58, 8, 0, 0.15, Math.PI - 0.15);
  ctx.stroke();
}

// Fish shadows circling the bobber while waiting (and lurking at idle).
function drawUnderwater(ctx, state, t) {
  if (!['waiting', 'bite', 'casting'].includes(state.mode)) return;
  for (const sh of state.shadows) {
    const sp = FISH[sh.spIdx];
    drawShadow(ctx, sh.x, sh.y + 16, sh.size, sp, t * 7 + sh.ph, sh.alpha);
  }
}

function drawRipples(ctx, state) {
  for (const r of state.ripples) {
    ctx.strokeStyle = `rgba(255,255,255,${(r.alpha * 0.55).toFixed(3)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.32, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBobberAndFish(ctx, state, t) {
  if (state.mode === 'fight' && state.hooked) {
    const pos = fightFishPos(state, t);
    const sp = state.hooked.sp;
    const size = 92 + Math.min(150, state.hooked.size * 1.15);
    if (!pos.airborne) {
      // Half-submerged: body breaking the surface, wake behind it.
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + size * 0.16, size * 0.62, size * 0.13, 0, 0, Math.PI * 2);
      ctx.stroke();
      drawFish(ctx, pos.x, pos.y, size, sp, { flip: true, beat: t * 13, alpha: 0.96 });
      ctx.fillStyle = 'rgba(30,60,90,0.28)';
      ctx.fillRect(pos.x - size * 0.75, pos.y + size * 0.13, size * 1.5, size * 0.4);
    } else {
      drawFish(ctx, pos.x, pos.y, size, sp, { flip: true, beat: t * 16, angle: pos.angle });
      // Splash crown where it left the water.
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(pos.x, pos.y + 128 * Math.sin(Math.min(1, state.fight.leapT / 0.85) * Math.PI) + 26, size * 0.5, 12, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    return;
  }

  if (['casting', 'waiting', 'bite'].includes(state.mode)) {
    const b = state.bobber;
    const bob = state.mode === 'casting' ? 0 : Math.sin(t * 3.2) * 3.5 + (state.nibble > 0 ? Math.sin(t * 26) * 4 : 0);
    const dip = state.mode === 'bite' ? 9 : 0;
    // Ripple ring under the bobber.
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + 5, 17 + Math.sin(t * 2.4) * 4, 5.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Red-and-white bobber.
    ctx.beginPath();
    ctx.arc(b.x, b.y + bob + dip, 9, Math.PI, 0);
    ctx.fillStyle = '#e64545';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(b.x, b.y + bob + dip, 9, 0, Math.PI);
    ctx.fillStyle = '#f7f3ea';
    ctx.fill();
    ctx.fillRect(b.x - 1.6, b.y + bob + dip - 17, 3.2, 9);
    ctx.beginPath();
    ctx.arc(b.x, b.y + bob + dip - 18, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
  }
}

function drawDockAndAngler(ctx, state, spot, t) {
  // Dock planks jutting from the left bank.
  const dy = ANGLER.y + 8;
  ctx.fillStyle = '#6e5136';
  ctx.fillRect(-10, dy, 356, 15);
  ctx.fillStyle = '#85643f';
  for (let x = 6; x < 340; x += 42) ctx.fillRect(x, dy + 2, 36, 11);
  ctx.fillStyle = '#543e28';
  ctx.fillRect(46, dy + 12, 14, 74);
  ctx.fillRect(292, dy + 12, 14, 88);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.ellipse(53, dy + 88, 34, 6, 0, 0, Math.PI * 2);
  ctx.ellipse(299, dy + 102, 38, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tackle box and bucket of bait.
  ctx.fillStyle = '#b8543f';
  roundRect(ctx, 96, dy - 30, 56, 30, 5);
  ctx.fill();
  ctx.fillStyle = '#93402e';
  ctx.fillRect(96, dy - 30, 56, 8);
  ctx.strokeStyle = '#6e2f21';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(124, dy - 30, 15, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#7a8a94';
  ctx.beginPath();
  ctx.moveTo(262, dy - 26);
  ctx.lineTo(296, dy - 26);
  ctx.lineTo(291, dy);
  ctx.lineTo(267, dy);
  ctx.closePath();
  ctx.fill();

  // Marsh reeds framing the foreground.
  if (spot.scenery === 'marsh' || spot.scenery === 'deep') {
    for (const r of REEDS) {
      const rx = r.x < 0.5 ? r.x * 300 : 980 + (r.x - 0.5) * 560;
      const sway = Math.sin(t * 1.1 + rx * 0.05) * 5;
      ctx.strokeStyle = spot.scenery === 'deep' ? 'rgba(38,54,66,0.9)' : 'rgba(58,110,66,0.92)';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx, H + 6);
      ctx.quadraticCurveTo(rx + r.lean * 0.4, H - r.h * 0.6, rx + r.lean + sway, H - r.h);
      ctx.stroke();
      if (r.h > 130) {
        ctx.fillStyle = '#7a5a36';
        ctx.beginPath();
        ctx.ellipse(rx + r.lean + sway, H - r.h - 12, 5, 17, (r.lean + sway) * 0.02, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawAngler(ctx, state, spot, t);
}

function drawAngler(ctx, state, spot, t) {
  const { x, y } = ANGLER;
  const lean = state.mode === 'fight' ? -state.fight.tension * 7 : state.mode === 'charging' ? state.power * 5 : 0;
  const breathe = Math.sin(t * 1.8) * 1.6;
  const jacket = spot.accent;
  ctx.lineCap = 'round';

  // Legs and boots.
  ctx.strokeStyle = '#3d4a5c';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(x + lean * 0.3, y - 52);
  ctx.lineTo(x - 12, y - 4);
  ctx.moveTo(x + lean * 0.3, y - 52);
  ctx.lineTo(x + 17, y - 4);
  ctx.stroke();
  ctx.fillStyle = '#2c2c30';
  roundRect(ctx, x - 24, y - 9, 24, 9, 4);
  ctx.fill();
  roundRect(ctx, x + 7, y - 9, 26, 9, 4);
  ctx.fill();

  // Torso (jacket), leaning against the fish.
  ctx.strokeStyle = jacket;
  ctx.lineWidth = 30;
  ctx.beginPath();
  ctx.moveTo(x + lean * 0.3, y - 56);
  ctx.lineTo(x + 4 + lean, y - 112 + breathe);
  ctx.stroke();

  // Head with a fishing hat.
  const hx = x + 7 + lean, hy = y - 134 + breathe;
  ctx.beginPath();
  ctx.arc(hx, hy, 16, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c49b';
  ctx.fill();
  ctx.fillStyle = '#c9a86a';
  ctx.beginPath();
  ctx.ellipse(hx + 2, hy - 8, 27, 7, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(hx, hy - 13, 16, 10, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#a8843f';
  ctx.fillRect(hx - 16, hy - 14, 32, 5);
  // Eye looking out at the water.
  ctx.beginPath();
  ctx.arc(hx + 8, hy + 1, 2.2, 0, Math.PI * 2);
  ctx.fillStyle = '#26303a';
  ctx.fill();

  // Arms reaching to the rod grip.
  const { hand } = rodTip(state, t);
  ctx.strokeStyle = jacket;
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(x + 4 + lean, y - 106 + breathe);
  ctx.quadraticCurveTo(x + 26 + lean, y - 88, hand.x, hand.y);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hand.x, hand.y, 6.5, 0, Math.PI * 2);
  ctx.fillStyle = '#f2c49b';
  ctx.fill();

  // The rod itself, bending under load.
  const rod = rodTip(state, t);
  const midX = hand.x + Math.cos(rod.angle) * rod.len * 0.55;
  const midY = hand.y + Math.sin(rod.angle) * rod.len * 0.55 + rod.bend * 0.28;
  ctx.strokeStyle = '#4a3a2a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(hand.x - Math.cos(rod.angle) * 26, hand.y - Math.sin(rod.angle) * 26);
  ctx.quadraticCurveTo(midX, midY, rod.tip.x, rod.tip.y);
  ctx.stroke();
  ctx.strokeStyle = '#7a5f42';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(midX, midY);
  ctx.quadraticCurveTo(hand.x + Math.cos(rod.angle) * rod.len * 0.82, hand.y + Math.sin(rod.angle) * rod.len * 0.82 + rod.bend * 0.66, rod.tip.x, rod.tip.y);
  ctx.stroke();
  // Reel.
  ctx.beginPath();
  ctx.arc(hand.x + 8, hand.y + 13, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#8a949e';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hand.x + 8, hand.y + 13, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#c9d2da';
  ctx.fill();
}

function drawLine(ctx, state, t) {
  const { tip } = rodTip(state, t);
  let target = null;
  let sag = 46;
  let taut = 0;
  if (['casting', 'waiting', 'bite'].includes(state.mode)) {
    target = { x: state.bobber.x, y: state.bobber.y - 6 };
    sag = state.mode === 'casting' ? 12 : 52;
  } else if (state.mode === 'fight') {
    const pos = fightFishPos(state, t);
    const fishSize = 92 + Math.min(150, state.hooked.size * 1.15);
    target = { x: pos.x - fishSize * 0.46, y: pos.y - 4 }; // the hook is in its mouth
    taut = state.fight.tension;
    sag = 44 * (1 - taut);
  } else if (state.mode === 'idle' || state.mode === 'charging' || state.mode === 'title') {
    target = { x: tip.x + 6, y: tip.y + 44 };
    sag = 4;
  }
  if (!target) return;
  const shake = state.mode === 'fight' ? state.fight.shake * Math.sin(t * 47) * 3.2 : 0;
  ctx.strokeStyle = taut > 0.8 ? 'rgba(255,120,110,0.95)' : 'rgba(245,250,255,0.85)';
  ctx.lineWidth = taut > 0.5 ? 2.2 : 1.6;
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.quadraticCurveTo(
    (tip.x + target.x) / 2,
    (tip.y + target.y) / 2 + sag + shake,
    target.x, target.y,
  );
  ctx.stroke();
}

function drawParticles(ctx, state) {
  for (const p of state.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawWeather(ctx, state, tod, t) {
  if (state.weather === 'rain') {
    ctx.strokeStyle = 'rgba(200,225,245,0.5)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const x = ((i * 173 + t * 340) % (W + 80)) - 40;
      const y = (i * 97 + t * 720) % H;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 17);
    }
    ctx.stroke();
    // Rain rings on the water.
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 26; i++) {
      const x = (i * 211 + Math.floor(t * 2.4) * 67) % W;
      const y = WATER_Y + 26 + ((i * 131) % 240);
      const r = 4 + ((t * 26 + i * 7) % 15);
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (state.weather === 'fog') {
    for (let i = 0; i < 5; i++) {
      const y = 330 + i * 62;
      const x = Math.sin(t * 0.11 + i * 1.9) * 130;
      const g = ctx.createLinearGradient(0, y - 34, 0, y + 34);
      g.addColorStop(0, 'rgba(225,235,242,0)');
      g.addColorStop(0.5, `rgba(225,235,242,${0.2 + i * 0.035})`);
      g.addColorStop(1, 'rgba(225,235,242,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - 160, y - 34, W + 320, 68);
    }
  } else if (state.weather === 'wind') {
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (let i = 0; i < 7; i++) {
      const y = 150 + i * 52;
      const x = ((t * (150 + i * 34) + i * 300) % (W + 360)) - 180;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 70, y - 13, x + 150, y);
      ctx.stroke();
    }
  }

  // Fireflies over dark water.
  if (tod === 'night' || tod === 'dusk') {
    for (const f of FIREFLIES) {
      const x = f.x + Math.sin(t * 0.5 + f.ph) * 34;
      const y = f.y + Math.cos(t * 0.7 + f.ph * 2) * 17;
      const a = Math.max(0, Math.sin(t * 1.6 + f.ph * 3)) * 0.85;
      if (a < 0.03) continue;
      ctx.save();
      ctx.shadowColor = '#ffe98a';
      ctx.shadowBlur = 12;
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffe98a';
      ctx.beginPath();
      ctx.arc(x, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }
}

// --- small colour helpers -------------------------------------------------
export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.arcTo(x + w, y, x + w, y + rr, rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
  ctx.lineTo(x + rr, y + h);
  ctx.arcTo(x, y + h, x, y + h - rr, rr);
  ctx.lineTo(x, y + rr);
  ctx.arcTo(x, y, x + rr, y, rr);
  ctx.closePath();
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function hexA(hex, a) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
function mix(a, b, t) {
  const ca = hexRgb(a), cb = hexRgb(b);
  const c = ca.map((v, i) => Math.round(v + (cb[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
function shade(hex, f) {
  const [r, g, b] = hexRgb(hex);
  return `rgb(${Math.round(r * f)},${Math.round(g * f)},${Math.round(b * f)})`;
}
