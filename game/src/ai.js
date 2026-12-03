// The autopilot: every AI rival and the screenshot scenes' driver use it. It looks
// ahead along the racing line, steers at a point a little way in front of the car, and
// brakes early when the corner ahead is tighter than the car's speed allows — so the
// corners reward the same early braking a player learns. Skill scales top speed and
// how late the braking starts; rubber-banding keeps the field close.

import { CAR } from './config.js';

/** Speed the car can carry through a corner of this curvature (v² · curvature = lateral grip). */
function cornerSpeed(curvature) {
  if (curvature < 0.0004) return CAR.topSpeed;
  return Math.min(CAR.topSpeed, Math.sqrt(800 / Math.max(curvature, 0.0004)));
}

export function createDriver(car, track, skill, laneOffset) {
  return { car, track, skill, laneOffset, targetSpeed: CAR.topSpeed };
}

export function drive(driver, rubberBand, dt) {
  const { car, track } = driver;
  const aheadCurv = track.curvatureAt(car.distance, 260);
  // Look far ahead on straights for stability, close in on tight corners so the car
  // follows the asphalt instead of cutting the chord across the infield.
  let lookAhead = 70 + car.speed * 0.3;
  if (aheadCurv > 0.002) lookAhead = Math.min(lookAhead, 95);
  else if (aheadCurv > 0.001) lookAhead = Math.min(lookAhead, 150);
  const target = track.pointAt(car.distance + lookAhead);
  // The racing line: hug the inside of the corner ahead, drift wide on the exit.
  const inside = aheadCurv > 0.0012 ? -1 : 1;
  let line = driver.laneOffset + inside * Math.min(18, aheadCurv * 6000);
  if (Math.abs(car.lateral) > 48) line = driver.laneOffset * 0.3;
  const nx = Math.cos(target.heading + Math.PI / 2);
  const ny = Math.sin(target.heading + Math.PI / 2);
  const tx = target.x + nx * line;
  const ty = target.y + ny * line;
  const dx = tx - car.x;
  const dy = ty - car.y;
  let want = Math.atan2(dy, dx) - car.heading;
  while (want > Math.PI) want -= 2 * Math.PI;
  while (want < -Math.PI) want += 2 * Math.PI;
  const rawSteer = Math.max(-1, Math.min(1, want * 2.0));
  // Smooth the wheel: a jumpy wheel weaves across the track.
  driver.steer = driver.steer === undefined ? rawSteer : driver.steer + Math.max(-0.12, Math.min(0.12, rawSteer - driver.steer));
  const steer = driver.steer;

  // Brake for the corner ahead: the tighter it is, the earlier and harder. The speed
  // respects the tightest bend in the next 320 units, not just the bend right ahead,
  // so the car is already slow when a hairpin arrives instead of arriving too fast.
  const brakeCurv = track.maxCurvatureAt(car.distance, 320);
  let targetSpeed = cornerSpeed(brakeCurv) * driver.skill;
  if (rubberBand > 0) targetSpeed *= 1 + rubberBand;
  else if (rubberBand < 0) targetSpeed *= 1 + rubberBand;
  driver.targetSpeed = targetSpeed;
  const speed = Math.hypot(car.vx, car.vy);
  let throttle = 1;
  if (speed > targetSpeed) throttle = speed > targetSpeed + 100 ? -1 : speed > targetSpeed + 40 ? -0.9 : 0;
  if (Math.abs(want) > 0.9 && speed > 140) throttle = -0.7;
  // Stuck against a wall or spun around: back out with opposite lock to unwind.
  if (speed < 40 && Math.abs(want) > 1.0) return { throttle: -1, steer: -Math.sign(want) * 0.6 };
  return { throttle, steer };
}

/** Rubber-band factor for an AI car relative to the player's progress. */
export function rubberBandFor(car, player, track) {
  const gap = player.distance - car.distance;
  if (gap > 700) return 0.09;
  if (gap < -1100) return -0.07;
  return 0;
}
