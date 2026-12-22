import { Matrix4, PerspectiveCamera, Vector3 } from 'three';

/** A camera position described so that any two can be blended, even straight down. */
export interface Pose {
  target: Vector3;
  /** Degrees round from +x, and up from the orbital plane. */
  azimuth: number;
  elevation: number;
  distance: number;
  /** Half the width and height that must fit on screen, measured at the target. */
  halfWidth: number;
  halfHeight: number;
  /** 0 turns with the Moon, 1 stays fixed to the stars. */
  stars: number;
}

export interface Area {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Placed {
  target: Vector3;
  azimuth: number;
  elevation: number;
  distance: number;
  focal: number;
  stars: number;
}

export interface Spot {
  x: number;
  y: number;
  /** Distance in front of the camera. Negative means behind it. */
  depth: number;
}

const ease = (x: number) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const turn = (from: number, to: number) => ((((to - from + 180) % 360) + 360) % 360) - 180;
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export class Rig {
  readonly camera = new PerspectiveCamera(40, 1, 0.002, 120);
  /** Where the camera is right now, after blending. */
  stars = 0;
  elevation = 0;
  distance = 1;
  /** Focal length in screen pixels. */
  focal = 1000;

  private from: Placed | null = null;
  private now: Placed | null = null;
  private progress = 1;
  private seconds = 1;
  private spin = 0;
  private tilt = 0;
  private zoom = 1;
  private wantSpin = 0;
  private wantTilt = 0;
  private wantZoom = 1;
  private frame: Area | null = null;
  private framed = true;
  private width = 1;
  private height = 1;
  private readonly basis = new Matrix4();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly back = new Vector3();
  private readonly point = new Vector3();

  get moving(): boolean {
    return (
      this.progress < 1 ||
      !this.framed ||
      Math.abs(this.spin - this.wantSpin) + Math.abs(this.tilt - this.wantTilt) > 0.01 ||
      Math.abs(this.zoom / this.wantZoom - 1) > 0.0005
    );
  }

  /** Screen pixels covered by one unit of length at the target. */
  get scale(): number {
    return this.focal / this.distance;
  }

  /** Begin a move to a new view from wherever the camera is now. Zero seconds is a cut. */
  depart(seconds: number): void {
    this.from = this.now;
    this.seconds = seconds;
    this.progress = seconds > 0 && this.from ? 0 : 1;
    this.spin = this.tilt = this.wantSpin = this.wantTilt = 0;
    this.zoom = this.wantZoom = 1;
  }

  /** Jump straight to the current free area, as after a window resize. */
  reframe(): void {
    this.frame = null;
  }

  look(right: number, up: number): void {
    this.wantSpin -= right;
    this.wantTilt += up;
  }

  magnify(factor: number): void {
    this.wantZoom = clamp(this.wantZoom * factor, 0.45, 7);
  }

  update(pose: Pose, dt: number, area: Area, width: number, height: number, turned: number): void {
    this.width = width;
    this.height = height;
    const settle = 1 - Math.exp(-dt * 14);
    this.wantTilt = clamp(this.wantTilt, -80 - pose.elevation, 90 - pose.elevation);
    this.spin = mix(this.spin, this.wantSpin, settle);
    this.tilt = mix(this.tilt, this.wantTilt, settle);
    this.zoom *= (this.wantZoom / this.zoom) ** settle;

    // When panels come and go, the scene slides over to its new centre.
    const slide = 1 - Math.exp(-dt * 5);
    const was = this.frame ?? area;
    const frame = {
      left: mix(was.left, area.left, slide),
      top: mix(was.top, area.top, slide),
      width: mix(was.width, area.width, slide),
      height: mix(was.height, area.height, slide),
    };
    this.framed =
      Math.abs(frame.left - area.left) + Math.abs(frame.top - area.top) +
      Math.abs(frame.width - area.width) + Math.abs(frame.height - area.height) < 0.5;
    this.frame = this.framed ? { ...area } : frame;

    const fit = pose.distance * Math.min(frame.width / 2 / pose.halfWidth, frame.height / 2 / pose.halfHeight);
    let at: Placed = {
      target: pose.target.clone(),
      azimuth: pose.azimuth + this.spin,
      elevation: pose.elevation + this.tilt,
      distance: pose.distance,
      focal: Math.max(1, fit * this.zoom),
      stars: pose.stars,
    };

    if (this.progress < 1 && this.from) {
      this.progress = Math.min(1, this.progress + dt / this.seconds);
      const s = ease(this.progress);
      const f = this.from;
      at = {
        target: f.target.clone().lerp(at.target, s),
        azimuth: f.azimuth + turn(f.azimuth, at.azimuth) * s,
        elevation: mix(f.elevation, at.elevation, s),
        distance: f.distance * (at.distance / f.distance) ** s,
        focal: f.focal * (at.focal / f.focal) ** s,
        stars: mix(f.stars, at.stars, s),
      };
    }
    this.now = at;
    this.stars = at.stars;
    this.elevation = at.elevation;
    this.distance = at.distance;
    this.focal = at.focal;

    // Turning back at the Moon's own rate keeps the camera still among the stars.
    const drift = turn(0, (-turned * 180) / Math.PI) * at.stars;
    const az = ((at.azimuth + drift) * Math.PI) / 180;
    const el = (at.elevation * Math.PI) / 180;
    this.back.set(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el));
    this.right.set(-Math.sin(az), Math.cos(az), 0);
    this.up.crossVectors(this.back, this.right);

    const { camera } = this;
    camera.position.copy(at.target).addScaledVector(this.back, at.distance);
    camera.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.right, this.up, this.back));
    // Close enough that a probe right in front of the camera is never cut away.
    camera.near = clamp(at.distance * 0.012, 0.0015, 0.01);
    camera.fov = (2 * Math.atan(height / 2 / at.focal) * 180) / Math.PI;
    camera.aspect = width / height;
    // Centre the view on the free part of the screen, not under the controls.
    camera.setViewOffset(
      width, height,
      width / 2 - (frame.left + frame.width / 2),
      height / 2 - (frame.top + frame.height / 2),
      width, height,
    );
    camera.updateMatrixWorld();
  }

  /** Where a place in the scene falls on screen, in CSS pixels. */
  project(place: Vector3): Spot {
    const p = this.point.copy(place).applyMatrix4(this.camera.matrixWorldInverse);
    const depth = -p.z;
    p.applyMatrix4(this.camera.projectionMatrix);
    return { x: ((p.x + 1) / 2) * this.width, y: ((1 - p.y) / 2) * this.height, depth };
  }
}

/** Widen a view just enough that a place sits comfortably inside it. */
export function contain(pose: Pose, place: Vector3): Pose {
  const az = (pose.azimuth * Math.PI) / 180;
  const el = (pose.elevation * Math.PI) / 180;
  const x = place.x - pose.target.x;
  const y = place.y - pose.target.y;
  const z = place.z - pose.target.z;
  const right = -Math.sin(az) * x + Math.cos(az) * y;
  const out = Math.cos(az) * x + Math.sin(az) * y;
  const up = Math.cos(el) * z - Math.sin(el) * out;
  const depth = Math.max(pose.distance * 0.2, pose.distance - Math.cos(el) * out - Math.sin(el) * z);
  const near = pose.distance / depth;
  const grow = Math.max(1, (Math.abs(right) * near) / (pose.halfWidth * 0.93), (Math.abs(up) * near) / (pose.halfHeight * 0.88));
  return { ...pose, halfWidth: pose.halfWidth * grow, halfHeight: pose.halfHeight * grow };
}

/** Describe an eye looking at a target. The half sizes are tangents of the view angle. */
export function poseFrom(eye: Vector3, target: Vector3, halfWidth: number, halfHeight: number): Pose {
  const d = eye.clone().sub(target);
  const distance = d.length();
  return {
    target: target.clone(),
    azimuth: (Math.atan2(d.y, d.x) * 180) / Math.PI,
    elevation: (Math.asin(d.z / distance) * 180) / Math.PI,
    distance,
    halfWidth: halfWidth * distance,
    halfHeight: halfHeight * distance,
    stars: 0,
  };
}
