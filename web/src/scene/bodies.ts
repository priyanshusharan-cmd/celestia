import {
  AdditiveBlending, Mesh, RepeatWrapping, ShaderMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3,
  type Texture, type WebGLRenderer,
} from 'three';
import { EARTH_RADIUS, EARTH_X, MOON_RADIUS, MOON_X } from '../physics/cr3bp';

/** At true scale both bodies would be a few pixels wide, so they are enlarged. */
export const BODY_SCALE = 8;
export const EARTH_DRAWN = EARTH_RADIUS * BODY_SCALE;
export const MOON_DRAWN = MOON_RADIUS * BODY_SCALE;

const vertex = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vLocal;
  varying vec3 vWorld;
  void main() {
    vUv = uv;
    vLocal = normalize(position);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const earthFragment = /* glsl */ `
  uniform mat4 modelMatrix;
  uniform sampler2D uSurface;
  uniform sampler2D uClouds;
  uniform vec3 uSun;
  uniform float uShown;
  uniform float uDrift;
  varying vec2 vUv;
  varying vec3 vLocal;
  varying vec3 vWorld;
  void main() {
    vec3 n = normalize(mat3(modelMatrix) * vLocal);
    vec3 v = normalize(cameraPosition - vWorld);
    float facing = max(dot(n, v), 0.0);
    float light = dot(n, uSun);
    float day = smoothstep(-0.10, 0.22, light) * (0.18 + 0.82 * max(light, 0.0));

    vec3 ground = texture2D(uSurface, vUv).rgb;
    float cloud = texture2D(uClouds, vec2(vUv.x + uDrift, vUv.y)).r;
    float shade = texture2D(uClouds, vec2(vUv.x + uDrift - 0.0018, vUv.y - 0.0012)).r;
    float water = smoothstep(0.02, 0.10, ground.b - ground.r);

    vec3 h = normalize(uSun + v);
    float glint = pow(max(dot(n, h), 0.0), 60.0) * 0.55 * water * (1.0 - cloud);

    vec3 colour = ground * 1.55 * (1.0 - 0.45 * shade) * day + vec3(1.0, 0.94, 0.84) * glint * max(light, 0.0);
    colour = mix(colour, vec3(0.93, 0.95, 0.98) * day * 1.02, cloud * 0.94);

    // Air scatters blue toward the edge and warms along the line of sunset.
    float air = pow(1.0 - facing, 3.2);
    float lit = smoothstep(-0.22, 0.42, light);
    colour = mix(colour, vec3(0.20, 0.44, 0.92) * (0.25 + 0.85 * lit), air * 0.72 * lit);
    float dusk = smoothstep(-0.10, 0.04, light) * (1.0 - smoothstep(0.05, 0.30, light));
    colour += vec3(0.20, 0.12, 0.07) * dusk * 0.035;
    // Moonlight, just enough to feel the globe on its night side.
    colour += mix(ground, vec3(0.6), cloud * 0.8) * vec3(0.010, 0.014, 0.026);

    gl_FragColor = vec4(colour * uShown, 1.0);
    #include <colorspace_fragment>
  }
`;

const airFragment = /* glsl */ `
  uniform vec3 uSun;
  uniform vec3 uCentre;
  uniform float uRadius;
  uniform float uShown;
  varying vec3 vWorld;
  void main() {
    // How close this line of sight passes to the centre, in planet radii.
    vec3 ray = normalize(vWorld - cameraPosition);
    vec3 to = uCentre - cameraPosition;
    vec3 nearest = cameraPosition + ray * dot(to, ray) - uCentre;
    float miss = length(nearest) / uRadius;
    float glow = exp(-max(miss - 1.0, 0.0) * 46.0) * smoothstep(0.985, 1.004, miss);
    float lit = smoothstep(-0.30, 0.55, dot(normalize(nearest), uSun));
    gl_FragColor = vec4(vec3(0.16, 0.38, 0.95) * glow * lit * 0.78 * uShown, 1.0);
    #include <colorspace_fragment>
  }
`;

const moonFragment = /* glsl */ `
  uniform mat4 modelMatrix;
  uniform sampler2D uSurface;
  uniform sampler2D uRelief;
  uniform vec3 uSun;
  uniform float uShown;
  varying vec2 vUv;
  varying vec3 vLocal;
  varying vec3 vWorld;
  void main() {
    vec3 up = vLocal;
    vec3 east = normalize(vec3(-up.y, up.x, 1e-5));
    vec3 north = cross(up, east);
    vec3 relief = texture2D(uRelief, vUv).xyz * 2.0 - 1.0;
    vec3 bent = normalize(east * relief.x * 1.5 + north * relief.y * 1.5 + up * relief.z);
    vec3 n = normalize(mat3(modelMatrix) * bent);
    vec3 smooth_ = normalize(mat3(modelMatrix) * up);
    vec3 v = normalize(cameraPosition - vWorld);

    float sun = max(dot(n, uSun), 0.0) * smoothstep(-0.03, 0.07, dot(smooth_, uSun));
    float seen = max(dot(smooth_, v), 0.04);
    // Moon dust throws light back, so a full Moon looks flat, not ball-shaded.
    float dust = sun / (sun + seen + 1e-4) * 1.55;
    float shade = mix(sun, dust, 0.62);

    vec3 tone = texture2D(uSurface, vUv).rgb;
    vec3 colour = tone * shade * 1.42;
    // Earthlight on the side that faces home.
    colour += tone * vec3(0.0042, 0.0056, 0.0086) * (0.35 + max(-smooth_.x, 0.0));
    gl_FragColor = vec4(colour * uShown, 1.0);
    #include <colorspace_fragment>
  }
`;

function globe(radius: number, segments: number): SphereGeometry {
  // Poles along z, longitude zero along +x, matching the baked maps.
  const geometry = new SphereGeometry(radius, segments, segments / 2);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

export class Bodies {
  readonly earth: Mesh<SphereGeometry, ShaderMaterial>;
  readonly moon: Mesh<SphereGeometry, ShaderMaterial>;
  readonly air: Mesh<SphereGeometry, ShaderMaterial>;
  readonly sun = new Vector3(0, -1, 0);
  /** 0 to 1 as the globes fade in, once their pictures arrive. */
  readonly shown = { value: 0 };
  readonly ready: Promise<void>;
  private readonly load: (path: string, colour: boolean) => Promise<Texture>;

  constructor(private readonly renderer: WebGLRenderer) {
    const loader = new TextureLoader();
    const sharp = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.load = async (path, colour) => {
      const texture = await loader.loadAsync(`${import.meta.env.BASE_URL}textures/${path}.webp`);
      if (colour) texture.colorSpace = SRGBColorSpace;
      texture.wrapS = RepeatWrapping;
      texture.anisotropy = sharp;
      return texture;
    };

    this.earth = new Mesh(
      globe(EARTH_DRAWN, 96),
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: earthFragment,
        uniforms: { uSurface: { value: null }, uClouds: { value: null }, uSun: { value: this.sun }, uShown: this.shown, uDrift: { value: 0 } },
      }),
    );
    this.earth.position.x = EARTH_X;

    this.air = new Mesh(
      globe(EARTH_DRAWN * 1.12, 64),
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: airFragment,
        uniforms: { uSun: { value: this.sun }, uShown: this.shown, uCentre: { value: this.earth.position }, uRadius: { value: EARTH_DRAWN } },
        blending: AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.air.position.x = EARTH_X;

    this.moon = new Mesh(
      globe(MOON_DRAWN, 96),
      new ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: moonFragment,
        uniforms: { uSurface: { value: null }, uRelief: { value: null }, uSun: { value: this.sun }, uShown: this.shown },
      }),
    );
    this.moon.position.x = MOON_X;
    // The Moon keeps one face, longitude zero, turned to Earth.
    this.moon.rotation.z = Math.PI;

    this.earth.renderOrder = this.moon.renderOrder = 2;
    this.air.renderOrder = 3;

    this.ready = Promise.all(this.slots().map(async ({ name, colour, uniform }) => {
      uniform.value = await this.load(`small/${name}`, colour);
    })).then(() => {});
  }

  /** Swap in the full-size pictures one at a time, so that playback never stutters. */
  async sharpen(): Promise<void> {
    for (const { name, colour, uniform } of this.slots()) {
      const texture = await this.load(name, colour);
      await (texture.image as HTMLImageElement).decode();
      this.renderer.initTexture(texture);
      const small = uniform.value as Texture | null;
      uniform.value = texture;
      small?.dispose();
      await new Promise((next) => setTimeout(next, 120));
    }
  }

  private slots(): { name: string; colour: boolean; uniform: { value: unknown } }[] {
    const earth = this.earth.material.uniforms;
    const moon = this.moon.material.uniforms;
    return [
      { name: 'earth', colour: true, uniform: earth.uSurface },
      { name: 'clouds', colour: false, uniform: earth.uClouds },
      { name: 'moon', colour: true, uniform: moon.uSurface },
      { name: 'moon-normal', colour: false, uniform: moon.uRelief },
    ];
  }

  /** Place the sunlight, in the turning frame, for a given day. */
  update(day: number, omega: number): void {
    // Seen from a frame that turns with the Moon, the Sun goes round once a
    // synodic month. The offset puts half-lit globes at day 19 of the opening run.
    const perDay = (2 * Math.PI) / 365.25 - omega;
    const angle = -1.69 + perDay * (day - 19);
    // The Moon's orbit tilts 5 degrees to the ecliptic, the most the Sun can stand above it.
    this.sun.set(Math.cos(angle), Math.sin(angle), 0.09).normalize();
    // A true day per day would blur at normal playback speed, so the spin is
    // slowed. The note on screen says so.
    this.earth.rotation.z = -4.0 + day * 0.25;
    this.earth.material.uniforms.uDrift.value = day * 0.0022;
  }
}
