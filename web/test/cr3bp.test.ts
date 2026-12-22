import { describe, expect, it } from 'vitest';
import { fly, jacobi, positionAt, POINTS, push, type PointName, type State } from '../src/physics/cr3bp';
import relay from '../src/relay-orbit.json';
import rebound from './fixtures/rebound.json';

describe('orbit engine', () => {
  it('places the balance points where physics.py does', () => {
    for (const [name, [x, y]] of Object.entries(rebound.points)) {
      const mine = POINTS[name as PointName];
      expect(mine[0]).toBeCloseTo(x, 10);
      expect(mine[1]).toBeCloseTo(y, 10);
    }
  });

  for (const run of rebound.cases) {
    it(`matches REBOUND: ${run.name}`, () => {
      const mine = fly(run.start as State, run.days, 25);
      const worst = Math.max(...run.path.flat().map((v, i) => Math.abs(v - mine.xyz[i])));
      expect(mine.outcome).toBe('orbiting');
      // One part in a million of the Earth-Moon distance is 400 m.
      expect(worst).toBeLessThan(1e-6);
    });
  }

  it('keeps the Jacobi constant', () => {
    const start = push('L1', 170, -120);
    const run = fly(start, 75, 7501);
    const n = 5000;
    const step = run.t[1] / (27.3217 / (2 * Math.PI));
    const v = [0, 1, 2].map((c) => (run.xyz[(n + 1) * 3 + c] - run.xyz[(n - 1) * 3 + c]) / (2 * step));
    const state = [...run.xyz.slice(n * 3, n * 3 + 3), ...v] as State;
    expect(jacobi(state)).toBeCloseTo(jacobi(start), 4);
  });

  it('closes the relay orbit after one lap', () => {
    const run = fly([relay.x, 0, relay.z, 0, relay.vy, 0], relay.lapDays, 400);
    const last = run.xyz.length - 3;
    for (let c = 0; c < 3; c++) expect(run.xyz[last + c]).toBeCloseTo(run.xyz[c], 7);
  });

  it('stops at the Moon and at escape', () => {
    expect(fly(push('L1', 170, 40), 75).outcome).toBe('moon');
    const gone = fly(push('L1', 170, 0), 75);
    expect(gone.outcome).toBe('escaped');
    expect(gone.endDay).toBeLessThan(75);
    const at: [number, number, number] = [0, 0, 0];
    positionAt(gone, 1000, at);
    expect(Math.hypot(at[0], at[1])).toBeCloseTo(3, 6);
  });
});
