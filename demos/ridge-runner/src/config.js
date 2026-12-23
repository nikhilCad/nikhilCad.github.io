import { Vector3 } from 'three';

export const TILE = 24000;
export const WATER = 150;
export const MAX_H = 3800;
// Sunlight above the air, in scene units.
export const SUN_POWER = 8;

// Degrees above the horizon, and from south towards east. The sun is compiled into the shaders and baked
// into the terrain shadows, so another time of day needs a page load: ?sun=dusk.
export const SUNS = {
  morning: { label: 'Morning', elevation: 27, azimuth: 42 },
  dawn: { label: 'Dawn', elevation: 9, azimuth: 74 },
  noon: { label: 'Noon', elevation: 58, azimuth: 8 },
  dusk: { label: 'Dusk', elevation: 6.5, azimuth: -68 },
};
const asked = new URLSearchParams(globalThis.location?.search).get('sun');
export const SUN_NAME = asked in SUNS ? asked : 'morning';
const elevation = (SUNS[SUN_NAME].elevation * Math.PI) / 180;
const azimuth = (SUNS[SUN_NAME].azimuth * Math.PI) / 180;
/** 1 when the sun is low enough for people to switch their lights on. */
export const DUSK = Math.min(Math.max((14 - SUNS[SUN_NAME].elevation) / 7, 0), 1);
export const SUN = new Vector3(
  Math.cos(elevation) * Math.sin(azimuth),
  Math.sin(elevation),
  Math.cos(elevation) * Math.cos(azimuth),
).normalize();
