import { km, valueAt, type Mission } from './missions';

const get = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const ICONS = {
  play: 'M6 3.4v13.2L16.6 10z',
  pause: 'M5 3.5h3.6v13H5zM11.4 3.5H15v13h-3.6z',
  again: 'M10 4a6 6 0 1 0 5.9 7h-2.1A4 4 0 1 1 10 6c1.1 0 2.1.45 2.8 1.2L11 9h5V4l-1.8 1.8A6 6 0 0 0 10 4z',
};

/** The timeline: play, scrub, and a graph of the run. */
export class Deck {
  onscrub = (_day: number, _final: boolean) => {};

  private readonly play = get<HTMLButtonElement>('#play');
  private readonly graph = get<HTMLElement>('#graph');
  private readonly svg = get<SVGSVGElement>('#graph svg');
  private readonly head = get<HTMLElement>('#head');
  private readonly scrub = get<HTMLInputElement>('#scrub');
  private readonly ticks = get<HTMLElement>('#ticks');
  private readonly dayText = get<HTMLElement>('#reading b');
  private readonly valueText = get<HTMLElement>('#reading span');
  private mission!: Mission;
  private state = '';

  constructor() {
    // The focus ring is for the keyboard. Dragging needs no reminder of where you are.
    this.scrub.addEventListener('keydown', () => this.graph.classList.add('keys'));
    this.scrub.addEventListener('focus', () => this.graph.classList.add('keys'));
    this.scrub.addEventListener('input', () => this.onscrub(this.scrub.valueAsNumber, true));
    const dayAt = (event: PointerEvent) => {
      const box = this.graph.getBoundingClientRect();
      return Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)) * this.mission.days;
    };
    this.graph.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      event.preventDefault();
      this.graph.setPointerCapture(event.pointerId);
      this.scrub.focus({ preventScroll: true });
      this.graph.classList.remove('keys');
      this.onscrub(dayAt(event), false);
    });
    this.graph.addEventListener('pointermove', (event) => {
      if (this.graph.hasPointerCapture(event.pointerId)) this.onscrub(dayAt(event), false);
    });
    this.graph.addEventListener('lostpointercapture', (event) => this.onscrub(dayAt(event), true));
  }

  open(mission: Mission, accent: string): void {
    this.mission = mission;
    // Rounded up to a whole step, or the End key would stop just short of the end.
    this.scrub.max = String(Math.ceil(mission.days * 4) / 4);
    const { values, log } = mission.measure;
    const top = values.reduce((a, b) => Math.max(a, b), 1);
    const height = (v: number) => (log ? Math.log10(Math.max(v, 10) / 10) / Math.log10(top / 10) : v / top);
    const points: string[] = [];
    const steps = 400;
    for (let i = 0; i <= steps; i++) {
      const y = 98 - height(valueAt(mission.run, values, (i / steps) * mission.days)) * 92;
      points.push(`${((i / steps) * 1000).toFixed(1)} ${y.toFixed(2)}`);
    }
    const line = `M${points.join('L')}`;
    this.svg.innerHTML = `<path class="under" d="${line}L1000 100L0 100Z"/><path class="over" d="${line}"/>`;
    this.graph.style.setProperty('--accent', accent);
    this.ticks.replaceChildren(
      ...mission.marks.map(({ day, label }) => {
        const tick = document.createElement('span');
        tick.textContent = label;
        tick.style.left = `${(day / mission.days) * 100}%`;
        return tick;
      }),
    );
    get<HTMLElement>('#scale').hidden = !log;
  }

  update(day: number, held: boolean): void {
    const { mission } = this;
    this.graph.classList.toggle('held', held);
    this.head.style.transform = `translateX(${((day / mission.days) * 100).toFixed(3)}%)`;
    const text = `Day ${Math.floor(day + 1e-6)}`;
    const value = held
      ? 'On the plan'
      : `${km(valueAt(mission.run, mission.measure.values, day))} ${mission.measure.unit}`;
    if (this.dayText.textContent !== text) this.dayText.textContent = text;
    if (this.valueText.textContent !== value) this.valueText.textContent = value;
    this.scrub.value = String(day);
    this.scrub.setAttribute('aria-valuetext', `${text}, ${value}`);
  }

  button(playing: boolean, over: boolean): void {
    const state = playing ? 'pause' : over ? 'again' : 'play';
    if (state === this.state) return;
    this.state = state;
    this.play.setAttribute('aria-label', { pause: 'Pause', again: 'Play again', play: 'Play' }[state]);
    this.play.querySelector('path')!.setAttribute('d', ICONS[state]);
  }
}
