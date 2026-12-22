import '@fontsource-variable/hanken-grotesk';
import './style.css';
import { Scene, Vector2, Vector3, WebGLRenderer } from 'three';
import { Deck } from './deck';
import { canFilm, Film } from './film';
import { Launcher } from './launch';
import { Marks } from './marks';
import { LOWEST, MISSIONS, mission as ready, own, tidy, WHOLE_MAP, type Launch, type Mission, type Region } from './missions';
import { EARTH_X, MOON_X, OMEGA, positionAt, type PointName } from './physics/cr3bp';
import { Bodies, EARTH_DRAWN, MOON_DRAWN } from './scene/bodies';
import { Path } from './scene/path';
import { hold as keep, poseFrom, Rig, type Area, type Pose } from './scene/rig';
import { Dot, Stars } from './scene/stars';
import { GROUND, Terrain } from './scene/terrain';

type Camera = 'behind' | 'probe' | 'above' | 'stars';
const CAMERAS: { id: Camera; long: string; short: string }[] = [
  { id: 'behind', long: 'Behind the Moon', short: 'Moon' },
  { id: 'probe', long: 'From the probe', short: 'Probe' },
  { id: 'above', long: 'From above', short: 'Map' },
  { id: 'stars', long: 'Fixed to the stars', short: 'Stars' },
];
const BLUE = '#8fc0f5';
const WHITE = '#ffffff';
const ALL: PointName[] = ['L1', 'L2', 'L3', 'L4', 'L5'];
const FILM_SECONDS = 18;
/** The map with room round the edges to pull a probe back. */
const AIM_MAP: Region = { x: 0.08, y: 0, halfWidth: 1.45, halfHeight: 1.42 };

const get = <T extends Element>(selector: string) => document.querySelector<T>(selector)!;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const sweep = () => (calm.matches ? 0 : 1.7);

function trouble(message: string): void {
  const box = get<HTMLElement>('#trouble');
  box.textContent = message;
  box.hidden = false;
}

function begin(): void {
  const canvas = get<HTMLCanvasElement>('#sky');
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch {
    document.body.classList.remove('loading');
    trouble('This browser can’t show 3D graphics. Turn on hardware acceleration, or open Celestia in a recent version of Chrome, Edge, Firefox or Safari.');
    return;
  }

  const scene = new Scene();
  const view = new Vector2(1, 1);
  const ratio = { value: 1 };
  const bodies = new Bodies(renderer);
  const terrain = new Terrain();
  const stars = new Stars(1);
  const probeDot = new Dot(1, WHITE, false);
  const planDot = new Dot(1, WHITE, true);
  for (const dotted of [stars, probeDot, planDot]) dotted.material.uniforms.uRatio = ratio;
  const preview = new Path(1700, { color: WHITE, width: 2, ahead: 0.72, trail: 1 }, view);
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
  const hold = get<HTMLInputElement>('#hold');
  const holdRow = hold.closest('label')!;
  const reel = get<HTMLElement>('#reel');
  const news = get<HTMLElement>('#news');
  const menu = get<HTMLElement>('#runs');

  let mission: Mission = ready('relay');
  let main: Path | null = null;
  let plan: Path | null = null;
  const leaving: Path[] = [];
  let camera: Camera = 'behind';
  let day = 0;
  let playing = false;
  let aiming = false;
  /** 0 to 1 while a new orbit draws itself in. */
  let born = 1;
  /** Seconds left to linger on the last frame of a film, or null when not filming. */
  let filming: { pace: number; wait: number; tail: number } | null = null;
  let stale = true;
  let width = 1;
  let height = 1;
  let area: Area = { left: 0, top: 0, width: 1, height: 1 };
  /** The stretch of map on show, easing toward what the run needs. */
  let region: Region = { ...WHOLE_MAP };
  let settled = false;
  const at: [number, number, number] = [0, 0, 0];
  const probe = new Vector3();
  const planned = new Vector3();
  const earthAt = new Vector3(EARTH_X, 0, 0);
  const moonAt = new Vector3(MOON_X, 0, 0);

  const held = () => Boolean(mission.plan) && hold.checked;

  // ---- Views ----------------------------------------------------------------

  function over({ x, y, halfWidth, halfHeight }: Region): Pose {
    const distance = Math.max(halfWidth, halfHeight) * 5;
    return { target: new Vector3(x, y, 0), azimuth: -90, elevation: 90, distance, halfWidth, halfHeight, stars: 0 };
  }

  function pose(): Pose {
    if (aiming || camera === 'above') return over(region);
    if (camera === 'behind') return keep(mission.behind(day, held()), probe);
    if (camera === 'stars') {
      const r = mission.reach(day, held());
      return { target: new Vector3(), azimuth: -60, elevation: 48, distance: r * 3.6, halfWidth: r, halfHeight: r * 0.92, stars: 1 };
    }
    // Just behind the probe, looking past it at the nearer world.
    const to = mission.facing === 'moon' ? moonAt : earthAt;
    const radius = mission.facing === 'moon' ? MOON_DRAWN : EARTH_DRAWN;
    const out = probe.clone().sub(to);
    const reach = out.length();
    out.multiplyScalar(Math.max(reach + 0.035, radius * 2) / reach);
    const eye = to.clone().add(out);
    eye.z += 0.012;
    return poseFrom(eye, to, 0.52, 0.4);
  }

  function survey(dt: number): void {
    const goal = aiming ? AIM_MAP : mission.above(day, held());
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
    const box = stage.getBoundingClientRect();
    area = { left: box.left, top: box.top, width: Math.max(box.width, 60), height: Math.max(box.height, 60) };
    stale = true;
  }

  function resize(): void {
    width = innerWidth;
    height = innerHeight;
    // Films are kept to a size every player can handle. Video needs even sides.
    const scale = filming ? Math.min(devicePixelRatio, 1920 / Math.max(width, height)) : Math.min(devicePixelRatio, 2);
    const w = Math.max(2, 2 * Math.round((width * scale) / 2));
    const h = Math.max(2, 2 * Math.round((height * scale) / 2));
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    ratio.value = w / width;
    view.set(width, height);
    measure();
  }

  // ---- State ----------------------------------------------------------------

  function play(on: boolean): void {
    if (on && day >= mission.days - 1e-6) day = 0;
    playing = on;
    stale = true;
    if (!on) remember();
  }

  function seek(to: number): void {
    day = clamp(to, 0, mission.days);
    stale = true;
  }

  function look(name: Camera): void {
    if (name === camera && !aiming) {
      rig.depart(calm.matches ? 0 : 0.7);
    } else {
      camera = name;
      rig.depart(sweep());
    }
    for (const button of cameras.children) {
      button.setAttribute('aria-pressed', String((button as HTMLElement).dataset.camera === camera));
    }
    stale = true;
    remember();
  }

  function open(next: Mission, from?: number): void {
    if (main) leaving.push(main);
    if (plan) leaving.push(plan);
    plan = null;
    mission = next;
    if (camera !== 'above') settled = false;

    const { run } = mission;
    main = new Path(
      run.t.length,
      mission.plan ? { color: BLUE, width: 2.5, ahead: 0.2, trail: 0.85 } : { color: WHITE, width: 2.3, ahead: 0.17, trail: 0.62 },
      view,
    ).trace(run.t, run.xyz);
    scene.add(main);
    if (mission.plan) {
      // Repeat the lap so that it also covers the run in the view fixed to the stars.
      const { lap, lapDays } = mission.plan;
      const laps = Math.ceil(mission.days / lapDays);
      const each = Math.floor(lap.t.length / 3);
      const t: number[] = [];
      const xyz: number[] = [];
      for (let i = 0; i <= laps * each; i++) {
        const j = (i % each) * 3;
        t.push(Math.floor(i / each) * lapDays + lap.t[j]);
        xyz.push(lap.xyz[j * 3], lap.xyz[j * 3 + 1], lap.xyz[j * 3 + 2]);
      }
      plan = new Path(t.length, { color: WHITE, width: 2.7, ahead: 1, trail: 1 }, view).trace(t, xyz);
      plan.renderOrder = 6;
      scene.add(plan);
    }

    probeDot.paint(mission.plan ? BLUE : WHITE);
    terrain.material.uniforms.uEnergy.value = mission.energy > LOWEST ? mission.energy : 0;
    day = clamp(from ?? (calm.matches ? mission.still : mission.openAt), 0, mission.days);
    speed.value = String(mission.speed);
    holdRow.hidden = !mission.plan;
    get('#pick span').textContent = MISSIONS.find((m) => m.id === mission.id)?.name ?? 'Your launch';
    for (const item of get('#list').children) {
      item.setAttribute('aria-current', String((item as HTMLElement).dataset.run === mission.id));
    }
    deck.open(mission, mission.plan ? BLUE : WHITE);
    born = calm.matches ? 1 : 0;
    stale = true;
    if (!calm.matches) {
      caption.animate([{ opacity: 0, filter: 'blur(5px)' }, { opacity: 1, filter: 'blur(0)' }], { duration: 420, easing: 'cubic-bezier(.2,.7,.2,1)' });
    }
  }

  function aim(on: boolean): void {
    aiming = on;
    if (camera !== 'above') settled = false;
    playing = false;
    document.body.classList.toggle('aiming', on);
    panel.hidden = aimLayer.hidden = !on;
    cameras.hidden = caption.hidden = on;
    if (on) {
      if (mission.launch) launcher.set(mission.launch);
      sketch();
      panel.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
    }
    preview.visible = on;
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
    play(true);
    canvas.focus({ preventScroll: true });
  }

  // ---- Links ----------------------------------------------------------------

  function address(withDay: boolean): string {
    const q = new URLSearchParams({ run: mission.id });
    if (mission.launch) {
      q.set('from', mission.launch.from);
      q.set('push', String(mission.launch.speed));
      q.set('toward', String(mission.launch.toward));
    }
    if (camera !== 'behind') q.set('view', camera);
    if (held()) q.set('held', '1');
    if (withDay) q.set('day', day.toFixed(1));
    return `#${q}`;
  }

  function remember(): void {
    if (!aiming && !filming) history.replaceState(null, '', address(!playing));
  }

  function restore(): void {
    const q = new URLSearchParams(location.hash.slice(1));
    const wanted = q.get('view') as Camera;
    camera = CAMERAS.some((c) => c.id === wanted) ? wanted : 'behind';
    hold.checked = q.get('held') === '1';
    const from = q.has('day') ? Number.parseFloat(q.get('day')!) : NaN;
    const next =
      q.get('run') === 'own'
        ? own(tidy({ from: q.get('from') as PointName, speed: Number(q.get('push')), toward: Number(q.get('toward')) }))
        : ready(q.get('run') ?? 'relay');
    open(next, Number.isFinite(from) ? from : undefined);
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
    filming = { pace: mission.days / FILM_SECONDS, wait: 1.1, tail: 0.9 };
    document.body.classList.add('filming');
    reel.hidden = false;
    playing = false;
    day = 0;
    resize();
    get<HTMLElement>('#cut').focus();
  }

  function wrap(keep: boolean): void {
    if (!filming) return;
    if (film.rolling) film.stop(keep);
    filming = null;
    playing = false;
    document.body.classList.remove('filming');
    reel.hidden = true;
    resize();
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

  // ---- Every frame ----------------------------------------------------------

  function advance(dt: number): void {
    if (filming) {
      if (filming.wait > 0) {
        filming.wait -= dt;
        if (filming.wait <= 0) film.start(canvas, saved);
      } else if (day < mission.days) day = Math.min(mission.days, day + dt * filming.pace);
      else if ((filming.tail -= dt) <= 0) wrap(true);
      stale = true;
      return;
    }
    if (!playing) return;
    day = Math.min(mission.days, day + dt * Number(speed.value));
    if (day >= mission.days) play(false);
  }

  function draw(dt: number): void {
    const { run } = mission;
    positionAt(run, day, at);
    probe.set(...at);
    if (mission.plan) {
      positionAt(mission.plan.lap, day % mission.plan.lapDays, at);
      planned.set(...at);
      if (held()) probe.copy(planned);
    }

    const turned = OMEGA * day;
    survey(dt);
    rig.update(pose(), dt, area, width, height, turned);
    const map = smooth(42, 78, rig.elevation) * (1 - rig.stars);

    bodies.update(day, OMEGA);
    stars.rotation.z = -turned % (Math.PI * 2);
    stars.material.uniforms.uDim.value = 1 - 0.8 * map;

    const ground = terrain.material.uniforms;
    terrain.visible = map > 0.001;
    ground.uShow.value = map;
    ground.uCentre.value.set(region.x, region.y);
    ground.uRadius.value = Math.max(region.halfWidth, region.halfHeight) * 1.45;
    ground.uHatch.value = rig.scale / 12;
    if (aiming) ground.uEnergy.value = launcher.energy > LOWEST ? launcher.energy : 0;

    born = Math.min(1, born + dt / 1.5);
    const grown = 1 - (1 - born) ** 3;
    for (const path of [main, plan, preview]) {
      if (!path) continue;
      const u = path.material.uniforms;
      u.uNow.value = path === preview ? -1 : day;
      u.uStars.value = rig.stars;
      u.uDepth.value = rig.distance;
      u.uCasing.value = map;
    }
    if (main) {
      main.visible = !aiming;
      main.limit(grown);
      main.material.uniforms.uAlpha.value = held() ? 0.34 : 1;
    }
    if (plan) {
      plan.visible = !aiming;
      const laps = Math.ceil(mission.days / mission.plan!.lapDays);
      plan.limit(rig.stars > 0.002 ? grown : grown / laps);
    }
    for (let i = leaving.length - 1; i >= 0; i--) {
      const path = leaving[i];
      const alpha = path.material.uniforms.uAlpha;
      alpha.value -= dt / 0.35;
      if (alpha.value > 0 && !aiming) continue;
      scene.remove(path);
      path.dispose();
      leaving.splice(i, 1);
    }

    const near = camera === 'probe' && !aiming;
    probeDot.visible = !aiming;
    probeDot.position.copy(probe);
    planDot.visible = Boolean(mission.plan) && !held() && !aiming && !near && planned.distanceTo(probe) * rig.scale > 9;
    planDot.position.copy(planned);

    renderer.render(scene, rig.camera);
    marks.update(
      rig,
      near || rig.stars > 0.5 ? [] : map > 0.4 || aiming ? ALL : mission.points,
      probe,
      planDot.visible ? planned : null,
    );
    if (aiming) launcher.update(rig, Math.min(area.width, area.height));

    const showKey = map > 0.5;
    if (key.hidden === showKey) key.hidden = !showKey;
    const text = mission.caption(day, { map: showKey, held: held() });
    if (title.textContent !== text.title) title.textContent = text.title;
    if (words.textContent !== text.body) words.textContent = text.body;
    deck.update(day, held());
    deck.button(playing, day >= mission.days - 1e-6);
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

  for (const { id, long, short } of CAMERAS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.camera = id;
    button.innerHTML = `<span class="long">${long}</span><span class="short">${short}</span>`;
    button.addEventListener('click', () => look(id));
    cameras.append(button);
  }
  for (const { id, name, summary } of MISSIONS) {
    const item = document.createElement('button');
    item.type = 'button';
    item.dataset.run = id;
    item.innerHTML = `<b>${name}</b><span>${summary}</span>`;
    item.addEventListener('click', () => {
      menu.hidePopover();
      if (aiming) aim(false);
      open(ready(id));
      look(camera);
      play(!calm.matches);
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
      menu.hidePopover();
      if (aiming) aim(false);
      roll();
    });
  }
  menu.addEventListener('toggle', () => {
    const box = get('#pick').getBoundingClientRect();
    menu.style.left = `${Math.min(box.left, innerWidth - menu.offsetWidth - 16)}px`;
    menu.style.top = `${box.bottom + 8}px`;
  });

  get('#own').addEventListener('click', () => aim(true));
  get('#cancel').addEventListener('click', () => {
    aim(false);
    get<HTMLElement>('#own').focus();
  });
  launcher.onchange = sketch;
  launcher.onlaunch = () => fire({ ...launcher.launch });
  get('#cut').addEventListener('click', () => wrap(film.rolling));
  get('#scrap').addEventListener('click', () => wrap(false));

  get('#play').addEventListener('click', () => play(!playing));
  deck.onscrub = (to, final) => {
    playing = false;
    seek(to);
    if (final) remember();
  };
  hold.addEventListener('change', () => {
    stale = true;
    remember();
  });

  const fingers = new Map<number, { x: number; y: number }>();
  canvas.addEventListener('pointerdown', (event) => {
    canvas.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.classList.add('held');
  });
  canvas.addEventListener('pointermove', (event) => {
    const was = fingers.get(event.pointerId);
    if (!was || aiming) return;
    const now = { x: event.clientX, y: event.clientY };
    if (fingers.size === 1) {
      rig.look((now.x - was.x) * 0.26, (now.y - was.y) * 0.22);
    } else {
      const other = [...fingers].find(([id]) => id !== event.pointerId)![1];
      const before = Math.hypot(was.x - other.x, was.y - other.y);
      if (before > 4) rig.magnify(Math.hypot(now.x - other.x, now.y - other.y) / before);
    }
    fingers.set(event.pointerId, now);
    stale = true;
  });
  const lift = (event: PointerEvent) => {
    fingers.delete(event.pointerId);
    if (!fingers.size) canvas.classList.remove('held');
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (aiming) return;
    const lines = event.deltaMode === 1 ? 16 : 1;
    rig.magnify(Math.exp(-event.deltaY * lines * (event.ctrlKey ? 0.01 : 0.0014)));
    stale = true;
  }, { passive: false });
  canvas.addEventListener('dblclick', () => !aiming && look(camera));

  addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (filming) wrap(false);
      else if (aiming) aim(false);
      return;
    }
    const focus = document.activeElement;
    const free = !focus || focus === document.body || focus === canvas;
    if (!free || event.metaKey || event.ctrlKey || event.altKey || aiming || filming) return;
    const steps: Record<string, [number, number]> = { ArrowLeft: [-9, 0], ArrowRight: [9, 0], ArrowUp: [0, 7], ArrowDown: [0, -7] };
    if (event.key === ' ') play(!playing);
    else if (steps[event.key]) rig.look(...steps[event.key]);
    else if (event.key === '+' || event.key === '=') rig.magnify(1.2);
    else if (event.key === '-') rig.magnify(1 / 1.2);
    else if (/^[1-4]$/.test(event.key)) look(CAMERAS[Number(event.key) - 1].id);
    else return;
    event.preventDefault();
    stale = true;
  });

  addEventListener('resize', () => {
    rig.reframe();
    resize();
  });
  new ResizeObserver(measure).observe(stage);
  addEventListener('hashchange', () => {
    if (aiming) aim(false);
    restore();
    play(!calm.matches);
  });
  canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
  canvas.addEventListener('webglcontextrestored', () => (stale = true));

  // ---- Opening --------------------------------------------------------------

  resize();
  restore();
  if (!calm.matches) {
    // Start a little further out and higher, then settle in.
    const first = pose();
    rig.depart(0);
    rig.update({ ...first, azimuth: first.azimuth - 26, elevation: Math.min(90, first.elevation + 13), halfWidth: first.halfWidth * 1.5, halfHeight: first.halfHeight * 1.5 }, 0, area, width, height, OMEGA * day);
    rig.depart(3.4);
  }
  const reveal = () => {
    document.body.classList.remove('loading');
    last = performance.now();
    born = calm.matches ? 1 : 0;
    stale = true;
    play(!calm.matches);
    renderer.setAnimationLoop(frame);
  };
  bodies.ready.then(reveal, () => {
    reveal();
    trouble('The pictures of the Earth and Moon didn’t load. Check your connection and reload the page.');
  });
}

begin();
