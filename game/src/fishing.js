// The mechanics: which fish bites, how big it is, and the fight.
// Cast distance, spot, time of day, weather and bait all feed the bite
// table; the fight is a tension tug-of-war against a fish that alternates
// between running (dangerous to reel) and resting (safe to reel).

import { FISH, RARITIES } from './fish-data.js';
import { WEATHERS, timeOfDay } from './spots.js';

// Upgrade tracks sold in the shop. Effects are read live by the mechanics.
export const UPGRADES = {
  rod: {
    name: 'Rod', icon: '🎣', max: 4,
    levels: ['Bamboo Rod', 'Fibreglass Rod', 'Carbon Rod', 'Tournament Rod', 'Aurora Rod'],
    prices: [60, 160, 380, 800],
    blurb: 'Wider sweet spot, longer casts.',
  },
  reel: {
    name: 'Reel', icon: '◎', max: 4,
    levels: ['Rusty Reel', 'Smooth Reel', 'Ball-Bearing Reel', 'Dragmaster', 'Whisper Reel'],
    prices: [50, 140, 330, 700],
    blurb: 'Reels fish in faster.',
  },
  line: {
    name: 'Line', icon: '∿', max: 4,
    levels: ['Cotton Line', 'Nylon Line', 'Braided Line', 'Titanium Line', 'Starlight Line'],
    prices: [45, 120, 300, 650],
    blurb: 'Tolerates more tension before snapping.',
  },
  bait: {
    name: 'Bait', icon: '✦', max: 4,
    levels: ['Plain Worm', 'Sweet Corn', 'Glow Grub', 'Royal Lure', 'Moonlight Bait'],
    prices: [40, 110, 280, 600],
    blurb: 'Faster bites, rarer fish.',
  },
};

// Sweet-spot band on the power meter, widened by the rod.
export function sweetSpot(rodLevel) {
  const half = 0.09 + rodLevel * 0.022;
  return { lo: 0.72 - half, hi: 0.72 + half };
}

// Where a cast lands: x across the water, y down the perspective plane.
export function castTarget(power, rodLevel) {
  const reach = 0.82 + rodLevel * 0.045;
  const d = Math.min(1, power * reach);
  return { x: 460 + d * 690, y: 636 - d * 150, dist: d };
}

// Weighted species pick. Far casts (deep water) and good bait/weather lift
// the rare end of the table; spot/time/weather preferences gate species.
export function pickFish(state, rand = Math.random) {
  const tod = timeOfDay(state.clock);
  const weather = WEATHERS[state.weather];
  const bait = state.upgrades.bait;
  const deep = state.castDist; // 0 near shore .. 1 far out

  const pool = [];
  for (const sp of FISH) {
    if (!sp.spots.includes(state.spotIdx)) continue;
    let w = RARITIES[sp.rarity].weight;
    if (sp.times.includes(tod)) w *= 2.6; else w *= 0.3;
    if (sp.weather.includes(state.weather)) w *= 1.9; else w *= 0.7;
    if (sp.rarity >= 2) w *= Math.pow(weather.rareBoost, sp.rarity - 1);
    if (sp.rarity >= 2) w *= 1 + bait * 0.22 * (sp.rarity - 1);
    // Big, rare fish live far out; minnows hug the shore.
    w *= sp.rarity === 0 ? 1.25 - deep * 0.75 : 0.45 + deep * (0.35 + sp.rarity * 0.3);
    pool.push([sp, Math.max(0.001, w)]);
  }
  let total = 0;
  for (const [, w] of pool) total += w;
  let roll = rand() * total;
  for (const [sp, w] of pool) {
    roll -= w;
    if (roll <= 0) return makeCatch(sp, rand);
  }
  return makeCatch(pool[0][0], rand);
}

// One individual fish: size rolls toward the middle of its range, weight
// follows length cubed, value scales with how big this one is.
export function makeCatch(sp, rand = Math.random) {
  const t = (rand() + rand() + rand()) / 3;
  const size = Math.round((sp.min + (sp.max - sp.min) * t) * 10) / 10;
  const weight = Math.round(Math.pow(size / 10, 3) * 0.011 * 100) / 100; // kg
  const sizeFactor = 0.6 + 1.1 * ((size - sp.min) / Math.max(1, sp.max - sp.min));
  const value = Math.max(1, Math.round(sp.value * sizeFactor));
  const xp = 4 + sp.rarity * 6 + Math.round(size / 12);
  return { sp, size, weight, value, xp, isNew: false };
}

// Seconds until the next bite: bait and weather speed it up.
export function biteDelay(state, rand = Math.random) {
  const weather = WEATHERS[state.weather];
  const base = 2.6 + rand() * 3.4;
  return base / (weather.biteSpeed * (1 + state.upgrades.bait * 0.16));
}

// A hooked fish fights in phases. Bigger/rarer fish run longer and pull
// harder; stamina drains while it runs and while you gain line on it.
export function startFight(catchInfo, castDist) {
  const strength = 0.55 + catchInfo.sp.rarity * 0.22 + catchInfo.size / 220;
  return {
    dist: 0.35 + castDist * 0.6, // 1 = far out, 0 = at the dock
    tension: 0.32,
    phase: 'rest',
    phaseT: 0.9,
    strength,
    stamina: 1,
    danger: 0, // time spent in the red zone
    slack: 0, // time spent too slack while it runs
    leapT: 0,
    shake: 0,
  };
}

// Advance the fight one tick. holding = player is reeling.
// Returns 'fighting' | 'caught' | 'snapped' | 'slipped'.
export function updateFight(state, dt, holding) {
  const f = state.fight;
  const line = state.upgrades.line;
  const reel = state.upgrades.reel;
  const tensionCap = 0.86 + line * 0.035; // red zone starts here
  const tired = 1 - f.stamina * 0.55; // a tired fish pulls less

  f.phaseT -= dt;
  if (f.phaseT <= 0) {
    if (f.phase === 'rest') {
      f.phase = 'run';
      f.phaseT = (1.1 + Math.random() * 1.3) * (0.6 + f.stamina * 0.7);
      f.leapT = Math.random() < 0.55 ? 0.001 : 0; // often leaps as it runs
    } else {
      f.phase = 'rest';
      f.phaseT = 1.2 + Math.random() * 1.4;
    }
  }
  if (f.leapT > 0) f.leapT += dt;

  const running = f.phase === 'run';
  if (running) f.stamina = Math.max(0, f.stamina - dt * 0.055);

  // Tension: reeling and a running fish both load the line. Letting go
  // always bleeds tension off (a fresh legendary barely holds it level);
  // reeling into a run loads it fast.
  let dTension = -0.55; // natural decay
  if (holding) dTension += 0.75;
  if (running) dTension += 0.38 * f.strength * tired;
  f.tension = clamp(f.tension + dTension * dt, 0, 1.15);
  f.shake = running ? Math.min(1, f.shake + dt * 5) : Math.max(0, f.shake - dt * 3);

  // Distance: reeling gains line (faster with a better reel, slower when
  // the fish runs); a running fish takes line back if you don't hold.
  let dDist = 0;
  if (holding) dDist -= (0.14 + reel * 0.025) * (running ? 0.35 : 1);
  if (running && !holding) dDist += 0.034 * f.strength * tired;
  if (running && holding) f.stamina = Math.max(0, f.stamina - dt * 0.03);
  f.dist = clamp(f.dist + dDist * dt, 0, 1);

  // Failure modes need sustained abuse, not one bad frame.
  if (f.tension > tensionCap) f.danger += dt; else f.danger = Math.max(0, f.danger - dt * 1.6);
  if (running && f.tension < 0.04) f.slack += dt; else f.slack = Math.max(0, f.slack - dt * 1.6);

  if (f.danger > 0.85 - line * 0.06) return 'snapped';
  if (f.slack > 2.0) return 'slipped';
  if (f.dist <= 0.02) return 'caught';
  return 'fighting';
}

export function tensionCapFor(lineLevel) {
  return 0.86 + lineLevel * 0.035;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
