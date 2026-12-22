import type { Rig } from './scene/rig';

export interface Commands {
  /** Whether looking around is allowed right now. */
  free(): boolean;
  changed(): void;
  reset(): void;
  toggle(): void;
  camera(index: number): void;
}

const TURNS: Record<string, [number, number]> = {
  ArrowLeft: [-9, 0], ArrowRight: [9, 0], ArrowUp: [0, 7], ArrowDown: [0, -7],
};

/** Looking around by drag, pinch, wheel and keys. */
export function control(canvas: HTMLCanvasElement, rig: Rig, commands: Commands): void {
  const fingers = new Map<number, { x: number; y: number }>();

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    canvas.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.classList.add('held');
  });
  canvas.addEventListener('pointermove', (event) => {
    const was = fingers.get(event.pointerId);
    if (!was) return;
    const now = { x: event.clientX, y: event.clientY };
    fingers.set(event.pointerId, now);
    if (!commands.free()) return;
    if (fingers.size === 1) {
      rig.look((now.x - was.x) * 0.26, (now.y - was.y) * 0.22);
    } else {
      const other = [...fingers].find(([id]) => id !== event.pointerId)![1];
      const before = Math.hypot(was.x - other.x, was.y - other.y);
      if (before > 4) rig.magnify(Math.hypot(now.x - other.x, now.y - other.y) / before);
    }
    commands.changed();
  });
  const lift = (event: PointerEvent) => {
    fingers.delete(event.pointerId);
    if (!fingers.size) canvas.classList.remove('held');
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('lostpointercapture', lift);

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    if (!commands.free()) return;
    const step = event.deltaY * (event.deltaMode === 1 ? 16 : 1);
    rig.magnify(Math.exp(-step * (event.ctrlKey ? 0.01 : 0.0014)));
    commands.changed();
  }, { passive: false });
  canvas.addEventListener('dblclick', () => commands.free() && commands.reset());

  addEventListener('keydown', (event) => {
    const focus = document.activeElement;
    const elsewhere = focus && focus !== document.body && focus !== canvas;
    // Space has no job of its own on the timeline, so there it still plays and pauses.
    const space = event.key === ' ' && (!elsewhere || focus?.id === 'scrub');
    if ((elsewhere && !space) || event.metaKey || event.ctrlKey || event.altKey || !commands.free()) return;
    if (space) {
      if (!event.repeat) commands.toggle();
    }
    else if (TURNS[event.key]) rig.look(...TURNS[event.key]);
    else if (event.key === '+' || event.key === '=') rig.magnify(1.2);
    else if (event.key === '-') rig.magnify(1 / 1.2);
    else if (/^[1-4]$/.test(event.key)) commands.camera(Number(event.key) - 1);
    else return;
    event.preventDefault();
    commands.changed();
  });
}
