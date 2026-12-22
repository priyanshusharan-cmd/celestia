import { Vector3 } from 'three';
import { fly, jacobi, POINTS, push, type PointName, type Run } from './physics/cr3bp';
import { OWN_DAYS, tidy, TOP_SPEED, verdict, type Launch } from './missions';
import type { Rig } from './scene/rig';

const get = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;

/** Setting up a launch: pull back on the map, or use the sliders. */
export class Launcher {
  launch: Launch = { from: 'L4', speed: 50, toward: 0 };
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
  private pulling = false;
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
      event.preventDefault();
      this.handle.setPointerCapture(event.pointerId);
      this.pulling = true;
      this.overlay.classList.add('pulling');
    });
    this.handle.addEventListener('pointermove', (event) => {
      if (this.pulling) this.pull(event.clientX, event.clientY);
    });
    const release = (fire: boolean) => {
      if (!this.pulling) return;
      this.pulling = false;
      this.overlay.classList.remove('pulling');
      if (fire && this.launch.speed >= 3) this.onlaunch();
    };
    this.handle.addEventListener('pointerup', () => release(true));
    this.handle.addEventListener('pointercancel', () => release(false));
    this.show();
  }

  set(change: Partial<Launch>): void {
    this.launch = tidy({ ...this.launch, ...change });
    this.preview = this.predict();
    this.show();
    this.onchange();
  }

  /** Keep the band and its handle on the map as the camera moves. */
  update(rig: Rig, room: number): void {
    const [x, y] = POINTS[this.launch.from];
    const spot = rig.project(this.place.set(x, y, 0));
    this.reach = Math.max(96, Math.min(230, room * 0.27));
    this.anchor = spot;
    const a = (this.launch.toward * Math.PI) / 180;
    const length = (this.launch.speed / TOP_SPEED) * this.reach;
    const hx = spot.x - Math.cos(a) * length;
    const hy = spot.y + Math.sin(a) * length;
    const nx = Math.sin(a) * 9;
    const ny = Math.cos(a) * 9;
    this.band.setAttribute('d', `M${spot.x + nx} ${spot.y + ny}L${hx} ${hy}L${spot.x - nx} ${spot.y - ny}`);
    this.handle.style.transform = `translate(${hx}px, ${hy}px)`;
  }

  private anchor = { x: 0, y: 0 };

  private pull(x: number, y: number): void {
    const dx = x - this.anchor.x;
    const dy = y - this.anchor.y;
    const length = Math.min(this.reach, Math.hypot(dx, dy));
    // The push goes the opposite way to the pull. Screen y runs downward.
    this.set({
      speed: (length / this.reach) * TOP_SPEED,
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
    get('#verdict').textContent = verdict(this.launch, this.preview);
  }
}
