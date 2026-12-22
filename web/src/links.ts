import { MIN_SPEED, MISSIONS, tidy, type Launch } from './missions';
import type { PointName } from './physics/cr3bp';

export type Camera = 'behind' | 'probe' | 'above' | 'stars';
export const VIEWS: Camera[] = ['behind', 'probe', 'above', 'stars'];

/** Everything needed to open the app where someone else left it. */
export interface Place {
  run: string;
  launch?: Launch;
  view: Camera;
  held: boolean;
  day?: number;
}

export function toHash({ run, launch, view, held, day }: Place): string {
  const q = new URLSearchParams({ run });
  if (launch) {
    q.set('from', launch.from);
    q.set('push', String(launch.speed));
    q.set('toward', String(launch.toward));
  }
  if (view !== 'behind') q.set('view', view);
  if (held) q.set('held', '1');
  if (day !== undefined) q.set('day', day.toFixed(1));
  return `#${q}`;
}

/** Read a link. Anything missing or broken falls back to the opening scene. */
export function fromHash(hash: string): Place {
  const q = new URLSearchParams(hash.replace(/^#/, ''));
  const number = (name: string) => (q.get(name)?.trim() ? Number(q.get(name)) : Number.NaN);
  const run = q.get('run') ?? '';
  const view = VIEWS.find((v) => v === q.get('view')) ?? 'behind';
  const day = number('day');
  const place: Place = {
    run: MISSIONS.some((m) => m.id === run) ? run : 'relay',
    view,
    held: q.get('held') === '1',
    day: Number.isFinite(day) ? day : undefined,
  };
  if (run === 'own') {
    const launch = tidy({ from: q.get('from') as PointName, speed: number('push'), toward: number('toward') });
    place.run = 'own';
    place.launch = { ...launch, speed: Math.max(MIN_SPEED, launch.speed) };
  }
  return place;
}
