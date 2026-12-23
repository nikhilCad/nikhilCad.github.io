export const DEPTH = {
  floor: 0, cover: 0.3, litter: 0.5, water: 0.6, shade: 1, face: 2, top: 3, cap: 3.2, ground: 4, groundLight: 5, warning: 6, sorted: 10, shaft: 20, fog: 21, darkness: 30, glow: 31, motes: 32, weather: 33, canopy: 40, menu: 44, fire: 47, hud: 50, banner: 60,
};

/** Things lower on the screen are closer to the camera, so they draw later. */
export const sortedDepth = (y: number) => DEPTH.sorted + y * 1e-7;
