// The marble walk traced on the aerial. A shared cross-section at each bend keeps the
// tread, the handrail and the walking surface joined even on the sharp lower turn.
import { PRAYER_WALK } from './aerial.js';

export const STAIR_HALF_WIDTH = 1.42;
const levels = [1.96, 4.65, 6.85, 8.56, 9.56, 12.5, 16.4, 19.9, 22.85, 23.85];
export const FLIGHTS = [];
let length = 0;
for (let i = 1; i < PRAYER_WALK.length; i++) {
  const [x, z] = PRAYER_WALK[i - 1],
    [endX, endZ] = PRAYER_WALK[i];
  const dx = endX - x,
    dz = endZ - z,
    run = Math.hypot(dx, dz);
  const landing = i === 4 ? 1.15 : 0.66;
  const count = Math.ceil(Math.max((levels[i] - levels[i - 1]) / 0.175, (run - 2 * landing) / 0.85));
  FLIGHTS.push({
    x,
    z,
    dx,
    dz,
    run,
    start: length,
    nx: -dz / run,
    nz: dx / run,
    landing,
    count,
    tread: (run - 2 * landing) / count,
    rise: (levels[i] - levels[i - 1]) / count,
    base: levels[i - 1],
    green: i === 3,
  });
  length += run;
}
export const PRAYER_LENGTH = length;
const corners = PRAYER_WALK.map((_, i) => {
  const a = FLIGHTS[Math.max(0, i - 1)],
    b = FLIGHTS[Math.min(i, FLIGHTS.length - 1)];
  const d = 1 + a.nx * b.nx + a.nz * b.nz;
  return [(a.nx + b.nx) / d, (a.nz + b.nz) / d];
});
for (const [i, f] of FLIGHTS.entries()) {
  const tangent = (n) => (n[0] * f.dx + n[1] * f.dz) / f.run;
  f.skewStart = tangent(corners[i]);
  f.skewEnd = tangent(corners[i + 1]);
}
export function stairFrame(s, offset = 0) {
  const i = FLIGHTS.findIndex((f) => s <= f.start + f.run);
  const k = i < 0 ? FLIGHTS.length - 1 : i,
    f = FLIGHTS[k];
  const t = Math.max(0, Math.min(1, (s - f.start) / f.run));
  const nx = corners[k][0] * (1 - t) + corners[k + 1][0] * t,
    nz = corners[k][1] * (1 - t) + corners[k + 1][1] * t;
  return { x: f.x + t * f.dx + offset * nx, z: f.z + t * f.dz + offset * nz, yaw: Math.atan2(f.dx, f.dz) };
}
export function stepHeight(f, along) {
  const index = Math.min(f.count, Math.max(0, Math.floor((along - f.landing) / f.tread) + 1));
  return f.base + index * f.rise;
}
const xs = PRAYER_WALK.map((p) => p[0]),
  zs = PRAYER_WALK.map((p) => p[1]);
const bounds = { x0: Math.min(...xs) - 24, x1: Math.max(...xs) + 24, z0: Math.min(...zs) - 24, z1: Math.max(...zs) + 24 };
// Fast rejection also keeps distant terrain and forest generation independent of the walk.
export function nearStair(x, z) {
  if (x < bounds.x0 || x > bounds.x1 || z < bounds.z0 || z > bounds.z1) return null;
  let best = null,
    squared = Infinity;
  for (const flight of FLIGHTS) {
    const a = x - flight.x,
      b = z - flight.z;
    const parallel = (a * flight.dx + b * flight.dz) / flight.run;
    const across = a * flight.nx + b * flight.nz;
    // Each miter has a component along the flight. Undo that shear for points
    // inside the ribbon so feet on the outer corner land on the rendered tread.
    if (Math.abs(across) <= STAIR_HALF_WIDTH + 0.55) {
      const along = (parallel - across * flight.skewStart) / (1 + (across * (flight.skewEnd - flight.skewStart)) / flight.run);
      if (along >= 0 && along <= flight.run) return { flight, run: along, s: flight.start + along, distance: Math.abs(across) };
    }
    const run = Math.min(flight.run, Math.max(0, parallel));
    const ox = a - (flight.dx * run) / flight.run,
      oz = b - (flight.dz * run) / flight.run;
    const ds = ox * ox + oz * oz;
    if (ds < squared) {
      squared = ds;
      best = { flight, run, s: flight.start + run, distance: Math.sqrt(ds) };
    }
  }
  return best;
}
