/** Colour roles for the whole game. The rules behind them are in docs/ART_DIRECTION.md. */
export const ACCENT = {
  preta: 0xd8e08a,
  vetala: 0xc08cff,
  candle: 0x7fa8ff,
  rootling: 0x9cf07c,
  coffer: 0xff8cab,
  fetch: 0xc9d6ff,
  heike: 0xff9e86,
  tenaga: 0xf0c07a,
  hag: 0xe08cff,
  grim: 0xa4dcff,
  abbot: 0xa4f58a,
  choir: 0xd2a4ff,
  weigher: 0xff9a48,
  huntsman: 0x7cc8ff,
  matron: 0xc0e070,
  jiangshi: 0xff6ec4,
  penanggal: 0x6ee0ff,
  overseer: 0xff5ad2,
  /** Lightning, in the sky, in water and in the Last Wire. */
  storm: 0xb8d2ff,
  /** The coins on the eyes of the Obol Widow. */
  gold: 0xffcf6a,
  breath: 0xfff0c8,
  wanderer: 0xffe2a0,
  /** Ground that burns. Redder than a campfire, because it is not safe. */
  blaze: 0xff5a2a,
  /** Everything that was built to kill, and has no throat. */
  trap: 0xf6ff5c,
} as const;

export const FLESH = ['#4a566e', '#262f44', '#0e131f'] as const;
export const SHROUD = ['#39435a', '#1b2233', '#080b14'] as const;
export const BONE = ['#f1ead8', '#b9ae9a', '#5d5552'] as const;
export const VOID = '#05070d';

export const rgb = (hex: number) => `${hex >> 16},${(hex >> 8) & 255},${hex & 255}`;
