import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, Points, ShaderMaterial } from 'three';

/** Small repeatable random number generator, so the sky is the same every time. */
function random(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Stars extends Points<BufferGeometry, ShaderMaterial> {
  /** `ratio` is device pixels per CSS pixel, shared so one change reaches every dot. */
  constructor(ratio: { value: number }) {
    const next = random(20);
    const place: number[] = [];
    const look: number[] = [];
    for (let i = 0; i < 2600; i++) {
      const z = next() * 2 - 1;
      const a = next() * Math.PI * 2;
      const r = Math.sqrt(1 - z * z);
      place.push(r * Math.cos(a) * 60, r * Math.sin(a) * 60, z * 60);
      // Many faint stars and very few bright ones, as in the real sky.
      look.push(Math.min(1, 0.055 / (next() ** 0.75 + 0.05)), next() - 0.5);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(place, 3));
    geometry.setAttribute('aLook', new Float32BufferAttribute(look, 2));
    super(
      geometry,
      new ShaderMaterial({
        vertexShader: /* glsl */ `
          attribute vec2 aLook;
          uniform float uRatio;
          varying vec3 vColor;
          void main() {
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = (1.3 + aLook.x * 1.5) * uRatio;
            vColor = (vec3(1.0) + vec3(0.30, 0.0, -0.36) * aLook.y) * (0.07 + aLook.x * 0.8);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uDim;
          varying vec3 vColor;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 2.0;
            gl_FragColor = vec4(vColor * (1.0 - smoothstep(0.25, 1.0, d)) * uDim, 1.0);
            #include <colorspace_fragment>
          }
        `,
        uniforms: { uRatio: ratio, uDim: { value: 1 } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.frustumCulled = false;
  }
}

/** A dot of constant size on screen that globes can still hide. */
export class Dot extends Points<BufferGeometry, ShaderMaterial> {
  constructor(ratio: { value: number }, color: string, hollow: boolean) {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
    super(
      geometry,
      new ShaderMaterial({
        vertexShader: /* glsl */ `
          uniform float uRatio;
          void main() {
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = 24.0 * uRatio;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          uniform float uHollow;
          uniform float uRatio;
          void main() {
            float d = length(gl_PointCoord - 0.5) * 24.0;
            float soft = 0.6 / uRatio;
            float rim = 1.0 - smoothstep(8.6 - soft, 8.6 + soft, d);
            float fill = 1.0 - smoothstep(6.4 - soft, 6.4 + soft, d);
            float hole = uHollow * (1.0 - smoothstep(4.2 - soft, 4.2 + soft, d));
            if (rim < 0.01) discard;
            gl_FragColor = vec4(uColor * fill * (1.0 - hole), rim);
            #include <colorspace_fragment>
          }
        `,
        uniforms: {
          uRatio: ratio,
          uColor: { value: null },
          uHollow: { value: hollow ? 1 : 0 },
        },
        transparent: true,
        depthWrite: false,
      }),
    );
    this.paint(color);
    this.frustumCulled = false;
    this.renderOrder = hollow ? 7 : 8;
  }

  paint(color: string): void {
    this.material.uniforms.uColor.value = new Color(color);
  }
}
