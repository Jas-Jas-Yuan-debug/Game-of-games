const HISTORY_FRAMES = 600;
const DISPLAY_INTERVAL_MS = 500;

function formatRate(hz) {
  return hz < 10 ? hz.toFixed(1) : String(Math.round(hz));
}

export class FrameMeter {
  constructor(fpsLabel, lowLabel) {
    this.fpsLabel = fpsLabel;
    this.lowLabel = lowLabel;
    this.history = new Float64Array(HISTORY_FRAMES);
    this.sorted = new Float64Array(HISTORY_FRAMES);
    this.reset();
  }

  reset() {
    this.previous = null;
    this.next = 0;
    this.count = 0;
    this.windowFrames = 0;
    this.windowMs = 0;
    this.fpsLabel.textContent = '—';
    this.lowLabel.textContent = '—';
  }

  record(now) {
    if (this.previous === null) {
      this.previous = now;
      return;
    }
    const elapsed = now - this.previous;
    if (elapsed <= 0) return;
    this.previous = now;
    this.history[this.next] = elapsed;
    this.next = (this.next + 1) % HISTORY_FRAMES;
    this.count = Math.min(this.count + 1, HISTORY_FRAMES);

    this.windowFrames++;
    this.windowMs += elapsed;
    if (this.windowMs < DISPLAY_INTERVAL_MS) return;
    this.fpsLabel.textContent = formatRate(1000 * this.windowFrames / this.windowMs);
    this.windowFrames = 0;
    this.windowMs = 0;

    if (this.count >= 100) {
      this.sorted.set(this.history.subarray(0, this.count));
      const ordered = this.sorted.subarray(0, this.count).sort();
      const slowest = this.count / 100;
      let totalMs = 0;
      // Weight the boundary frame so the average represents exactly 1% even during warm-up.
      for (let i = 0; i < slowest; i++) {
        totalMs += ordered[this.count - 1 - i] * Math.min(1, slowest - i);
      }
      this.lowLabel.textContent = formatRate(1000 * slowest / totalMs);
    }
  }
}
