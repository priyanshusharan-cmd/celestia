import { Vector3 } from 'three';
import relay from './relay-orbit.json';
import {
  EARTH_X, fly, jacobi, KM, MOON_X, MU, positionAt, push, type PointName, type Run, type State,
} from './physics/cr3bp';
import { poseFrom, type Pose } from './scene/rig';

export interface Caption {
  title: string;
  body: string;
}

export interface Region {
  x: number;
  y: number;
  halfWidth: number;
  halfHeight: number;
}

export interface Launch {
  from: PointName;
  /** Metres per second. */
  speed: number;
  /** Degrees, counted from the direction pointing away from Earth toward the Moon. */
  toward: number;
}

export interface Mission {
  id: string;
  days: number;
  /** Day shown first, and the speed in days per second it opens at. */
  openAt: number;
  speed: number;
  /** A day worth stopping on, for people who prefer no motion. */
  still: number;
  run: Run;
  /** A repeating orbit the probe is meant to follow. */
  plan?: { lap: Run; lapDays: number };
  /** Jacobi constant: decides which regions are shut to the probe. */
  energy: number;
  measure: { unit: string; log: boolean; values: Float64Array };
  marks: { day: number; label: string }[];
  points: PointName[];
  /** The main view. It pulls back as the probe travels, so the probe stays in frame. */
  behind(day: number, held: boolean): Pose;
  /** The part of the map to show, which grows for the same reason. */
  above(day: number, held: boolean): Region;
  /** Half-width of the view that stays fixed to the stars. */
  reach(day: number, held: boolean): number;
  facing: 'earth' | 'moon';
  launch?: Launch;
  caption(day: number, view: { map: boolean; held: boolean }): Caption;
}

const whole = new Intl.NumberFormat('en');
const ALL: PointName[] = ['L1', 'L2', 'L3', 'L4', 'L5'];
export const WHOLE_MAP: Region = { x: 0.08, y: 0, halfWidth: 1.3, halfHeight: 1.1 };

/** Kilometres, rounded to what is worth reading while it changes. */
export function km(value: number): string {
  if (value >= 999500) return `${(value / 1e6).toFixed(1)} million`;
  const step = value < 100 ? 1 : value < 10000 ? 10 : value < 100000 ? 100 : 1000;
  return whole.format(Math.round(value / step) * step);
}

/** Read a per-sample measurement at any day. */
export function valueAt(run: Run, values: Float64Array, day: number): number {
  const last = run.t.length - 1;
  if (day >= run.t[last]) return values[last];
  const i = Math.min(last - 1, Math.max(0, Math.floor(day / run.t[1])));
  const f = Math.min(1, Math.max(0, (day - run.t[i]) / (run.t[i + 1] - run.t[i])));
  return values[i] + f * (values[i + 1] - values[i]);
}

/** Wide enough to hold a probe on its way out of the system. */
const FAR: Pose = {
  target: new Vector3(), azimuth: -46, elevation: 58, distance: 8.6, halfWidth: 2.95, halfHeight: 2.3, stars: 0,
};

function fromEarth(run: Run): Mission['measure'] {
  const values = Float64Array.from(
    run.t,
    (_, i) => Math.hypot(run.xyz[i * 3] - EARTH_X, run.xyz[i * 3 + 1], run.xyz[i * 3 + 2]) * KM,
  );
  return { unit: 'km from Earth', log: false, values };
}

function dayMarks(days: number): Mission['marks'] {
  const step = days > 90 ? 30 : days > 50 ? 15 : days > 24 ? 10 : days > 10 ? 5 : 1;
  const marks = [];
  for (let day = 0; day < days - step * 0.35; day += step) marks.push({ day, label: day ? `Day ${day}` : 'Launch' });
  return marks;
}

function view(
  x: number, y: number, z: number, azimuth: number, elevation: number,
  distance: number, halfWidth: number, halfHeight: number,
): Pose {
  return { target: new Vector3(x, y, z), azimuth, elevation, distance, halfWidth, halfHeight, stars: 0 };
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Halfway house between two views. Sizes blend by ratio, so the zoom feels even. */
function between(a: Pose, b: Pose, t: number): Pose {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const mix = (p: number, q: number) => p + (q - p) * t;
  const scale = (p: number, q: number) => p * (q / p) ** t;
  return {
    target: a.target.clone().lerp(b.target, t),
    azimuth: mix(a.azimuth, b.azimuth),
    elevation: mix(a.elevation, b.elevation),
    distance: scale(a.distance, b.distance),
    halfWidth: scale(a.halfWidth, b.halfWidth),
    halfHeight: scale(a.halfHeight, b.halfHeight),
    stars: 0,
  };
}

/** How far a run has spread by each day: it only ever grows, so the camera never pumps. */
function spread(run: Run): (day: number) => { left: number; right: number; low: number; high: number; radius: number } {
  const n = run.t.length;
  const seen = new Float64Array(n * 5);
  let left = Infinity, right = -Infinity, low = Infinity, high = -Infinity, radius = 0;
  for (let i = 0; i < n; i++) {
    const x = run.xyz[i * 3];
    const y = run.xyz[i * 3 + 1];
    left = Math.min(left, x);
    right = Math.max(right, x);
    low = Math.min(low, y);
    high = Math.max(high, y);
    radius = Math.max(radius, Math.hypot(x, y));
    seen.set([left, right, low, high, radius], i * 5);
  }
  return (day) => {
    const i = Math.min(n - 1, Math.max(0, Math.round(day / run.t[1])));
    const [l, r, b, t, m] = seen.subarray(i * 5, i * 5 + 5);
    return { left: l, right: r, low: b, high: t, radius: m };
  };
}

/** Grow a map region until it holds everywhere the probe has been. */
function cover(base: Region, run: Run): (day: number, held: boolean) => Region {
  const reached = spread(run);
  return (day, held) => {
    if (held) return base;
    const seen = reached(day);
    const room = 0.08;
    const left = Math.min(base.x - base.halfWidth, seen.left - room);
    const right = Math.max(base.x + base.halfWidth, seen.right + room);
    const low = Math.min(base.y - base.halfHeight, seen.low - room);
    const high = Math.max(base.y + base.halfHeight, seen.high + room);
    return { x: (left + right) / 2, y: (low + high) / 2, halfWidth: (right - left) / 2, halfHeight: (high - low) / 2 };
  };
}

/** Frame a flat orbit from beyond the Moon, and pull back if the probe leaves. */
function follow(near: Pose, run: Run): Mission['behind'] {
  const reached = spread(run);
  return (day) => between(near, FAR, smooth(1.15, 2.3, reached(day).radius));
}

function circle(base: number, run: Run): Mission['reach'] {
  const reached = spread(run);
  return (day, held) => (held ? base : Math.max(base, reached(day).radius * 1.06));
}

function behindTheMoon(): Mission {
  const start: State = [relay.x, 0, relay.z, 0, relay.vy, 0];
  const lap = fly(start, relay.lapDays, 3000);
  const run = fly([relay.x + 10 / KM, 0, relay.z, 0, relay.vy, 0], 43, 5000);
  const reached = spread(run);
  const close = poseFrom(
    new Vector3(MOON_X + 176000 / KM, -66000 / KM, 30000 / KM),
    new Vector3(MOON_X + 19000 / KM, -9600 / KM, 5600 / KM),
    0.425,
    0.21,
  );
  const middle = view(0.74, -0.16, 0, -34, 26, 2.9, 1.0, 0.66);
  const at: [number, number, number] = [0, 0, 0];
  const values = Float64Array.from(run.t, (t, i) => {
    positionAt(lap, t % relay.lapDays, at);
    return Math.hypot(run.xyz[i * 3] - at[0], run.xyz[i * 3 + 1] - at[1], run.xyz[i * 3 + 2] - at[2]) * KM;
  });
  return {
    id: 'relay',
    days: run.endDay,
    openAt: 9,
    speed: 1,
    still: 19,
    run,
    plan: { lap, lapDays: relay.lapDays },
    energy: jacobi(start),
    measure: { unit: 'km from the plan', log: true, values },
    marks: [0, 1, 2].map((n) => ({ day: n * relay.lapDays, label: `Lap ${n + 1}` })),
    points: ['L2'],
    behind(day, held) {
      if (held) return close;
      return between(between(close, middle, smooth(16.6, 23.5, day)), FAR, smooth(1.3, 2.5, reached(day).radius));
    },
    above: cover({ x: 1.03, y: 0, halfWidth: 0.36, halfHeight: 0.27 }, run),
    reach: circle(1.32, run),
    facing: 'moon',
    caption(day, { map, held }) {
      if (held) {
        const lapNow = Math.min(3, Math.floor(day / relay.lapDays) + 1);
        return {
          title: `Held on the loop, lap ${lapNow}.`,
          body: 'Small, regular corrections cancel the drift before it can grow. The faint blue path is where the probe would go without them.',
        };
      }
      const off = valueAt(run, values, day);
      return {
        title: `Ten kilometres off\nat the start.\n${km(off)} km by day ${Math.floor(day)}.`,
        body: map
          ? 'The hatched ground is closed to this probe. The gaps on either side of the Moon are the only ways in or out.'
          : 'The white path is the plan. The blue path is the same probe with no corrections.',
      };
    },
  };
}

function star(): Mission {
  const start = push('L1', 170, -120);
  const run = fly(start, 75, 5000);
  return {
    id: 'star',
    days: run.endDay,
    openAt: 0,
    speed: 3,
    still: 46,
    run,
    energy: jacobi(start),
    measure: fromEarth(run),
    marks: dayMarks(run.endDay),
    points: ALL,
    behind: follow(view(0.24, 0, 0, -32, 30, 3, 1, 0.6), run),
    above: cover(WHOLE_MAP, run),
    reach: circle(1.12, run),
    facing: 'earth',
    caption: (_day, { map }) => ({
      title: 'Every point of the star touches a wall.',
      body: map
        ? 'The hatched ground needs more energy than this probe has. It climbs to the edge, almost stops, and falls back toward Earth.'
        : 'You can’t see the wall from here. Switch to the view from above to find what keeps turning the probe back.',
    }),
  };
}

function wander(): Mission {
  const start = push('L4', 50, 0);
  const run = fly(start, 120, 5000);
  return {
    id: 'wander',
    days: run.endDay,
    openAt: 0,
    speed: 7,
    still: 90,
    run,
    energy: jacobi(start),
    measure: fromEarth(run),
    marks: dayMarks(run.endDay),
    points: ALL,
    behind: follow(view(0.3, 0.34, 0, -38, 32, 3, 0.98, 0.6), run),
    above: cover(WHOLE_MAP, run),
    reach: circle(1.12, run),
    facing: 'earth',
    caption: (_day, { map }) => ({
      title: 'A gentle push, and it stays for months.',
      body: map
        ? 'L4 sits on the highest ground, so nothing is closed to this probe. The turning of the whole system is what keeps bending it back.'
        : 'L4 travels 60 degrees ahead of the Moon. Nudge a probe there and it wanders in wide loops instead of falling away.',
    }),
  };
}

function leave(): Mission {
  const start = push('L1', 180, -25);
  const run = fly(start, 60, 5000);
  return {
    id: 'leave',
    days: run.endDay,
    openAt: 0,
    speed: 3,
    still: 30,
    run,
    energy: jacobi(start),
    measure: fromEarth(run),
    marks: dayMarks(run.endDay),
    points: ALL,
    behind: follow(view(0.4, 0, 0, -34, 30, 3, 1, 0.6), run),
    above: cover(WHOLE_MAP, run),
    reach: circle(1.12, run),
    facing: 'moon',
    caption: (_day, { map }) => ({
      title: 'One push, and it slips past the Moon.',
      body: map
        ? 'It has enough energy to fit through the gap at L2. Once it is outside, that gap is its only way home.'
        : `180 m/s from L1 swings it past the Moon, out through the gap at L2 and more than a million kilometres from Earth by day ${Math.floor(run.endDay)}.`,
    }),
  };
}

export const OWN_DAYS = 120;
export const TOP_SPEED = 400;
/** Slower than this, what happens next says more about rounding than about the push. */
export const MIN_SPEED = 3;

/** What will happen to a launch, in one line. */
export function verdict({ speed }: Launch, run: Run): string {
  if (speed < MIN_SPEED) return 'Give it a push.';
  const day = Math.max(1, Math.floor(run.endDay));
  if (run.outcome === 'earth') return `Falls to Earth on day ${day}.`;
  if (run.outcome === 'moon') return `Hits the Moon on day ${day}.`;
  // A probe this far out is usually still bound, so do not promise that it is gone for good.
  if (run.outcome === 'escaped') return `Passes a million kilometres from Earth by day ${day}.`;
  return `Still flying after ${OWN_DAYS} days.`;
}

/** Keep a launch inside what the controls allow, whatever a link or a slider says. */
export function tidy(launch: Launch): Launch {
  const speed = Number.isFinite(launch.speed) ? Math.round(Math.min(TOP_SPEED, Math.max(0, launch.speed))) : 0;
  const toward = Number.isFinite(launch.toward) ? ((Math.round(launch.toward) % 360) + 360) % 360 : 0;
  return { from: ALL.includes(launch.from) ? launch.from : 'L4', speed, toward };
}

/** A run the visitor launched. */
export function own(launch: Launch): Mission {
  const start = push(launch.from, launch.speed, launch.toward);
  const run = fly(start, OWN_DAYS, 6000);
  const long = run.endDay > 60;
  return {
    id: 'own',
    days: run.endDay,
    openAt: 0,
    speed: long ? 7 : run.endDay > 12 ? 3 : 1,
    still: run.endDay,
    run,
    energy: jacobi(start),
    measure: fromEarth(run),
    marks: dayMarks(run.endDay),
    points: ALL,
    behind: follow(view(0.24, 0, 0, -32, 30, 3, 1, 0.6), run),
    above: cover(WHOLE_MAP, run),
    reach: circle(1.12, run),
    facing: launch.from === 'L1' || launch.from === 'L2' ? 'moon' : 'earth',
    launch,
    caption(day, { map }) {
      const over = day >= run.endDay - 1e-6;
      const flown = `${launch.speed} m/s from ${launch.from}.`;
      const shut = jacobi(start) > LOWEST;
      return {
        title: over ? verdict(launch, run) : flown,
        body: over
          ? `You launched it at ${flown} Change the push a little and it may do something else entirely.`
          : map && shut
            ? 'The hatched ground needs more energy than you gave it. Push harder and the gaps open wider.'
            : map
              ? launch.from === 'L4' || launch.from === 'L5'
                ? `${launch.from} sits on the highest ground, so nothing on the map is closed to this probe.`
                : 'You gave it enough energy to go anywhere, so nothing on the map is closed.'
              : shut
                ? 'Look from above to see which ground is closed to it.'
                : 'It has the energy to go anywhere. Only its path decides what happens next.',
      };
    },
  };
}

/** Below this Jacobi constant, the value at L4 and L5, no region is closed. */
export const LOWEST = 3 - MU * (1 - MU);

const makers: Record<string, () => Mission> = { relay: behindTheMoon, star, wander, leave };
const built = new Map<string, Mission>();

export const MISSIONS = [
  { id: 'relay', name: 'Relay behind the Moon', summary: 'A loop that can always see the far side' },
  { id: 'star', name: 'Star around Earth', summary: 'Pushed off L1 at 170 m/s' },
  { id: 'wander', name: 'Wandering around L4', summary: 'Pushed off L4 at 50 m/s' },
  { id: 'leave', name: 'Out past the Moon', summary: 'Through the gap at L2' },
];

export function mission(id: string): Mission {
  const key = Object.hasOwn(makers, id) ? id : 'relay';
  let found = built.get(key);
  if (!found) {
    found = makers[key]();
    built.set(key, found);
  }
  return found;
}
