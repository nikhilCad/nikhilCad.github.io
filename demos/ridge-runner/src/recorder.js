const FPS = 60;
const BITS = 24_000_000;
const FORMATS = ['video/mp4;codecs=avc1.64002A,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];

const clock = (ms) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function download(blob, extension) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ridge-runner.${extension}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

/** Records the view, the HUD and the game sound to a video file. */
export class Recorder {
  constructor(view, hud, audio, badge) {
    this.layers = [view, hud];
    this.audio = audio;
    this.badge = badge;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    addEventListener('beforeunload', (e) => {
      if (this.media) e.preventDefault();
    });
  }

  toggle() {
    if (this.media) this.media.stop();
    else this.start();
  }

  start() {
    const mimeType = FORMATS.find((f) => MediaRecorder.isTypeSupported(f));
    if (!mimeType) {
      this.show('This browser cannot record video', 5000);
      return;
    }
    const [view] = this.layers;
    // H.264 needs even sizes.
    this.canvas.width = view.width & ~1;
    this.canvas.height = view.height & ~1;
    this.capture();
    this.video = this.canvas.captureStream(FPS);
    const stream = new MediaStream([...this.video.getTracks(), ...this.audio.stream().getAudioTracks()]);
    const media = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: BITS, audioBitsPerSecond: 192_000 });
    const chunks = [];
    media.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    media.onerror = () => this.show('Recording failed', 5000);
    media.onstop = () => {
      this.media = null;
      for (const t of this.video.getTracks()) t.stop();
      this.save(new Blob(chunks, { type: mimeType.split(';')[0] }));
    };
    media.start(1000);
    this.media = media;
    this.began = performance.now();
    this.tick();
  }

  /** Must run in the same task as the render, before the browser clears the WebGL canvas. */
  capture() {
    const { width, height } = this.canvas;
    for (const layer of this.layers) this.ctx.drawImage(layer, 0, 0, width, height);
  }

  update() {
    if (!this.media) return;
    this.capture();
    this.tick();
  }

  tick() {
    const text = `● REC ${clock(performance.now() - this.began)}`;
    if (this.badge.textContent !== text) this.show(text);
  }

  async save(blob) {
    this.show('Saving video');
    const { type } = blob;
    try {
      const res = await fetch('/recordings', { method: 'POST', headers: { 'Content-Type': type }, body: blob });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { name } = await res.json();
      this.show(`Saved to Documents/${name}`, 6000);
    } catch (err) {
      console.warn('Could not save to Documents:', err);
      download(blob, type.split('/')[1]);
      this.show('Saved to your Downloads folder', 6000);
    }
  }

  show(text, ms = 0) {
    clearTimeout(this.timer);
    this.badge.textContent = text;
    this.badge.hidden = false;
    if (ms) {
      this.timer = setTimeout(() => {
        this.badge.hidden = true;
      }, ms);
    }
  }
}
