const tiers = ['low', 'medium', 'high', 'ultra'];
const windowMs = 3000;
const warmupMs = 2000;

// The renderer name only seeds the first choice. Frame measurements make
// subsequent decisions at the player's actual resolution.
export function detectHardware(gl, device = navigator) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const raw = (info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '';
  const software = /swiftshader|llvmpipe|softpipe|software rasterizer|microsoft basic render|\bWARP\b/i.test(raw);
  const angle = raw.startsWith('ANGLE (') ? raw.slice(7, -1).split(',')[1] : raw;
  let gpu = (angle || '').replace(/^\s*ANGLE Metal Renderer:\s*/i, '')
    .replace(/\s*\(0x[\da-f]+\)|\((?:R|TM)\)/gi, '').replace(/\s+Direct3D.*|\/PCIe.*| OpenGL Engine$/i, '').trim();
  if (!gpu || /^(?:WebKit WebGL|WebGL|Mozilla)(?: Renderer)?$/i.test(gpu)) gpu = 'GPU model unavailable';
  if (software) gpu = 'Software renderer';

  const threads = Number(device.hardwareConcurrency) || 0;
  const memory = Number(device.deviceMemory) || 0;
  const limit = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  let ceiling = 3;
  if (limit < 4096 || (memory > 0 && memory <= 2)) ceiling = 1;
  if (software) ceiling = 0;
  let rank = 0;
  if (/\bRTX\s+[3-9]0[89]0|\bRX\s+(?:[67]9[05]0|9[0-9]70\s+XT)|\bApple M\d+ Ultra/i.test(raw)) rank = 3;
  else if (/\bRTX\s+\d{4}|\bRX\s+[5-9]\d{3}|\bArc(?:\(TM\))?\s+[AB]\d{3}|\bApple M\d+ (?:Pro|Max)/i.test(raw)) rank = 2;
  else if (/\bApple M\d+|GeForce (?:GTX|MX)|Radeon (?:Pro|RX|[6789]\d0M)|\bIris|\bArc\b/i.test(raw)) rank = 1;
  if (/\bLaptop\b|\bMax-Q\b/i.test(raw)) rank = Math.min(rank, 2);
  if ((threads && threads <= 2) || (memory && memory <= 2)) rank = 0;
  const rtx5060Laptop = !software && /\b(?:GeForce\s+)?RTX\s+5060\s+Laptop\b/i.test(gpu);
  return {gpu, threads, rank: Math.min(rank, ceiling), ceiling, rtx5060Laptop};
}

export class AutoQuality {
  constructor(gl) {
    this.gl = gl;
    this.hardware = detectHardware(gl);
    this.ceiling = this.hardware.ceiling;
    this.budget = 1000 / 60;
    this.nextUpgradeAt = 0;
    this.sequence = 0;
    this.reset();
  }

  initial(width, height, dpr) {
    let rank = this.hardware.rank;
    if (rank > 1 && width * height * dpr * dpr > 8e6) rank--;
    return tiers[Math.min(rank, this.ceiling)];
  }

  // Sample the idle display cadence while the world downloads. A 30 Hz or
  // power-limited browser should not be penalized for missing a 60 Hz target.
  measureDisplay(isLoading) {
    const intervals = [];
    let previous = null;
    const tick = now => {
      if (!isLoading() || document.hidden) return;
      if (previous !== null && now > previous) intervals.push(now - previous);
      previous = now;
      if (intervals.length < 16) { requestAnimationFrame(tick); return; }
      intervals.sort((a, b) => a - b);
      if (intervals[11] < intervals[3] * 1.2) {
        this.budget = Math.max(1000 / 60, Math.min(1000 / 30, intervals[3]));
      }
    };
    requestAnimationFrame(tick);
  }

  clearWindow(now) {
    this.windowStart = now;
    this.frames = this.late = this.frameMs = this.gpuMs = this.gpuCount = 0;
  }

  reset() {
    if (this.query && !this.gl.isContextLost()) this.gl.deleteQuery(this.query);
    this.query = null;
    this.timing = false;
    this.zone = null;
    this.previous = null;
    this.slowWindows = this.fastWindows = 0;
    this.nextProbe = 0;
    this.clearWindow(0);
  }

  limitAfterLoss(key) {
    this.reset();
    this.extension = undefined;
    if (key) this.ceiling = Math.min(this.ceiling, Math.max(0, tiers.indexOf(key) - 1));
  }

  restoreContext() {
    const hardware = detectHardware(this.gl);
    this.ceiling = hardware.gpu === this.hardware.gpu ? Math.min(this.ceiling, hardware.ceiling) : hardware.ceiling;
    this.hardware = hardware;
    this.extension = undefined;
    this.reset();
  }

  // At most one asynchronous GPU query is in flight. Frame cadence alone is
  // sufficient on browsers that hide the model or do not offer timer queries.
  sampleGpu(now) {
    const gl = this.gl;
    if (this.extension === undefined) {
      const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      this.extension = timer && gl.getQuery(timer.TIME_ELAPSED_EXT, timer.QUERY_COUNTER_BITS_EXT) > 0 ? timer : null;
    }
    const ext = this.extension;
    if (!ext || now < this.nextProbe) return;
    if (this.query) {
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      const available = gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE);
      if (disjoint) this.gpuCount = this.gpuMs = 0;
      if (available && !disjoint) {
        const elapsed = gl.getQueryParameter(this.query, gl.QUERY_RESULT) / 1e6;
        if (elapsed > 0 && Number.isFinite(elapsed)) { this.gpuMs += elapsed; this.gpuCount++; }
      } else if (!disjoint && now - this.queryStarted < 1800) {
        this.nextProbe = now + 80;
        return;
      }
      gl.deleteQuery(this.query);
      this.query = null;
    }
    this.nextProbe = now + 359 + (this.sequence++ % 5) * 43;
    if (gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return;
    this.query = gl.createQuery();
    if (this.query) {
      this.queryStarted = now;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, this.query);
      this.timing = true;
    }
  }

  endFrame() {
    if (!this.timing) return;
    if (!this.gl.isContextLost()) this.gl.endQuery(this.extension.TIME_ELAPSED_EXT);
    this.timing = false;
  }

  beginFrame(now, key, zone, busy, rayState) {
    const rank = tiers.indexOf(key);
    if (rayState === 'unavailable' && rank >= 2) this.ceiling = Math.min(this.ceiling, 1);
    if (rank > this.ceiling) return tiers[this.ceiling];
    if (!this.ceiling) return null;
    if (busy || rayState === 'building') {
      if (this.zone !== null) this.reset();
      return null;
    }
    if (this.zone !== zone) {
      this.reset();
      this.zone = zone;
      this.clearWindow(now + warmupMs);
    }
    const previous = this.previous;
    this.previous = now;
    if (previous === null || previous < this.windowStart || now <= previous) return null;

    const elapsed = now - previous;
    this.frames++;
    this.frameMs += Math.min(elapsed, 4 * this.budget);
    if (elapsed > 1.35 * this.budget) this.late++;
    this.sampleGpu(now);
    if (now - this.windowStart < windowMs || this.frames < 8) return null;

    const average = this.frameMs / this.frames;
    const lateShare = this.late / this.frames;
    const gpu = this.gpuCount >= 3 ? this.gpuMs / this.gpuCount : null;
    const slow = average > 1.22 * this.budget && lateShare > .27;
    const severe = average > 1.75 * this.budget && lateShare > .55;
    const headroom = average <= 1.08 * this.budget && lateShare < .09 &&
      (gpu === null || gpu < this.budget * (rank >= 1 ? .50 : .65));
    this.slowWindows = slow ? this.slowWindows + 1 : 0;
    this.fastWindows = headroom ? this.fastWindows + 1 : 0;
    this.clearWindow(now);
    if (rank > 0 && (severe || this.slowWindows >= 2)) {
      this.nextUpgradeAt = now + 120000;
      return tiers[rank - 1];
    }
    if (rank < this.ceiling && this.fastWindows >= 3 && now >= this.nextUpgradeAt) return tiers[rank + 1];
    return null;
  }
}
