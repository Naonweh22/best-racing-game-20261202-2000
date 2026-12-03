// Every tuning number, colour and car in one place. The world is a fixed 2600x1700
// logical area; the renderer follows the player car, so no rule below depends on the
// screen size. Speeds are in world units per second; one unit reads as half a metre,
// so 480 u/s shows as about 260 km/h.

export const WORLD = { width: 2600, height: 1700 };
export const STEP = 1 / 60;
export const LAPS = 3;

/** Control points of the circuit, in order. Catmull-Rom turns them into a smooth loop. */
export const TRACK_POINTS = [
  [400, 1400],
  [1100, 1450],
  [1800, 1400],
  [2200, 1200],
  [2350, 850],
  [2250, 500],
  [1900, 380],
  [1600, 550],
  [1350, 350],
  [1000, 380],
  [900, 640],
  [660, 380],
  [380, 700],
  [350, 1000],
  [300, 1250],
];
export const TRACK_HALF_WIDTH = 78;
export const TRACK_SAMPLES = 480;

export const CAR = {
  length: 46,
  width: 24,
  engine: 430,
  brake: 760,
  reverseMax: 170,
  topSpeed: 520,
  grip: 9.5,
  driftGrip: 3.2,
  offTrackGrip: 5.0,
  offTrackTopSpeed: 230,
  offTrackEngine: 0.45,
  steerMax: 0.85,
  wheelBase: 80,
};

/** The five cars on the grid. The player is index 0; the rest are AI rivals. */
export const CARS = [
  { name: 'Comet', color: '#e5484d', accent: '#ffd166', number: 7, shape: 'dart', skill: 1.0 },
  { name: 'Vortex', color: '#3e7bfa', accent: '#bfe0ff', number: 12, shape: 'wedge', skill: 0.985 },
  { name: 'Jolt', color: '#f2c94c', accent: '#222222', number: 21, shape: 'hatch', skill: 0.965 },
  { name: 'Ember', color: '#f2801f', accent: '#ffe1b3', number: 33, shape: 'wedge', skill: 0.945 },
  { name: 'Nova', color: '#2fbf9b', accent: '#d8fff2', number: 44, shape: 'dart', skill: 0.925 },
];

export const PALETTE = {
  grass: '#2e6b34',
  grassDark: '#2a6331',
  grassLight: '#317539',
  asphalt: '#3a3f47',
  asphaltEdge: '#e8e8e8',
  kerbRed: '#d9382b',
  kerbWhite: '#f2f2f2',
  dirt: '#8a6b42',
  hudPanel: 'rgba(12, 16, 22, 0.78)',
  hudBorder: 'rgba(255, 255, 255, 0.22)',
  text: '#f4f6f8',
  muted: '#aab4c0',
  gold: '#f2c94c',
  title: '#ffd166',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap and best result are kept between visits (this browser only). */
export const BEST_KEY = 'sunset-gp.best-lap';
export const BEST_RESULT_KEY = 'sunset-gp.best-result';

export const GAME_NAME = 'Sunset Grand Prix';
