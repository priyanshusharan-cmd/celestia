import { Vector3 } from 'three';
import { fly, jacobi, POINTS, push, type PointName, type Run } from './physics/cr3bp';
import { MIN_SPEED, OWN_DAYS, tidy, TOP_SPEED, verdict, type Launch } from './missions';
import type { Rig } from './scene/rig';

const get = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;

/** How close the handle may come to the edge of the screen, in pixels. */
const EDGE = 22;

/** Setting up a launch: pull back on the map, or use the sliders. */
export class Launcher {
  launch: Launch = { from: 'L4', speed: 120, toward: 180 };
  preview: Run;
  energy = 0;
  /** Called whenever the push changes. */
  onchange = () => {};
  onlaunch = () => {};

  private readonly panel = get<HTMLElement>('#launch');
  private readonly speed = get<HTMLInputElement>('#push');
  private readonly toward = get<HTMLInputElement>('#toward');
  private readonly overlay = get<HTMLElement>('#aim');
  private readonly handle = get<HTMLElement>('#handle');
  private readonly band = get<SVGPathElement>('#band');
  private readonly place = new Vector3();
  private telling = 0;
  private pulling = false;
  private moved = false;
  private grabbed = { x: 0, y: 0 };
  /** Where on the handle the finger landed, so that grabbing its edge does not nudge the push. */
  private off = { x: 0, y: 0 };
  private anchor = { x: 0, y: 0 };
  private reach = 200;

  constructor() {
    this.preview = this.predict();
    for (const button of this.panel.querySelectorAll<HTMLButtonElement>('[data-from]')) {
      button.addEventListener('click', () => this.set({ from: button.dataset.from as PointName }));
    }
    this.speed.addEventListener('input', () => this.set({ speed: this.speed.valueAsNumber }));
    this.toward.addEventListener('input', () => this.set({ toward: this.toward.valueAsNumber }));
    this.panel.addEventListener('submit', (event) => {
      event.preventDefault();
      this.onlaunch();
    });

    this.handle.addEventListener('pointerdown', (event) => {
      if (event.button || this.pulling) return;
      event.preventDefault();
      this.handle.setPointerCapture(event.pointerId);
      this.pulling = true;
      this.moved = false;
      this.grabbed = { x: event.clientX, y: event.clientY };
      const box = this.handle.getBoundingClientRect();
      this.off = { x: event.clientX - box.left - box.width / 2, y: event.clientY - box.top - box.height / 2 };
      this.overlay.classList.add('pulling');
    });
    this.handle.addEventListener('pointermove', (event) => {
      if (!this.pulling) return;
      // A tap that wobbles is still a tap.
      this.moved ||= Math.hypot(event.clientX - this.grabbed.x, event.clientY - this.grabbed.y) > 4;
      if (this.moved) this.pull(event.clientX - this.off.x, event.clientY - this.off.y);
    });
    this.handle.addEventListener('pointerup', () => {
      const fire = this.pulling && this.moved && this.launch.speed >= MIN_SPEED;
      this.drop();
      if (fire) this.onlaunch();
    });
    this.handle.addEventListener('pointercancel', () => this.drop());
    this.show();
  }

  set(change: Partial<Launch>): void {
    this.launch = tidy({ ...this.launch, ...change });
    this.preview = this.predict();
    this.show();
    this.onchange();
  }

  /** Let go without launching. */
  drop(): void {
    this.pulling = false;
    this.overlay.classList.remove('pulling');
  }

  /** Keep the band and its handle on the map as the camera moves. */
  update(rig: Rig, room: number): void {
    const [x, y] = POINTS[this.launch.from];
    const spot = rig.project(this.place.set(x, y, 0));
    this.reach = Math.max(96, Math.min(230, room * 0.27));
    this.anchor = spot;
    const a = (this.launch.toward * Math.PI) / 180;
    const length = (this.launch.speed / TOP_SPEED) * this.room(-Math.cos(a), Math.sin(a));
    const hx = spot.x - Math.cos(a) * length;
    const hy = spot.y + Math.sin(a) * length;
    // The line runs back to the handle, and an arrow shows which way the push goes.
    const [c, d] = [Math.cos(a), -Math.sin(a)];
    const ahead = length ? 26 + length * 0.32 : 0;
    const [tx, ty] = [spot.x + c * ahead, spot.y + d * ahead];
    const wing = (turn: number) => `${tx - 11 * Math.cos(a + turn)} ${ty + 11 * Math.sin(a + turn)}`;
    this.band.setAttribute('d', length ? `M${hx} ${hy}L${tx} ${ty}M${wing(0.55)}L${tx} ${ty}L${wing(-0.55)}` : '');
    this.handle.style.setProperty('--px', String(-c));
    this.handle.style.setProperty('--py', String(-d));
    this.handle.style.transform = `translate(${hx}px, ${hy}px)`;
  }

  /** Pixels a full pull takes in a direction. Shorter where the edge of the screen is near. */
  private room(dx: number, dy: number): number {
    const { x, y } = this.anchor;
    const across = dx > 0 ? (innerWidth - EDGE - x) / dx : dx < 0 ? (x - EDGE) / -dx : Infinity;
    const down = dy > 0 ? (innerHeight - EDGE - y) / dy : dy < 0 ? (y - EDGE) / -dy : Infinity;
    return Math.max(40, Math.min(this.reach, across, down));
  }

  private pull(x: number, y: number): void {
    const dx = x - this.anchor.x;
    const dy = y - this.anchor.y;
    const pulled = Math.hypot(dx, dy);
    const room = this.room(dx / (pulled || 1), dy / (pulled || 1));
    const length = Math.min(room, pulled);
    // The push goes the opposite way to the pull. Screen y runs downward.
    this.set({
      speed: (length / room) * TOP_SPEED,
      ...(length > 2 && { toward: (Math.atan2(dy, -dx) * 180) / Math.PI }),
    });
  }

  private predict(): Run {
    const start = push(this.launch.from, this.launch.speed, this.launch.toward);
    this.energy = jacobi(start);
    return fly(start, OWN_DAYS, 1600, 1e-9);
  }

  private show(): void {
    const { from, speed, toward } = this.launch;
    for (const button of this.panel.querySelectorAll<HTMLButtonElement>('[data-from]')) {
      button.setAttribute('aria-pressed', String(button.dataset.from === from));
    }
    this.speed.value = String(speed);
    this.toward.value = String(toward);
    this.speed.style.setProperty('--fill', `${(speed / TOP_SPEED) * 100}%`);
    this.toward.style.setProperty('--fill', `${(toward / 359) * 100}%`);
    get('#pushValue').textContent = `${speed} m/s`;
    get('#towardValue b').textContent = `${toward}°`;
    get<SVGElement>('#towardValue svg').style.rotate = `${-toward}deg`;
    get('#handle b').textContent = `${speed} m/s`;
    this.speed.setAttribute('aria-valuetext', `${speed} metres per second`);
    this.toward.setAttribute('aria-valuetext', `${toward} degrees`);
    get<HTMLButtonElement>('#launch [type=submit]').disabled = speed < MIN_SPEED;
    const text = verdict(this.launch, this.preview);
    get('#verdict').textContent = text;
    // Read it out once the hand has stopped, not on every step along the way.
    clearTimeout(this.telling);
    if (!this.panel.hidden) this.telling = window.setTimeout(() => (get('#news').textContent = text), 500);
  }
}
