import Phaser from 'phaser';
import { TILE, VIEW_H, VIEW_W } from './config';
import type { Vec } from './combat/Battle';
import { DEPTH } from './depth';
import { inPuddle, PUDDLE_SQUASH, type Puddle } from './world/ground';

const SCALE = 0.5;
const SHEET = { w: 384, h: 256 };
/** Share of the sheet that the painted shape fills. */
const FILL = 0.8;
const MAX_RIPPLES = 14;
const RIPPLE_S = 1.3;
/** Reflections are a little shorter than the things they show. */
const MIRROR = -0.88;
const TALLEST = 560;

/** `uWater` holds the depth of standing water in alpha, and red for water or blue for ice. `uMirror` holds everything near it, upside down. */
const FRAGMENT = `
#pragma phaserTemplate(shaderName)
precision highp float;
uniform sampler2D uMirror;
uniform sampler2D uWater;
uniform sampler2D uHaze;
uniform vec2 uScroll;
uniform float uTime;
uniform float uRain;
uniform vec3 uSky;
uniform vec3 uDeep;
uniform vec2 uLight;
uniform vec4 uRipple[${MAX_RIPPLES}];
varying vec2 outTexCoord;
const vec2 VIEW = vec2(${VIEW_W}.0, ${VIEW_H}.0);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

vec2 ring(vec2 to, float age, float strength) {
  float d = length(to) + 0.001;
  float wave = d - age * 150.0;
  return (to / d) * sin(wave * 0.17) * exp(-abs(wave) * 0.045) * strength * (1.0 - age / ${RIPPLE_S});
}

void main() {
  vec2 uv = outTexCoord;
  vec4 water = texture2D(uWater, uv);
  if (water.a < 0.02) discard;
  float ice = water.b / water.a;
  vec2 world = uScroll + vec2(uv.x, 1.0 - uv.y) * VIEW;
  world.y /= 0.7;

  vec2 bend = vec2(sin(world.y * 0.045 + uTime * 1.1) + sin(world.x * 0.03 - uTime * 0.7), sin(world.x * 0.04 + uTime * 0.9)) * 0.1;
  for (int i = 0; i < ${MAX_RIPPLES}; i++) {
    vec4 r = uRipple[i];
    if (r.w > 0.0) bend += ring(world - vec2(r.x, r.y / 0.7), r.z, r.w);
  }
  if (uRain > 0.02) {
    for (int k = 0; k < 2; k++) {
      vec2 grid = world / 74.0 + float(k) * 0.5;
      vec2 cell = floor(grid);
      float beat = uTime * 1.25 + hash(cell + float(k) * 17.0) * 9.0;
      vec2 seed = cell + floor(beat) * 3.7;
      if (hash(seed + 5.0) < uRain) {
        vec2 at = (cell + 0.25 + 0.5 * vec2(hash(seed), hash(seed + 2.0)) - float(k) * 0.5) * 74.0;
        bend += ring((world - at) * 2.1, fract(beat) * 0.9, 0.55);
      }
    }
  }
  bend *= 1.0 - ice * 0.94;

  float depth = smoothstep(0.04, 0.55, water.a);
  vec2 shift = bend * vec2(0.0075, 0.013);
  vec4 mirror = texture2D(uMirror, uv + shift) * 0.4;
  mirror += texture2D(uMirror, uv + shift * 1.5 + vec2(0.0011, 0.0)) * 0.3;
  mirror += texture2D(uMirror, uv + shift * 0.6 - vec2(0.0011, 0.0)) * 0.3;

  // The roof of the cave drifts by in the water, slower than the ground.
  float haze = texture2D(uHaze, fract(uScroll * vec2(0.00042, -0.0006) + vec2(uv.x * 1.2, uv.y * 0.7) + bend * 0.02 + uTime * 0.003)).a;
  // Water takes the colour of the region, but never so much that it looks like mud.
  vec3 tone = mix(uSky, vec3(0.2, 0.34, 0.42), 0.42);
  vec3 colour = mix(uDeep, tone, 0.06 + haze * haze * 0.6);
  // The lantern of the wanderer runs down the water in a broken line.
  vec2 beam = (world * vec2(1.0, 0.7) - uLight) / vec2(15.0, 190.0) + bend * vec2(1.3, 0.05);
  float streak = exp(-beam.x * beam.x) * smoothstep(-0.05, 0.12, beam.y) * exp(-beam.y * 2.0);
  colour += vec3(0.3, 0.46, 0.44) * streak * (0.5 + 0.5 * sin(world.y * 0.16 + bend.y * 9.0 + uTime * 1.6)) * (1.0 - ice * 0.6);
  // Thin caustic lines, where slow waves cross.
  float web = abs(sin(world.x * 0.026 + sin(world.y * 0.021 + uTime * 0.6) * 1.8 + bend.x * 2.0) + sin(world.y * 0.034 - uTime * 0.5 + sin(world.x * 0.017) * 2.0));
  colour += tone * (1.0 - smoothstep(0.0, 0.16, web)) * 0.2 * (1.0 - ice);
  colour = mix(colour, tone * 0.55 + vec3(0.16, 0.2, 0.26), ice * 0.5);
  colour = colour * (1.0 - mirror.a * 0.86) + mirror.rgb * mix(0.82, 0.5, ice);
  float glint = pow(max(0.0, bend.x * 0.75 + bend.y * 0.75), 2.0);
  colour += tone * glint * 0.8;
  colour += vec3(0.8, 0.9, 1.0) * ice * smoothstep(0.985, 1.0, sin(world.x * 0.021 + sin(world.y * 0.03) * 2.4)) * 0.22;

  // A thin bright line where water meets the ground.
  float shore = smoothstep(0.04, 0.13, water.a) * (1.0 - smoothstep(0.13, 0.32, water.a));
  colour += tone * shore * 0.3;
  float alpha = mix(0.0, 0.93, smoothstep(0.03, 0.2, water.a)) * mix(0.75, 1.0, depth);
  gl_FragColor = vec4(colour * alpha, alpha);
}`;

const rgb = (hex: number, k = 1) => [((hex >> 16) & 255) / 255 * k, ((hex >> 8) & 255) / 255 * k, (hex & 255) / 255 * k];

type Standing = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;

/** Puddles that show what stands next to them. Everything sorted by its feet is mirrored without being told. */
export class Water {
  private readonly shape: Phaser.Textures.DynamicTexture;
  private readonly mirror: Phaser.Textures.DynamicTexture;
  private readonly stamp: Phaser.GameObjects.Image;
  private readonly pool: Phaser.GameObjects.Image[] = [];
  private readonly surface: Phaser.GameObjects.Shader;
  private readonly ripples = new Float32Array(MAX_RIPPLES * 4);
  private next = 0;
  private puddles: Puddle[] = [];
  private readonly look = { time: 0, rain: 0, sky: rgb(0x446688), deep: rgb(0x050a12), scroll: [0, 0], light: [0, 0] };

  constructor(private readonly scene: Phaser.Scene) {
    const layer = (key: string) => {
      if (scene.textures.exists(key)) scene.textures.remove(key);
      const texture = scene.textures.addDynamicTexture(key, VIEW_W * SCALE, VIEW_H * SCALE)!;
      texture.camera.setZoom(SCALE);
      return texture;
    };
    this.shape = layer('water-shape');
    this.mirror = layer('water-mirror');
    this.stamp = new Phaser.GameObjects.Image(scene, 0, 0, 'puddle');
    this.surface = scene.add.shader({
      name: 'water',
      fragmentSource: FRAGMENT,
      setupUniforms: (set: (name: string, value: unknown) => void) => {
        const { time, rain, sky, deep, scroll, light } = this.look;
        set('uMirror', 0);
        set('uWater', 1);
        set('uHaze', 2);
        set('uTime', time);
        set('uRain', rain);
        set('uSky', sky);
        set('uDeep', deep);
        set('uLight', light);
        set('uScroll', scroll);
        set('uRipple[0]', this.ripples);
      },
    }, VIEW_W / 2, VIEW_H / 2, VIEW_W, VIEW_H, ['water-mirror', 'water-shape', 'fog']).setScrollFactor(0).setDepth(DEPTH.water);
  }

  /** `x` and `y` are in pixels. Ice does not count, because it does not splash. */
  wet(x: number, y: number): boolean {
    return this.puddles.some((p) => !p.ice && inPuddle(p, x / TILE, y / TILE));
  }

  ripple({ x, y }: Vec, strength: number): void {
    this.ripples.set([x, y, 0, strength], this.next * 4);
    this.next = (this.next + 1) % MAX_RIPPLES;
  }

  /** Call it last, when everything stands where it will be drawn. */
  update(time: number, seconds: number, camera: Phaser.Cameras.Scene2D.Camera, puddles: Puddle[], rain: number, sky: number, deep: number, light: Vec): void {
    this.puddles = puddles;
    for (let i = 0; i < MAX_RIPPLES; i++) {
      this.ripples[i * 4 + 2] += seconds;
      if (this.ripples[i * 4 + 2] > RIPPLE_S) this.ripples[i * 4 + 3] = 0;
    }
    const { scrollX, scrollY } = camera;
    const seen = puddles.filter((p) => {
      const x = p.x * TILE - scrollX;
      const y = p.y * TILE - scrollY;
      const reach = p.size * TILE * 1.3;
      return x > -reach && x < VIEW_W + reach && y > -reach && y < VIEW_H + reach;
    });
    this.surface.setVisible(seen.length > 0);
    if (!seen.length) return;
    Object.assign(this.look, { time: time / 1000, rain, sky: rgb(sky), deep: rgb(deep, 1.6), scroll: [scrollX, scrollY], light: [light.x, light.y] });

    for (const texture of [this.shape, this.mirror]) {
      texture.camera.setScroll(scrollX + (VIEW_W * (1 - SCALE)) / 2, scrollY + (VIEW_H * (1 - SCALE)) / 2);
      texture.clear();
    }
    for (const p of seen) {
      const width = (p.size * 2 * TILE) / FILL;
      this.stamp.setFrame(p.variant).setFlipX(p.flip).setTint(p.ice ? 0x0000ff : 0xff0000).setPosition(p.x * TILE, p.y * TILE)
        .setScale(width / SHEET.w, (width * PUDDLE_SQUASH) / SHEET.h);
      this.shape.draw(this.stamp).render();
    }
    this.reflect(seen);
  }

  private reflect(seen: Puddle[]): void {
    const near = (this.scene.children.list as Standing[]).filter((o) => {
      // North of the start, y is negative, and so is its share of the depth.
      if (Math.abs(o.depth - DEPTH.sorted) > 0.4 || !o.visible || !o.frame || !('setFlipX' in o)) return false;
      const half = o.displayWidth / 2;
      return seen.some((p) => Math.abs(p.x * TILE - o.x) < p.size * TILE + half && (p.y + p.size) * TILE > o.y - 30 && (p.y - p.size) * TILE < o.y + Math.min(TALLEST, o.displayHeight));
    }).sort((a, b) => a.depth - b.depth);
    near.forEach((o, i) => {
      const image = (this.pool[i] ??= new Phaser.GameObjects.Image(this.scene, 0, 0, 'glow'));
      image.setTexture(o.texture.key, o.frame.name).setOrigin(o.originX, o.originY).setFlipX(o.flipX).setPosition(o.x, o.y)
        .setScale(o.scaleX, o.scaleY * MIRROR).setRotation(-o.rotation).setAlpha(o.alpha).setTint(o.tintTopLeft).setTintMode(o.tintMode).setBlendMode(o.blendMode);
      this.mirror.draw(image);
    });
    this.mirror.render();
  }
}
