// A hidden tab usually stops animation frames. Ask for one worker wakeup at
// a time, then run only the simulation steps covered by elapsed wall time.
function backgroundClock(step) {
  let worker, timer, stopped = false;
  let cursor = performance.now();
  const interval = 1000 / 30;
  function schedule() {
    if (stopped) return;
    if (worker) worker.postMessage(0);
    else timer = setTimeout(wake, interval);
  }
  function wake() {
    if (stopped || !document.hidden) return;
    const now = performance.now();
    // Do not replay a sleeping computer's entire backlog on wake.
    cursor = Math.max(cursor, now - 1000);
    while (!stopped && cursor + interval <= now + 1e-6) {
      cursor += interval;
      step(interval / 1000, cursor);
    }
    schedule();
  }
  function release() {
    worker?.terminate();
    worker = null;
    clearTimeout(timer);
  }
  let url;
  try {
    url = URL.createObjectURL(new Blob([
      'onmessage = () => setTimeout(() => postMessage(0), 30);'
    ], {type:'text/javascript'}));
    worker = new Worker(url);
    worker.onmessage = wake;
    worker.onerror = event => {
      event.preventDefault();
      release();
      schedule();
    };
  } catch {
    release();
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
  schedule();
  return () => { stopped = true; release(); };
}

// The launcher owns the toggle. A game can relinquish control on completion.
function arcadePilot(game, change, step) {
  let enabled = false;
  let stopClock;
  function syncClock() {
    if (enabled && document.hidden && step) {
      stopClock ??= backgroundClock(step);
    } else {
      stopClock?.();
      stopClock = null;
    }
  }
  document.addEventListener('visibilitychange', syncClock);
  addEventListener('pagehide', () => { stopClock?.(); stopClock = null; });
  addEventListener('pageshow', syncClock);
  const origin = location.protocol === 'file:' ? '*' : location.origin;
  function report(state) {
    if (parent !== window) parent.postMessage({type:'arcade-pilot-state', game, state}, origin);
  }
  function set(value) {
    enabled = value;
    try {
      change(value);
      syncClock();
      report(enabled ? 'on' : 'off');
    } catch (error) {
      enabled = false;
      syncClock();
      report('error');
      console.error(error);
    }
  }
  addEventListener('message', event => {
    if (parent === window || event.source !== parent || event.origin !== window.origin) return;
    if (event.data?.type === 'arcade-pilot-toggle') set(!enabled);
  });
  report('off');
  return { get enabled() { return enabled; }, stop: () => set(false) };
}
