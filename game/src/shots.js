// The screenshot scenes behind ?shot=start|corner|drift|finish. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by the same
// autopilot the AI rivals use, so the frame is what a short race really looks like and
// the same seed always gives the same frame.

import { STEP } from './config.js';
import { createDriver, drive } from './ai.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { EVENT_FINISH } from './world.js';

/** Run the race forward for `seconds` with the autopilot driving the player car. */
function simulate(world, seconds) {
  const pilot = createDriver(world.player, world.track, 1.0, 0);
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(drive(pilot, 0, STEP), STEP);
    if (events & EVENT_FINISH) break;
  }
}

/** Get the world into the race phase, past the countdown, ready to simulate. */
function beginRace(world) {
  world.startCountdown();
  world.countdownMs = 0;
  world.step({ throttle: 0, steer: 0 }, STEP);
}

export function stageShot(name, world) {
  world.reset();
  if (name === 'start') {
    // The grid under the lights: two of three reds lit, cars lined up on the straight.
    // Zoomed out so the cover shows the circuit's shape, the cars and the finish line.
    world.startCountdown();
    world.countdownMs = 1350;
    world.zoom = 0.62;
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'corner') {
    beginRace(world);
    simulate(world, 15.5);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'drift') {
    beginRace(world);
    // Into turn 1 at full speed, in clear air: a short burst of full lock and full
    // throttle starts the slide and lays skid marks without running into the wall.
    simulate(world, 5.0);
    for (let i = 0; i < 18; i += 1) world.step({ throttle: 1, steer: 1 }, STEP);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'finish') {
    beginRace(world);
    simulate(world, 300);
    return { screen: world.phase === 'results' ? SCREEN_OVER : SCREEN_PLAY, best: world.player.bestLapMs };
  }
  // Any other name is the title screen over the whole circuit.
  return { screen: SCREEN_TITLE, best: 0 };
}
