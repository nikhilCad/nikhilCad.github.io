export type Weights = [number, number, number, number, number, number];
export type Weather = 'drizzle' | 'still' | 'ash' | 'snow' | 'storm' | 'neon';

export interface Biome {
  name: string;
  rock: number;
  floor: number;
  fog: number;
  dark: number;
  glow: number;
  /** Strength of the darkness at the screen edges. Snow gives back a little light. */
  gloom: number;
  weather: Weather;
}

export const BIOMES: [Biome, Biome, Biome, Biome, Biome, Biome] = [
  { name: 'Verdant Hollow', rock: 0x96ecdc, floor: 0x74d2c8, fog: 0x2f8f8a, dark: 0x020c14, glow: 0x7dffd8, gloom: 0.95, weather: 'drizzle' },
  { name: 'Violet Deep', rock: 0xb4a0ff, floor: 0x9c88ea, fog: 0x5a48c0, dark: 0x080414, glow: 0xb48cff, gloom: 1, weather: 'still' },
  { name: 'Ember Reach', rock: 0xffb48c, floor: 0xe89a78, fog: 0xa85a34, dark: 0x100608, glow: 0xffb060, gloom: 1, weather: 'ash' },
  { name: 'Pale Barrow', rock: 0xc4d6f6, floor: 0xa4c4f4, fog: 0x6088c4, dark: 0x050b1a, glow: 0xd4eaff, gloom: 0.8, weather: 'snow' },
  { name: 'Drowned Parish', rock: 0xb2ba94, floor: 0xa8ae74, fog: 0x4c6048, dark: 0x070a06, glow: 0xb8c48a, gloom: 1, weather: 'storm' },
  { name: 'Neon Ossuary', rock: 0x9aa2d2, floor: 0x8a7cd6, fog: 0x7c2c86, dark: 0x07030f, glow: 0xff5ad2, gloom: 0.95, weather: 'neon' },
];

export function blend(weights: Weights, key: 'rock' | 'floor' | 'fog' | 'dark' | 'glow'): number {
  let colour = 0;
  for (const shift of [16, 8, 0]) {
    const channel = weights.reduce((sum, w, i) => sum + w * ((BIOMES[i][key] >> shift) & 255), 0);
    colour |= Math.round(channel) << shift;
  }
  return colour;
}

export function dominant(weights: Weights): number {
  return weights.indexOf(Math.max(...weights));
}

export const gloom = (weights: Weights) => weights.reduce((sum, w, i) => sum + w * BIOMES[i].gloom, 0);
export const share = (weights: Weights, weather: Weather) => weights.reduce((sum, w, i) => sum + (BIOMES[i].weather === weather ? w : 0), 0);
