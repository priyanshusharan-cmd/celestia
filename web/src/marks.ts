import { Vector3 } from 'three';
import { EARTH_X, MOON_X, POINTS, type PointName } from './physics/cr3bp';
import { EARTH_DRAWN, MOON_DRAWN } from './scene/bodies';
import type { Area, Rig, Spot } from './scene/rig';

const BODIES = [
  { centre: new Vector3(EARTH_X, 0, 0), radius: EARTH_DRAWN, name: 'Earth' },
  { centre: new Vector3(MOON_X, 0, 0), radius: MOON_DRAWN, name: 'Moon' },
];
/** Where a name may sit round its globe, in order of preference. Screen y runs down. */
const SIDES = [[0, 1], [0, -1], [-1, 0], [1, 0]] as const;
/** Checking every frame would be wasted work: lines move slowly. */
const EVERY = 8;

export interface Scene {
  rig: Rig;
  /** The part of the screen that belongs to the scene. */
  area: Area;
  show: PointName[];
  probe: Vector3;
  plan: Vector3 | null;
  /** Points along the drawn orbits, for keeping names off the lines. */
  lines: Vector3[];
}

/** Names of the bodies and balance points, set crisply over the scene. */
export class Marks {
  private readonly bodies: { el: HTMLElement; side: number; half: number }[];
  private readonly points: { name: PointName; place: Vector3; el: HTMLElement }[];
  private readonly link: SVGLineElement;
  private readonly to = new Vector3();
  private readonly ray = new Vector3();
  private count = 0;

  constructor(root: HTMLElement) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.link = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    svg.append(this.link);
    this.bodies = BODIES.map(({ name }) => {
      const el = document.createElement('span');
      el.className = 'body';
      el.append(Object.assign(document.createElement('b'), { textContent: name }));
      return { el, side: 0, half: name.length * 4.6 };
    });
    this.points = (Object.keys(POINTS) as PointName[]).map((name) => ({
      name,
      place: new Vector3(...POINTS[name], 0),
      el: Object.assign(document.createElement('span'), { className: 'point', textContent: name }),
    }));
    root.append(svg, ...this.bodies.map((b) => b.el), ...this.points.map((p) => p.el));
  }

  update({ rig, area, show, probe, plan, lines }: Scene): void {
    const inside = ({ x, y, depth }: Spot) =>
      depth > 0.01 && x > area.left - 30 && x < area.left + area.width + 4 && y > 0 && y < area.top + area.height;
    const a = plan && rig.project(plan);
    const b = rig.project(probe);

    const check = this.count++ % EVERY === 0;
    const spots = check ? lines.map((place) => rig.project(place)).filter((s) => s.depth > 0.01) : [];
    if (check) spots.push(b, ...(a ? [a] : []));
    const names: { x: number; y: number }[] = [];
    BODIES.forEach(({ centre, radius }, i) => {
      const body = this.bodies[i];
      const spot = rig.project(centre);
      const size = (rig.focal * radius) / Math.max(spot.depth, 0.001);
      const offset = (side: number) => [SIDES[side][0] * (size + body.half + 9), SIDES[side][1] * (size + 18)];
      if (check) {
        const crowd = (side: number) => {
          const [dx, dy] = offset(side);
          const x = spot.x + dx;
          const y = spot.y + dy;
          let hits = y < area.top || y > area.top + area.height - 8 || x < 30 || x > area.left + area.width - 30 ? 50 : 0;
          for (const s of spots) if (Math.abs(s.x - x) < body.half + 7 && Math.abs(s.y - y) < 14) hits++;
          return hits;
        };
        // Stay put unless another side is clearly better, so names do not hop about.
        let best = body.side;
        let least = crowd(best) - 0.5;
        SIDES.forEach((_, side) => {
          const hits = crowd(side) + side * 0.01;
          if (hits < least) [best, least] = [side, hits];
        });
        body.side = best;
      }
      const [dx, dy] = offset(body.side);
      body.el.style.setProperty('--dx', `${dx.toFixed(1)}px`);
      body.el.style.setProperty('--dy', `${dy.toFixed(1)}px`);
      names.push({ x: spot.x + dx, y: spot.y + dy });
      this.put(body.el, spot, inside(spot) && !this.behind(rig, centre, i));
    });

    // Earlier names win where two would overlap, so the caller lists the one that matters first.
    const order = [...this.points].sort((p, q) => show.indexOf(p.name) - show.indexOf(q.name));
    const taken: Spot[] = [];
    for (const { name, place, el } of order) {
      const spot = rig.project(place);
      const tight =
        names.some((n) => Math.abs(n.x - spot.x - 12) < 44 && Math.abs(n.y - spot.y) < 20) ||
        (a !== null && Math.hypot(a.x - spot.x, a.y - spot.y) < 20) ||
        taken.some((t) => Math.abs(t.x - spot.x) < 38 && Math.abs(t.y - spot.y) < 18);
      const shown = show.includes(name) && !tight && inside(spot) && !this.behind(rig, place);
      if (shown) taken.push(spot);
      this.put(el, spot, shown);
    }

    // A dashed line from where the probe should be to where it is.
    const apart = a ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
    const joined = a && a.depth > 0.01 && b.depth > 0.01 && apart > 20 && apart < 420;
    this.link.style.opacity = joined ? '1' : '0';
    if (joined) {
      this.link.setAttribute('x1', a.x.toFixed(1));
      this.link.setAttribute('y1', a.y.toFixed(1));
      this.link.setAttribute('x2', b.x.toFixed(1));
      this.link.setAttribute('y2', b.y.toFixed(1));
    }
  }

  private put(el: HTMLElement, { x, y }: Spot, shown: boolean): void {
    const opacity = shown ? '1' : '0';
    if (el.style.opacity !== opacity) el.style.opacity = opacity;
    if (shown) el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  /** Whether a globe stands between the camera and a place. */
  private behind(rig: Rig, place: Vector3, ignore = -1): boolean {
    const eye = rig.camera.position;
    this.ray.copy(place).sub(eye);
    const reach = this.ray.length();
    this.ray.divideScalar(reach);
    return BODIES.some(({ centre, radius }, i) => {
      if (i === ignore) return false;
      const along = this.to.copy(centre).sub(eye).dot(this.ray);
      return along > 0 && along < reach && this.to.lengthSq() - along * along < radius * radius;
    });
  }
}
