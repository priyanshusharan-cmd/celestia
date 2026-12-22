import '@fontsource-variable/hanken-grotesk';
import './style.css';
import { Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { control } from './controls';
import { Deck } from './deck';
import { canFilm, Film } from './film';
import { Launcher } from './launch';
import { fromHash, toHash, VIEWS, type Camera } from './links';
import { Marks } from './marks';
import { LOWEST, MISSIONS, mission as ready, own, WHOLE_MAP, type Launch, type Mission, type Region } from './missions';
import { EARTH_X, MOON_X, OMEGA, positionAt, type PointName, type Run } from './physics/cr3bp';
import { Bodies, EARTH_DRAWN, MOON_DRAWN } from './scene/bodies';
import { Path } from './scene/path';
import { contain, poseFrom, Rig, type Area, type Pose } from './scene/rig';
import { Dot, Stars } from './scene/stars';
import { GROUND, Terrain } from './scene/terrain';

const BLUE = '#8fc0f5';
const WHITE = '#ffffff';
const ALL: PointName[] = ['L1', 'L2', 'L3', 'L4', 'L5'];
const NAMES: Record<Camera, { long: string; short: string }> = {
  behind: { long: 'Behind the Moon', short: 'Moon' },
  probe: { long: 'From the probe', short: 'Probe' },
  above: { long: 'From above', short: 'Map' },
  stars: { long: 'Fixed to the stars', short: 'Stars' },
};
/** The map with room to pull a probe back, leaning toward the side it starts from. */
const AIM_MAPS: Record<PointName, Region> = {
  L1: { x: 0.3, y: 0, halfWidth: 1.45, halfHeight: 1.42 },
  L2: { x: 0.34, y: 0, halfWidth: 1.45, halfHeight: 1.42 },
  L3: { x: -0.18, y: 0, halfWidth: 1.45, halfHeight: 1.42 },
  L4: { x: 0.08, y: 0.06, halfWidth: 1.45, halfHeight: 1.42 },
  L5: { x: 0.08, y: -0.06, halfWidth: 1.45, halfHeight: 1.42 },
};
const FILM_SECONDS = 18;
/** A run this close to its end, in days, counts as over. */
const NEARLY = 0.06;

const get = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function trouble(message: string): void {
  const box = get<HTMLElement>('#trouble');
  box.textContent = message;
  box.hidden = !message;
}

/** Evenly spaced samples of a run, kept for steering labels clear of the lines. */
function sample(run: Run, count: number): { place: Vector3; day: number }[] {
  const last = run.t.length - 1;
  return Array.from({ length: count }, (_, i) => {
    const j = Math.round((i / (count - 1)) * last);
    return { place: new Vector3(run.xyz[j * 3], run.xyz[j * 3 + 1], run.xyz[j * 3 + 2]), day: run.t[j] };
  });
}

function begin(): void {
  const canvas = get<HTMLCanvasElement>('#sky');
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    document.body.classList.replace('loading', 'broken');
    trouble('This browser can’t show 3D graphics. Turn on hardware acceleration, or open Celestia in a recent version of Chrome, Edge, Firefox or Safari.');
    return;
  }

  const scene = new Scene();
  const view = new Vector2(1, 1);
  const ratio = { value: 1 };
  const bodies = new Bodies(renderer);
  const terrain = new Terrain();
  const stars = new Stars(ratio);
  const probeDot = new Dot(ratio, WHITE, false);
  const planDot = new Dot(ratio, WHITE, true);
  const preview = new Path(1700, { color: WHITE, width: 2, ahead: 0.75, trail: 1 }, view);
  preview.visible = false;
  scene.add(stars, terrain, bodies.earth, bodies.air, bodies.moon, preview, planDot, probeDot);

  const rig = new Rig();
  const marks = new Marks(get('#marks'));
  const deck = new Deck();
  const launcher = new Launcher();
  const film = new Film();

  const stage = get<HTMLElement>('#stage');
  const caption = get<HTMLElement>('#caption');
  const title = get<HTMLElement>('#caption h2');
  const words = get<HTMLElement>('#caption p');
  const key = get<HTMLElement>('#key');
  const cameras = get<HTMLElement>('#cameras');
  const panel = get<HTMLFormElement>('#launch');
  const aimLayer = get<HTMLElement>('#aim');
  const speed = get<HTMLSelectElement>('#speed');
  const corrections = get<HTMLInputElement>('#hold');
  const reel = get<HTMLElement>('#reel');
  const news = get<HTMLElement>('#news');
  const menu = get<HTMLElement>('#runs');
  const pick = get<HTMLElement>('#pick');

  let mission: Mission = ready('relay');
  let main: Path | null = null;
  let plan: Path | null = null;
  let traced: { place: Vector3; day: number }[] = [];
  const lines: Vector3[] = [];
  const leaving: Path[] = [];
  let camera: Camera = 'behind';
  let day = 0;
  let playing = false;
  let aiming = false;
  /** 0 to 1 while a new orbit draws itself in. */
  let born = 1;
  /** Set while filming: days per second, then the pauses before and after, in seconds. */
  let filming: { pace: number; wait: number; tail: number; sized: boolean } | null = null;
  /** Whether the globes have their pictures yet. */
  let dressed = false;
  /** Something changed that needs one more frame. */
  let stale = true;
  let width = 1;
  let height = 1;
  let area: Area = { left: 0, top: 0, width: 1, height: 1 };
  /** The stretch of map on show, easing toward what the run needs. */
  let region: Region = { ...WHOLE_MAP };
  let settled = false;
  /** Where the keyboard was before launch mode or a film took over. */
  let before: HTMLElement | null = null;
  const at: [number, number, number] = [0, 0, 0];
  const probe = new Vector3();
  const planned = new Vector3();
  const earthAt = new Vector3(EARTH_X, 0, 0);
  const moonAt = new Vector3(MOON_X, 0, 0);

  const held = () => Boolean(mission.plan) && corrections.checked;
  const over = () => day >= mission.days - 1e-6;
  const sweep = () => (calm.matches ? 0 : 1.7);

  // ---- Views ----------------------------------------------------------------

  function straightDown({ x, y, halfWidth, halfHeight }: Region): Pose {
    const distance = Math.max(halfWidth, halfHeight) * 5;
    return { target: new Vector3(x, y, 0), azimuth: -90, elevation: 90, distance, halfWidth, halfHeight, stars: 0 };
  }

  /** Following the probe from a little behind and above, facing the nearer world. */
  function chase(): Pose {
    const to = mission.facing === 'moon' ? moonAt : earthAt;
    const radius = mission.facing === 'moon' ? MOON_DRAWN : EARTH_DRAWN;
    const out = probe.clone().sub(to);
    const reach = Math.max(out.length(), 1e-4);
    const back = 0.07 + 0.6 * reach;
    const eye = to.clone().addScaledVector(out, Math.max(reach + back, radius * 2.4) / reach);
    eye.z += 0.27 * back;
    return poseFrom(eye, to, 0.5, 0.36);
  }

  function pose(): Pose {
    if (aiming || camera === 'above') return straightDown(region);
    if (camera === 'behind') return contain(mission.behind(day, held()), probe);
    if (camera === 'probe') return chase();
    const r = mission.reach(day, held());
    return { target: new Vector3(), azimuth: -60, elevation: 48, distance: r * 3.6, halfWidth: r, halfHeight: r * 0.92, stars: 1 };
  }

  /** Ease the map toward the region it should show. */
  function survey(dt: number): void {
    const goal = aiming ? AIM_MAPS[launcher.launch.from] : mission.above(day, held());
    const pull = settled ? 1 - Math.exp(-dt * 5) : 1;
    let gap = 0;
    for (const side of ['x', 'y', 'halfWidth', 'halfHeight'] as const) {
      gap += Math.abs(goal[side] - region[side]);
      region[side] += (goal[side] - region[side]) * pull;
    }
    settled = true;
    if (gap > 0.002) stale = true;
  }

  function measure(): void {
    // The picture must not change size once a film has started.
    if (filming?.sized) return;
    const box = stage.getBoundingClientRect();
    area = { left: box.left, top: box.top, width: Math.max(box.width, 60), height: Math.max(box.height, 60) };
    stale = true;
  }

  function resize(): void {
    if (filming?.sized) return;
    width = innerWidth;
    height = innerHeight;
    // Films are kept to a size every player can handle. Video needs even sides.
    const scale = filming ? Math.min(devicePixelRatio, 1920 / Math.max(width, height)) : Math.min(devicePixelRatio, 2);
    const w = Math.max(2, 2 * Math.round((width * scale) / 2));
    const h = Math.max(2, 2 * Math.round((height * scale) / 2));
    renderer.setSize(w, h, false);
    ratio.value = w / width;
    view.set(width, height);
    measure();
  }

  // ---- State ----------------------------------------------------------------

  function play(on: boolean): void {
    if (on && over()) day = 0;
    playing = on;
    stale = true;
    remember();
  }

  function look(next: Camera): void {
    const same = next === camera;
    camera = next;
    rig.depart(calm.matches ? 0 : same ? 0.7 : 1.7);
    for (const button of cameras.children) {
      button.setAttribute('aria-pressed', String((button as HTMLElement).dataset.camera === camera));
    }
    stale = true;
    remember();
  }

  function draft(next: Mission): void {
    const { run } = next;
    main = new Path(
      run.t.length,
      next.plan ? { color: BLUE, width: 2.3, ahead: 0.36, trail: 0.85 } : { color: WHITE, width: 2.1, ahead: 0.32, trail: 0.62 },
      view,
    ).trace(run.t, run.xyz);
    scene.add(main);
    traced = sample(run, 260);
    if (!next.plan) return;

    // Repeat the lap so that it also covers the run in the view fixed to the stars.
    const { lap, lapDays } = next.plan;
    const laps = Math.ceil(next.days / lapDays);
    const each = Math.floor(lap.t.length / 3);
    const t: number[] = [];
    const xyz: number[] = [];
    for (let i = 0; i <= laps * each; i++) {
      const j = (i % each) * 3;
      t.push(Math.floor(i / each) * lapDays + lap.t[j]);
      xyz.push(lap.xyz[j * 3], lap.xyz[j * 3 + 1], lap.xyz[j * 3 + 2]);
    }
    plan = new Path(t.length, { color: WHITE, width: 2.3, ahead: 1, trail: 1 }, view).trace(t, xyz);
    plan.renderOrder = 6;
    scene.add(plan);
    traced.push(...sample(lap, 90));
  }

  function open(next: Mission, from?: number): void {
    if (main) leaving.push(main);
    if (plan) leaving.push(plan);
    main = plan = null;
    mission = next;
    if (camera !== 'above') settled = false;
    draft(mission);

    probeDot.paint(mission.plan ? BLUE : WHITE);
    terrain.material.uniforms.uEnergy.value = mission.energy > LOWEST ? mission.energy : 0;
    day = clamp(from ?? (calm.matches ? mission.still : mission.openAt), 0, mission.days);
    if (day > mission.days - NEARLY) day = mission.days;
    speed.value = String(mission.speed);
    corrections.closest('label')!.hidden = !mission.plan;
    const first = cameras.firstElementChild!;
    first.querySelector('.long')!.textContent = mission.plan ? NAMES.behind.long : 'Whole system';
    first.querySelector('.short')!.textContent = mission.plan ? NAMES.behind.short : 'System';
    label();
    for (const item of get('#list').children) {
      item.setAttribute('aria-current', String((item as HTMLElement).dataset.run === mission.id));
    }
    deck.open(mission, mission.plan ? BLUE : WHITE);
    born = calm.matches ? 1 : 0;
    stale = true;
    if (!calm.matches) {
      caption.animate(
        [{ opacity: 0, filter: 'blur(5px)' }, { opacity: 1, filter: 'blur(0)' }],
        { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' },
      );
    }
  }

  /** Say in the menu button what is on screen. */
  function label(): void {
    const name = aiming ? 'New launch' : (MISSIONS.find((m) => m.id === mission.id)?.name ?? 'Your launch');
    pick.querySelector('span')!.textContent = name;
  }

  /** Put the keyboard back where it was before a mode took over. */
  function refocus(): void {
    const target = before?.isConnected && before.offsetParent ? before : pick;
    before = null;
    target.focus({ preventScroll: true });
  }

  function aim(on: boolean): void {
    if (on === aiming) return;
    if (on) before = document.activeElement as HTMLElement | null;
    aiming = on;
    if (camera !== 'above') settled = false;
    playing = false;
    document.body.classList.toggle('aiming', on);
    panel.hidden = aimLayer.hidden = !on;
    cameras.hidden = caption.hidden = on;
    preview.visible = on;
    label();
    if (on) {
      if (mission.launch) launcher.set(mission.launch);
      sketch();
      panel.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
    } else {
      launcher.drop();
      terrain.material.uniforms.uEnergy.value = mission.energy > LOWEST ? mission.energy : 0;
    }
    rig.depart(sweep());
    measure();
  }

  function sketch(): void {
    preview.trace(launcher.preview.t, launcher.preview.xyz);
    stale = true;
  }

  function fire(launch: Launch): void {
    open(own(launch));
    camera = 'above';
    aim(false);
    look('above');
    before = null;
    canvas.focus({ preventScroll: true });
    play(true);
  }

  // ---- Links ----------------------------------------------------------------

  function address(withDay: boolean): string {
    return toHash({ run: mission.id, launch: mission.launch, view: camera, held: held(), day: withDay ? day : undefined });
  }

  function remember(): void {
    if (aiming || filming) return;
    try {
      history.replaceState(null, '', address(!playing));
    } catch {
      // Safari refuses after about a hundred changes in a short time. The next one will do.
    }
  }

  function restore(): void {
    const place = fromHash(location.hash);
    camera = place.view;
    corrections.checked = place.held;
    open(place.launch ? own(place.launch) : ready(place.run), place.day);
    look(camera);
  }

  function say(button: HTMLButtonElement, text: string): void {
    const label = (button.dataset.label ??= button.textContent!);
    button.textContent = text;
    news.textContent = text;
    setTimeout(() => (button.textContent = label), 1800);
  }

  async function copy(button: HTMLButtonElement): Promise<void> {
    const url = new URL(address(true), location.href).href;
    try {
      await navigator.clipboard.writeText(url);
      say(button, 'Copied');
    } catch {
      history.replaceState(null, '', url);
      say(button, 'Copy it from the address bar');
    }
  }

  // ---- Film -----------------------------------------------------------------

  function roll(): void {
    if (!canFilm || filming || aiming) return;
    before = document.activeElement as HTMLElement | null;
    filming = { pace: mission.days / FILM_SECONDS, wait: 1.1, tail: 0.9, sized: false };
    document.body.classList.add('filming');
    reel.hidden = false;
    playing = false;
    day = 0;
    resize();
    filming.sized = true;
    news.textContent = 'Recording the run from the start.';
    // There is nothing to save until the recording starts, a moment from now.
    get<HTMLButtonElement>('#cut').disabled = true;
    reel.focus({ preventScroll: true });
  }

  function wrap(keep: boolean): void {
    if (!filming) return;
    film.stop(keep);
    filming = null;
    playing = false;
    document.body.classList.remove('filming');
    reel.hidden = true;
    resize();
    refocus();
    remember();
  }

  function saved(file: Blob | null, extension: string): void {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `celestia-${mission.id}.${extension}`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    news.textContent = 'Film saved to your downloads.';
  }

  function shoot(dt: number): void {
    const f = filming!;
    stale = true;
    if (f.wait > 0) {
      f.wait -= dt;
      if (f.wait > 0) return;
      try {
        film.start(canvas, saved);
        get<HTMLButtonElement>('#cut').disabled = false;
      } catch {
        wrap(false);
        trouble('This browser couldn’t record the film. Try a recent version of Chrome, Edge or Safari.');
        setTimeout(() => trouble(''), 7000);
      }
    } else if (!over()) {
      day = Math.min(mission.days, day + dt * f.pace);
    } else if ((f.tail -= dt) <= 0) {
      wrap(true);
    }
  }

  // ---- Every frame ----------------------------------------------------------

  function advance(dt: number): void {
    if (filming) return shoot(dt);
    if (!playing) return;
    day = Math.min(mission.days, day + dt * Number(speed.value));
    if (over()) play(false);
  }

  function ground(map: number): void {
    const { uniforms } = terrain.material;
    terrain.visible = map > 0.001;
    uniforms.uShow.value = map;
    uniforms.uCentre.value.set(region.x, region.y);
    // A film fills its whole frame. Otherwise the map melts away before it reaches the words.
    const full = (Math.hypot(width, height) / 2 / rig.scale) * 1.6;
    uniforms.uRadius.value = filming ? full : Math.max(region.halfWidth, region.halfHeight) * 1.45;
    uniforms.uHatch.value = rig.scale / 12;
    if (aiming) uniforms.uEnergy.value = launcher.energy > LOWEST ? launcher.energy : 0;
  }

  function orbits(dt: number, map: number): void {
    born = Math.min(1, born + dt / 1.5);
    const grown = 1 - (1 - born) ** 3;
    for (const path of [main, plan, preview, ...leaving]) {
      if (!path) continue;
      const u = path.material.uniforms;
      u.uNow.value = path === preview ? -1 : day;
      u.uStars.value = rig.stars;
      u.uDepth.value = rig.distance;
      u.uCasing.value = map;
    }
    // A repeating loop turns into a tangle halfway between the two frames, so it fades across.
    const veil = mission.plan ? smooth(0, 0.1, rig.stars) * (1 - smooth(0.9, 1, rig.stars)) : 0;
    if (main) {
      main.visible = !aiming;
      main.limit(grown);
      main.material.uniforms.uAlpha.value = (held() ? 0.34 : 1) * (1 - veil);
    }
    if (plan) {
      plan.visible = !aiming;
      const laps = Math.ceil(mission.days / mission.plan!.lapDays);
      plan.limit(rig.stars > 0.05 ? grown : grown / laps);
      plan.material.uniforms.uAlpha.value = 1 - veil;
    }
    for (let i = leaving.length - 1; i >= 0; i--) {
      const alpha = leaving[i].material.uniforms.uAlpha;
      alpha.value -= dt / 0.35;
      if (alpha.value > 0 && !aiming) continue;
      scene.remove(leaving[i]);
      leaving[i].dispose();
      leaving.splice(i, 1);
    }
  }

  function draw(dt: number): void {
    positionAt(mission.run, day, at);
    probe.set(...at);
    if (mission.plan) {
      positionAt(mission.plan.lap, day % mission.plan.lapDays, at);
      planned.set(...at);
      if (held()) probe.copy(planned);
    }

    const turned = OMEGA * day;
    survey(dt);
    rig.update(pose(), dt, area, width, height, turned);
    // The ground appears only once the camera is nearly overhead, by button or by hand.
    const map = smooth(62, 86, rig.elevation) * (1 - rig.stars);

    if (dressed && bodies.shown.value < 1) {
      bodies.shown.value = Math.min(1, bodies.shown.value + dt / 0.9);
      stale = true;
    }
    bodies.update(day, OMEGA);
    stars.rotation.z = -turned % (Math.PI * 2);
    stars.material.uniforms.uDim.value = 1 - 0.8 * map;
    ground(map);
    orbits(dt, map);

    // Seen from far off the planned loop is a speck, and marking it only makes clutter.
    const speck = rig.stars < 0.5 && 0.21 * rig.scale < 60;
    probeDot.visible = !aiming;
    probeDot.position.copy(probe);
    planDot.visible =
      Boolean(mission.plan) && !held() && !aiming && !speck && camera !== 'probe' && planned.distanceTo(probe) * rig.scale > 9;
    planDot.position.copy(planned);

    renderer.render(scene, rig.camera);

    const onMap = map > 0.5;
    const free = camera !== 'probe' || aiming;
    lines.length = 0;
    if (!aiming) {
      for (const { place, day: when } of traced) {
        const a = rig.stars * OMEGA * (when - day);
        const [c, s] = [Math.cos(a), Math.sin(a)];
        lines.push(new Vector3(place.x * c - place.y * s, place.x * s + place.y * c, place.z));
      }
    }
    marks.update({
      rig,
      area,
      // While aiming, the handle and its arrow already mark the starting point.
      show: aiming ? ALL.filter((name) => name !== launcher.launch.from) : !free || rig.stars > 0.3 ? [] : onMap ? ALL : speck ? [] : mission.points,
      probe,
      plan: planDot.visible ? planned : null,
      lines,
    });
    if (aiming) launcher.update(rig, Math.min(area.width, area.height));

    if (key.hidden === onMap) key.hidden = !onMap;
    const text = mission.caption(day, { map: onMap, held: held() });
    if (title.textContent !== text.title) title.textContent = text.title;
    if (words.textContent !== text.body) words.textContent = text.body;
    deck.update(day, held());
    deck.button(playing, over());
  }

  let last = performance.now();
  function frame(now: number): void {
    const dt = clamp((now - last) / 1000, 0, 0.1);
    last = now;
    advance(dt);
    if (!stale && !playing && !rig.moving && born >= 1 && !leaving.length) return;
    stale = false;
    draw(dt);
  }

  // ---- Controls -------------------------------------------------------------

  /** After a mouse or finger press, give the keys back to the scene, so Space plays and pauses. */
  function release(event: MouseEvent): void {
    if (event.detail) canvas.focus({ preventScroll: true });
  }

  for (const id of VIEWS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.camera = id;
    button.innerHTML = `<span class="long">${NAMES[id].long}</span><span class="short">${NAMES[id].short}</span>`;
    button.addEventListener('click', (event) => {
      look(id);
      release(event);
    });
    cameras.append(button);
  }
  for (const { id, name, summary } of MISSIONS) {
    const item = document.createElement('button');
    item.type = 'button';
    item.dataset.run = id;
    item.innerHTML = `<b>${name}</b><span>${summary}</span>`;
    item.addEventListener('click', (event) => {
      menu.hidePopover();
      aim(false);
      open(ready(id));
      look(camera);
      play(!calm.matches);
      pick.focus({ preventScroll: true });
      release(event);
    });
    get('#list').append(item);
  }
  get<HTMLElement>('#strip').style.background = `linear-gradient(90deg, ${GROUND.map(
    (hex, i) => `${hex} ${(i / GROUND.length) * 100}% ${((i + 1) / GROUND.length) * 100}%`,
  ).join(', ')})`;

  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-do]')) {
    if (button.dataset.do === 'film' && !canFilm) button.hidden = true;
    button.addEventListener('click', () => {
      if (button.dataset.do === 'link') return void copy(button);
      if (menu.matches(':popover-open')) menu.hidePopover();
      aim(false);
      roll();
    });
  }
  menu.addEventListener('toggle', () => {
    const box = pick.getBoundingClientRect();
    menu.style.left = `${Math.max(16, Math.min(box.left, innerWidth - menu.offsetWidth - 16))}px`;
    menu.style.top = `${box.bottom + 8}px`;
  });

  get('#own').addEventListener('click', () => aim(true));
  get('#cancel').addEventListener('click', () => {
    aim(false);
    refocus();
  });
  launcher.onchange = sketch;
  launcher.onlaunch = () => aiming && fire({ ...launcher.launch });
  get('#cut').addEventListener('click', () => wrap(film.rolling));
  get('#scrap').addEventListener('click', () => wrap(false));

  get('#play').addEventListener('click', () => play(!playing));
  deck.onscrub = (to, final) => {
    playing = false;
    day = clamp(to, 0, mission.days);
    stale = true;
    if (final) remember();
  };
  corrections.addEventListener('change', () => {
    stale = true;
    remember();
  });

  control(canvas, rig, {
    free: () => !aiming && !filming,
    changed: () => (stale = true),
    reset: () => look(camera),
    toggle: () => play(!playing),
    camera: (i) => look(VIEWS[i]),
  });
  addEventListener('keydown', (event) => {
    // The menu closes itself on Escape. One press should not also leave the mode behind it.
    if (event.key !== 'Escape' || menu.matches(':popover-open')) return;
    if (filming) wrap(false);
    else if (aiming) {
      aim(false);
      refocus();
    }
  });

  addEventListener('resize', () => {
    rig.reframe();
    resize();
  });
  new ResizeObserver(measure).observe(stage);
  addEventListener('hashchange', () => {
    wrap(false);
    aim(false);
    playing = false;
    restore();
    play(!calm.matches && !over());
  });
  document.addEventListener('visibilitychange', () => film.pause(document.hidden));
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => (stale = true));

  // ---- Opening --------------------------------------------------------------

  resize();
  restore();
  if (!calm.matches) {
    // Start a little further out and higher, then settle in.
    draw(0);
    const first = pose();
    const wide = { halfWidth: first.halfWidth * 1.22, halfHeight: first.halfHeight * 1.22 };
    rig.depart(0);
    rig.update({ ...first, ...wide, azimuth: first.azimuth - 13, elevation: Math.min(90, first.elevation + 9) }, 0, area, width, height, OMEGA * day);
    rig.depart(3.2);
    play(!over());
  }
  renderer.setAnimationLoop(frame);
  document.body.classList.remove('loading');

  bodies.ready.then(
    () => {
      dressed = stale = true;
      const thrifty = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
      if (thrifty || Math.max(innerWidth, innerHeight) * devicePixelRatio < 1800 || innerWidth < 900) return;
      // Wait out the opening move. The light pictures stay if the full ones cannot be had.
      setTimeout(() => bodies.sharpen().then(() => (stale = true), () => {}), 3600);
    },
    () => trouble('The pictures of the Earth and Moon didn’t load. Check your connection and reload the page.'),
  );
}

begin();
