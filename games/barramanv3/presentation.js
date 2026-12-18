/* Artwork enhancements read the visible roster only. The game owns all state. */
(() => {
  'use strict';
  function install() {
    const overlay = document.getElementById('overlay');
    const progress = document.getElementById('title-progress');
    const notes = document.getElementById('notes');
    if (!overlay || !notes || !progress || progress.querySelector('.core-strip')) return;

    function paintChallenge() {
      const panel = overlay.querySelector('.battle-dialog');
      const portrait = document.getElementById('target-portrait');
      const target = document.getElementById('target');
      if (!panel || !portrait?.src || !target) return;
      panel.style.setProperty('--rival', target.style.getPropertyValue('--boss'));
      if (!panel.querySelector('#start') || panel.querySelector('.rival-print')) return;
      const print = document.createElement('div');
      print.className = 'rival-print';
      print.setAttribute('aria-hidden', 'true');
      const character = new Image();
      character.alt = '';
      character.src = portrait.src;
      print.append(character);
      panel.append(print);
      panel.classList.add('challenge-print');
    }

    function paintRosterArt() {
      const cards = Array.from(document.querySelectorAll('#title-roster .boss-card, #secret-roster .boss-card'));
      if (!cards.length) return;
      const strip = document.createElement('span');
      strip.className = 'core-strip';
      strip.setAttribute('aria-hidden', 'true');
      const entries = notes.querySelectorAll('article');
      cards.forEach((card, index) => {
        const color = card.style.getPropertyValue('--boss');
        const core = document.createElement('i');
        if (card.querySelector('.collected')) core.style.setProperty('--core', color);
        strip.append(core);
        const entry = entries[index];
        const portrait = card.querySelector('img');
        if (!entry || !portrait || entry.querySelector('img')) return;
        const thumb = new Image();
        thumb.alt = '';
        thumb.src = portrait.src;
        entry.style.setProperty('--boss', color);
        entry.prepend(thumb);
      });
      progress.querySelector('.core-strip')?.remove();
      progress.append(strip);
    }

    new MutationObserver(paintChallenge).observe(overlay, {childList:true});
    new MutationObserver(paintRosterArt).observe(notes, {childList:true});
    paintChallenge();
    paintRosterArt();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, {once:true});
  else install();
})();
