(() => {
  'use strict';

  const titleTrack = GGM.asset('christmas-bgm-mr-lawrence.mp3');
  const outpostTrack = GGM.asset('christmas-bgm-zephira-lofi-christmas.mp3');
  const mineTracks = [
    GGM.asset('christmas-bgm-sub-clair.mp3'),
    GGM.asset('christmas-bgm-zephira-christmas-lofi.mp3'),
  ];
  const background = document.getElementById('theme');
  const exhibit = document.getElementById('exhibit-soundtrack');
  const soundtrackDuration = 21.25;
  background.volume = .45;

  let enabled = true;
  try { enabled = localStorage.getItem('geography-gold-mine-sound') !== 'off'; }
  catch { /* Browser storage is optional. */ }
  let started = false;
  let track = titleTrack;
  let context;
  let exhibitPlayback;

  const cues = {
    rise: [[146.83,0,1.8,'sine',.09],[220,.09,1.6,'sine',.053],[440,.29,1.35,'sine',.04],[659.26,.52,1.1,'sine',.035]],
    shimmer: [[440,0,.74,'sine',.066],[659,.1,.71,'sine',.061],[880,.21,.9,'sine',.048],[1318,.34,1.17,'sine',.035]],
    sparkle: [[987.77,0,.42,'sine',.066],[1479.98,.08,.58,'sine',.032]],
    finale: [[196,0,1.65,'triangle',.065],[392,.03,1.45,'sine',.064],[493.88,.095,1.4,'sine',.056],[587,.17,1.5,'sine',.05],[784,.25,1.4,'sine',.063],[987.77,.35,1.6,'sine',.045],[1567.98,.48,1.53,'sine',.035]],
    cast: [[440, 0, .12, 'triangle', .08, 260]],
    hit: [[220, 0, .08, 'triangle', .1, 165]],
    rock: [[147, 0, .17, 'triangle', .14, 72]],
    miss: [[207, 0, .14, 'sine', .075, 160]],
    recover: [[523, 0, .13, 'triangle', .09], [784, .07, .19, 'sine', .09]],
    gold: [[659, 0, .12, 'triangle', .105], [880, .06, .14, 'sine', .10], [1175, .12, .19, 'sine', .08]],
    clear: [[587, 0, .16, 'triangle', .10], [740, .1, .16, 'triangle', .09], [880, .2, .18, 'sine', .09], [1175, .3, .25, 'triangle', .10]],
    buy: [[659, 0, .12, 'sine', .12], [988, .07, .2, 'triangle', .10]],
    dock: [[151, 0, .12, 'triangle', .105, 73], [880, .06, .24, 'sine', .075], [1318, .07, .16, 'sine', .033]],
    quake: [[77, 0, .36, 'triangle', .13, 43], [63, .17, .44, 'triangle', .105, 36]],
    lava: [[101, 0, .31, 'sine', .13, 54], [290, .19, .26, 'triangle', .08, 190]],
    hot: [[289, 0, .14, 'triangle', .08, 174]],
    steam: [[820, 0, .27, 'triangle', .065, 290], [390, .05, .33, 'sine', .07, 167]],
    pipe: [[148, 0, .24, 'sawtooth', .055, 58], [610, 0, .17, 'triangle', .09, 170]],
    tick: [[570, 0, .10, 'triangle', .08, 470]],
    time: [[344, 0, .17, 'sine', .11], [229, .14, .32, 'triangle', .1]],
  };

  // Avoid downloading new tracks for stages reached by a hidden pilot.
  let backgroundPilot = false;
  function setBackgroundPilot(value) {
    if (value === backgroundPilot) return;
    backgroundPilot = value;
    if (value) background.pause();
    else startTrack();
  }

  function startTrack() {
    if (backgroundPilot || !enabled || !started || exhibitPlayback) return;
    if (background.getAttribute('src') !== track) background.src = track;
    else if (!background.paused) return;
    background.play().catch(() => { /* Playback can wait for another user gesture. */ });
  }

  function stopSoundtrack() {
    if (!exhibitPlayback) return;
    exhibitPlayback = null;
    exhibit.pause();
    startTrack();
  }

  function playSoundtrack(position) {
    if (!enabled) return false;
    if (!exhibit.getAttribute('src')) exhibit.src = GGM.asset('exhibit-light-show.mp3');
    else if (exhibit.error) exhibit.load();
    exhibit.currentTime = position * (exhibit.duration || soundtrackDuration);
    background.pause();
    const playback = exhibit.play();
    exhibitPlayback = playback;
    const timeout = setTimeout(() => {
      if (exhibitPlayback === playback) stopSoundtrack();
    }, 4000);
    playback.then(
      () => clearTimeout(timeout),
      () => {
        clearTimeout(timeout);
        if (exhibitPlayback === playback) stopSoundtrack();
      }
    );
    return true;
  }

  function soundtrackPosition() {
    if (!exhibitPlayback) return null;
    if (exhibit.ended) return 1;
    return exhibit.currentTime / (exhibit.duration || soundtrackDuration);
  }

  exhibit.addEventListener('ended', () => {
    if (exhibit.ended) stopSoundtrack();
  });
  exhibit.addEventListener('error', stopSoundtrack);

  function pick(screen, stage = 0) {
    const next = screen === 'mine' ? mineTracks[stage % mineTracks.length] :
      screen === 'shop' ? outpostTrack : titleTrack;
    if (next === track) return;
    track = next;
    startTrack();
  }

  function activate() {
    started = true;
    if (!backgroundPilot && enabled && window.AudioContext) {
      context ||= new AudioContext();
      if (context.state !== 'running') context.resume().catch(() => {});
    }
    startTrack();
  }

  function toggle() {
    enabled = !enabled;
    try { localStorage.setItem('geography-gold-mine-sound', enabled ? 'on' : 'off'); }
    catch { /* Browser storage is optional. */ }
    if (enabled) activate();
    else {
      stopSoundtrack();
      background.pause();
    }
  }

  function playCue(key) {
    if (backgroundPilot || !enabled || !context || context.state !== 'running') return;
    const current = context.currentTime;
    for (const [frequency, offset, duration, type, amplitude, endFrequency] of cues[key]) {
      const start = current + offset;
      const osc = context.createOscillator();
      const envelope = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, start);
      if (endFrequency) osc.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
      envelope.gain.setValueAtTime(.001, start);
      envelope.gain.linearRampToValueAtTime(amplitude, start + .018);
      envelope.gain.exponentialRampToValueAtTime(.001, start + duration);
      osc.connect(envelope).connect(context.destination);
      osc.start(start);
      osc.stop(start + duration + .01);
    }
  }

  const soundtrack = {
    duration: soundtrackDuration, play: playSoundtrack, stop: stopSoundtrack, position: soundtrackPosition,
  };
  window.mineAudio = { setBackgroundPilot, activate, pick, toggle, playCue, soundtrack, isEnabled: () => enabled };
})();
