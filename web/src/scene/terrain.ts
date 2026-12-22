import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import { field, MU, POINTS } from '../physics/cr3bp';

const at = (name: keyof typeof POINTS) => field(...POINTS[name]);

/** Energy steps, lowest first, and the colour of the ground between them. */
export const LEVELS = [2.9925, at('L3'), 3.05, 3.1, at('L2'), at('L1'), 3.42, 4, 5.4, 9];
export const GROUND = [
  '#4a7197', '#3f6286', '#345271', '#2a425b', '#223446',
  '#2f3f45', '#33302e', '#453528', '#5c4027', '#774d28', '#93602f',
];

const fragment = /* glsl */ `
  uniform float uMu;
  uniform float uLevels[10];
  uniform vec3 uGround[11];
  uniform float uEnergy;
  uniform float uShow;
  uniform vec2 uCentre;
  uniform float uRadius;
  uniform float uHatch;
  varying vec2 vPlace;

  void main() {
    vec2 p = vPlace;
    float away = length(p - uCentre) / uRadius;
    // The map spreads out from its centre as it appears, and melts into the dark at its rim.
    float mask = (1.0 - smoothstep(0.58, 1.0, away)) * (1.0 - smoothstep(uShow * 1.35 - 0.35, uShow * 1.35, away));

    vec2 a = p - vec2(-uMu, 0.0);
    vec2 b = p - vec2(1.0 - uMu, 0.0);
    float r1 = max(length(a), 1e-4), r2 = max(length(b), 1e-4);
    float c = 2.0 * ((1.0 - uMu) / r1 + uMu / r2) + dot(p, p);
    vec2 slope = 2.0 * (p - (1.0 - uMu) * a / (r1 * r1 * r1) - uMu * b / (r2 * r2 * r2));
    float w = max(fwidth(c), 1e-6);
    float across = (p.x + p.y) * uHatch;
    float soft = fwidth(across) * 2.0;
    if (mask < 0.003) discard;

    vec3 ground = uGround[0];
    float line = 0.0;
    for (int i = 0; i < 10; i++) {
      ground = mix(ground, uGround[i + 1], smoothstep(uLevels[i] - w * 0.6, uLevels[i] + w * 0.6, c));
      line = max(line, 1.0 - smoothstep(0.4, 1.3, abs(c - uLevels[i]) / w));
    }

    // Low light from the upper left, over a height that flattens in the deep wells.
    float squash = 1.0 / ((c - 2.62) * (c - 2.62));
    vec3 n = normalize(vec3(slope * squash * 0.34, 1.0));
    float light = dot(n, normalize(vec3(-0.55, 0.55, 0.63))) / 0.63;
    ground *= clamp(0.38 + 0.62 * light, 0.56, 1.45);
    ground += line * vec3(0.05);

    if (uEnergy > 0.0) {
      float shut = 1.0 - smoothstep(uEnergy - w, uEnergy + w, c);
      float stripe = abs(fract(across) - 0.5) * 2.0;
      float hatch = 1.0 - smoothstep(0.20 - soft, 0.20 + soft, stripe);
      ground = mix(ground, ground * 0.42 + vec3(0.11, 0.12, 0.13) * hatch, shut);
      float wall = 1.0 - smoothstep(0.9, 2.1, abs(c - uEnergy) / w);
      ground = mix(ground, vec3(0.88), wall * 0.92);
    }
    gl_FragColor = vec4(ground, mask * smoothstep(0.0, 0.25, uShow));
    #include <colorspace_fragment>
  }
`;

/** The energy field drawn as ground, with the part a probe cannot enter hatched. */
export class Terrain extends Mesh<PlaneGeometry, ShaderMaterial> {
  constructor() {
    super(
      new PlaneGeometry(12, 12),
      new ShaderMaterial({
        vertexShader: /* glsl */ `
          varying vec2 vPlace;
          void main() {
            vPlace = position.xy;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: fragment,
        uniforms: {
          uMu: { value: MU },
          uLevels: { value: LEVELS },
          uGround: { value: GROUND.map((hex) => new Color(hex)) },
          uEnergy: { value: 0 },
          uShow: { value: 0 },
          uCentre: { value: new Vector2() },
          uRadius: { value: 1.5 },
          uHatch: { value: 60 },
        },
        transparent: true,
        depthWrite: false,
      }),
    );
    this.renderOrder = 1;
    this.frustumCulled = false;
  }
}
