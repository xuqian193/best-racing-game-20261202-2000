// COPPERLINE RIDGE GP — configuration and shared constants.
// A sunset mountain-ridge circuit racer. All values hand-tuned in-session.
export const GAME_TITLE = 'COPPERLINE RIDGE GP';
export const TRACK_NAME = 'Copperline Ridge';
export const TOTAL_LAPS = 3;
export const NUM_RIVALS = 7;
export const NUM_CARS = NUM_RIVALS + 1;

// World / track geometry (world units are pixels at zoom 1).
export const TRACK_HALF_WIDTH = 52; // half width of the asphalt
export const TRACK_RUNOFF = 34; // extra runoff before the wall
export const SAMPLE_STEP = 8; // metres between spline samples

// Car physics (speeds in world units per second).
export const CAR = {
  length: 34,
  width: 18,
  accel: 400,
  brake: 760,
  reverseAccel: 300,
  maxSpeed: 540,
  maxReverse: 170,
  drag: 0.22, // per-second proportional drag
  offTrackDrag: 1.6, // extra drag when on the runoff
  offTrackMax: 210, // speed cap on the runoff
  steerRate: 2.9, // rad/s at full lock, low speed
  grip: 8.5, // how fast lateral slide dies away
  boostAccel: 620,
  boostTime: 0.9,
  boostMax: 700,
};

// Displayed speed: world units/s -> km/h.
export const KMH_PER_UNIT = 0.52;

// Sunset mountain palette.
export const PALETTE = {
  skyTop: '#2b1a4e',
  skyMid: '#7a2d5e',
  skyLow: '#e8633c',
  sun: '#ffd27a',
  grassA: '#4a7a3d',
  grassB: '#3e6b34',
  rock: '#6b5a4e',
  dirt: '#8a6a44',
  asphalt: '#3a3a44',
  asphaltEdge: '#2c2c34',
  kerbRed: '#d8443c',
  kerbWhite: '#f2ead8',
  lineWhite: '#e8e4d8',
  lineYellow: '#f2c14e',
  boostA: '#29d3ff',
  boostB: '#ff9a3c',
  hudBg: 'rgba(12,10,24,0.72)',
  hudText: '#fff6e0',
  hudAccent: '#ffb347',
  standRoof: '#c94f3d',
};

// The eight drivers. Player is index 0 ("YOU" / copper orange).
export const DRIVERS = [
  { name: 'YOU', colour: '#ff7a1a', accent: '#ffd27a', skill: 1.0, aggression: 0.5 },
  { name: 'MARA', colour: '#e8384f', accent: '#ffb3ba', skill: 0.985, aggression: 0.7 },
  { name: 'JUNO', colour: '#2f9e44', accent: '#b8f0c0', skill: 0.975, aggression: 0.55 },
  { name: 'KAI', colour: '#1971c2', accent: '#a5d8ff', skill: 0.965, aggression: 0.8 },
  { name: 'SABLE', colour: '#f08c00', accent: '#ffe8cc', skill: 0.955, aggression: 0.6 },
  { name: 'IVY', colour: '#9c36b5', accent: '#eebefa', skill: 0.945, aggression: 0.45 },
  { name: 'RUE', colour: '#12b886', accent: '#c3fae8', skill: 0.935, aggression: 0.65 },
  { name: 'ASH', colour: '#868e96', accent: '#dee2e6', skill: 0.925, aggression: 0.5 },
];

// Boost pads live at these fractions of lap length (after the hairpin,
// on the back straight, and out of the final corner).
export const BOOST_FRACTIONS = [0.18, 0.52, 0.86];

// Countdown timing (seconds).
export const COUNTDOWN = { light: 0.8, goHold: 0.6 };
