// Fishing spots, times of day and weather. Each spot repaints the scenery
// (render-scene.js reads `scenery`) and changes which species bite; each time
// of day carries a full sky/water palette; weather tints the scene and
// multiplies bite speed and rare-fish odds in fishing.js.

export const SPOTS = [
  {
    name: 'Dawn Pier', scenery: 'pier', unlockLevel: 1,
    blurb: 'Weathered planks, gulls, and perch in the shallows.',
    hill: '#5a7a8c', hillFar: '#8aa8b8', accent: '#e8b34b',
  },
  {
    name: 'Reed Marsh', scenery: 'marsh', unlockLevel: 2,
    blurb: 'Tall reeds and still channels. Pike country.',
    hill: '#4a7050', hillFar: '#7ba383', accent: '#7fd08a',
  },
  {
    name: 'Rocky Cove', scenery: 'cove', unlockLevel: 3,
    blurb: 'Cold clear water between dark rocks. Strong fish.',
    hill: '#4a5568', hillFar: '#74839a', accent: '#5db9e8',
  },
  {
    name: 'Moonlit Deep', scenery: 'deep', unlockLevel: 5,
    blurb: 'A cliff ledge over black water. Things glow below.',
    hill: '#2c3350', hillFar: '#4a5480', accent: '#c792ea',
  },
];

// clock is a 24h float in game state; these bands map it to a palette.
export const TIMES = {
  dawn: {
    label: 'Dawn', icon: '◐',
    skyTop: '#3a4a7a', skyMid: '#c96f7a', skyLow: '#ffb37a',
    waterTop: '#7a6a8c', waterDeep: '#2e3a5c', sun: '#ffd9a0', sunY: 0.78, stars: 0.25,
    light: 'rgba(255,180,120,0.10)',
  },
  day: {
    label: 'Day', icon: '☀',
    skyTop: '#3d8fd1', skyMid: '#7cc3e8', skyLow: '#d8f0f7',
    waterTop: '#3f9db8', waterDeep: '#1d5f7a', sun: '#fff3b0', sunY: 0.22, stars: 0,
    light: 'rgba(255,255,230,0.05)',
  },
  dusk: {
    label: 'Dusk', icon: '◑',
    skyTop: '#2e2a5c', skyMid: '#9c4a6e', skyLow: '#ff9a5c',
    waterTop: '#5c4a72', waterDeep: '#232044', sun: '#ffbe78', sunY: 0.82, stars: 0.45,
    light: 'rgba(255,140,90,0.10)',
  },
  night: {
    label: 'Night', icon: '☾',
    skyTop: '#0b1026', skyMid: '#1c2547', skyLow: '#33406e',
    waterTop: '#1d2c4e', waterDeep: '#0a1226', sun: '#f4f1de', sunY: 0.3, stars: 1,
    light: 'rgba(120,150,255,0.07)',
  },
};

export function timeOfDay(clock) {
  if (clock >= 5 && clock < 8) return 'dawn';
  if (clock >= 8 && clock < 17) return 'day';
  if (clock >= 17 && clock < 20) return 'dusk';
  return 'night';
}

export const WEATHERS = {
  clear: { label: 'Clear', icon: '☀', biteSpeed: 1.0, rareBoost: 1.0 },
  rain: { label: 'Rain', icon: '☂', biteSpeed: 1.35, rareBoost: 1.25 },
  fog: { label: 'Fog', icon: '≋', biteSpeed: 0.9, rareBoost: 1.6 },
  wind: { label: 'Wind', icon: '≫', biteSpeed: 1.15, rareBoost: 1.15 },
};

export const WEATHER_KEYS = Object.keys(WEATHERS);
