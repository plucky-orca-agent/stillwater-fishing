// Stillwater Reel — boot, game loop, input and the state machine.
// Modes: title -> idle -> charging -> casting -> waiting -> bite -> fight
// -> catch -> idle … with shop/log as overlays. Mechanics live in
// fishing.js, painting in render-scene.js / ui.js, species in fish-data.js.

import { FISH, fishById } from './fish-data.js';
import { SPOTS, WEATHER_KEYS } from './spots.js';
import {
  UPGRADES, sweetSpot, castTarget, pickFish, makeCatch, biteDelay,
  startFight, updateFight, clamp,
} from './fishing.js';
import { drawScene, rodTip, fightFishPos, W, H } from './render-scene.js';
import { drawUI, getButtons, xpForLevel } from './ui.js';
import { sfx, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;

const SAVE_KEY = 'stillwater-reel-v1';
const shotMode = new URLSearchParams(location.search).get('shot');

const state = {
  mode: 'title',
  returnTo: 'idle',
  spotIdx: 0,
  clock: 6.4, // 24h float; dawn at the pier
  weather: 'clear',
  weatherT: 70,
  coins: 30,
  level: 1,
  xp: 0,
  catches: 0,
  totalEarned: 0,
  today: [],
  collection: {},
  upgrades: { rod: 0, reel: 0, line: 0, bait: 0 },
  power: 0,
  powerDir: 1,
  castDist: 0,
  perfectCast: false,
  bobber: { x: 700, y: 560 },
  castFrom: { x: 0, y: 0 },
  castTo: { x: 700, y: 560 },
  castT: 0,
  waitT: 0,
  nibble: 0,
  nibbleMarks: [],
  biteTimer: 0,
  hooked: null,
  fight: null,
  holding: false,
  reelClickT: 0,
  lastCatch: null,
  shadows: [],
  particles: [],
  ripples: [],
  floaters: [],
  message: '',
  messageT: 0,
};

function save() {
  if (shotMode) return;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      coins: state.coins, level: state.level, xp: state.xp,
      catches: state.catches, totalEarned: state.totalEarned,
      collection: state.collection, upgrades: state.upgrades,
      spotIdx: state.spotIdx,
    }));
  } catch { /* storage unavailable: play session-only */ }
}

function load() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    for (const k of ['coins', 'level', 'xp', 'catches', 'totalEarned', 'collection', 'upgrades', 'spotIdx']) {
      if (s[k] !== undefined) state[k] = s[k];
    }
  } catch { /* corrupted save: start fresh */ }
}

// --- helpers ---------------------------------------------------------------
function toast(msg, secs = 2.6) {
  state.message = msg;
  state.messageT = secs;
}

function floater(text, x, y, color = '#ffd166', size = 26) {
  state.floaters.push({ text, x, y, color, size, life: 1.6 });
}

function splash(x, y, n = 16, color = 'rgba(235,248,255,0.95)', power = 1) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.5;
    const sp = (60 + Math.random() * 150) * power;
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.5 + Math.random() * 0.45, maxLife: 0.95,
      r: 1.8 + Math.random() * 2.8, color, grav: 520,
    });
  }
  state.ripples.push({ x, y: y + 4, r: 8, alpha: 0.9 });
  state.ripples.push({ x, y: y + 4, r: 2, alpha: 0.7 });
}

function spotLocked() {
  return state.level < SPOTS[state.spotIdx].unlockLevel;
}

function changeSpot(dir) {
  state.spotIdx = (state.spotIdx + dir + SPOTS.length) % SPOTS.length;
  sfx.ui();
  save();
}

function advanceClock(hours) {
  state.clock = (state.clock + hours) % 24;
}

function maybeChangeWeather() {
  if (Math.random() < 0.34) {
    const others = WEATHER_KEYS.filter((w) => w !== state.weather);
    state.weather = others[Math.floor(Math.random() * others.length)];
    toast(`Weather turns: ${state.weather}`);
  }
}

// --- flow ------------------------------------------------------------------
function startCharging() {
  if (spotLocked()) {
    toast(`🔒 ${SPOTS[state.spotIdx].name} needs level ${SPOTS[state.spotIdx].unlockLevel}`);
    sfx.deny();
    return;
  }
  state.mode = 'charging';
  state.power = 0;
  state.powerDir = 1;
}

function releaseCast() {
  const target = castTarget(state.power, state.upgrades.rod);
  const sweet = sweetSpot(state.upgrades.rod);
  state.perfectCast = state.power >= sweet.lo && state.power <= sweet.hi;
  state.castDist = clamp(target.dist + (state.perfectCast ? 0.09 : 0), 0, 1);
  state.castTo = { x: target.x, y: target.y };
  const tip = rodTip(state, performance.now() / 1000).tip;
  state.castFrom = { x: tip.x, y: tip.y };
  state.bobber = { ...state.castFrom };
  state.castT = 0;
  state.mode = 'casting';
  sfx.cast();
  if (state.perfectCast) floater('Perfect cast!', target.x, target.y - 70, '#7fd08a', 28);
}

function landBobber() {
  state.bobber = { ...state.castTo };
  state.mode = 'waiting';
  state.waitT = biteDelay(state) * (state.perfectCast ? 0.72 : 1);
  state.nibble = 0;
  // Nibble telegraphs at 55% and 82% of the wait.
  state.nibbleMarks = [state.waitT * 0.45, state.waitT * 0.18];
  splash(state.bobber.x, state.bobber.y, 13);
  sfx.plip();
  makeShadows();
}

function makeShadows() {
  const local = FISH.filter((f) => f.spots.includes(state.spotIdx));
  state.shadows = [];
  const n = 3 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const sp = local[Math.floor(Math.random() * local.length)];
    state.shadows.push({
      spIdx: FISH.indexOf(sp),
      angle: Math.random() * Math.PI * 2,
      radius: 55 + Math.random() * 95,
      speed: (0.25 + Math.random() * 0.4) * (Math.random() < 0.5 ? -1 : 1),
      size: 52 + sp.rarity * 16 + Math.random() * 26,
      alpha: 0.2 + Math.random() * 0.18,
      ph: Math.random() * 6.28,
      x: state.bobber.x, y: state.bobber.y,
    });
  }
}

function triggerBite() {
  state.hooked = pickFish(state);
  state.mode = 'bite';
  state.biteTimer = Math.max(0.55, 0.9 - state.hooked.sp.rarity * 0.06);
  splash(state.bobber.x, state.bobber.y, 20, 'rgba(235,248,255,0.95)', 1.25);
  sfx.bite();
}

function hookFish() {
  state.fight = startFight(state.hooked, state.castDist);
  state.mode = 'fight';
  state.holding = false;
  sfx.hook();
  toast(`Hooked a ${state.hooked.sp.name}!`);
}

function endFight(result) {
  const hooked = state.hooked;
  state.holding = false;
  advanceClock(0.4);
  if (result === 'caught') {
    applyCatch(hooked);
    return;
  }
  state.hooked = null;
  state.fight = null;
  state.mode = 'idle';
  if (result === 'snapped') {
    toast('💥 The line snapped! Ease off in the red.');
    sfx.snap();
  } else {
    toast('It slipped the hook — keep some tension while it runs.');
    sfx.escape();
  }
  maybeChangeWeather();
}

function applyCatch(c) {
  const rec = state.collection[c.sp.id];
  c.isNew = !rec || rec.count === 0;
  state.collection[c.sp.id] = {
    count: (rec?.count || 0) + 1,
    best: Math.max(rec?.best || 0, c.size),
  };
  state.coins += c.value;
  state.catches += 1;
  state.totalEarned += c.value;
  state.today.push({ id: c.sp.id, value: c.value, size: c.size });
  state.xp += c.xp;
  let leveled = false;
  while (state.xp >= xpForLevel(state.level)) {
    state.xp -= xpForLevel(state.level);
    state.level += 1;
    leveled = true;
  }
  state.lastCatch = c;
  state.hooked = null;
  state.fight = null;
  state.mode = 'catch';
  sfx.catchChime(c.sp.rarity);
  setTimeout(() => sfx.coin(), 420);
  floater(`+${c.value} coins`, 640, 96, '#ffd166', 30);
  if (leveled) {
    const unlocked = SPOTS.find((s) => s.unlockLevel === state.level);
    toast(unlocked ? `⭐ Level ${state.level}! Unlocked ${unlocked.name}` : `⭐ Level ${state.level}!`, 3.6);
  }
  maybeChangeWeather();
  save();
}

// --- input -----------------------------------------------------------------
function press() {
  switch (state.mode) {
    case 'title':
      if (spotLocked()) { toast(`🔒 Reach level ${SPOTS[state.spotIdx].unlockLevel} for ${SPOTS[state.spotIdx].name}`); sfx.deny(); return; }
      state.mode = 'idle';
      sfx.ui();
      break;
    case 'idle': startCharging(); break;
    case 'waiting':
      state.mode = 'idle';
      state.shadows = [];
      toast('Reeled in empty. Cast again!');
      sfx.ui();
      break;
    case 'bite': hookFish(); break;
    case 'fight': state.holding = true; break;
    case 'catch': state.mode = 'idle'; sfx.ui(); break;
    default: break;
  }
}

function release() {
  if (state.mode === 'charging') releaseCast();
  if (state.mode === 'fight') state.holding = false;
}

function openOverlay(mode) {
  if (state.mode === 'fight' || state.mode === 'charging' || state.mode === 'casting' || state.mode === 'bite') {
    toast('Not while a fish is on!');
    sfx.deny();
    return;
  }
  state.returnTo = state.mode === 'shop' || state.mode === 'log' ? state.returnTo : state.mode;
  state.mode = mode;
  sfx.ui();
}

function closeOverlay() {
  state.mode = state.returnTo === 'title' ? 'title' : 'idle';
  if (state.returnTo === 'catch') state.mode = 'catch';
  sfx.ui();
}

function buyUpgrade(key) {
  const up = UPGRADES[key];
  const lvl = state.upgrades[key];
  if (lvl >= up.max) { sfx.deny(); return; }
  const price = up.prices[lvl];
  if (state.coins < price) {
    toast(`Need ${price} coins for ${up.levels[lvl + 1]}`);
    sfx.deny();
    return;
  }
  state.coins -= price;
  state.upgrades[key] = lvl + 1;
  toast(`✨ ${up.levels[lvl + 1]} equipped!`);
  sfx.buy();
  save();
}

function handleButton(id) {
  if (id === 'shop') state.mode === 'shop' ? closeOverlay() : openOverlay('shop');
  else if (id === 'log') state.mode === 'log' ? closeOverlay() : openOverlay('log');
  else if (id === 'mute') { toast(toggleMute() ? '🔇 Sound off' : '🔊 Sound on', 1.4); }
  else if (id === 'spot-prev') changeSpot(-1);
  else if (id === 'spot-next') changeSpot(1);
  else if (id === 'close') closeOverlay();
  else if (id === 'continue') { state.mode = 'idle'; sfx.ui(); }
  else if (id.startsWith('buy-')) buyUpgrade(id.slice(4));
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') e.preventDefault();
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (e.code === 'Space' || e.key === 'Enter') {
    if (state.mode === 'shop' || state.mode === 'log') { closeOverlay(); return; }
    press();
  } else if ((e.key === 'ArrowLeft' || k === 'a') && (state.mode === 'title' || state.mode === 'idle')) changeSpot(-1);
  else if ((e.key === 'ArrowRight' || k === 'd') && (state.mode === 'title' || state.mode === 'idle')) changeSpot(1);
  else if (k === 's') handleButton('shop');
  else if (k === 'l') handleButton('log');
  else if (k === 'm') handleButton('mute');
  else if (e.key === 'Escape' && (state.mode === 'shop' || state.mode === 'log')) closeOverlay();
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') release();
});

function logicalPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * W,
    y: ((e.clientY - rect.top) / rect.height) * H,
  };
}

canvas.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const p = logicalPos(e);
  const btn = getButtons(state).find((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
  if (btn) { handleButton(btn.id); return; }
  press();
});
canvas.addEventListener('pointerup', (e) => { e.preventDefault(); release(); });
canvas.addEventListener('pointercancel', () => release());
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// --- update ----------------------------------------------------------------
function update(dt, t) {
  // Ambient systems always run.
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.grav || 0) * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const r of state.ripples) { r.r += dt * 46; r.alpha -= dt * 0.55; }
  state.ripples = state.ripples.filter((r) => r.alpha > 0);
  for (const f of state.floaters) { f.y -= dt * 42; f.life -= dt; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
  if (state.messageT > 0) state.messageT -= dt;

  if (shotMode) return; // screenshots: frozen, composed scenes
  if (state.mode === 'shop' || state.mode === 'log' || state.mode === 'title') return;

  // Time drifts on while you fish; weather turns over now and then.
  advanceClock(dt / 55);
  state.weatherT -= dt;
  if (state.weatherT <= 0) {
    state.weatherT = 55 + Math.random() * 45;
    maybeChangeWeather();
  }

  switch (state.mode) {
    case 'charging': {
      state.power += state.powerDir * dt * 0.82;
      if (state.power >= 1) { state.power = 1; state.powerDir = -1; }
      if (state.power <= 0) { state.power = 0; state.powerDir = 1; }
      break;
    }
    case 'casting': {
      state.castT += dt / 0.78;
      const p = Math.min(1, state.castT);
      state.bobber.x = state.castFrom.x + (state.castTo.x - state.castFrom.x) * p;
      state.bobber.y = state.castFrom.y + (state.castTo.y - state.castFrom.y) * p - Math.sin(p * Math.PI) * 150;
      if (p >= 1) landBobber();
      break;
    }
    case 'waiting': {
      state.waitT -= dt;
      if (state.nibble > 0) state.nibble -= dt;
      while (state.nibbleMarks.length && state.waitT <= state.nibbleMarks[0]) {
        state.nibbleMarks.shift();
        state.nibble = 0.65;
        state.ripples.push({ x: state.bobber.x, y: state.bobber.y + 5, r: 6, alpha: 0.95 });
        sfx.nibble();
      }
      for (const sh of state.shadows) {
        sh.angle += sh.speed * dt;
        sh.x = state.bobber.x + Math.cos(sh.angle) * sh.radius;
        sh.y = state.bobber.y + Math.sin(sh.angle) * sh.radius * 0.34;
      }
      if (Math.random() < dt * 0.7) {
        state.ripples.push({ x: 380 + Math.random() * 820, y: 480 + Math.random() * 200, r: 4, alpha: 0.5 });
      }
      if (state.waitT <= 0) triggerBite();
      break;
    }
    case 'bite': {
      state.biteTimer -= dt;
      if (state.biteTimer <= 0) {
        state.hooked = null;
        state.shadows = [];
        state.mode = 'idle';
        advanceClock(0.3);
        toast('Too slow — it spat the hook and vanished.');
        sfx.escape();
      }
      break;
    }
    case 'fight': {
      const wasLeap = state.fight.leapT;
      const result = updateFight(state, dt, state.holding);
      const pos = fightFishPos(state, t);
      if (wasLeap === 0 && state.fight.leapT > 0) {
        splash(pos.x, pos.y + 30, 22, 'rgba(235,248,255,0.95)', 1.3);
        sfx.splash();
      }
      if (state.fight.phase === 'run' && Math.random() < dt * 9) {
        splash(pos.x - 40, pos.y + 16, 3, 'rgba(235,248,255,0.8)', 0.6);
      }
      if (state.holding) {
        state.reelClickT -= dt;
        if (state.reelClickT <= 0) { state.reelClickT = 0.09; sfx.reelClick(); }
      }
      if (result !== 'fighting') endFight(result);
      break;
    }
    default: break;
  }
}

// --- screenshot scenes -----------------------------------------------------
// ?shot=fight|title|cast|log composes a rich, frozen scene instantly so
// screenshots are deterministic and readable at a glance.
function setupShot(kind) {
  state.coins = 1240;
  state.level = 5;
  state.xp = 62;
  state.catches = 17;
  state.totalEarned = 2860;
  state.upgrades = { rod: 2, reel: 2, line: 2, bait: 1 };
  state.collection = {};
  const caughtIds = ['minnow', 'perch', 'roach', 'goby', 'dace', 'catfish', 'trout', 'bass',
    'mackerel', 'koi-common', 'pike', 'salmon', 'angelfish', 'puffer', 'crimson-koi', 'moonfish', 'storm-bass'];
  caughtIds.forEach((id, i) => {
    const sp = fishById(id);
    state.collection[id] = { count: 1 + (i % 4), best: Math.round(sp.min + (sp.max - sp.min) * 0.72) };
  });
  state.today = [
    { id: 'trout', value: 38, size: 44 }, { id: 'bass', value: 41, size: 47 },
    { id: 'koi-common', value: 52, size: 51 }, { id: 'pike', value: 88, size: 82 },
    { id: 'salmon', value: 96, size: 71 }, { id: 'crimson-koi', value: 214, size: 63 },
    { id: 'moonfish', value: 188, size: 52 },
  ];

  if (kind === 'title') {
    state.mode = 'title';
    state.spotIdx = 0;
    state.clock = 6.4;
    state.weather = 'clear';
  } else if (kind === 'cast') {
    state.mode = 'waiting';
    state.spotIdx = 1;
    state.clock = 10.2;
    state.weather = 'rain';
    state.castDist = 0.72;
    state.bobber = { x: 836, y: 538 };
    state.nibble = 0.6;
    const shadowSpecies = ['bass', 'koi-common', 'pike', 'roach'];
    state.shadows = shadowSpecies.map((id, i) => {
      const a = i * 1.65 + 0.5;
      return {
        spIdx: FISH.indexOf(fishById(id)), angle: a,
        radius: 92 + i * 22, speed: 0.3, size: 78 + i * 14,
        alpha: 0.34, ph: i * 1.7,
        x: state.bobber.x + Math.cos(a) * (92 + i * 22),
        y: state.bobber.y + Math.sin(a) * (92 + i * 22) * 0.34,
      };
    });
    state.ripples = [
      { x: 836, y: 543, r: 26, alpha: 0.9 },
      { x: 836, y: 543, r: 52, alpha: 0.55 },
      { x: 640, y: 596, r: 34, alpha: 0.4 },
      { x: 1010, y: 622, r: 42, alpha: 0.35 },
    ];
  } else if (kind === 'log') {
    state.mode = 'log';
    state.spotIdx = 3;
    state.clock = 21.4;
    state.weather = 'clear';
  } else { // fight (the cover)
    state.mode = 'fight';
    state.spotIdx = 3;
    state.clock = 21.4;
    state.weather = 'clear';
    state.castDist = 0.78;
    state.hooked = { sp: fishById('aurora-koi'), size: 82, weight: 6.1, value: 612, xp: 34, isNew: true };
    state.fight = {
      dist: 0.5, tension: 0.68, phase: 'run', phaseT: 1.2,
      strength: 1.4, stamina: 0.55, danger: 0, slack: 0,
      leapT: 0.42, shake: 0.8,
    };
    const pos = fightFishPos(state, 0);
    for (let i = 0; i < 34; i++) {
      const scatter = Math.sin(i * 127.1) * 43758.5453;
      const frac = scatter - Math.floor(scatter);
      const scatter2 = Math.sin(i * 311.7) * 12543.123;
      const frac2 = scatter2 - Math.floor(scatter2);
      state.particles.push({
        x: pos.x - 95 + frac * 190,
        y: pos.y + 78 + frac2 * 62,
        vx: 0, vy: 0, life: 0.9, maxLife: 0.95,
        r: 1.6 + frac2 * 3.2, color: 'rgba(235,248,255,0.92)', grav: 0,
      });
    }
    state.ripples = [
      { x: pos.x, y: pos.y + 132, r: 66, alpha: 0.85 },
      { x: pos.x, y: pos.y + 132, r: 104, alpha: 0.5 },
    ];
    floater('Legendary on the line!', 860, 150, '#ffd166', 30);
  }
}

load();
if (shotMode) setupShot(shotMode);

// --- loop ------------------------------------------------------------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  update(dt, t);
  drawScene(ctx, state, t);
  drawUI(ctx, state, t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
