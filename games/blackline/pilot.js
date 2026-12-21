// Godot owns the H key, driving controls and race state. Only the active
// pilot supplies a callback. Never infer pilot state from a key press.
(() => {
  let drive = null;
  let stopClock = null;
  function stop() {
    stopClock?.();
    stopClock = null;
  }
  function sync() {
    if (drive && document.hidden) {
      stopClock ??= backgroundClock(dt => drive(dt));
    } else {
      stop();
    }
  }
  window.blacklinePilot = callback => {
    drive = callback;
    sync();
    if (window !== parent) {
      parent.postMessage({
        type: 'arcade-pilot-state', game: 'blackline', state: drive ? 'on' : 'off'
      }, location.origin);
    }
  };
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', stop);
  window.addEventListener('pageshow', sync);
})();
