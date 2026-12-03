// The race itself: the grid, the countdown, laps with checkpoint validation, positions,
// timers and the results. It owns no drawing and no input — main.js feeds it controls
// and render.js reads its state. A lap only counts when the car has passed all three
// checkpoints since the last start-line crossing, so cutting a corner cannot cheat one.

import { CARS, LAPS, STEP } from './config.js';
import { createTrack } from './track.js';
import { createCar, placeOnGrid, stepCar } from './car.js';
import { createDriver, drive, rubberBandFor } from './ai.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_RESULTS = 'results';

const COUNTDOWN_MS = 3000;
const CHECKPOINTS = [0.25, 0.5, 0.75];

export function createWorld(random) {
  const track = createTrack();
  const cars = CARS.map((def, i) => createCar(def, i));
  const drivers = cars.slice(1).map((car, i) => createDriver(car, track, CARS[i + 1].skill, [-24, 18, -8, 26][i]));

  const world = {
    track,
    cars,
    drivers,
    player: cars[0],
    random,
    phase: PHASE_TITLE,
    countdownMs: COUNTDOWN_MS,
    raceMs: 0,
    lapStartMs: 0,
    bestLapMs: 0,
    results: null,
    skids: [],
    particles: [],
    message: '',
    messageMs: 0,
  };

  function reset() {
    world.phase = PHASE_TITLE;
    world.countdownMs = COUNTDOWN_MS;
    world.raceMs = 0;
    world.lapStartMs = 0;
    world.bestLapMs = 0;
    world.results = null;
    world.skids = [];
    world.particles = [];
    world.message = '';
    world.messageMs = 0;
    world.zoom = 1;
    cars.forEach((car, i) => {
      placeOnGrid(car, track, i);
      car.lapStart = 0;
      car.lastLapMs = 0;
      car.bestLapMs = 0;
    });
  }

  function startCountdown() {
    reset();
    world.phase = PHASE_COUNTDOWN;
  }

  /** Progress used for positions: laps completed plus distance along the current lap. */
  function raceProgress(car) {
    return (car.lap - 1) * track.total + ((car.distance % track.total) + track.total) % track.total;
  }

  function positions() {
    return [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishMs - b.finishMs;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return raceProgress(b) - raceProgress(a);
    });
  }

  function noteCheckpoint(car) {
    const frac = (((car.distance % track.total) + track.total) % track.total) / track.total;
    const next = CHECKPOINTS[car.checkpoints];
    if (next !== undefined && frac >= next - 0.02 && frac < next + 0.2) {
      car.checkpoints += 1;
      return true;
    }
    return false;
  }

  function crossStartLine(car, before, after) {
    // The start line is at distance 0 / track.total; a lap counts when the car wraps
    // past it having passed every checkpoint since the last crossing.
    if (before < track.total && after >= track.total) {
      if (car.checkpoints >= CHECKPOINTS.length) {
        const lapMs = world.raceMs - car.lapStart;
        car.lastLapMs = lapMs;
        if (!car.bestLapMs || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
        car.lap += 1;
        car.lapStart = world.raceMs;
        car.checkpoints = 0;
        car.distance -= track.total;
        return true;
      }
      car.checkpoints = 0;
      car.distance -= track.total;
    }
    return false;
  }

  function finishRace() {
    const order = positions();
    const results = order.map((car, i) => {
      let timeMs = car.finishMs;
      if (!car.finished) {
        // Still out on track: estimate from the distance left at current pace.
        const left = (LAPS - car.lap + 1) * track.total - (((car.distance % track.total) + track.total) % track.total);
        const pace = Math.max(120, car.speed || 300);
        timeMs = world.raceMs + (left / pace) * 1000;
      }
      return { position: i + 1, name: car.def.name, color: car.def.color, number: car.def.number, timeMs, bestLapMs: car.bestLapMs, finished: car.finished };
    });
    world.results = results;
    world.phase = PHASE_RESULTS;
    return results;
  }

  function addSkids(car) {
    const rearX = car.x - Math.cos(car.heading) * 16;
    const rearY = car.y - Math.sin(car.heading) * 16;
    const px = -Math.sin(car.heading);
    const py = Math.cos(car.heading);
    world.skids.push({ x1: rearX + px * 9, y1: rearY + py * 9, x2: rearX + px * 9 - car.vx * 0.03, y2: rearY + py * 9 - car.vy * 0.03, life: 1 });
    world.skids.push({ x1: rearX - px * 9, y1: rearY - py * 9, x2: rearX - px * 9 - car.vx * 0.03, y2: rearY - py * 9 - car.vy * 0.03, life: 1 });
    if (world.skids.length > 420) world.skids.splice(0, world.skids.length - 420);
  }

  function addParticles(car, kind) {
    for (let i = 0; i < (kind === 'spark' ? 3 : 2); i += 1) {
      world.particles.push({
        x: car.x + (random() - 0.5) * 30,
        y: car.y + (random() - 0.5) * 30,
        vx: (random() - 0.5) * 220 - car.vx * 0.2,
        vy: (random() - 0.5) * 220 - car.vy * 0.2,
        life: 0.5 + random() * 0.4,
        max: 0.9,
        kind,
      });
    }
    if (world.particles.length > 240) world.particles.splice(0, world.particles.length - 240);
  }

  /**
   * One fixed step. `control` is the player's { throttle, steer }; during the countdown
   * and on the title screen the cars hold still. Returns an event bitmask.
   */
  function step(control, dt) {
    if (world.phase === PHASE_COUNTDOWN) {
      world.countdownMs -= dt * 1000;
      if (world.countdownMs <= 0) {
        world.phase = PHASE_RACE;
        world.raceMs = 0;
        cars.forEach((car) => { car.lapStart = 0; });
      }
      return 0;
    }
    if (world.phase !== PHASE_RACE) return 0;
    world.raceMs += dt * 1000;
    let events = 0;
    cars.forEach((car, i) => {
      const before = car.distance;
      if (i === 0) stepCar(car, control, track, dt);
      else {
        const driver = drivers[i - 1];
        stepCar(car, drive(driver, rubberBandFor(car, world.player, track), dt), track, dt);
      }
      noteCheckpoint(car);
      if (crossStartLine(car, before, car.distance)) {
        if (i === 0) {
          events |= 1; // player completed a lap
          if (car.lastLapMs && (!world.bestLapMs || car.lastLapMs < world.bestLapMs)) world.bestLapMs = car.lastLapMs;
          world.message = car.lap > LAPS ? 'FINISH!' : `LAP ${car.lap} / ${LAPS}`;
          world.messageMs = 1600;
        }
        if (car.lap > LAPS && !car.finished) {
          car.finished = true;
          car.finishMs = world.raceMs;
          if (i === 0) events |= 2; // player finished the race
        }
      }
      if (car.drift) addSkids(car);
      if (car.scrape) addParticles(car, 'spark');
      else if (car.offTrack && car.speed > 120) addParticles(car, 'dust');
    });
    // Cars are solid: push overlapping cars apart and scrub a little speed off both.
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 48;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          a.vx *= 0.985;
          a.vy *= 0.985;
          b.vx *= 0.985;
          b.vy *= 0.985;
        }
      }
    }
    if (world.messageMs > 0) world.messageMs -= dt * 1000;
    world.skids.forEach((s) => { s.life -= dt * 0.45; });
    world.skids = world.skids.filter((s) => s.life > 0);
    world.particles.forEach((p) => {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    });
    world.particles = world.particles.filter((p) => p.life > 0);
    if (world.player.finished) finishRace();
    return events;
  }

  reset();
  world.reset = reset;
  world.startCountdown = startCountdown;
  world.step = step;
  world.positions = positions;
  world.raceProgress = raceProgress;
  world.finishRace = finishRace;
  return world;
}

export const EVENT_LAP = 1;
export const EVENT_FINISH = 2;
export { STEP };
