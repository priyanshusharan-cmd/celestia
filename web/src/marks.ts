import { Vector3 } from 'three';
import { EARTH_X, MOON_X, POINTS, type PointName } from './physics/cr3bp';
import { EARTH_DRAWN, MOON_DRAWN } from './scene/bodies';
import type { Rig, Spot } from './scene/rig';

const BODIES = [
  { centre: new Vector3(EARTH_X, 0, 0), radius: EARTH_DRAWN, name: 'Earth' },
  { centre: new Vector3(MOON_X, 0, 0), radius: MOON_DRAWN, name: 'Moon' },
];

/** Names of the bodies and balance points, set crisply over the scene. */
export class Marks {
  private readonly bodies: HTMLElement[];
  private readonly points: { name: PointName; place: Vector3; el: HTMLElement }[];
  private readonly link: SVGLineElement;
  private readonly to = new Vector3();
  private readonly ray = new Vector3();

  constructor(root: HTMLElement) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.link = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    svg.append(this.link);
    const label = (text: string, kind: string) => {
      const el = document.createElement('span');
      el.className = kind;
      el.textContent = text;
      return el;
    };
    this.bodies = BODIES.map(({ name }) => label(name, 'body'));
    this.points = (Object.keys(POINTS) as PointName[]).map((name) => ({
      name,
      place: new Vector3(...POINTS[name], 0),
      el: label(name, 'point'),
    }));
    root.append(svg, ...this.bodies, ...this.points.map((p) => p.el));
  }

  update(rig: Rig, show: PointName[], probe: Vector3, plan: Vector3 | null): void {
    BODIES.forEach(({ centre, radius }, i) => {
      const spot = rig.project(centre);
      const drop = (rig.focal * radius) / Math.max(spot.depth, 0.001) + 10;
      this.put(this.bodies[i], spot.x, spot.y + drop, spot.depth > 0.01 && !this.behind(rig, centre, i));
    });
    for (const { name, place, el } of this.points) {
      const spot = rig.project(place);
      this.put(el, spot.x, spot.y, show.includes(name) && spot.depth > 0.01 && !this.behind(rig, place));
    }

    // A dashed line from where the probe should be to where it is.
    const a: Spot | null = plan && rig.project(plan);
    const b = rig.project(probe);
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

  private put(el: HTMLElement, x: number, y: number, shown: boolean): void {
    el.style.opacity = shown ? '1' : '0';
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
