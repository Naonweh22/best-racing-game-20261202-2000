// One car's physics: an arcade bicycle model with a velocity vector, so a car can
// slide sideways while its nose points elsewhere — that slide is the drift. Grip pulls
// the velocity back toward the heading; off the asphalt the grip, the engine and the
// top speed all drop. Pure numbers in, pure numbers out: no DOM here, so a headless
// Node run can drive a whole lap through this module.

import { CAR, TRACK_HALF_WIDTH } from './config.js';

export function createCar(def, index) {
  return {
    def,
    index,
    x: 0,
    y: 0,
    heading: 0,
    vx: 0,
    vy: 0,
    steer: 0,
    speed: 0,
    drift: false,
    offTrack: false,
    scrape: false,
    distance: 0,
    lateral: 0,
    lap: 1,
    checkpoints: 0,
    lapStart: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    finished: false,
    finishMs: 0,
    skids: [],
  };
}

/** Place a car on the grid, staggered behind the start line. */
export function placeOnGrid(car, track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -1 : 1;
  const p = track.pointAt(track.total - 26 - row * 62);
  const nx = Math.cos(p.heading + Math.PI / 2);
  const ny = Math.sin(p.heading + Math.PI / 2);
  car.x = p.x + nx * side * 38;
  car.y = p.y + ny * side * 38;
  car.heading = p.heading;
  car.vx = 0;
  car.vy = 0;
  car.steer = 0;
  car.speed = 0;
  car.distance = p.dist;
  car.lateral = side * 38;
  car.lap = 1;
  car.checkpoints = 0;
  car.finished = false;
  car.finishMs = 0;
  car.skids = [];
}

/**
 * Advance one car one fixed step. `control` is { throttle: -1..1, steer: -1..1 }.
 * Returns flags: drift, offTrack and scrape are set on the car for the renderer.
 */
export function stepCar(car, control, track, dt) {
  const loc = track.locate(car.x, car.y);
  const half = TRACK_HALF_WIDTH;
  const offTrack = Math.abs(loc.lateral) > half - 14;
  const beyondEdge = Math.abs(loc.lateral) > half + 6;
  car.offTrack = offTrack;

  const fx = Math.cos(car.heading);
  const fy = Math.sin(car.heading);
  const rx = -fy;
  const ry = fx;
  let forward = car.vx * fx + car.vy * fy;
  let lateralV = car.vx * rx + car.vy * ry;

  const speedFactor = Math.max(0, 1 - Math.abs(forward) / (CAR.topSpeed * 1.15));
  const engine = offTrack ? CAR.engine * CAR.offTrackEngine : CAR.engine;
  if (control.throttle > 0) forward += engine * control.throttle * speedFactor * dt;
  else if (control.throttle < 0) {
    if (forward > 12) forward += CAR.brake * control.throttle * dt;
    else forward += engine * 0.55 * control.throttle * dt;
  }
  if (forward < -CAR.reverseMax) forward = -CAR.reverseMax;
  if (offTrack && forward > CAR.offTrackTopSpeed) forward -= 260 * dt;
  if (forward > CAR.topSpeed) forward -= 180 * dt;

  // Steering bites less as speed rises; drifting scrubs speed.
  const steerTarget = control.steer * CAR.steerMax * (1 - Math.min(0.45, Math.abs(forward) / CAR.topSpeed * 0.45));
  car.steer += (steerTarget - car.steer) * Math.min(1, 10 * dt);
  const wantDrift = Math.abs(car.steer) > 0.34 && Math.abs(forward) > 250;
  car.drift = wantDrift;
  if (wantDrift) forward -= 55 * dt;
  car.heading += (forward / CAR.wheelBase) * Math.tan(car.steer) * dt * (forward >= 0 ? 1 : -1);

  // Drag and rolling resistance, heavier off the asphalt.
  forward -= forward * (offTrack ? 0.55 : 0.22) * dt;
  if (Math.abs(control.throttle) < 0.05 && Math.abs(forward) < 8) forward = 0;

  // Grip: the velocity vector is pulled toward the heading. Drifting and dirt loosen it.
  const grip = car.drift ? CAR.driftGrip : offTrack ? CAR.offTrackGrip : CAR.grip;
  lateralV -= lateralV * Math.min(1, grip * dt);

  const nfx = Math.cos(car.heading);
  const nfy = Math.sin(car.heading);
  const nrx = -nfy;
  const nry = nfx;
  car.vx = nfx * forward + nrx * lateralV;
  car.vy = nfy * forward + nry * lateralV;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);

  // The track edge is a soft wall: scrape along it, lose speed, throw sparks.
  car.scrape = false;
  const loc2 = track.locate(car.x, car.y);
  if (Math.abs(loc2.lateral) > half + 4) {
    const push = Math.abs(loc2.lateral) - (half + 4);
    const s = loc2.lateral > 0 ? -1 : 1;
    const p = track.pointAt(loc2.dist);
    const nx = Math.cos(p.heading + Math.PI / 2) * s;
    const ny = Math.sin(p.heading + Math.PI / 2) * s;
    car.x += nx * push;
    car.y += ny * push;
    const vn = car.vx * nx + car.vy * ny;
    if (vn < 0) {
      car.vx -= nx * vn * 1.4;
      car.vy -= ny * vn * 1.4;
    }
    car.speed = Math.hypot(car.vx, car.vy);
    car.scrape = car.speed > 60;
  }

  // Progress along the lap, unwrapped across the start line.
  const now = track.locate(car.x, car.y);
  let delta = now.dist - car.distance;
  if (delta > track.total / 2) delta -= track.total;
  if (delta < -track.total / 2) delta += track.total;
  car.distance += delta;
  car.lateral = now.lateral;
  return car;
}
