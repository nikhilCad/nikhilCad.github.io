const TARGET = 1000 / 60;
const LOWEST = 0.55;
const HIGHEST = 0.85;
const STEP = 0.1;
const WINDOW = 90;
const USELESS = 0.94;

/** Temporal upscaling fills in what the lower resolution leaves out. Lowers the 3D resolution while the GPU cannot keep 60 fps, and tries to raise it again later. */
export class Resolution {
  constructor(apply) {
    this.apply = apply;
    this.scale = 0.75;
    this.patience = 8;
    this.goal = TARGET;
    this.before = null;
    this.reset();
  }

  reset() {
    this.frames = 0;
    this.total = 0;
    this.calm = 0;
  }

  update(ms) {
    // A long gap is a hidden tab or a loading hitch, not a slow GPU.
    if (ms > 120) return;
    this.total += ms;
    this.frames += 1;
    if (this.frames < WINDOW) return;
    const mean = this.total / this.frames;
    this.frames = 0;
    this.total = 0;
    if (mean <= this.goal * 1.06) {
      this.before = null;
      this.raise();
    } else if (this.scale > LOWEST) {
      this.before ??= { mean, scale: this.scale };
      this.lower();
    } else if (this.before) this.judge(mean);
  }

  /** Fewer pixels did not help, so the display or a power saver limits the frame rate. Then the sharper picture is free. */
  judge(mean) {
    if (mean > this.before.mean * USELESS) {
      this.goal = mean;
      this.change(this.before.scale - this.scale);
    }
    this.before = null;
  }

  lower() {
    this.calm = 0;
    // Each failed attempt to go up doubles the wait for the next one.
    if (this.raised) this.patience = Math.min(this.patience * 2, 64);
    this.raised = false;
    this.change(-STEP);
  }

  raise() {
    this.calm += 1;
    if (this.scale >= HIGHEST || this.calm < this.patience) return;
    this.calm = 0;
    this.raised = true;
    this.change(STEP);
  }

  change(by) {
    this.scale = Math.min(HIGHEST, Math.max(LOWEST, Math.round((this.scale + by) * 20) / 20));
    this.apply(this.scale);
  }
}
