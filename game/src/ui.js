// Every screen the player reads: HUD, title, power/tension/distance meters,
// bite prompt, catch card, shop, and the collection log. Buttons are
// declared here (getButtons) so drawing and click handling share one layout.

import { FISH, RARITIES } from './fish-data.js';
import { SPOTS, TIMES, WEATHERS, timeOfDay } from './spots.js';
import { UPGRADES, sweetSpot, tensionCapFor } from './fishing.js';
import { W, H, roundRect, hexA } from './render-scene.js';
import { drawFish } from './render-fish.js';
import { isMuted } from './audio.js';

const INK = '#f4f7f2';
const DIM = 'rgba(230,240,238,0.78)';
const PANEL = 'rgba(14,26,36,0.82)';
const PANEL_EDGE = 'rgba(255,255,255,0.16)';
const GOLD = '#ffd166';

export function getButtons(state) {
  const btns = [];
  if (state.mode !== 'title') {
    btns.push({ id: 'shop', x: 952, y: 9, w: 96, h: 38, label: '🛒 Shop' });
    btns.push({ id: 'log', x: 1056, y: 9, w: 96, h: 38, label: '📖 Log' });
    btns.push({ id: 'mute', x: 1160, y: 9, w: 104, h: 38, label: isMuted() ? '🔇 Muted' : '🔊 Sound' });
  }
  if (state.mode === 'title' || state.mode === 'idle') {
    const cy = state.mode === 'title' ? 596 : 648;
    btns.push({ id: 'spot-prev', x: 386, y: cy, w: 52, h: 52, label: '‹' });
    btns.push({ id: 'spot-next', x: 842, y: cy, w: 52, h: 52, label: '›' });
  }
  if (state.mode === 'shop') {
    Object.keys(UPGRADES).forEach((key, i) => {
      btns.push({ id: `buy-${key}`, x: 862, y: 196 + i * 104, w: 150, h: 52, label: 'Buy' });
    });
    btns.push({ id: 'close', x: 1012, y: 92, w: 44, h: 44, label: '✕' });
  }
  if (state.mode === 'log') {
    btns.push({ id: 'close', x: 1128, y: 66, w: 44, h: 44, label: '✕' });
  }
  if (state.mode === 'catch') {
    btns.push({ id: 'continue', x: 530, y: 560, w: 220, h: 54, label: 'Keep fishing' });
  }
  return btns;
}

export function drawUI(ctx, state, t) {
  if (state.mode === 'title') drawTitle(ctx, state, t);
  else drawHUD(ctx, state);

  if (state.mode === 'idle') drawSpotSelector(ctx, state, 648);
  if (state.mode === 'charging') drawPowerMeter(ctx, state);
  if (state.mode === 'waiting') drawWaitingHint(ctx, state, t);
  if (state.mode === 'bite') drawBitePrompt(ctx, state, t);
  if (state.mode === 'fight') drawFightMeters(ctx, state, t);
  if (state.mode === 'catch') drawCatchCard(ctx, state, t);
  if (state.mode === 'shop') drawShop(ctx, state);
  if (state.mode === 'log') drawLog(ctx, state, t);

  drawButtons(ctx, state);
  drawFloaters(ctx, state);
  if (state.messageT > 0 && state.message) drawToast(ctx, state);
}

function panel(ctx, x, y, w, h, r = 16) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, str, x, y, { size = 18, color = INK, align = 'left', weight = 600, font = 'system-ui, sans-serif' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function drawButtons(ctx, state) {
  for (const b of getButtons(state)) {
    if (b.id.startsWith('buy-')) continue; // shop draws its own buy buttons
    const big = b.id.startsWith('spot-');
    ctx.fillStyle = b.id === 'continue' ? '#2e8f6e' : 'rgba(14,26,36,0.78)';
    roundRect(ctx, b.x, b.y, b.w, b.h, big ? 26 : 11);
    ctx.fill();
    ctx.strokeStyle = PANEL_EDGE;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, {
      size: big ? 34 : 17, align: 'center', weight: 700,
    });
  }
}

// --- HUD ------------------------------------------------------------------
function drawHUD(ctx, state) {
  ctx.fillStyle = 'rgba(10,20,30,0.72)';
  ctx.fillRect(0, 0, W, 56);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 56, W, 1.5);

  // Coins.
  ctx.beginPath();
  ctx.arc(38, 28, 14, 0, Math.PI * 2);
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.strokeStyle = '#c79a2e';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  text(ctx, '¢', 38, 29, { size: 17, color: '#8a6414', align: 'center', weight: 800 });
  text(ctx, `${state.coins}`, 60, 28, { size: 23, weight: 800, color: GOLD });

  // Level + XP bar.
  text(ctx, `Lv ${state.level}`, 176, 28, { size: 20, weight: 800 });
  const need = xpForLevel(state.level);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, 238, 20, 130, 15, 7);
  ctx.fill();
  ctx.fillStyle = '#7fd08a';
  if (state.xp > 0) {
    roundRect(ctx, 238, 20, Math.max(14, 130 * Math.min(1, state.xp / need)), 15, 7);
    ctx.fill();
  }
  text(ctx, `${state.xp}/${need} XP`, 378, 28, { size: 14, color: DIM });

  // Catch counter.
  text(ctx, `🎣 ${state.catches} caught`, 486, 28, { size: 19, weight: 700 });

  // Spot, time, weather.
  const spot = SPOTS[state.spotIdx];
  const tod = TIMES[timeOfDay(state.clock)];
  const weather = WEATHERS[state.weather];
  const hh = Math.floor(state.clock);
  const mm = Math.floor((state.clock - hh) * 60);
  text(ctx, `${spot.name}`, 648, 20, { size: 17, weight: 800, color: spot.accent });
  text(ctx, `${tod.icon} ${tod.label} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}   ${weather.icon} ${weather.label}`, 648, 41, { size: 14.5, color: DIM });
}

export function xpForLevel(level) {
  return 40 + (level - 1) * 35;
}

// --- Title ----------------------------------------------------------------
function drawTitle(ctx, state, t) {
  const bob = Math.sin(t * 1.6) * 4;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 4;
  text(ctx, 'Stillwater Reel', W / 2, 128 + bob, {
    size: 92, align: 'center', weight: 700, font: 'Georgia, "Times New Roman", serif', color: '#fff8ea',
  });
  ctx.restore();
  text(ctx, 'Cast far. Read the water. Land the legend.', W / 2, 192, {
    size: 24, align: 'center', color: 'rgba(255,248,234,0.92)', weight: 500, font: 'Georgia, serif',
  });

  panel(ctx, 240, 238, 800, 128, 18);
  text(ctx, 'HOLD  Space / mouse / touch  — charge your cast, release in the green', W / 2, 268, { size: 18, align: 'center' });
  text(ctx, 'When the bobber plunges and “!” flashes — TAP to hook', W / 2, 300, { size: 18, align: 'center' });
  text(ctx, 'HOLD to reel while it rests · RELEASE while it runs · S shop · L log · M mute', W / 2, 332, { size: 18, align: 'center' });

  const pulse = 0.72 + 0.28 * Math.sin(t * 3.4);
  ctx.globalAlpha = pulse;
  text(ctx, 'Press SPACE or tap to fish', W / 2, 428, { size: 30, align: 'center', weight: 800, color: GOLD });
  ctx.globalAlpha = 1;

  drawSpotSelector(ctx, state, 596);
  if (state.catches > 0) {
    text(ctx, `Welcome back — ${state.catches} fish caught · ${state.coins} coins · Level ${state.level}`, W / 2, 556, {
      size: 17, align: 'center', color: 'rgba(255,248,234,0.9)',
    });
  }
}

function drawSpotSelector(ctx, state, cy) {
  const spot = SPOTS[state.spotIdx];
  const locked = state.level < spot.unlockLevel;
  panel(ctx, 448, cy - 4, 384, 60, 14);
  text(ctx, locked ? `🔒 ${spot.name}` : spot.name, W / 2, cy + 14, {
    size: 23, align: 'center', weight: 800, color: locked ? DIM : spot.accent,
  });
  text(ctx, locked ? `Reach level ${spot.unlockLevel} to fish here` : spot.blurb, W / 2, cy + 40, {
    size: 14.5, align: 'center', color: DIM,
  });
  // Spot dots.
  SPOTS.forEach((s, i) => {
    ctx.beginPath();
    ctx.arc(W / 2 - 33 + i * 22, cy + 70, i === state.spotIdx ? 6 : 4, 0, Math.PI * 2);
    ctx.fillStyle = i === state.spotIdx ? GOLD : state.level < s.unlockLevel ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.65)';
    ctx.fill();
  });
  if (state.mode === 'idle') {
    text(ctx, '← → choose spot · HOLD Space to cast', W / 2, cy - 30, {
      size: 18, align: 'center', weight: 700, color: 'rgba(255,248,234,0.95)',
    });
  }
}

// --- Cast / wait / bite ---------------------------------------------------
function drawPowerMeter(ctx, state) {
  const x = 340, y = 632, w = 600, h = 34;
  panel(ctx, x - 18, y - 52, w + 36, 104, 16);
  text(ctx, 'CAST POWER — release in the green sweet spot!', W / 2, y - 28, { size: 19, align: 'center', weight: 800 });
  const sweet = sweetSpot(state.upgrades.rod);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x, y, w, h, 9);
  ctx.fill();
  ctx.fillStyle = 'rgba(127,208,138,0.85)';
  ctx.fillRect(x + sweet.lo * w, y, (sweet.hi - sweet.lo) * w, h);
  ctx.fillStyle = 'rgba(230,69,69,0.75)';
  ctx.fillRect(x + 0.94 * w, y, 0.06 * w, h);
  const grad = ctx.createLinearGradient(x, 0, x + w, 0);
  grad.addColorStop(0, '#5db9e8');
  grad.addColorStop(0.7, '#ffd166');
  grad.addColorStop(1, '#e64545');
  ctx.fillStyle = grad;
  if (state.power > 0.005) {
    roundRect(ctx, x, y + 5, w * state.power, h - 10, 6);
    ctx.fill();
  }
  text(ctx, 'near', x + 4, y + h + 16, { size: 13.5, color: DIM });
  text(ctx, 'deep water — rarer fish', x + w - 4, y + h + 16, { size: 13.5, color: DIM, align: 'right' });
}

function drawWaitingHint(ctx, state, t) {
  const label = state.nibble > 0 ? 'Something is nibbling…' : 'Waiting for a bite… watch the shadows';
  panel(ctx, 440, 84, 400, 44, 22);
  text(ctx, label, W / 2, 106, { size: 18, align: 'center', weight: 700, color: state.nibble > 0 ? GOLD : INK });
}

function drawBitePrompt(ctx, state, t) {
  const b = state.bobber;
  const scale = 1 + Math.sin(t * 18) * 0.12;
  ctx.save();
  ctx.translate(b.x, b.y - 74);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.arc(0, 0, 27, 0, Math.PI * 2);
  ctx.fillStyle = '#e64545';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  text(ctx, '!', 0, 2, { size: 38, align: 'center', weight: 900, color: '#ffffff' });
  ctx.restore();
  // Shrinking reaction ring.
  ctx.beginPath();
  ctx.arc(b.x, b.y - 74, 27 + state.biteTimer * 46, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,209,102,0.85)';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  panel(ctx, 470, 84, 340, 48, 24);
  text(ctx, 'HOOK IT!  TAP / SPACE', W / 2, 108, { size: 24, align: 'center', weight: 900, color: GOLD });
}

// --- Fight ----------------------------------------------------------------
function drawFightMeters(ctx, state, t) {
  const f = state.fight;
  const hooked = state.hooked;
  const x = 300, w = 680;
  panel(ctx, x - 24, 556, w + 48, 148, 18);

  const rarity = RARITIES[hooked.sp.rarity];
  text(ctx, `${hooked.sp.name}`, x, 584, { size: 23, weight: 800, color: rarity.color });
  text(ctx, `${'★'.repeat(rarity.stars)} ${hooked.size} cm`, x + 196, 585, { size: 16.5, color: DIM });

  const running = f.phase === 'run';
  const cue = running ? '⚠ IT RUNS — RELEASE!' : '✓ It rests — HOLD to reel!';
  const cueColor = running ? '#ff8a7a' : '#7fd08a';
  text(ctx, cue, x + w, 584, { size: 21, align: 'right', weight: 900, color: cueColor });

  // Tension bar with safe zone and red cap.
  const ty = 606, th = 26;
  text(ctx, 'TENSION', x, ty + th / 2, { size: 14, weight: 800, color: DIM });
  const bx = x + 96, bw = w - 96;
  const cap = tensionCapFor(state.upgrades.line);
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  roundRect(ctx, bx, ty, bw, th, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(127,208,138,0.5)';
  ctx.fillRect(bx + 0.06 * bw, ty, (cap - 0.06) * bw, th);
  ctx.fillStyle = 'rgba(230,69,69,0.65)';
  ctx.fillRect(bx + cap * bw, ty, (1 - cap) * bw, th);
  // Over the cap the fill throbs so the danger reads at a glance.
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 90);
  const tColor = f.tension > cap
    ? `rgb(${215 + Math.round(pulse * 40)},${52 + Math.round(pulse * 26)},${52 + Math.round(pulse * 26)})`
    : f.tension < 0.06 && running ? '#ffd166' : '#5db9e8';
  ctx.fillStyle = tColor;
  if (f.tension > 0.01) {
    roundRect(ctx, bx, ty + 4, bw * Math.min(1, f.tension), th - 8, 6);
    ctx.fill();
  }
  if (f.danger > 0.05) {
    ctx.strokeStyle = `rgba(230,69,69,${0.5 + 0.5 * Math.sin(t * 16)})`;
    ctx.lineWidth = 3.5;
    roundRect(ctx, bx - 3, ty - 3, bw + 6, th + 6, 10);
    ctx.stroke();
  }

  // Distance bar: fish icon travels toward the dock.
  const dy = 652;
  text(ctx, 'DISTANCE', x, dy + 11, { size: 14, weight: 800, color: DIM });
  ctx.fillStyle = 'rgba(255,255,255,0.15)';
  roundRect(ctx, bx, dy, bw, 20, 8);
  ctx.fill();
  ctx.fillStyle = 'rgba(93,185,232,0.75)';
  roundRect(ctx, bx, dy + 3, bw * (1 - f.dist), 14, 6);
  ctx.fill();
  text(ctx, '🎣', bx + 8, dy + 11, { size: 16 });
  drawFish(ctx, bx + bw * (1 - f.dist) + 6, dy + 10, 44, hooked.sp, { flip: true, beat: t * 10 });
  text(ctx, `${Math.round(f.dist * 38)} m`, bx + bw - 4, dy + 11, { size: 15, align: 'right', weight: 800 });
}

// --- Catch card -----------------------------------------------------------
function drawCatchCard(ctx, state, t) {
  const c = state.lastCatch;
  if (!c) return;
  ctx.fillStyle = 'rgba(6,14,22,0.42)';
  ctx.fillRect(0, 0, W, H);
  const x = 390, y = 128, w = 500, h = 412;
  panel(ctx, x, y, w, h, 22);
  const rarity = RARITIES[c.sp.rarity];
  ctx.strokeStyle = rarity.color;
  ctx.lineWidth = 3;
  roundRect(ctx, x, y, w, h, 22);
  ctx.stroke();

  text(ctx, c.isNew ? '★ NEW SPECIES! ★' : 'Caught!', W / 2, y + 42, {
    size: 27, align: 'center', weight: 900, color: c.isNew ? GOLD : INK,
  });

  // The fish, swimming in place over a little water disc.
  ctx.beginPath();
  ctx.ellipse(W / 2, y + 168, 196, 74, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(63,157,184,0.35)';
  ctx.fill();
  drawFish(ctx, W / 2, y + 162 + Math.sin(t * 2.2) * 6, 300, c.sp, { beat: t * 6 });

  text(ctx, c.sp.name, W / 2, y + 272, { size: 36, align: 'center', weight: 800, font: 'Georgia, serif' });
  text(ctx, `${'★'.repeat(rarity.stars)}${'☆'.repeat(5 - rarity.stars)}  ${rarity.name}`, W / 2, y + 306, {
    size: 19, align: 'center', weight: 700, color: rarity.color,
  });
  text(ctx, `${c.size} cm   ·   ${c.weight} kg   ·   +${c.xp} XP`, W / 2, y + 340, { size: 20, align: 'center', color: DIM });
  text(ctx, `Sold for  ${c.value} coins`, W / 2, y + 376, { size: 24, align: 'center', weight: 900, color: GOLD });
}

// --- Shop -----------------------------------------------------------------
function drawShop(ctx, state) {
  ctx.fillStyle = 'rgba(6,14,22,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 224, 78, 832, 564, 22);
  text(ctx, '🛒 Tackle Shop', 262, 122, { size: 34, weight: 800, font: 'Georgia, serif' });
  text(ctx, `You have ${state.coins} coins · Level ${state.level}`, 262, 158, { size: 18, color: GOLD, weight: 700 });

  Object.entries(UPGRADES).forEach(([key, up], i) => {
    const y = 186 + i * 104;
    const lvl = state.upgrades[key];
    const maxed = lvl >= up.max;
    const price = maxed ? null : up.prices[lvl];
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    roundRect(ctx, 252, y, 776, 92, 14);
    ctx.fill();
    text(ctx, up.icon, 292, y + 46, { size: 34, align: 'center' });
    text(ctx, `${up.name} — ${up.levels[lvl]}`, 332, y + 30, { size: 22, weight: 800 });
    text(ctx, maxed ? 'Best there is.' : `Next: ${up.levels[lvl + 1]}`, 332, y + 58, { size: 16, color: DIM });
    text(ctx, up.blurb, 332, y + 79, { size: 14.5, color: DIM });
    // Level pips.
    for (let p = 0; p < up.max; p++) {
      ctx.beginPath();
      ctx.arc(640 + p * 26, y + 46, 9, 0, Math.PI * 2);
      ctx.fillStyle = p < lvl ? GOLD : 'rgba(255,255,255,0.2)';
      ctx.fill();
    }
    // Buy button.
    const bx = 862, by = y + 20, bw = 150, bh = 52;
    const afford = !maxed && state.coins >= price;
    ctx.fillStyle = maxed ? 'rgba(255,255,255,0.12)' : afford ? '#2e8f6e' : 'rgba(160,70,60,0.55)';
    roundRect(ctx, bx, by, bw, bh, 12);
    ctx.fill();
    text(ctx, maxed ? 'MAX' : `Buy · ${price}¢`, bx + bw / 2, by + bh / 2 + 1, {
      size: 19, align: 'center', weight: 800, color: maxed ? DIM : '#ffffff',
    });
  });
  text(ctx, 'S or ✕ to close', W / 2, 622, { size: 15, align: 'center', color: DIM });
}

// --- Collection log -------------------------------------------------------
function drawLog(ctx, state, t) {
  ctx.fillStyle = 'rgba(6,14,22,0.55)';
  ctx.fillRect(0, 0, W, H);
  panel(ctx, 84, 52, 1112, 616, 22);
  const caughtCount = FISH.filter((f) => state.collection[f.id]?.count > 0).length;
  text(ctx, '📖 Collection Log', 122, 94, { size: 32, weight: 800, font: 'Georgia, serif' });
  text(ctx, `${caughtCount} / ${FISH.length} species`, 470, 94, { size: 20, color: GOLD, weight: 800 });
  const todayValue = state.today.reduce((s, c) => s + c.value, 0);
  text(ctx, `Today: ${state.today.length} fish · worth ${todayValue} coins   ·   All time: ${state.catches} fish · ${state.totalEarned} coins earned`, 122, 128, {
    size: 17.5, color: DIM,
  });

  const cols = 6, cellW = 176, cellH = 104, gx = 112, gy = 148;
  FISH.forEach((sp, i) => {
    const cx = gx + (i % cols) * (cellW + 6);
    const cy = gy + Math.floor(i / cols) * (cellH + 6);
    const rec = state.collection[sp.id];
    const got = rec && rec.count > 0;
    const rarity = RARITIES[sp.rarity];
    ctx.fillStyle = got ? 'rgba(63,157,184,0.20)' : 'rgba(255,255,255,0.05)';
    roundRect(ctx, cx, cy, cellW, cellH, 12);
    ctx.fill();
    ctx.strokeStyle = got ? hexA(rarity.color, 0.75) : 'rgba(255,255,255,0.1)';
    ctx.lineWidth = got ? 2 : 1.2;
    ctx.stroke();
    const fishSize = sp.shape === 'flat' ? 66 : sp.shape === 'spiky' ? 78 : 104;
    drawFish(ctx, cx + cellW / 2, cy + 34, fishSize, sp, {
      beat: t * 4 + i, silhouette: !got, alpha: got ? 1 : 0.55,
    });
    if (got) {
      text(ctx, sp.name, cx + cellW / 2, cy + 70, { size: 15.5, align: 'center', weight: 800 });
      text(ctx, `×${rec.count} · best ${rec.best} cm · ${'★'.repeat(rarity.stars)}`, cx + cellW / 2, cy + 90, {
        size: 13.5, align: 'center', color: rarity.color,
      });
    } else {
      text(ctx, '???', cx + cellW / 2, cy + 70, { size: 16, align: 'center', weight: 800, color: DIM });
      text(ctx, `${'★'.repeat(rarity.stars)} ${rarity.name}`, cx + cellW / 2, cy + 90, {
        size: 13.5, align: 'center', color: hexA(rarity.color, 0.8),
      });
    }
  });

  // Gear strip: upgrade levels at a glance.
  const gy2 = gy + 4 * (cellH + 6) + 8;
  const gear = Object.entries(UPGRADES)
    .map(([key, up]) => `${up.icon} ${up.name} Lv${state.upgrades[key]} (${up.levels[state.upgrades[key]]})`)
    .join('    ');
  text(ctx, gear, W / 2, gy2 + 12, { size: 16, align: 'center', color: DIM });
}

// --- Floaters & toast -----------------------------------------------------
function drawFloaters(ctx, state) {
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    text(ctx, f.text, f.x, f.y, { size: f.size || 24, align: 'center', weight: 900, color: f.color || GOLD });
  }
  ctx.globalAlpha = 1;
}

function drawToast(ctx, state) {
  const a = Math.min(1, state.messageT);
  ctx.globalAlpha = a;
  panel(ctx, 390, 76, 500, 50, 25);
  text(ctx, state.message, W / 2, 101, { size: 20, align: 'center', weight: 800 });
  ctx.globalAlpha = 1;
}
