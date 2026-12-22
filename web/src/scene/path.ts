import {
  Color, DoubleSide, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Float32BufferAttribute,
  Mesh, ShaderMaterial, Vector2,
} from 'three';
import { OMEGA } from '../physics/cr3bp';

const vertex = /* glsl */ `
  attribute vec4 aBefore;
  attribute vec4 aFrom;
  attribute vec4 aTo;
  attribute vec4 aAfter;
  uniform float uStars;
  uniform float uNow;
  uniform float uAhead;
  uniform float uOmega;
  uniform float uWidth;
  uniform float uDepth;
  uniform vec2 uView;
  varying float vDay;
  varying float vSide;
  varying float vHalf;

  // uStars blends from the frame that turns with the Moon to one fixed to the stars.
  vec3 place(vec4 p) {
    float a = uStars * uOmega * (p.w - uNow);
    float c = cos(a), s = sin(a);
    return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
  }
  vec4 clip(vec4 p) { return projectionMatrix * viewMatrix * vec4(place(p), 1.0); }

  void main() {
    vec4 a = clip(aFrom);
    vec4 b = clip(aTo);
    vec4 here = position.x < 0.5 ? a : b;
    vDay = position.x < 0.5 ? aFrom.w : aTo.w;
    if (a.w < 0.004 || b.w < 0.004) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      return;
    }
    vec4 before = clip(aBefore);
    vec4 after = clip(aAfter);
    vec2 half_ = uView * 0.5;
    vec2 pa = a.xy / a.w * half_;
    vec2 pb = b.xy / b.w * half_;
    vec2 along = pb - pa;
    along = length(along) > 1e-4 ? normalize(along) : vec2(1.0, 0.0);
    vec2 other = position.x < 0.5
      ? pa - (before.w > 0.004 ? before.xy / before.w * half_ : pa - along)
      : (after.w > 0.004 ? after.xy / after.w * half_ : pb + along) - pb;
    other = length(other) > 1e-4 ? normalize(other) : along;
    vec2 tangent = along + other;
    // At a cusp the path doubles back and has no shared direction.
    tangent = length(tangent) > 0.35 ? normalize(tangent) : along;
    vec2 normal = vec2(-tangent.y, tangent.x);
    float stretch = 1.0 / max(dot(normal, vec2(-along.y, along.x)), 0.5);

    float nearness = clamp(uDepth / here.w, 0.62, 1.2);
    // The part still to come is drawn finer than the part already flown.
    vHalf = uWidth * 0.5 * nearness * (vDay > uNow && uAhead < 0.6 ? 0.62 : 1.0);
    float reach = vHalf + 2.5;
    vSide = position.y * reach;
    here.xy += normal * position.y * reach * stretch / half_ * here.w;
    gl_Position = here;
  }
`;

const fragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uNow;
  uniform float uAhead;
  uniform float uTrail;
  uniform float uAlpha;
  uniform float uCasing;
  uniform float uEnd;
  varying float vDay;
  varying float vSide;
  varying float vHalf;
  void main() {
    float d = abs(vSide);
    float core = 1.0 - smoothstep(vHalf - 0.5, vHalf + 0.6, d);
    float casing = (1.0 - smoothstep(vHalf + 1.0, vHalf + 2.4, d)) * uCasing;
    float age = uNow - vDay;
    float fade = uAhead < 0.6 ? 1.0 - smoothstep(uEnd * 0.86, uEnd, vDay) : 1.0;
    float strength = age >= 0.0 ? mix(uTrail, 1.0, exp(-age * 0.10)) : uAhead * fade;
    float alpha = max(core * strength, casing * 0.6 * step(0.0, age)) * uAlpha;
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(uColor * (core * strength / max(core * strength, casing * 0.6 + 1e-4)), alpha);
    #include <colorspace_fragment>
  }
`;

export interface PathStyle {
  color: string;
  width: number;
  /** Strength of the part the probe has not reached yet. */
  ahead: number;
  /** Strength the trail fades down to behind the probe. */
  trail: number;
}

/** A line of constant screen width whose vertices know their time. */
export class Path extends Mesh<InstancedBufferGeometry, ShaderMaterial> {
  private segments = 1;
  private readonly buffer: InstancedInterleavedBuffer;

  /** `room` is the most points the line will ever hold. */
  constructor(room: number, style: PathStyle, view: Vector2) {
    const geometry = new InstancedBufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 0, 2, 3]);
    const buffer = new InstancedInterleavedBuffer(new Float32Array((room + 2) * 4), 4, 1);
    ['aBefore', 'aFrom', 'aTo', 'aAfter'].forEach((name, i) => {
      geometry.setAttribute(name, new InterleavedBufferAttribute(buffer, 4, i * 4));
    });
    geometry.instanceCount = 0;

    super(
      geometry,
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        uniforms: {
          uColor: { value: new Color(style.color) },
          uWidth: { value: style.width },
          uAhead: { value: style.ahead },
          uTrail: { value: style.trail },
          uAlpha: { value: 1 },
          uCasing: { value: 0 },
          uDepth: { value: 1 },
          uNow: { value: 0 },
          uEnd: { value: 1 },
          uStars: { value: 0 },
          uOmega: { value: OMEGA },
          uView: { value: view },
        },
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
      }),
    );
    this.buffer = buffer;
    this.frustumCulled = false;
    this.renderOrder = 5;
  }

  /** Replace the whole line. */
  trace(t: ArrayLike<number>, xyz: ArrayLike<number>): this {
    const n = t.length;
    const data = this.buffer.array as Float32Array;
    for (let i = 0; i < n + 2; i++) {
      const j = Math.min(n - 1, Math.max(0, i - 1));
      data[i * 4] = xyz[j * 3];
      data[i * 4 + 1] = xyz[j * 3 + 1];
      data[i * 4 + 2] = xyz[j * 3 + 2];
      data[i * 4 + 3] = t[j];
    }
    this.buffer.needsUpdate = true;
    this.material.uniforms.uEnd.value = t[n - 1];
    this.segments = n - 1;
    this.geometry.instanceCount = this.segments;
    return this;
  }

  /** Draw only the first part of the line, as a fraction of its length. */
  limit(fraction: number): void {
    this.geometry.instanceCount = Math.max(1, Math.round(this.segments * fraction));
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
