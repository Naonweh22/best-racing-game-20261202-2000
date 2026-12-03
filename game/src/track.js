// The circuit: a closed Catmull-Rom spline through TRACK_POINTS, sampled into a dense
// polyline. Every query the cars and the renderer need — nearest point, distance along
// the lap, curvature ahead — works off that polyline, so the track is one clear job.

import { TRACK_POINTS, TRACK_SAMPLES } from './config.js';

/** Sample one Catmull-Rom segment between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function createTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const raw = [];
  const per = Math.max(1, Math.floor(TRACK_SAMPLES / n));
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < per; k += 1) raw.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  // Cumulative distance along the loop, and a heading per sample.
  const samples = [];
  let total = 0;
  for (let i = 0; i < raw.length; i += 1) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const seg = Math.hypot(dx, dy);
    samples.push({ x: a[0], y: a[1], dist: total, heading: Math.atan2(dy, dx), seg });
    total += seg;
  }
  const count = samples.length;

  /** Index of the sample nearest (x, y); brute force is cheap at 480 samples. */
  function nearestIndex(x, y) {
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < count; i += 1) {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  /** Distance along the lap of the nearest sample, plus lateral offset and heading. */
  function locate(x, y) {
    const i = nearestIndex(x, y);
    const s = samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const fx = Math.cos(s.heading);
    const fy = Math.sin(s.heading);
    // Lateral offset: positive to the left of travel.
    const lateral = -dx * fy + dy * fx;
    const along = dx * fx + dy * fy;
    return { index: i, dist: s.dist + along, lateral, heading: s.heading, gap: Math.hypot(dx, dy) };
  }

  function pointAt(dist) {
    const d = ((dist % total) + total) % total;
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].dist <= d) lo = mid;
      else hi = mid - 1;
    }
    const s = samples[lo];
    const next = samples[(lo + 1) % count];
    const f = s.seg > 0 ? (d - s.dist) / s.seg : 0;
    return {
      x: s.x + (next.x - s.x) * f,
      y: s.y + (next.y - s.y) * f,
      heading: s.heading,
      index: lo,
      dist: d,
    };
  }

  /** Curvature (1/radius) a little way ahead, for AI braking and corner speed. */
  function curvatureAt(dist, ahead) {
    const a = pointAt(dist + ahead * 0.4);
    const b = pointAt(dist + ahead);
    let dh = b.heading - a.heading;
    while (dh > Math.PI) dh -= 2 * Math.PI;
    while (dh < -Math.PI) dh += 2 * Math.PI;
    return Math.abs(dh) / Math.max(1, ahead * 0.6);
  }

  /** The tightest curvature anywhere in the next `ahead` units: what braking must respect. */
  function maxCurvatureAt(dist, ahead) {
    let max = 0;
    const steps = 6;
    for (let i = 1; i <= steps; i += 1) max = Math.max(max, curvatureAt(dist + (ahead * i) / steps, 120));
    return max;
  }

  return { samples, total, nearestIndex, locate, pointAt, curvatureAt, maxCurvatureAt };
}
