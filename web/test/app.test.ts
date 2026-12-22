import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { fromHash, toHash, VIEWS, type Place } from '../src/links';
import { km, mission, MISSIONS, own, tidy, valueAt, verdict, OWN_DAYS, type Launch } from '../src/missions';
import { fly, positionAt, push, type PointName } from '../src/physics/cr3bp';
import { Rig, type Pose } from '../src/scene/rig';
import { GROUND, LEVELS } from '../src/scene/terrain';

const POINTS: PointName[] = ['L1', 'L2', 'L3', 'L4', 'L5'];
const spread = (n: number): Launch[] =>
  Array.from({ length: n }, (_, i) => ({ from: POINTS[i % 5], speed: 3 + ((i * 37) % 398), toward: (i * 97) % 360 }));

describe('launches', () => {
  it('cleans up any input', () => {
    const odd = [Number.NaN, Infinity, -Infinity, -5, 1e999, 723.4];
    for (const speed of odd) {
      for (const toward of odd) {
        const { from, speed: s, toward: t } = tidy({ from: 'L9' as PointName, speed, toward });
        expect(from).toBe('L4');
        expect(s >= 0 && s <= 400).toBe(true);
        expect(t >= 0 && t < 360).toBe(true);
      }
    }
  });

  it('shows the same outcome before and after launch', () => {
    for (const launch of spread(40)) {
      const start = push(launch.from, launch.speed, launch.toward);
      expect(verdict(launch, fly(start, OWN_DAYS, 1600, 1e-9))).toBe(verdict(launch, own(launch).run));
    }
  });
});

describe('runs', () => {
  const runs = [...MISSIONS.map((m) => mission(m.id)), ...spread(25).map(own)];

  it('gives every view real numbers on any day', () => {
    const at: [number, number, number] = [0, 0, 0];
    for (const run of runs) {
      for (const day of [-1, 0, run.days / 2, run.days, run.days + 10]) {
        for (const held of [false, true]) {
          const { target, ...pose } = run.behind(day, held);
          positionAt(run.run, day, at);
          const all = [
            ...target.toArray(), ...Object.values(pose), ...Object.values(run.above(day, held)),
            run.reach(day, held), ...at, valueAt(run.run, run.measure.values, day),
          ];
          expect(all.every(Number.isFinite)).toBe(true);
          expect(pose.distance).toBeGreaterThan(0);
        }
      }
    }
  });

  it('writes distances the way people read them', () => {
    expect([42.4, 1234, 45344, 220353, 999600, 1610000].map(km)).toEqual([
      '42', '1,230', '45,300', '220,000', '1.0 million', '1.6 million',
    ]);
  });
});

describe('links', () => {
  it('survive a round trip', () => {
    const places: Place[] = [
      ...VIEWS.map((view) => ({ run: 'star', view, held: false, day: 12.5 })),
      { run: 'relay', view: 'above', held: true, day: undefined },
      { run: 'own', view: 'stars', held: false, day: 3, launch: { from: 'L2', speed: 88, toward: 271 } },
    ];
    for (const place of places) expect(fromHash(toHash(place))).toEqual(place);
  });

  it('fall back when they are broken', () => {
    const opening = { run: 'relay', view: 'behind', held: false, day: undefined };
    for (const hash of ['', '#', '#run=__proto__', '#run=nope&day=abc&view=zzz&held=yes', '#%%%', '#day=']) {
      expect(fromHash(hash)).toEqual(opening);
    }
    expect(fromHash('#run=own&from=<b>&push=1e999&toward=1e999').launch).toEqual({ from: 'L4', speed: 3, toward: 0 });
  });
});

describe('camera', () => {
  const pose = (azimuth: number): Pose => ({
    target: new Vector3(0.4, 0.1, 0), azimuth, elevation: 30, distance: 2, halfWidth: 1, halfHeight: 0.6, stars: 0,
  });
  const area = { left: 20, top: 90, width: 900, height: 500 };

  it('puts its target in the middle of the free space', () => {
    const rig = new Rig();
    rig.update(pose(10), 0.016, area, 1400, 900, 0);
    const spot = rig.project(new Vector3(0.4, 0.1, 0));
    expect(spot.x).toBeCloseTo(470, 3);
    expect(spot.y).toBeCloseTo(340, 3);
  });

  it('turns the short way round', () => {
    const rig = new Rig();
    rig.update(pose(170), 0.016, area, 1400, 900, 0);
    rig.depart(1);
    rig.update(pose(-170), 0.5, area, 1400, 900, 0);
    // Halfway from 170 to -170 is 180, on the far side from +x.
    expect(rig.camera.position.x).toBeLessThan(0.4 - 1.5);
  });
});

it('gives the map shader as many levels and colours as it declares', () => {
  expect([LEVELS.length, GROUND.length]).toEqual([10, 11]);
});
