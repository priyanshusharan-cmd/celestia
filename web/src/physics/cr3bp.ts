/**
 * Circular restricted three-body problem for the Earth and Moon, in the frame
 * that turns with them. Lengths are in Earth-Moon distances, time inside the
 * integrator is in radians of the Moon's orbit, and everything handed back to
 * the rest of the app is in days.
 *
 * This is a port of physics.py and rebound_sim.py that is fast enough to rerun
 * while someone is dragging. test/cr3bp.test.ts checks it against REBOUND.
 */

export const MU = 0.0123 / 1.0123;
export const KM = 384400;
export const MONTH_DAYS = 27.3217;
export const DAYS_PER_UNIT = MONTH_DAYS / (2 * Math.PI);
export const OMEGA = 1 / DAYS_PER_UNIT;
export const MS = (KM * 1000) / (DAYS_PER_UNIT * 86400);
export const EARTH_RADIUS = 6371 / KM;
export const MOON_RADIUS = 1737 / KM;
export const EARTH_X = -MU;
export const MOON_X = 1 - MU;

export type State = [number, number, number, number, number, number];
export type PointName = 'L1' | 'L2' | 'L3' | 'L4' | 'L5';
export type Outcome = 'orbiting' | 'earth' | 'moon' | 'escaped';

export interface Run {
  /** Sample times in days. */
  t: Float64Array;
  /** x, y, z for every sample. */
  xyz: Float64Array;
  outcome: Outcome;
  endDay: number;
}

/** Twice the effective potential: the Jacobi constant of a probe at rest. */
export function field(x: number, y: number): number {
  const r1 = Math.hypot(x + MU, y);
  const r2 = Math.hypot(x - 1 + MU, y);
  return 2 * ((1 - MU) / r1 + MU / r2) + x * x + y * y;
}

export function jacobi(s: State): number {
  const [x, y, z, vx, vy, vz] = s;
  const r1 = Math.hypot(x + MU, y, z);
  const r2 = Math.hypot(x - 1 + MU, y, z);
  return 2 * ((1 - MU) / r1 + MU / r2) + x * x + y * y - (vx * vx + vy * vy + vz * vz);
}

function collinear(lo: number, hi: number): number {
  const slope = (x: number) =>
    x -
    ((1 - MU) * (x + MU)) / Math.abs(x + MU) ** 3 -
    (MU * (x - 1 + MU)) / Math.abs(x - 1 + MU) ** 3;
  const rising = slope(hi) > 0;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (slope(mid) > 0 === rising) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

export const POINTS: Record<PointName, [number, number]> = {
  L1: [collinear(-MU + 1e-3, 1 - MU - 1e-3), 0],
  L2: [collinear(1 - MU + 1e-3, 2), 0],
  L3: [collinear(-2, -MU - 1e-3), 0],
  L4: [0.5 - MU, Math.sqrt(3) / 2],
  L5: [0.5 - MU, -Math.sqrt(3) / 2],
};

function derivative(s: Float64Array, out: Float64Array): void {
  const x = s[0], y = s[1], z = s[2], vx = s[3], vy = s[4];
  const dx1 = x + MU, dx2 = x - 1 + MU;
  const q = y * y + z * z;
  const r1 = dx1 * dx1 + q, r2 = dx2 * dx2 + q;
  const a = (1 - MU) / (r1 * Math.sqrt(r1));
  const b = MU / (r2 * Math.sqrt(r2));
  out[0] = vx;
  out[1] = vy;
  out[2] = s[5];
  out[3] = 2 * vy + x - a * dx1 - b * dx2;
  out[4] = -2 * vx + y - (a + b) * y;
  out[5] = -(a + b) * z;
}

// Dormand-Prince 5(4) with its fourth-order dense output.
const A = [
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const E = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];
const D = [
  -12715105075 / 11282082432, 0, 87487479700 / 32700410799, -10690763975 / 1880347072,
  701980252875 / 199316789632, -1453857185 / 822651844, 69997945 / 29380423,
];

const ESCAPE = 3;

function outcomeAt(s: Float64Array): Outcome {
  if (Math.hypot(s[0] + MU, s[1], s[2]) < EARTH_RADIUS) return 'earth';
  if (Math.hypot(s[0] - 1 + MU, s[1], s[2]) < MOON_RADIUS) return 'moon';
  if (Math.hypot(s[0], s[1]) > ESCAPE) return 'escaped';
  return 'orbiting';
}

/** Fly a probe for `days`, sampled evenly. Stops early on impact or escape. */
export function fly(start: State, days: number, samples = 3000, tolerance = 1e-11): Run {
  const end = days / DAYS_PER_UNIT;
  const every = end / (samples - 1);
  const t = new Float64Array(samples);
  const xyz = new Float64Array(samples * 3);
  const s = Float64Array.from(start);
  const k = Array.from({ length: 7 }, () => new Float64Array(6));
  const y = new Float64Array(6);
  const next = new Float64Array(6);
  const probe = new Float64Array(6);
  xyz.set([s[0], s[1], s[2]]);
  let count = 1;
  let time = 0;
  let h = 1e-4;
  let outcome: Outcome = 'orbiting';
  derivative(s, k[0]);

  for (let guard = 0; guard < 400000 && time < end - 1e-12; guard++) {
    h = Math.min(h, end - time);
    for (let stage = 0; stage < 6; stage++) {
      const row = A[stage];
      for (let i = 0; i < 6; i++) {
        let sum = 0;
        for (let j = 0; j < row.length; j++) sum += row[j] * k[j][i];
        y[i] = s[i] + h * sum;
      }
      derivative(y, k[stage + 1]);
    }
    next.set(y);
    let err = 0;
    for (let i = 0; i < 6; i++) {
      let e = 0;
      for (let j = 0; j < 7; j++) e += E[j] * k[j][i];
      const scale = tolerance * (1 + Math.max(Math.abs(s[i]), Math.abs(next[i])));
      err += ((h * e) / scale) ** 2;
    }
    err = Math.sqrt(err / 6);
    if (err > 1) {
      h *= Math.max(0.2, 0.9 * err ** -0.2);
      continue;
    }

    const step = h;
    const at = (theta: number, out: Float64Array) => {
      const rest = 1 - theta;
      for (let i = 0; i < 6; i++) {
        const diff = next[i] - s[i];
        const bump = step * k[0][i] - diff;
        let d = 0;
        for (let j = 0; j < 7; j++) d += D[j] * k[j][i];
        out[i] =
          s[i] + theta * (diff + rest * (bump + theta * (diff - step * k[6][i] - bump + rest * step * d)));
      }
    };

    let until = time + step;
    outcome = outcomeAt(next);
    if (outcome !== 'orbiting') {
      let lo = 0, hi = 1;
      for (let i = 0; i < 40; i++) {
        const mid = (lo + hi) / 2;
        at(mid, probe);
        if (outcomeAt(probe) === 'orbiting') lo = mid;
        else hi = mid;
      }
      until = time + step * hi;
    }
    while (count < samples && count * every <= until + 1e-12) {
      at(Math.min(1, (count * every - time) / step), probe);
      t[count] = count * every * DAYS_PER_UNIT;
      xyz.set([probe[0], probe[1], probe[2]], count * 3);
      count++;
    }
    if (outcome !== 'orbiting') {
      if (count < samples) {
        at((until - time) / step, probe);
        t[count] = until * DAYS_PER_UNIT;
        xyz.set([probe[0], probe[1], probe[2]], count * 3);
        count++;
      }
      break;
    }
    time += step;
    s.set(next);
    k[0].set(k[6]);
    h *= Math.min(4, Math.max(0.2, 0.9 * (err || 1e-8) ** -0.2));
  }

  // Say 120 days, not 119.99999999999999.
  if (outcome === 'orbiting' && count === samples) t[count - 1] = days;

  return {
    t: t.slice(0, count),
    xyz: xyz.slice(0, count * 3),
    outcome,
    endDay: t[count - 1],
  };
}

/** A probe at rest at a balance point, pushed at `speed` m/s toward `degrees`. */
export function push(point: PointName, speed: number, degrees: number): State {
  const [x, y] = POINTS[point];
  const a = (degrees * Math.PI) / 180;
  return [x, y, 0, (speed / MS) * Math.cos(a), (speed / MS) * Math.sin(a), 0];
}

/** Position on a run at a given day, interpolated between samples. */
export function positionAt(run: Run, day: number, out: [number, number, number]): void {
  const { t, xyz } = run;
  const last = t.length - 1;
  if (day >= t[last]) {
    out[0] = xyz[last * 3]; out[1] = xyz[last * 3 + 1]; out[2] = xyz[last * 3 + 2];
    return;
  }
  // Samples are evenly spaced, except a final one at an impact or escape.
  let i = Math.min(last - 1, Math.max(0, Math.floor(day / t[1])));
  while (i < last - 1 && t[i + 1] < day) i++;
  const f = Math.max(0, (day - t[i]) / (t[i + 1] - t[i]));
  for (let c = 0; c < 3; c++) out[c] = xyz[i * 3 + c] + f * (xyz[i * 3 + 3 + c] - xyz[i * 3 + c]);
}
