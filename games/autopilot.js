// The launcher owns the toggle. A game can relinquish control on completion.
function arcadePilot(game, change) {
  let enabled = false;
  const origin = location.protocol === 'file:' ? '*' : location.origin;
  function report(state) {
    if (parent !== window) parent.postMessage({type:'arcade-pilot-state', game, state}, origin);
  }
  function set(value) {
    enabled = value;
    try {
      change(value);
      report(enabled ? 'on' : 'off');
    } catch (error) {
      enabled = false;
      report('error');
      console.error(error);
    }
  }
  addEventListener('message', event => {
    if (parent === window || event.source !== parent || event.origin !== location.origin) return;
    if (event.data?.type === 'arcade-pilot-toggle') set(!enabled);
  });
  report('off');
  return { get enabled() { return enabled; }, stop: () => set(false) };
}
