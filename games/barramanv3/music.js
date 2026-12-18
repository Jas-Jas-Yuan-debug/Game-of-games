'use strict';

// One looping media element for the active fight. Assign its source only
// on demand so visiting the roster never downloads eleven soundtracks.
const BossMusic = {
  scalar: {title:"Enemy Approaching", file:"enemy-approaching.mp3"},
  vector: {title:"Spear of Justice", file:"spear-of-justice.mp3"},
  inertia: {title:"Metal Crusher", file:"metal-crusher.mp3"},
  plot: {title:"Bonetrousle", file:"bonetrousle.mp3"},
  friction: {title:"Spider Dance", file:"spider-dance.m4a"},
  force: {title:"ASGORE", file:"asgore.mp3"},
  gravity: {title:"Another Medium", file:"another-medium.mp3"},
  momentum: {title:"CORE", file:"core.mp3"},
  apeman: {title:"MEGALOVANIA", file:"megalovania.mp3"},
  roygbiv: {title:"Death by Glamour", file:"death-by-glamour.mp3"},
  mrhu: {title:"Dr. Wily’s Castle (Extended & Stereo)", file:"challenge-game-music.mp3"}
};
const Soundtrack = (() => {
  const challenge = document.getElementById('challenge-audio');
  const theme = document.getElementById('boss-audio');
  const settings = document.getElementById('settings');
  const buttons = document.querySelectorAll('[data-soundtrack]');
  const mute = document.getElementById('music-toggle');
  const slider = document.getElementById('music-volume');
  const status = document.getElementById('music-status');
  const cover = document.getElementById('cover-music-status');
  const gains = new Map(), attempts = new Map(), failures = new Map();
  const url = name => globalThis.winterMusicData?.[name] || 'audio/' + name;
  let track='boss', enabled=true, bossId, battle=false, allowChallenge=true;
  let volume=Number(slider.value);
  function update() {
    const entry=BossMusic[bossId];
    let message=entry ? 'Boss theme · ' + entry.title : 'Each boss has its own theme.';
    if (!enabled) message='Music is muted.';
    else if (track==='challenge') {
      message=failures.has(challenge) ? 'Could not play Challenge Game Music. Tap it to retry.' :
        attempts.has(challenge) ? 'Loading Challenge Game Music…' :
        challenge.paused ? 'Challenge Game Music selected.' : 'Playing Challenge Game Music.';
    } else if (entry && theme.dataset.boss===bossId && failures.has(theme)) {
      message=entry.file+' could not play. Using '+Score.songs[bossId].name+'. Tap Boss Themes to retry.';
    }
    status.textContent=message;
    cover.textContent=enabled && track==='boss' ? '' : message;
    for(const button of buttons) button.setAttribute('aria-pressed',String(button.dataset.soundtrack===track));
    mute.setAttribute('aria-pressed',String(enabled));
    mute.textContent=enabled?'Music: on':'Music: off';
  }
  function setVolume() {
    volume=Number(slider.value);
    Chiptune.setVolume(volume);
    for(const el of [theme,challenge]) {
      const gain=gains.get(el);
      if (gain) gain.gain.setTargetAtTime(volume,gain.context.currentTime,.02);
      else el.volume=volume;
    }
  }
  function unlock() {
    if (!enabled) return;
    const ctx=Chiptune.unlock();
    if (!ctx) return;
    for(const el of [theme,challenge]) {
      if (gains.has(el) || (location.protocol==='file:' && !globalThis.winterMusicData)) continue;
      try {
        const gain=ctx.createGain();
        gain.gain.value=volume;
        ctx.createMediaElementSource(el).connect(gain);
        gain.connect(ctx.destination);
        gains.set(el,gain);
        el.volume=1;
      } catch {} // Direct media playback remains available without a gain node.
    }
  }
  function stop(el) {
    if (!attempts.has(el) && el.paused) return;
    attempts.delete(el);
    el.pause();
    if (el===challenge) update();
  }
  function fail(el) {
    if (failures.has(el)) return;
    attempts.delete(el);
    failures.set(el,true);
    el.pause();
    update();
  }
  function play(el) {
    if (!el.paused || attempts.has(el) || failures.has(el)) return;
    let promise;
    try { promise=el.play() } catch {fail(el);return}
    if (!promise) return;
    attempts.set(el,promise);
    if (el===challenge) update();
    promise.then(()=>{
      if (attempts.get(el)!==promise) return;
      attempts.delete(el);
      if (el===challenge) update();
    },error=>{
      if (attempts.get(el)!==promise) return;
      attempts.delete(el);
      if (error.name!=='AbortError') fail(el);
    });
  }
  function sync() {
    const active=enabled && !document.hidden;
    const useChallenge=active && track==='challenge' && (allowChallenge || settings.open);
    const useTheme=active && track==='boss' && battle && BossMusic[bossId];
    Chiptune.cues(!!useTheme && bossId==='mrhu');
    if (!useChallenge) stop(challenge);
    if (!useTheme) stop(theme);
    if (useChallenge) play(challenge);
    if (useTheme) {
      if (theme.dataset.boss!==bossId) {
        stop(theme);
        failures.delete(theme);
        theme.dataset.boss=bossId;
        theme.src=url(useTheme.file);
        update();
      }
      play(theme);
    }
  }
  function retry(el) {
    if (!failures.delete(el)) return;
    if (el.error) el.load();
  }
  function choose(next) {
    enabled=true;
    track=next;
    Chiptune.stop();
    retry(track==='boss'?theme:challenge);
    unlock();sync();update();
  }
  for (const el of [theme,challenge]) el.addEventListener('error',()=>{if(el.error) fail(el)});
  for (const button of buttons) button.addEventListener('click',()=>choose(button.dataset.soundtrack));
  mute.addEventListener('click',()=>{
    enabled=!enabled;
    if (enabled) choose(track);
    else {Chiptune.stop();sync();update()}
  });
  slider.addEventListener('input',setVolume);
  function stopAll() {
    battle=allowChallenge=false;
    stop(theme);stop(challenge);Chiptune.stop();Chiptune.cues(false);
  }
  document.addEventListener('visibilitychange',()=>{if (document.hidden) stopAll()});
  window.addEventListener('pagehide',stopAll);
  function resume() {
    battle=allowChallenge=true;
    retry(track==='boss'?theme:challenge);
    unlock();
    sync();
  }
  setVolume();update();
  return {
    startBattle(id) {
      Chiptune.restart();
      bossId=id;
      stop(theme);
      if (theme.dataset.boss===id && theme.readyState) theme.currentTime=0;
      resume();update();
    },
    resume,
    tick(id,frenzy,battleAudio,canPlayChallenge) {
      if (bossId!==id) {bossId=id;update()}
      battle=battleAudio;
      allowChallenge=canPlayChallenge;
      sync();
      // Retain the original two-phase scores for network or codec failures.
      const fallback=enabled && track==='boss' && battle && (!BossMusic[id] || failures.has(theme));
      Chiptune.tick(bossId,frenzy,fallback);
    }
  };
})();

