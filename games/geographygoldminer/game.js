(() => {
  'use strict';

  const { stages, specimens, sizes, creatures, gear, sources } = window.GGM;
  const { materials, projects } = window.rockLessons;
  const progress = window.expeditionProgress;
  const quiz = window.fieldQuiz;
  const { mines: mineQuestions } = window.expeditionQuizzes;
  const guide = window.fieldGuide;
  const workshop = window.mineWorkshop;
  const sound = window.mineAudio;
  const outpost = window.mineOutpost;
  const hazards = window.mineHazards;
  const holiday = window.mineHoliday;
  const clawMotion = window.clawMotion;
  const tutorial = window.expeditionTutorial;
  const element = (id) => document.getElementById(id);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touchPointer = matchMedia('(pointer: coarse)');
  const landscape = matchMedia('(orientation: landscape)');
  const fitTools = element('fit-tools');
  const fitButton = element('fit-toggle');
  const labelsButton = element('labels-toggle');
  const mineStatus = labelsButton.parentElement;
  const playfield = element('playfield');
  const canvas = element('action-canvas');
  const geologyCanvas = element('geology-canvas');
  const { width: fieldWidth, height: fieldHeight } = canvas;
  const fieldScaleX = fieldWidth / 1000;
  const translateSprites = CSS.supports('container-type: size') && CSS.supports('translate: 1cqw 1cqh');
  const pivot = { x: 548 * fieldScaleX, y: 97 };
  const idleLength = 54;
  const castSpeed = 840;
  const maxAngle = 79 * Math.PI / 180;
  const nudgeStep = .09;
  const fx = window.createMineEffects(canvas, pivot, reducedMotion);
  const drawGeology = window.createGeologyView(geologyCanvas, reducedMotion);
  const findKinds = { 'Rare fossil':'fossil', Fossil:'fossil', Treasure:'cache', Debris:'debris' };
  const hazardsThatBlock = {
    ...hazards.obstacleEffects,
    ice: {color:'#a5f2ff', cue:'rock', message:'The ice stopped your claw. Try the open side or wait for the ice to clear.'},
    lava: {color:'#ffad60', cue:'hot', message:'Lava stopped the claw. Pick a cooler path until the flow hardens.'},
    steam: {color:'#f4f1de', cue:'steam', message:'The steam sent the claw back. Try again when the vent goes quiet.'},
  };
  const heaveFrames = ['brace', 'heave', 'strain', 'heave'];
  const poses = ['ready', 'cast', 'reel', 'cheer', ...new Set(heaveFrames)];
  const minerArt = new Map();
  const creatureArt = new Map();

  function loadMinerSprites(prefix) {
    if (minerArt.has(prefix)) return minerArt.get(prefix);
    const sprites = new Map(poses.map((pose) => {
      const frame = prefix && pose === 'strain' ? 'brace' : pose;
      const image = new Image();
      image.src = GGM.asset('christmas-miner-' + prefix + frame + '.webp');
      return [pose, image];
    }));
    minerArt.set(prefix, sprites);
    return sprites;
  }

  function loadCreatureSprites(kind) {
    if (creatureArt.has(kind)) return creatureArt.get(kind);
    const sprites = (reducedMotion ? [1] : [1, 2]).map((frame) => {
      const image = new Image();
      image.src = GGM.asset('creature-' + kind + '-' + frame + '.webp');
      return image;
    });
    creatureArt.set(kind, sprites);
    return sprites;
  }

  const normalCount = progress.normalCount;
  let normal = progress.load();
  let graduation = progress.cleared(normal) ? normal : progress.checkpoint();
  let expert = progress.cleared(graduation) ? progress.loadExpert() : null;
  let run = normal;
  if (progress.cleared(normal)) progress.save(normal); // Migrate a finished ten-mine save.
  const routeEnd = () => run.bonusRoute ? stages.length : normalCount;
  let scene = 'home';
  let fitPreference = null;
  let objects = new Map();
  let carriers = new Map();
  let fallingDeposits = [];
  let encounter = null;
  let geologyPhaseAt = null;
  let clawInWater = false;
  let settleUntil = 0;
  let floatTimer = 0;
  let cheerTimer = 0;
  let stampTimer = 0;
  let coolingSeconds = null;
  // Input handlers and the countdown use the same time as the moving claw,
  // even when several steps run together after a delayed background wakeup.
  let stepTime = null;
  const mineNow = () => stepTime ?? performance.now();
  let clockAt = null;
  let clockSecond = -1;
  let mineFrame = null;
  let lastMineFrame = null;
  const markReward = 8;
  const claw = {
    angle: 0, phase: 0, length: idleLength, mode: 'aim',
    target: null, markedId: null, grabbed: null, blocked: null, heavy: false, effort: 0, released: false,
  };
  const visitors = holiday.createVisitors({
    fieldScaleX, moveSprite, getTargets: glinchTargets, takeRock: stealRock, save, reducedMotion, sound,
  });

  function save() {
    if (!run) return;
    if (run.bonusRoute) expert = run;
    else normal = run;
    if (progress.cleared(run)) graduation = run;
    progress.save(run);
  }

  function stage() { return stages[run.stage]; }
  function hasGear(id) { return run.owned.includes(id) || run.mineGear.includes(id); }
  function freeSlots() {
    return run.slots === null ? Infinity : Math.max(0, run.slots - run.sold.length);
  }
  function shiftOver() { return run.remaining === 0 || freeSlots() === 0; }
  function modeName() { return run.bonusRoute ? 'Expert' : run.difficulty === 'expert' ? 'Hard' : run.difficulty === 'classic' ? 'Classic' : 'Normal'; }
  function targetMet() { return run.haul >= run.quota; }
  function active() {
    return scene === 'mine' && !shiftOver() && !element('guide').open && !element('survey-map').open && !quiz.isOpen() && (!document.hidden || minePilot.enabled);
  }
  function canAim() { return active() && claw.mode === 'aim'; }
  function canBlow() { return active() && claw.grabbed && run.pipes > 0; }
  function gone(id) { return run.sold.includes(id) || run.discarded.includes(id) || run.holiday.stolen.includes(id); }
  function elapsedSeconds() { return (run.duration - run.remaining) / 1000; }

  function canCatch(item) { return item.type !== 'present' || item.landed; }

  function hasCatchableFind() {
    for (const item of objects.values()) if (canCatch(item)) return true;
    return false;
  }

  function valueOf(item) {
    const worth = item.value ?? item.specimen.value * item.size.value;
    let bonus = 1;
    if (item.type === 'gold' && hasGear('pouch')) bonus = 1.5;
    if (item.specimen.family.endsWith(' rock') && hasGear('study')) bonus = 1.35;
    return Math.round(worth * bonus);
  }

  function haulValue(item) {
    return run.slots === null ? valueOf(item) : Math.round(item.value ?? item.specimen.value * item.size.value);
  }

  function priceTag(item) {
    if (item.type === 'treasure') return 'Sealed reward';
    const value = haulValue(item);
    const extra = valueOf(item) - value;
    return value + ' coins' + (extra ? ' (+' + extra + ' wallet bonus)' : '');
  }

  function spareHaul() {
    if (targetMet()) return Infinity;
    const values = [];
    for (const deposit of stage().deposits) {
      if (!gone(deposit.id)) {
        const size = sizes[deposit.size || 'standard'];
        values.push(deposit.value ?? Math.round(specimens[deposit.type].value * size.value));
      }
    }
    // Protect the best remaining cart when the target is close.
    values.sort((a,b) => b-a);
    return values.slice(0, freeSlots()).reduce((sum,v)=>sum+v, run.haul-run.quota);
  }

  function glinchCanTake(item, spare) {
    return item !== claw.grabbed && holiday.maySteal(stage(), item) &&
      !item.node.classList.contains('warm') && valueOf(item) <= spare &&
      (run.slots === null || haulValue(item) <= 35);
  }

  function glinchTargets() {
    const spare = spareHaul();
    return [...objects.values()].filter((item) => glinchCanTake(item, spare));
  }

  function stealRock(item) {
    if (objects.get(item.id) !== item || !glinchCanTake(item, spareHaul())) return false;
    const hadFocus = document.activeElement === item.node;
    item.node.remove();
    objects.delete(item.id);
    labelLayout = null;
    if (claw.target === item) {
      claw.target = null;
      aimHighlight();
    }
    fx.burst(item.x, item.y, '#ddeb9e', 13, 'up');
    syncControls();
    if (hadFocus && canAim() && hasCatchableFind()) element('drop').focus({ preventScroll: true });
    return true;
  }

  function renderClock() {
    const left = Math.ceil(run.remaining / 1000);
    if (left === clockSecond) return;
    clockSecond = left;
    element('shift-time').textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    element('shift-clock').classList.toggle('urgent', left <= 10);
  }

  function tickClock(now) {
    if (!active()) {
      clockAt = null;
      return;
    }
    const elapsed = clockAt === null ? 0 : Math.max(0, now - clockAt);
    clockAt = Math.max(now, clockAt ?? now);
    run.remaining = Math.max(0, run.remaining - elapsed);
    const lastSecond = clockSecond;
    renderClock();
    if (run.remaining === 0) {
      endRound();
    } else if (lastSecond !== clockSecond) {
      if (clockSecond <= 5) sound.playCue('tick');
      if (clockSecond === 10) announce('Ten seconds left!');
      save();
    }
  }

  function syncMineLoop() {
    if (!document.hidden && active()) {
      if (mineFrame === null) mineFrame = requestAnimationFrame(frame);
    } else {
      if (mineFrame !== null) cancelAnimationFrame(mineFrame);
      mineFrame = null;
      lastMineFrame = null;
    }
  }

  function resizeMineCanvases() {
    if (scene !== 'mine') return false;
    const { clientWidth, clientHeight } = canvas;
    if (!clientWidth || !clientHeight) return false;
    const ratio = Math.min(devicePixelRatio || 1, 1.25);
    const width = Math.min(fieldWidth, Math.round(clientWidth * ratio));
    const height = Math.min(fieldHeight, Math.round(clientHeight * ratio));
    if (canvas.width === width && canvas.height === height) return false;
    canvas.width = geologyCanvas.width = width;
    canvas.height = geologyCanvas.height = height;
    return true;
  }

  function fitMineToScreen() {
    const available = scene === 'mine' && landscape.matches;
    const viewport = window.visualViewport;
    const height = viewport && Math.abs(viewport.scale - 1) < .02 ? viewport.height : window.innerHeight;
    const fit = available && (fitPreference ?? (height <= 540));
    const wasFitted = document.body.classList.contains('mine-fit');
    document.body.classList.toggle('mine-fit', fit);
    fitTools.hidden = !available;
    const cart = element('cart-strip');
    const anchor = !fit && window.innerWidth >= 850 && height > 520 ? element('aimed') : element('exit-strip');
    if (cart.nextElementSibling !== anchor) anchor.before(cart);
    fitButton.setAttribute('aria-pressed', String(fit));

    const labelsParent = fit ? fitTools : mineStatus;
    if (labelsButton.parentElement !== labelsParent) {
      const hadFocus = document.activeElement === labelsButton;
      labelsParent.insertBefore(labelsButton, fit ? fitButton : null);
      if (hadFocus) labelsButton.focus({ preventScroll: true });
    }
    if (fit && height > 0) {
      document.body.style.setProperty('--mine-viewport-height', Math.floor(height) + 'px');
    } else {
      document.body.style.removeProperty('--mine-viewport-height');
    }
    if (fit && !wasFitted) window.scrollTo(0, 0);
  }

  function show(screen) {
    if (scene === 'mine' && screen !== 'mine') visitors.stop();
    if (scene === 'shop' && screen !== 'shop') outpost.leave();
    scene = screen;
    document.body.classList.toggle('mining', screen === 'mine');
    for (const id of ['home','mine','shop','finish']) element(id).hidden = id !== screen;
    fitMineToScreen();
    if (screen !== 'mine') syncMineLoop();
    sound.pick(screen, run?.stage);
    const heading = { home: 'title', mine: 'mine-name', shop: 'shop-title', finish: 'finish-title' }[screen];
    const panel = element(screen);
    panel.classList.remove('entering');
    void panel.offsetWidth;
    panel.classList.add('entering');
    window.scrollTo(0, 0);
    element(heading).focus({ preventScroll: true });
  }

  function expertAction() {
    if (!expert) return 'Start Expert →';
    return expert.screen === 'finish' ? 'Replay Expert ↻' : 'Resume Expert →';
  }

  function renderExpert() {
    const locked = !progress.cleared(graduation);
    const completed = normal ? normal.stage + Number(normal.screen !== 'mine') : 0;
    element('expert-route').classList.toggle('locked',locked);
    element('expert-status').textContent = locked
      ? 'Clear all 10 normal mines to unlock. ' + completed + '/10 cleared.'
      : expert?.screen === 'finish' ? 'Both hidden mines cleared!' :
        expert?.stage === normalCount+1 || expert?.stage === normalCount && expert.screen === 'shop'
          ? 'Deep Sea cleared. Everest awaits!' : 'Two hidden mines unlocked!';
    element('expert-play').hidden = locked;
    element('expert-play').textContent = expert?.screen === 'finish' ? 'Expert results →' : expertAction();
    element('expert-route').querySelectorAll('.destination span').forEach((badge,i) => {
      const done = expert && (expert.stage > normalCount+i || expert.stage === normalCount+i && expert.screen !== 'mine');
      badge.textContent = locked ? 'Locked' : done ? (expert.stars.includes(stages[normalCount+i].id)?'★ Cleared':'Cleared ✓') : 'Expert 0' + (i+1);
    });
  }

  function enterExpert() {
    if (!progress.cleared(graduation)) return;
    if (!expert || (expert.screen === 'finish' && run === expert)) expert = progress.prepareExpert(graduation);
    run = expert;
    save();
    enter();
  }

  function showHome() {
    if (scene === 'mine') {
      tickClock(mineNow());
      clockAt = null;
      save();
    }
    run = normal;
    renderExpert();
    for(const [i,tile] of [...element('route-preview').children].entries()){
      const cleared = normal && (normal.stage>i || normal.stage===i && normal.screen!=='mine');
      const current = !cleared && i===(normal ? normal.stage + Number(normal.screen==='shop') : 0);
      tile.dataset.state = cleared?'cleared':current?'current':'ahead';
      tile.querySelector('em').textContent = cleared?(normal.stars.includes(stages[i].id)?'★ Cleared':'✓ Cleared'):current?'Up next':'Mine '+(i+1);
    }
    const title = run ? (run.screen === 'finish' ? 'View expedition results' : 'Resume expedition') : 'Start expedition';
    const play = element('play');
    play.innerHTML = title + ' <span aria-hidden="true">→</span>';
    if (run) play.removeAttribute('aria-haspopup');
    else play.setAttribute('aria-haspopup', 'dialog');
    element('new-run').hidden = !run;
    element('how-to-play').hidden = !run;
    if (scene !== 'home') show('home');
  }

  function startExpedition() {
    tutorial.open(() => {
      run = progress.start();
      save();
      sound.activate();
      setupMine();
    });
  }

  function enter() {
    if (run) sound.pick(run.screen, run.stage);
    sound.activate();
    if (!run) {
      startExpedition();
      return;
    }
    if (run.screen === 'shop') showShop();
    else if (run.screen === 'finish') showFinish();
    else setupMine();
  }

  function setPose(pose) {
    const miner = element('miner');
    const strength = run.strong ? 'active' : 'normal';
    if (miner.dataset.pose === pose && miner.dataset.strength === strength) return;
    miner.dataset.pose = pose;
    miner.dataset.strength = strength;
    miner.src = loadMinerSprites(run.strong ? 'strong-' : '').get(pose).src;
  }

  function announce(message, good = false) {
    const radio = element('radio');
    radio.textContent = message;
    radio.classList.toggle('is-good', good);
  }

  function scoreFx(amount, precise) {
    let label = element('float-score');
    clearTimeout(floatTimer);
    // Consecutive rewards can overlap. Restart the animation without forcing layout.
    if (!label.hidden) {
      const next = label.cloneNode(false);
      label.replaceWith(next);
      label = next;
    }
    label.textContent = '+' + amount + (precise ? '  ★ +' + markReward + ' wallet' : '');
    label.hidden = false;
    floatTimer = setTimeout(() => { label.hidden = true; }, 930);
    clearTimeout(cheerTimer);
    setPose('cheer');
    cheerTimer = setTimeout(() => {
      if (claw.mode === 'aim') setPose('ready');
    }, 700);
  }

  function updateLedger() {
    element('ledger').innerHTML = run.receipts.length ? run.receipts.map(({type, amount}) =>
      '<li><img src="' + GGM.asset((specimens[type].art || type) + '.webp') + '" alt=""><span>' +
      specimens[type].name + '</span><strong>+' + amount + '</strong></li>'
    ).join('') : '<li>Sales will appear here.</li>';
    const discovery = element('discovery');
    discovery.hidden = !run.discovery;
    element('discovery-name').textContent = run.discovery ? 'Museum find · ' + specimens[run.discovery].name : '';
  }

  function updateConditions() {
    const label = element('hazard-label');
    const timer = element('mine-timer');
    label.dataset.phase = run.phase;
    timer.hidden = run.phase !== 'hot';
    coolingSeconds = null;
    const watches = { quake: 'Fault watch', lava: 'Vent watch', divergent: 'Rift watch', convergent: 'Collision watch' };
    const conditions = {
      stable: [watches[stage().hazard] || (stage().id === 'abyss' ? 'Vent watch' : stage().sand ? 'Wind watch' : stage().ice ? 'Ice watch' : 'Ground steady'), stage().brief],
      shifted: ['Fault slipped', 'The east side dropped and ore shifted. Pull the loose rubble clear or aim around it.'],
      hot: ['Lava flow active', 'Heat blocks the claw where the flow crosses its path. Mine on the other side while it cools.'],
      cooled: ['Lava cooled', 'The route is open. Look for fresh basalt on the flow and an older obsidian seam beside it.'],
      opened: ['Rift opened', 'The two sides moved apart. A deeper basalt ledge and a pocket of copper are now exposed.'],
      uplifted: ['Ground uplifted', 'The rock layers buckled upward and exposed a marble pocket. Clear the loose rubble if it blocks your claw.'],
    };
    label.textContent = conditions[run.phase][0];
    element('mine-brief').textContent = conditions[run.phase][1];
    updateTimer();
  }

  function updateTimer() {
    if (scene !== 'mine' || run.phase !== 'hot') return;
    const left = Math.max(0, Math.ceil((run.remaining - run.coolAt) / 1000));
    if (left === coolingSeconds) return;
    coolingSeconds = left;
    element('mine-timer').textContent = left === 0 ? 'Crust forming…' : 'Cooling in about ' + left + ' s';
  }

  function mineExitLabel() {
    return run.stage < routeEnd() - 1 ? 'Visit the outpost →' : run.bonusRoute ? 'Finish Expert →' : 'Finish normal route →';
  }

  function renderCart() {
    const limited = run.slots !== null;
    element('cart-chip').hidden = element('cart-rule').hidden = !limited;
    element('streak-chip').hidden = limited;
    element('cart-strip').hidden = !limited || shiftOver() || targetMet();
    if (!limited) return;
    const left = freeSlots();
    element('slots-left').textContent = left;
    element('cart-total').textContent = '/' + run.slots;
    const cart = element('cart-chip');
    cart.setAttribute('aria-label',left + ' of ' + run.slots + ' cart slots left');
    cart.style.setProperty('--load', (100 * run.sold.length / run.slots) + '%');
    const cargo = element('cart-cargo');
    const pieces = Math.ceil(run.sold.length / run.slots * 6);
    const contents = stage().id + ':' + run.sold.join(',');
    if (cargo.dataset.contents !== contents) {
      cargo.dataset.contents = contents;
      const deposits = [...stage().deposits, ...fallingDeposits];
      const visible = pieces ? run.sold.slice(-pieces) : [];
      cargo.replaceChildren(...visible.map(id => {
        const item = deposits.find(d => d.id === id);
        const ore = new Image();
        ore.src = GGM.asset((item.art || specimens[item.type].art || item.type) + '.webp');
        ore.alt = '';
        return ore;
      }));
    }
    element('cart-chip').classList.toggle('low',left<=3);
    const meter = element('slot-meter');
    if (meter.children.length !== run.slots) {
      meter.replaceChildren(...Array.from({length:run.slots},()=>document.createElement('i')));
    }
    Array.from(meter.children).forEach((cell,i)=>cell.classList.toggle('filled',i<run.sold.length));
    const need = Math.max(0,run.quota-run.haul);
    element('cart-pace').textContent = need + ' coins to go · Aim for ' +
      Math.ceil(need/Math.max(1,left)) + ' per slot';
  }

  function scoreBoard() {
    renderCart();
    const count=run.markedMinerals.length;
    element('star-meter').textContent=(count===3?'★ ':'☆ ')+count+'/3';
    element('star-meter').classList.toggle('full',count===3);
    element('wallet').textContent = run.coins;
    element('streak').textContent = run.streak;
    element('haul-total').textContent = run.haul + ' / ' + run.quota;
    const meter = element('haul-meter');
    meter.max = run.quota;
    meter.value = run.haul;
    element('exit-strip').hidden = !targetMet() || shiftOver();
    const id = stage().id;
    const passed = progress.quizPassed(run, 'mines', id);
    const label = passed ? mineExitLabel() :
      (progress.quizCount(run, 'mines', id) ? 'Resume field quiz →' : 'Take field quiz →');
    element('exit-note').textContent = passed ? 'Target and field quiz complete. Keep mining or move on.' :
      'Target met. Keep mining or take the field quiz.';
    element('next').textContent = label;
    if (targetMet() && shiftOver()) element('round-action').textContent = label;
  }

  function syncControls() {
    const available = canAim();
    element('pause-mine').disabled=shiftOver();
    const hasDeposits = hasCatchableFind();
    for (const id of ['left','right','drop']) element(id).disabled = !available || !hasDeposits;
    for (const item of objects.values()) {
      const disabled = !available || !canCatch(item);
      if (item.node.disabled !== disabled) item.node.disabled = disabled;
    }
    element('pipe-count').textContent = run.pipes;
    const pipe = element('air-pipe');
    pipe.disabled = !canBlow();
    pipe.setAttribute('aria-label', 'Air Pipe, ' + run.pipes + ' available');
    const labels = { reel: claw.heavy ? 'Heavy haul…' : 'Reeling…', cast: 'Claw out…',
      settling: 'Ground settling…', done: 'Shift ended' };
    const label = labels[claw.mode] || (hasDeposits ? 'Drop claw' : 'Mine cleared');
    element('drop-label').textContent = label;
    element('next').disabled = !available;
  }

  function place(node, x, y) {
    node.style.translate = '';
    node.style.left = (x / fieldWidth * 100) + '%';
    node.style.top = (y / fieldHeight * 100) + '%';
  }

  // Container units keep the sprite aligned with the game coordinates on resize.
  function moveSprite(node, x, y) {
    if (!translateSprites) return place(node, x, y);
    if (!node.style.translate) {
      node.style.left = '0';
      node.style.top = '0';
    }
    node.style.translate = (x / fieldWidth * 100) + 'cqw ' + (y / fieldHeight * 100) + 'cqh';
  }

  function heatDistance(angle) {
    return run.phase === 'hot' ? hazards.contact(stage().pool, pivot, angle, fieldScaleX) : Infinity;
  }

  function decorate(item) {
    const label = item.label || item.specimen.name;
    const cargo = item.animal ? ' carried by a ' + creatures[item.animal].name.toLowerCase() :
      item.track ? ' on a moving cart' : '';
    const description = item.size.name + ' ' + label + cargo + ', ' + priceTag(item).toLowerCase();
    const valuable = hasGear('finder') && haulValue(item) >= 50;
    item.node.classList.toggle('valuable',valuable);
    item.node.title = description;
    item.node.setAttribute('aria-label', 'Inspect ' + description + (valuable ? ', worth at least 50 coins' : ''));
    item.node.classList.toggle('warm',
      heatDistance(Math.atan2(item.x - pivot.x, item.y - pivot.y)) <
      Math.hypot(item.x - pivot.x, item.y - pivot.y) - item.radius);
  }

  function createItem(deposit) {
    const specimen = specimens[deposit.type];
    const node = document.createElement('button');
    node.className = 'find';
    node.type = 'button';
    node.dataset.id = deposit.id;
    const gift = deposit.type === 'present';
    node.dataset.kind = gift ? 'gift' : deposit.type === 'gold' ? 'gold' : findKinds[specimen.family] || 'specimen';
    if (gift) node.classList.add('gift-falling');
    const size = sizes[deposit.size || 'standard'];
    const radius = specimen.radius * size.scale;
    const art = deposit.art || specimen.art || deposit.type;
    node.style.setProperty('--find-width', (2 * radius / fieldWidth * 100) + '%');
    node.style.setProperty('--find-fit-width', (2 * radius / fieldHeight * 100) + 'cqh');
    node.classList.toggle('moving-cargo', Boolean(deposit.track || deposit.animal));
    node.classList.toggle('creature-cargo', Boolean(deposit.animal));
    node.classList.toggle('bat-cargo', deposit.animal === 'bat');
    node.dataset.exposure = stage().deposits.some((entry) => entry.revealBy === deposit.id) ? 'pocket' : '';
    node.innerHTML = '<img src="' + GGM.asset(art + '.webp') + '" alt="" draggable="false"><span class="find-label">' +
      (deposit.label || specimen.name) + '</span>';
    element('finds').append(node);
    const item = { ...deposit, art, specimen, size, radius, speed: specimen.speed * size.speed, node };
    objects.set(deposit.id, item);
    return item;
  }

  function refreshDeposits(animate = false) {
    for (const deposit of stage().deposits) {
      if (deposit.fall) continue;
      if (gone(deposit.id)) continue;
      if (deposit.revealBy && !gone(deposit.revealBy)) continue;
      if (deposit.appear && deposit.appear !== run.phase) continue;
      const known = objects.has(deposit.id);
      const item = objects.get(deposit.id) || createItem(deposit);
      const offset = hazards.displacement(deposit, run.phase);
      item.x = (deposit.x + offset.x) * fieldScaleX;
      item.y = deposit.y + offset.y;
      if (!deposit.track && !deposit.path) place(item.node, item.x, item.y);
      decorate(item);
      if (animate && !known) {
        item.node.classList.add('exposed');
        fx.burst(item.x, item.y, stage().color, 15, 'up');
      }
    }
    moveRockfalls(elapsedSeconds(), false);
    moveCarriers();
    labelLayout = null;
    if (!animate) placeLabels(elapsedSeconds(), true);
    syncControls();
  }

  function buildCarriers() {
    carriers = new Map();
    const field = element('carriers');
    field.replaceChildren();
    for (const deposit of stage().deposits) {
      const path = deposit.track || deposit.path;
      if (!path) continue;
      const animal = creatures[deposit.animal];
      const frames = animal ? loadCreatureSprites(deposit.animal) : null;
      const node = document.createElement('img');
      node.className = 'carrier';
      node.dataset.kind = deposit.animal || 'cart';
      node.dataset.carries = deposit.id;
      const width = animal?.width || 96;
      node.style.setProperty('--body-width', (width / fieldWidth * 100) + '%');
      node.style.setProperty('--body-fit-width', (width / fieldHeight * 100) + 'cqh');
      node.src = frames?.[0].src || GGM.asset('rail-cart.webp');
      node.alt = '';
      node.draggable = false;
      field.append(node);
      carriers.set(deposit.id, { node, path, y: deposit.y, animal, kind: deposit.animal,
        sway: deposit.sway || 0, frames, frame: 0 });
    }
  }

  function moveRockfalls(elapsed, animate = true) {
    let controlsChanged = false;
    for (const deposit of fallingDeposits) {
      if (elapsed < deposit.fall.at || gone(deposit.id)) continue;
      const existing = objects.get(deposit.id);
      const item = existing || createItem(deposit);
      if (item.landed || item === claw.grabbed) continue;
      const gift = item.type === 'present';
      const position = hazards.dropPosition(deposit, elapsed);
      item.x = position.x * fieldScaleX;
      item.y = position.y;
      item.landed = position.landed;
      if (item.landed) {
        place(item.node, item.x, item.y);
        labelLayout = null;
      } else {
        moveSprite(item.node, item.x, item.y);
      }
      if (!reducedMotion) {
        const turn = gift ? Math.sin(position.fraction * Math.PI) * 23 :
          (deposit.x >= deposit.fall.x ? 1 : -1) * position.fraction * 132;
        item.node.firstElementChild.style.rotate = turn + 'deg';
      }
      if (!existing) {
        decorate(item);
        controlsChanged = true;
      }
      if (gift && item.landed) {
        item.node.classList.remove('gift-falling');
        decorate(item);
        controlsChanged = true;
      }
      if (animate && item.landed) {
        fx.burst(item.x, item.y + (gift ? 8 : 30), gift ? '#ffe697' : '#d5ac87', gift ? 19 : 33);
        fx.pulse(item.x, item.y + (gift ? 8 : 24), gift ? '#fff1a6' : '#e9c2a1', gift ? 1 : 2);
        sound.playCue(gift ? 'recover' : 'quake');
      }
    }
    if (controlsChanged) syncControls();
  }

  // Measure labels together and reuse the fixed obstacles until the board changes.
  let labelTime = -Infinity;
  let labelLayout = null;
  function measureLabels() {
    const width = playfield.clientWidth, height = playfield.clientHeight;
    if (!width || !height) return null;
    const fixed = [], moving = [], boxes = [];
    for (const item of objects.values()) {
      if (item === claw.grabbed || (item.fall && !item.landed)) continue;
      const label = item.node.lastElementChild;
      const r = item.node.offsetWidth / 2;
      const entry = {item, label, r, w:label.offsetWidth, h:label.offsetHeight,
        above:!!(item.track || item.animal && item.animal !== 'bat')};
      if (item.track || item.path) moving.push(entry);
      else {
        fixed.push(entry);
        boxes.push({x:item.x*width/fieldWidth, y:item.y*height/fieldHeight, w:r*1.7, h:r*1.7, weight:1});
      }
    }
    fixed.sort((a,b) => b.w-a.w);
    moving.sort((a,b) => b.w-a.w);
    arrangeLabels(fixed, boxes, width, height);
    return {width, height, moving, boxes, grabbed:claw.grabbed};
  }

  function placeLabels(elapsed, force = false) {
    if (!force && elapsed >= labelTime && elapsed - labelTime < .09) return;
    if (!playfield.classList.contains('show-labels')) return;
    labelTime = elapsed;
    if (force || !labelLayout || labelLayout.grabbed !== claw.grabbed) labelLayout = measureLabels();
    if (!labelLayout?.moving.length) return;
    const {moving, boxes, width, height} = labelLayout;
    arrangeLabels(moving, boxes.slice(), width, height);
  }

  function arrangeLabels(items, boxes, width, height) {
    for (const {item,label,r,w,h,above} of items) {
      const x = item.x * width / fieldWidth;
      const y = item.y * height / fieldHeight;
      const dy = (above ? -1 : 1)*(r+h/2+2);
      const dx = r+w/2+2;
      const options = [[0,dy],[0,-dy],[-w*.32,dy],[w*.32,dy],[-dx,0],[dx,0],[-w*.32,-dy],[w*.32,-dy]];
      let best, cost = Infinity;
      for (const [ox,oy] of options) {
        const cx = Math.max(w/2+1,Math.min(width-w/2-1,x+ox));
        const cy = y+oy;
        if (cy<h/2+1 || cy>height-h/2-1) continue;
        let score = 0;
        for (const box of boxes) {
          const overlapX = (w+box.w)/2+1-Math.abs(cx-box.x);
          const overlapY = (h+box.h)/2+1-Math.abs(cy-box.y);
          if (overlapX>0 && overlapY>0) score += overlapX*overlapY*box.weight;
        }
        if (score < cost) {
          cost = score;
          best = {x:cx,y:cy,w,h,weight:5};
          if (!score) break;
        }
      }
      if (!best) continue;
      boxes.push(best);
      label.style.setProperty('--dx',Math.round(best.x-x)+'px');
      label.style.setProperty('--dy',Math.round(best.y-y)+'px');
    }
  }

  function updateEncounter(elapsed) {
    encounter = hazards.encounterState(stage(), elapsed);
    const tag = element('encounter-label');
    if (tag.hidden !== !encounter.alert) tag.hidden = !encounter.alert;
    if (encounter.alert && tag.textContent !== encounter.alert.text) {
      tag.textContent = encounter.alert.text;
      tag.dataset.mode = encounter.alert.mode;
    }
  }

  function carrierPosition(carrier,elapsed) {
    const position = hazards.travel(carrier.path,elapsed);
    const curve = carrier.kind === 'bat' ? position.progress : position.across;
    return {x:position.x * fieldScaleX, y:carrier.y + Math.sin(curve * Math.PI) * carrier.sway,
      forward:position.forward};
  }

  function moveCarriers() {
    const elapsed = elapsedSeconds();
    for (const [id, carrier] of carriers) {
      const { animal, node } = carrier;
      const {x,y,forward} = carrierPosition(carrier,elapsed);
      moveSprite(node, x, y + (animal?.cargoOffset ?? 23));
      if (animal) {
        if (forward !== carrier.forward) {
          node.style.setProperty('--heading', forward ? '1' : '-1');
          carrier.forward = forward;
        }
        const frame = reducedMotion ? 0 : Math.floor(elapsed * animal.tempo) % 2;
        if (frame !== carrier.frame) {
          carrier.frame = frame;
          node.src = carrier.frames[frame].src;
        }
      }
      const cargo = objects.get(id);
      if (!cargo || cargo === claw.grabbed) continue;
      cargo.x = x;
      cargo.y = y;
      moveSprite(cargo.node, x, y);
    }
  }

  function aimHighlight() {
    const tag = element('aimed');
    tag.hidden = !claw.target;
    tag.classList.remove('aligned');
    if (claw.target) {
      const item = claw.target;
      const family=item.specimen.family;
      const category=family==='Mineral'&&run.markedMinerals.includes(item.type)?'Mineral ✓':family;
      tag.textContent = item.size.name + ' ' + (item.label || item.specimen.name) + ' · ' + category + ' · ' + priceTag(item) +
        (haulValue(item) > 0 ? ' · Marked ★ +' + markReward + ' wallet' : ' · No bonus') +
        (materials.includes(item.type) ? ' · Workshop sample' : '') +
        (item.animal ? ' · ' + creatures[item.animal].name : '');
    }
    for (const item of objects.values()) {
      item.node.classList.toggle('selected', item === claw.target);
      item.node.classList.remove('aligned');
    }
  }

  // Estimate where cargo will be when the claw reaches it. Only the mark cue
  // looks ahead. A live cast still has to touch the moving find.
  function markPosition(item) {
    const carrier = carriers.get(item.id);
    if (!carrier) return item;
    let spot = item;
    for (let i = 0; i < 2; i++) {
      const range = Math.hypot(spot.x - pivot.x,spot.y - pivot.y);
      const flight = Math.max(0,range - idleLength - item.radius) / castSpeed;
      spot = carrierPosition(carrier,elapsedSeconds() + flight);
    }
    return spot;
  }

  // Give a short timing window near a chosen item. The claw still swings freely,
  // the clock keeps ticking, and a cart or obstacle can cross the line of travel.
  function checkMark() {
    const item = claw.target;
    if (!item || !haulValue(item)) return;
    const aligned = collision(idleLength,rayLimit(),true)?.item === item;
    item.node.classList.toggle('aligned',aligned);
    element('aimed').classList.toggle('aligned',aligned);
  }

  function markSpeed(swingSpeed) {
    const item = claw.target;
    if (!item || !haulValue(item)) return 1;
    const spot = markPosition(item);
    const dx = spot.x - pivot.x, dy = spot.y - pivot.y;
    const angle = Math.atan2(dx,dy);
    const radius = item.radius + (hasGear('grip') ? 10 : 0);
    const span = Math.asin(Math.min(1,radius / Math.hypot(dx,dy)));
    const error = Math.abs(claw.angle - angle);
    // Keep a usable timing window as the swing speeds up on later maps.
    // Faraway chips slow the claw more than a large, nearby boulder.
    const windowSeconds = run.bonusRoute ? .27 : .35 - run.stage * .005;
    const slow = Math.min(.70, Math.max(.10, 2 * span / (windowSeconds * maxAngle * swingSpeed)));
    const approach = Math.min(1, Math.max(0, (error - span) / .10));
    return slow + (1 - slow) * approach;
  }

  function resetClaw() {
    Object.assign(claw, { angle: 0, phase: 0, length: idleLength, mode: 'aim',
      target: null, markedId: null, grabbed: null, blocked: null, heavy: false, effort: 0, released: false });
    clearTimeout(floatTimer);
    clearTimeout(cheerTimer);
    clearTimeout(stampTimer);
    settleUntil = 0;
    clawInWater = false;
    for (const id of ['float-score','stamp','aimed','time-up']) element(id).hidden = true;
    element('aimed').classList.remove('aligned');
    element('playfield').classList.remove('quake','relayout','bump');
    setPose('ready');
    fx.clear();
  }

  function setupMine() {
    plan = null;
    labelsButton.setAttribute('aria-pressed', 'true');
    playfield.classList.add('show-labels');
    resetClaw();
    geologyPhaseAt = null;
    lastMineFrame = null;
    if (run.phase === 'hot' && run.remaining <= run.coolAt) {
      run.phase = 'cooled';
      run.coolAt = 0;
      save();
    }
    element('playfield').dataset.stage = stage().id;
    element('stage-count').textContent = modeName() + ' · Mine ' + (run.stage+1-(run.bonusRoute ? normalCount : 0)) + ' of ' +
      (run.bonusRoute ? stages.length-normalCount : normalCount);
    element('mine-name').textContent = stage().name;
    element('strength-status').hidden = !run.strong;
    const boundary = hazards.boundaries[stage().hazard];
    const mapLabel = element('boundary-map');
    mapLabel.hidden = !boundary;
    if (boundary) {
      mapLabel.dataset.kind = stage().hazard;
      element('boundary-type').textContent = boundary.title;
      element('boundary-motion').textContent = boundary.motion;
      element('plate-left').textContent = boundary.arrows[0];
      element('plate-right').textContent = boundary.arrows[1];
    }
    const equipped = element('equipped');
    const equipment = gear.filter((item) => hasGear(item.id)).map((item) => item.name);
    equipped.hidden = !equipment.length;
    equipped.textContent = 'Equipped · ' + equipment.join(', ');
    objects = new Map();
    element('finds').replaceChildren();
    const itinerary = holiday.plan(stage(), run.holiday.seed);
    fallingDeposits = [...stage().deposits.filter((deposit) => deposit.fall), ...itinerary.gifts];
    visitors.reset(run.holiday, itinerary, elapsedSeconds());
    buildCarriers();
    show('mine');
    resizeMineCanvases();
    refreshDeposits();
    updateEncounter(elapsedSeconds());
    drawGeology(run.phase, stage(), elapsedSeconds(), encounter, Infinity, true);
    drawClaw(0);
    updateConditions();
    updateLedger();
    scoreBoard();
    const firstCarrier = stage().deposits.find((item) => item.animal && !gone(item.id));
    announce(targetMet() ? 'The haul target is met. Keep digging or head to the next stop.' :
      run.difficulty === 'classic' ? 'Finish this saved mine using the original rules. Challenge starts at the next mine.' :
      run.stage === 0 ? 'Tap to mark a find. Catch it for +' + markReward + ' wallet coins. Mark and catch 3 different minerals for a star!' :
      stage().expert ? stage().brief :
      stage().sand ? 'Blowing sand slows the claw. Aim outside the golden band for a faster haul.' :
      stage().ice ? 'A dashed line warns of ice. Drop on the open side while the ice blocks your claw.' :
      firstCarrier && run.stage >= 6 ? 'Time your drop to catch the mineral carried by the ' + creatures[firstCarrier.animal].name.toLowerCase() + '.' :
        'Tap a find to check its value. Drop when its ring turns green for a wallet bonus.');
    clockSecond = -1;
    renderClock();
    clockAt = mineNow();
    if (shiftOver()) endRound();
    else save();
    syncMineLoop();
  }

  function scan(item, focusClaw = true) {
    if (!item || !canAim()) return;
    claw.target = item;
    aimHighlight();
    checkMark();
    if (!haulValue(item)) announce('This rock takes a cart slot but earns no coins. Try a different find.');
    else if (carriers.has(item.id)) announce('Aim ahead of moving cargo. Green shows when to try. Catch your mark for +' + markReward + ' wallet coins.');
    else announce('The swing slows near your mark. Try dropping on green. Catch your mark for +' + markReward + ' wallet coins.');
    if (focusClaw) element('drop').focus({ preventScroll: true });
  }

  function focusAfterInput(event) {
    return event.detail === 0 || (event.pointerType ? event.pointerType !== 'touch' : !touchPointer.matches);
  }

  function nudge(direction, focusClaw = true) {
    if (!canAim() || !objects.size) return;
    const fraction = Math.max(-1, Math.min(1, (claw.angle + direction * nudgeStep) / maxAngle));
    const phase = Math.asin(fraction);
    claw.phase = Math.cos(claw.phase) < 0 ? Math.PI - phase : phase;
    claw.angle = Math.sin(claw.phase) * maxAngle;
    checkMark();
    if (focusClaw) element('drop').focus({ preventScroll: true });
  }

  function cast() {
    tickClock(mineNow());
    if (!canAim() || !hasCatchableFind()) return;
    claw.mode = 'cast';
    claw.markedId = claw.target?.id ?? null;
    claw.target = null;
    claw.blocked = null;
    claw.released = false;
    aimHighlight();
    setPose('cast');
    syncControls();
    sound.activate();
    sound.playCue('cast');
  }

  function point(distance) {
    return clawMotion.point(pivot, claw.angle, distance);
  }

  function rayLimit() {
    return clawMotion.limit(pivot, claw.angle, fieldWidth, fieldHeight);
  }

  function collision(from, to, preview = false, angle = claw.angle) {
    const direction = { x: Math.sin(angle), y: Math.cos(angle) };
    const extra = hasGear('grip') ? 10 : 0;
    const entry = heatDistance(angle);
    let hit = entry >= from && entry <= to ? { distance: entry, hazard:'lava' } : null;
    const ice = encounter.zone;
    if (ice?.kind === 'ice' && ice.active) {
      const tip = clawMotion.point(pivot, angle, from);
      const inside = tip.y >= ice.top && tip.y <= ice.bottom &&
        tip.x >= ice.left * fieldScaleX && tip.x <= ice.right * fieldScaleX;
      const distance = inside ? from : hazards.contact(ice, pivot, angle, fieldScaleX);
      if (distance >= from && distance <= to && (!hit || distance < hit.distance)) {
        hit = {distance, hazard:'ice'};
      }
    }
    if (encounter.steam === 'burst') {
      const steam = stage().steam;
      let entry = hazards.contact(steam, pivot, angle, fieldScaleX);
      if (entry < from) {
        const tip = clawMotion.point(pivot, angle, from);
        if (tip.y >= steam.top && tip.y <= steam.bottom &&
          Math.abs(tip.x / fieldScaleX - steam.x) <= steam.width) entry = from;
      }
      if (entry >= from && entry <= to && (!hit || entry < hit.distance)) {
        hit = { distance:entry, hazard:'steam' };
      }
    }
    const obstacle = hazards.obstacleHit?.(encounter.extra,pivot,angle,fieldScaleX,from,to);
    if (obstacle && (!hit || obstacle.distance < hit.distance)) hit=obstacle;
    for (const item of objects.values()) {
      if (!canCatch(item)) continue;
      const distance = clawMotion.contact(pivot, direction, preview ? markPosition(item) : item, item.radius + extra, from);
      if (distance <= to && (!hit || distance < hit.distance)) {
        hit = { distance, item };
      }
    }
    return hit;
  }

  function reel(hit) {
    const item = hit?.item;
    claw.mode = 'reel';
    claw.grabbed = item || null;
    claw.blocked = hit?.hazard || null;
    claw.heavy = Boolean(item && item.speed < .64);
    claw.effort = 0;
    setPose(claw.heavy ? 'brace' : 'reel');
    syncControls();
    if (claw.blocked) {
      const effect = hazardsThatBlock[claw.blocked];
      const tip = point(hit.distance);
      fx.burst(tip.x, tip.y, effect.color, 17, 'up');
      fx.pulse(tip.x, tip.y, effect.color, 1);
      sound.playCue(effect.cue);
    } else if (item) {
      item.node.classList.add('in-flight');
      fx.burst(item.x, item.y, item.type === 'gold' ? '#ffd26b' : stage().color, item.specimen.value ? 14 : 7);
      sound.playCue('hit');
      if (claw.heavy) announce((item.label || item.specimen.name) + ' is a heavy haul. ' +
        (run.pipes ? 'Use the Air Pipe to drop it.' : 'Let the winch reel it in.'));
      else if (item.animal) announce('Caught ' + item.specimen.name.toLowerCase() + ' from the ' +
        creatures[item.animal].name.toLowerCase() + '.');
    }
  }

  function revealPocket(id) {
    const revealed = stage().deposits.find((deposit) => deposit.revealBy === id);
    if (!revealed) return false;
    refreshDeposits(true);
    announce(revealed.type === 'treasure' ? 'The fossil slab came loose and revealed a buried chest.' :
      'The shale came loose and exposed a fossil. Look for the new find.', true);
    return true;
  }

  function blow() {
    tickClock(mineNow());
    if (!canBlow()) return;
    const item = claw.grabbed;
    const tip = point(claw.length + 26);
    claw.grabbed = null;
    claw.heavy = false;
    claw.released = true;
    run.pipes -= 1;
    run.streak = 0;
    run.discarded.push(item.id);
    objects.delete(item.id);
    labelLayout = null;
    place(item.node, tip.x, tip.y);
    item.node.classList.add('blown-away');
    setTimeout(() => item.node.remove(), reducedMotion ? 0 : 425);
    fx.burst(tip.x, tip.y, '#d2f7ff', 25);
    fx.pulse(tip.x, tip.y, '#a2eafa', 2);
    sound.playCue('pipe');
    setPose('reel');
    if (!revealPocket(item.id)) announce(item.specimen.name + ' released. The empty claw is reeling back.');
    scoreBoard();
    syncControls();
    save();
  }

  function exposeHazard() {
    const layer = stage();
    if (!layer.hazard || run.phase !== 'stable') return;
    const sales = layer.deposits.filter((deposit) => run.sold.includes(deposit.id) &&
      (deposit.value ?? specimens[deposit.type].value) > 0).length;
    if (sales < layer.trigger) return;
    geologyPhaseAt = elapsedSeconds();
    if (layer.hazard === 'lava') {
      run.phase = 'hot';
      run.coolAt = Math.max(0, run.remaining - 10000);
      refreshDeposits();
      fx.burst(layer.pool.x * fieldScaleX, layer.pool.y - 45, '#ffbc59', 34, 'up');
      announce('The vent erupted! Hot lava blocks some routes. Try another side of the mine.');
      sound.playCue('lava');
    } else {
      const change = {
        quake: ['shifted', 'Earthquake! The ground shifted and rockfall rubble landed in two claw paths.'],
        divergent: ['opened', 'The plates pulled apart. A basalt ledge and copper pocket are exposed.'],
        convergent: ['uplifted', 'The plates pushed together. The layers bent upward and dropped loose rock.'],
      }[layer.hazard];
      run.phase = change[0];
      claw.mode = 'settling';
      settleUntil = Math.max(0, run.remaining - (reducedMotion ? 100 : 660));
      const field = element('playfield');
      field.classList.add('quake','relayout');
      refreshDeposits(true);
      const eventX = layer.hazard === 'quake' ? 621 * fieldScaleX : pivot.x;
      fx.pulse(eventX, 328, stage().color, 3);
      fx.burst(eventX, 305, '#d5c3a3', 24);
      announce(change[1]);
      sound.playCue('quake');
    }
    updateConditions();
  }

  function celebrateTarget() {
    const stamp = element('stamp');
    stamp.hidden = false;
    clearTimeout(stampTimer);
    stampTimer = setTimeout(() => { stamp.hidden = true; }, 1550);
    fx.burst(pivot.x, pivot.y + 61, '#ffdc81', 36, 'up');
    sound.playCue('clear');
  }

  function finishReel() {
    const item = claw.grabbed;
    const precise = item && item.id === claw.markedId && haulValue(item) > 0;
    claw.markedId = null;
    const blockedBy = claw.blocked;
    const released = claw.released;
    claw.grabbed = null;
    claw.blocked = null;
    claw.heavy = false;
    claw.released = false;
    claw.mode = 'aim';
    let paid = 0;
    if (item) {
      item.node.remove();
      objects.delete(item.id);
      labelLayout = null;
      run.sold.push(item.id);
      paid = valueOf(item) + (precise ? markReward : 0);
    }
    if (paid) {
      const metBefore = targetMet();
      const rare = item.specimen.family === 'Rare fossil';
      const fossil = findKinds[item.specimen.family] === 'fossil';
      const treasure = item.type === 'treasure';
      const gift = item.type === 'present';
      const air = treasure ? Math.min(item.air, 5 - run.pipes) : 0;
      run.pipes += air;
      run.coins += paid;
      run.earned += paid;
      const credit = haulValue(item);
      run.haul += credit;
      run.streak += 1;
      run.best = Math.max(run.best, run.streak);
      const sampleKept = progress.keepSample(run, item.type);
      if (!treasure && !gift && item.specimen.family !== 'Debris' && !run.collection.includes(item.type)) run.collection.push(item.type);
      if (rare) run.discovery = item.type;
      run.receipts.unshift({ type: item.type, amount: paid });
      run.receipts = run.receipts.slice(0,3);
      if (treasure) {
        announce('Treasure opened · +' + paid + ' coins' + (air ? ' · +1 Air Pipe' : ''), true);
        fx.burst(pivot.x, pivot.y + 90, '#ffe191', 42, 'up');
      } else if (gift) {
        announce('Santa’s present opened. +' + paid + ' coins toward your haul!', true);
        fx.burst(pivot.x, pivot.y + 66, '#fff0ae', 31, 'up');
      } else {
        announce(fossil ? item.specimen.name + ' logged. Museum reward +' + paid + ' coins.' :
          'Sold ' + item.size.name.toLowerCase() + ' ' + item.specimen.name.toLowerCase() +
          ' for ' + paid + ' coins.' + (sampleKept ? ' +1 workshop sample.' : ''), true);
      }
      if (paid > credit) announce(item.specimen.name + ' · +' + credit + ' haul · +' + (paid-credit) + ' extra wallet coins.', true);
      if (precise && item.specimen.family==='Mineral' && run.markedMinerals.length<3 && !run.markedMinerals.includes(item.type)) {
        run.markedMinerals.push(item.type);
        const count=run.markedMinerals.length;
        announce(item.specimen.name+' · '+count+'/3 different minerals · '+(count===3?'★ Set complete! Clear the mine to keep your star.':'Mark and catch another kind.'), true);
        if(count===3) {
          fx.burst(pivot.x,pivot.y+65,'#ffe195',32,'up');
          sound.playCue('shimmer');
        }
      }
      scoreFx(credit,precise);
      sound.playCue(fossil || treasure || gift || item.type === 'gold' ? 'gold' : 'recover');
      if (!metBefore && targetMet()) celebrateTarget();
      revealPocket(item.id);
      exposeHazard();
      updateLedger();
    } else {
      run.streak = 0;
      if (item) {
        announce('Rubble cleared. That claw path is open again.');
        sound.playCue('rock');
      } else if (blockedBy) {
        announce(blockedBy === 'steam' && stage().id === 'abyss' ?
          'The vent sent the claw back. Wait for the bubbles to settle.' : hazardsThatBlock[blockedBy].message);
      } else if (!released) {
        announce('Empty hook. Try another angle.');
        sound.playCue('miss');
      }
      setPose('ready');
    }
    if (item) fx.bank?.(paid, run.haul >= run.quota, paid > 0 && run.haul - haulValue(item) < run.quota && run.haul >= run.quota);
    if (shiftOver()) {
      endRound();
      return;
    }
    save();
    scoreBoard();
    syncControls();
    if (canAim() && objects.size) element('drop').focus({ preventScroll: true });
    else if (canAim() && targetMet()) element('next').focus({ preventScroll: true });
  }

  function monitorHazards() {
    if (claw.mode === 'settling' && run.remaining <= settleUntil) {
      claw.mode = 'aim';
      setPose('ready');
      element('playfield').classList.remove('relayout','quake');
      syncControls();
    }
    updateTimer();
    if (run.phase === 'hot' && claw.mode === 'aim' && run.remaining <= run.coolAt) {
      run.phase = 'cooled';
      run.coolAt = 0;
      geologyPhaseAt = elapsedSeconds();
      refreshDeposits(true);
      updateConditions();
      announce('The flow cooled. The claw can reach fresh basalt and an exposed obsidian seam.', true);
      sound.playCue('recover');
      save();
    }
  }

  function drawClaw(delta) {
    let guideEnd = null;
    if (claw.mode === 'aim' && hasGear('lens')) {
      const end = rayLimit() - 3;
      const hit = collision(idleLength, end);
      guideEnd = hit ? point(hit.distance) : point(end);
    }
    fx.draw(delta, claw, point(claw.length), guideEnd, stage().color, hasGear('grip'));
  }

  function travelFactor(tip, underwater) {
    const speed = Math.min(tip.y >= encounter.waterline ? underwater : hazards.sandFactor(encounter.zone, tip, fieldScaleX),
      hazards.dragFactor?.(encounter.extra,tip,fieldScaleX) ?? 1);
    return hasGear('winch') ? (1 + speed) / 2 : speed;
  }

  function playFrame(delta, now) {
    tickClock(now);
    if (!active()) return;
    monitorHazards();
    const elapsed = elapsedSeconds();
    updateEncounter(elapsed);
    if (!document.hidden) drawGeology(run.phase, stage(), elapsed, encounter, geologyPhaseAt === null ? Infinity : elapsed - geologyPhaseAt);
    moveRockfalls(elapsed);
    moveCarriers();
    placeLabels(elapsed);
    if (claw.mode === 'aim' || claw.mode === 'settling') {
      const swingSpeed = 1.39 + run.stage * .115;
      const speed = markSpeed(swingSpeed) * swingSpeed * (hasGear('steady') ? .7 : 1) * (reducedMotion ? .76 : 1);
      claw.phase = (claw.phase + delta * speed) % (2 * Math.PI);
      claw.angle = Math.sin(claw.phase) * maxAngle;
      checkMark();
    }
    if (minePilot.enabled) pilotCast(delta);
    let availableTime = delta;
    if (claw.mode === 'cast') {
      const tip = point(claw.length);
      const speed = castSpeed * travelFactor(tip, 488/castSpeed);
      const from = claw.length;
      const limit = rayLimit();
      const to = Math.min(limit, from + delta * speed);
      const hit = collision(from, to);
      claw.length = hit ? hit.distance : to;
      availableTime = Math.max(0, delta - (claw.length - from) / speed);
      if (hit || to === limit) reel(hit);
    }
    if (claw.mode === 'reel') {
      const weight = claw.grabbed?.speed || 1;
      const lift = claw.heavy && hasGear('spring') ? 1.55 : 1;
      const strength = run.strong && claw.grabbed ? 1.65 : 1;
      const drag = travelFactor(point(claw.length), .49);
      claw.length = Math.max(idleLength, claw.length -
        availableTime * 855 * weight * lift * strength * drag * (hasGear('reel') ? 1.4 : 1));
      if (claw.heavy && !reducedMotion) {
        claw.effort += availableTime;
        setPose(heaveFrames[Math.floor(claw.effort * 6) % heaveFrames.length]);
      }
      if (claw.grabbed) {
        const tip = point(claw.length + 26);
        moveSprite(claw.grabbed.node, tip.x, tip.y);
      }
      if (claw.length === idleLength) finishReel();
      if (shiftOver()) return;
    }
    const tip = point(claw.length);
    const submerged = tip.y >= encounter.waterline;
    if (submerged !== clawInWater && encounter.waterline < fieldHeight) {
      const crossing = (encounter.waterline - pivot.y) / (tip.y - pivot.y);
      fx.splash(pivot.x + (tip.x - pivot.x) * crossing, encounter.waterline,
        stage().id === 'crystal' ? '#b9cbff' : '#bdf4f2');
    }
    clawInWater = submerged;
    visitors.update(elapsed);
    if (!document.hidden) drawClaw(delta);
  }

  function endRound() {
    clockAt = null;
    visitors.stop();
    if (claw.grabbed) {
      const item = claw.grabbed;
      item.node.classList.remove('in-flight');
      place(item.node, item.x, item.y);
    }
    Object.assign(claw, { mode: 'done', grabbed: null, target: null, heavy: false, blocked: null, length: idleLength });
    aimHighlight();
    moveRockfalls(elapsedSeconds(), false);
    moveCarriers();
    setPose('ready');
    fx.clear();
    fx.draw(0, claw, point(idleLength), null, stage().color, hasGear('grip'));
    element('stamp').hidden = true;
    const full = !freeSlots();
    element('round-title').textContent = targetMet() ? 'Target reached!' : full ? 'Cart full!' : 'Time’s up!';
    const tip = full ? 'Tap to check values. Leave room for bigger finds.' :
      'Start with valuable finds close to the claw.';
    element('round-summary').textContent = 'You hauled ' + run.haul + ' of ' + run.quota + ' coins. ' +
      (targetMet() ? 'Ready for the next step.' : (run.quota-run.haul) + ' short. ' + tip);
    element('round-action').textContent = 'Retry mine ↻';
    element('time-up').classList.toggle('won',targetMet());
    element('time-up').hidden = false;
    element('round-title').focus({ preventScroll: true });
    announce(full ? 'No cart slots left.' : 'Time’s up. The claw has stopped.');
    sound.playCue(targetMet() ? 'clear' : 'time');
    scoreBoard();
    syncControls();
    save();
  }

  function next() {
    tickClock(mineNow());
    if (scene !== 'mine' || quiz.isOpen() || (!canAim() && claw.mode !== 'done') || !targetMet()) return;
    const id = stage().id;
    if (progress.quizPassed(run, 'mines', id)) {
      leaveMine();
      return;
    }
    clockAt = null;
    save();
    quiz.open({
      kind: 'Field quiz',
      wallet: run,
      onPenalty() {
        save();
        scoreBoard();
      },
      title: stage().name,
      questions: mineQuestions[id],
      position: progress.quizCount(run, 'mines', id),
      backLabel: 'Back to mine',
      continueLabel: mineExitLabel(),
      onCorrect(count) {
        run.quizzes.mines[id] = count;
        save();
      },
      onComplete: leaveMine,
    });
    syncMineLoop();
    syncControls();
  }

  function leaveMine() {
    if(run.markedMinerals.length===3 && !run.stars.includes(stage().id))run.stars.push(stage().id);
    run.screen = run.stage < routeEnd() - 1 ? 'shop' : 'finish';
    run.mineGear = [];
    save();
    if (run.screen === 'shop') showShop();
    else showFinish();
  }

  function roundAction() {
    if (scene !== 'mine' || !shiftOver()) return;
    if (targetMet()) next();
    else {
      progress.retry(run);
      save();
      setupMine();
    }
  }

  function isPacked(item) {
    if (item.nextMine) return run.packedGear.includes(item.id);
    return Boolean(item.limit && run[item.id] >= item.limit);
  }

  function usefulGear(item) {
    return item.id !== 'winch' || stages.slice(run.stage+1).some(stage=>stage.tide || stage.sand);
  }

  function gearPrice(item) {
    return item.costs ? item.costs[run[item.id]] ?? Infinity : item.price;
  }

  function writeGoods() {
    element('shop-wallet').textContent = run.coins;
    element('gear-coins').textContent = run.coins + ' coins';
    const next = progress.rules(run.stage + 1,run.difficulty === 'classic' ? 'challenge' : run.difficulty,run.cart);
    element('next-goals').textContent = 'Next target · ' + next.quota + ' coins · ' + next.slots +
      ' slots · ' + (next.seconds + run.bonus*progress.bonusSeconds) + ' seconds';
    element('goods').innerHTML = gear.map((item) => {
      const owned = run.owned.includes(item.id);
      const stocked = isPacked(item);
      if (!owned && !usefulGear(item)) return '';
      const pipe = item.id === 'pipes';
      const cart = item.id === 'cart';
      const price = gearPrice(item);
      const inventory = cart ? ' · ' + run.cart + '/' + item.limit + ' fitted' : pipe ? ' · ' + run.pipes + ' in your pack' : '';
      return '<article class="gear-card' + (owned ? ' equipped' : '') + '">' +
        '<img src="' + GGM.asset(item.icon + (cart ? '.svg' : '.webp')) + '" alt=""><h2>' + item.name + '</h2>' +
        '<p>' + item.effect + inventory + '</p><button class="' + (owned || stocked ? 'secondary' : 'primary') + '" data-buy="' +
        item.id + '" type="button" ' + (owned || stocked || price > run.coins ? 'disabled' : '') + '>' +
        (owned ? 'Equipped ✓' : stocked ? (cart ? 'Fully upgraded' : pipe ? 'Pack full' : 'Packed for next mine') :
          (cart ? '+1 slot · ' : 'Buy · ') + price + ' coins') + '</button></article>';
    }).join('');
  }

  function showShop() {
    element('shop-count').textContent = run.bonusRoute ? 'Expert · Supply stop ' + (run.stage + 2 - normalCount) + ' of 2' :
      'Supply stop ' + (run.stage + 1) + ' of ' + (normalCount - 1);
    element('descend').textContent = 'Next mine · ' + stages[run.stage + 1].name + ' →';
    element('shop-status').textContent = '';
    writeGoods();
    workshop.updateShelf(run);
    show('shop');
    outpost.enter(run.stage === 0);
  }

  function buy(id) {
    const stock = gear.find((item) => item.id === id);
    if (scene !== 'shop' || !stock || !usefulGear(stock) || run.owned.includes(id) || isPacked(stock) || run.coins < gearPrice(stock)) return;
    run.coins -= gearPrice(stock);
    if (stock.nextMine) run.packedGear.push(id);
    else if (stock.limit) run[id] += 1;
    else run.owned.push(stock.id);
    save();
    writeGoods();
    element('shop-status').textContent = stock.name + ((stock.limit && id !== 'cart') || stock.nextMine ? ' packed. ' : ' equipped. ') + stock.effect;
    element('descend').focus({ preventScroll: true });
    sound.playCue('buy');
    outpost.purchase(id);
  }

  function descend() {
    if (scene !== 'shop') return;
    progress.advance(run);
    save();
    setupMine();
  }

  function writeResults() {
    const fossils = run.collection.filter((id) => specimens[id].family === 'Rare fossil').length;
    const labels = [['Mode', modeName()], ['Coins earned', run.earned], ['Coins left', run.coins], ['Specimen types found', run.collection.length],
      ['Rare fossils', fossils + ' / 2'], ['Best streak', run.best],
      ['★ Collector stars', run.stars.length + ' / ' + routeEnd()],
      ['Field quizzes passed', stages.slice(0,routeEnd()).filter(({ id }) => progress.quizPassed(run, 'mines', id)).length + ' / ' + routeEnd()],
      ['3D hunts completed', run.built.filter(id => run.hunts[id] === window.modelLab.hunts[id].length).length + ' / ' + Object.keys(projects).length],
      ['Exhibits built', run.built.length + ' / ' + Object.keys(projects).length],
      ['Exhibits brought to life', run.built.filter((id) => progress.quizPassed(run, 'exhibits', id)).length +
        ' / ' + Object.keys(projects).length]];
    element('results').innerHTML = labels.map(([title, value]) =>
      '<div><dt>' + title + '</dt><dd>' + value + '</dd></div>').join('');
  }

  function showFinish() {
    element('finish-title').textContent = run.bonusRoute ? 'Everest conquered!' : 'All ten mines cleared!';
    element('finish-note').textContent = run.bonusRoute ?
      'You cleared both Expert mines! Replay from the normal finish with your original coins and gear.' :
      'Expert mode unlocked! Take your coins, cart and gear to Deep Sea, then climb Mount Everest.';
    element('finish-expert').hidden = !progress.cleared(graduation);
    element('finish-expert').textContent = !run.bonusRoute && expert?.screen === 'finish' ? 'Expert results →' : expertAction();
    element('again').textContent = 'Restart normal route';
    writeResults();
    show('finish');
  }

  function openWorkshop(projectId) {
    if (scene !== 'shop' && scene !== 'finish') return;
    const updateExhibits = () => {
      save();
      if (scene === 'finish') writeResults();
      else {
        writeGoods();
        workshop.updateShelf(run);
      }
    };
    workshop.open(run, (id) => {
      if (!progress.build(run, id)) return false;
      updateExhibits();
      sound.playCue('clear');
      return true;
    }, updateExhibits, projectId);
  }

  function reset() {
    element('reset-dialog').close();
    startExpedition();
  }

  function soundLabel() {
    const on = sound.isEnabled();
    element('audio-toggle').setAttribute('aria-pressed', String(on));
    element('audio-toggle').setAttribute('aria-label', on ? 'Sound on' : 'Sound off');
    element('audio-label').textContent = on ? 'Sound on' : 'Sound off';
  }

  function openBook(section) {
    if (scene === 'mine') {
      tickClock(mineNow());
      clockAt = null;
      save();
    }
    guide.open(section, run?.collection || []);
    syncMineLoop();
    if (scene === 'mine') syncControls();
  }

  element('menu').addEventListener('click', showHome);
  element('guide-button').addEventListener('click', () => openBook('classroom'));
  element('finish-book').addEventListener('click', () => openBook('classroom'));
  element('workshop-lab').addEventListener('click', () => openBook('classroom'));
  element('workshop-button').addEventListener('click', () => openWorkshop());
  element('finish-workshop').addEventListener('click', () => openWorkshop());
  element('exhibit-shelf').addEventListener('click', (event) => {
    const slot = event.target.closest('[data-exhibit]');
    if (slot) openWorkshop(slot.dataset.exhibit);
  });
  element('inspect-discovery').addEventListener('click', () => openBook('fossils'));
  element('guide').addEventListener('close', () => {
    if (scene !== 'mine') return;
    clockAt = mineNow();
    syncMineLoop();
    syncControls();
  });
  element('field-quiz').addEventListener('close', () => {
    if (scene !== 'mine') return;
    clockAt = mineNow();
    syncMineLoop();
    scoreBoard();
    syncControls();
    if (shiftOver()) element('round-action').focus({ preventScroll: true });
    else element('next').focus({ preventScroll: true });
  });
  element('audio-toggle').addEventListener('click', () => { sound.toggle(); soundLabel(); });
  fitButton.addEventListener('click', () => {
    fitPreference = !document.body.classList.contains('mine-fit');
    fitMineToScreen();
  });
  window.addEventListener('resize', fitMineToScreen);
  window.visualViewport?.addEventListener('resize', fitMineToScreen);
  landscape.addEventListener('change', fitMineToScreen);
  new ResizeObserver(() => {
    if (scene === 'mine') placeLabels(elapsedSeconds(), true);
    if (!resizeMineCanvases()) return;
    const elapsed = elapsedSeconds();
    drawGeology(run.phase, stage(), elapsed, encounter, geologyPhaseAt === null ? Infinity : elapsed - geologyPhaseAt, true);
    drawClaw(0);
  }).observe(playfield);
  labelsButton.addEventListener('click', (event) => {
    const showing = event.currentTarget.getAttribute('aria-pressed') !== 'true';
    event.currentTarget.setAttribute('aria-pressed', String(showing));
    element('playfield').classList.toggle('show-labels', showing);
    if (showing) placeLabels(elapsedSeconds(), true);
  });
  element('expert-play').addEventListener('click',enterExpert);
  element('finish-expert').addEventListener('click',enterExpert);
  element('play').addEventListener('click', enter);
  element('how-to-play').addEventListener('click', () => {
    sound.activate();
    tutorial.open();
  });
  element('new-run').addEventListener('click', () => element('reset-dialog').showModal());
  element('again').addEventListener('click', () => element('reset-dialog').showModal());
  element('cancel-reset').addEventListener('click', () => element('reset-dialog').close());
  element('confirm-reset').addEventListener('click', reset);
  element('left').addEventListener('click', (event) => nudge(-1, focusAfterInput(event)));
  element('right').addEventListener('click', (event) => nudge(1, focusAfterInput(event)));
  element('air-pipe').addEventListener('click', blow);
  element('drop').addEventListener('click', cast);
  element('next').addEventListener('click', next);
  element('round-action').addEventListener('click', roundAction);
  element('descend').addEventListener('click', descend);
  element('goods').addEventListener('click', (event) => {
    const button = event.target.closest('[data-buy]');
    if (button) buy(button.dataset.buy);
  });
  element('finds').addEventListener('click', (event) => {
    const token = event.target.closest('[data-id]');
    if (token) scan(objects.get(token.dataset.id), focusAfterInput(event));
  });
  element('finds').addEventListener('pointerdown', (event) => {
    const cargo = event.target.closest('.moving-cargo');
    if (cargo && event.button === 0) scan(objects.get(cargo.dataset.id), event.pointerType === 'mouse');
  });

  document.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.code === 'KeyP' && !event.repeat && canBlow()) {
      event.preventDefault();
      blow();
      return;
    }
    if (!canAim()) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      nudge(event.key === 'ArrowLeft' ? -1 : 1);
    } else if (event.code === 'Space' && !event.repeat && !event.target.closest?.('button, a, input, summary')) {
      event.preventDefault();
      cast();
    }
  });

  document.addEventListener('visibilitychange', () => {
    sound.setBackgroundPilot(document.hidden && minePilot.enabled);
    clockAt = null;
    syncMineLoop();
    if (scene === 'mine') syncControls();
    save();
  });
  window.addEventListener('pagehide', save);

  const survey=element('survey-map');
  function scout(index){
    if(survey.open || quiz.isOpen() || element('guide').open)return;
    const now=scene==='mine',next=scene==='shop';
    if(now){
      if(!active())return;
      tickClock(mineNow());
      if(shiftOver())return;
      clockAt=null;
      save();
    }
    const layer=stages[index];
    const rules=progress.rules(index,next&&run.difficulty==='expert'?'expert':'challenge',next?run.cart:0);
    const seconds=now?Math.ceil(run.remaining/1000):rules.seconds+(next?run.bonus*progress.bonusSeconds:0);
    const slots=now?freeSlots():rules.slots;
    element('survey-title').textContent=layer.name;
    element('survey-label').textContent=now?'Paused · Field notes':next?'Next destination':'Expedition preview';
    element('survey-close').textContent=now?'Resume →':next?'Back to shop':'Close';
    element('survey-stats').textContent=(now?run.haul+' / '+run.quota:rules.quota)+' coins  ·  '+seconds+'s'+
      (Number.isFinite(slots)?'  ·  '+slots+' slots':'')+(now?' left':'');
    element('survey-summary').textContent=now?element('mine-brief').textContent:layer.brief;
    element('survey-weather').innerHTML=hazards.forecast(layer).map(r=>
      '<article data-impact="'+(r.factor<1?'slow':'block')+'"><b>'+r.name+'</b><small>'+r.effect+'</small><p>'+r.tip+'</p></article>').join('');
    const earned=!next && run?.stars.includes(layer.id);
    const marked=now?run.markedMinerals:[];
    element('star-title').textContent=earned?'★ Collector star earned':marked.length===3?'★ Mineral set complete':'☆ Collector star · Optional';
    element('star-status').textContent=earned?'You caught three different marked minerals in this mine.':
      (marked.length===3?'Clear the mine to keep your star.':'Mark and catch three different minerals in one shift.')+
      (marked.length?'  '+marked.map(type=>specimens[type].name).join(' · '):'');
    const best=now?[...objects.values()].filter(item=>item!==claw.grabbed && canCatch(item)):
      layer.deposits.filter(d=>!d.appear&&!d.revealBy&&!d.fall).map(d=>({...d,specimen:specimens[d.type],size:sizes[d.size||'standard']}));
    const seen=new Set();
    const worth=now?haulValue:item=>Math.round(item.value??item.specimen.value*item.size.value);
    const picks=best.sort((a,b)=>worth(b)-worth(a)).filter(item=>{
      if(!worth(item)||item.specimen.family==='Treasure'||seen.has(item.type))return false;
      seen.add(item.type);return true;
    }).slice(0,3);
    element('survey-heading').hidden=!picks.length;
    element('survey-loot').innerHTML=picks.map(d=>{
      const asset=d.art||d.specimen.art||d.type;
      return '<div><img alt="" src="'+GGM.asset(asset+'.webp')+'"><b>'+d.specimen.name+'</b><small>'+d.specimen.family+'</small><small>'+worth(d)+' coins</small></div>';
    }).join('');
    survey.showModal();
    survey.scrollTop=0;
    if(now){syncMineLoop();syncControls();}
  }
  survey.addEventListener('close',()=>{
    if(scene!=='mine')return;
    clockAt=mineNow();syncControls();syncMineLoop();
  });
  element('survey-next').onclick=()=>scout(run.stage+1);
  element('pause-mine').onclick=()=>scout(run.stage);
  document.addEventListener('keydown',e=>{
    if(!e.repeat && e.key==='Escape' && active() && !document.querySelector('dialog[open]')){
      e.preventDefault();scout(run.stage);
    }
  });
  element('route-preview').innerHTML = stages.slice(0,normalCount).map((mine,i) =>
    '<li style="--stage:'+mine.color+'"><button type="button" aria-haspopup="dialog" data-scout="'+i+'"><img src="'+GGM.asset('christmas-layer-'+mine.id+'.webp')+'" alt="">' +
      '<em></em><div><b>'+mine.name+'</b><small>'+mine.subtitle+'</small></div></button></li>').join('');
  element('route-preview').onclick=e=>{
    const b=e.target.closest('button[data-scout]');
    if(b)scout(Number(b.dataset.scout));
  };
  element('sources').innerHTML = Object.keys(sources).map((id) => '<li>' + guide.source(id) + '</li>').join('');

  // Place the mark inside the active dialog so its backdrop cannot cover it.
  const copyrightMark = element('copyright-mark');
  const openDialogs = new Set();
  const trackDialogs = new MutationObserver((changes) => {
    for (const { target: dialog } of changes) {
      openDialogs.delete(dialog);
      if (dialog.open) openDialogs.add(dialog);
    }
    const topLayer = [...openDialogs].at(-1) ?? document.body;
    if (copyrightMark.parentElement !== topLayer) topLayer.append(copyrightMark);
  });
  for (const dialog of document.querySelectorAll('dialog')) {
    trackDialogs.observe(dialog, { attributeFilter: ['open'] });
  }

  // The policy selects an aiming strategy for a whole cast. Recheck the path
  // on each frame so a moving obstacle never counts as a guaranteed catch.
  let plan = null, menuFrame;
  const minePilot = typeof mineQ === 'undefined' || !window.arcadePilot ? {enabled:false} : arcadePilot('geographygoldminer', enabled => {
    plan = null;
    if (enabled && document.hidden) sound.setBackgroundPilot(true);
    cancelAnimationFrame(menuFrame);
    if (enabled) menuFrame=requestAnimationFrame(menuTick);
    if (enabled && scene === 'home' && !document.querySelector('dialog[open]')) enter();
  }, (delta, now) => {
    stepTime = now;
    // The worker drops long sleep gaps. Do not charge them to the mine timer.
    if (clockAt !== null) clockAt = Math.max(clockAt, now - delta * 1000);
    try {
      pilotMenu();
      if (!minePilot.enabled) return;
      if (element('tutorial').open) tutorial.advancePractice(delta);
      else if (active()) playFrame(delta, now);
    } finally {
      stepTime = null;
    }
  });

  function mineState() {
    const tight = (run.quota - run.haul) / Math.max(1,freeSlots()) >= 34;
    return run.stage * 4 + Number(tight || freeSlots()<=3) * 2 + Number(targetMet());
  }

  function preview(angle) {
    const limit = clawMotion.limit(pivot, angle, fieldWidth, fieldHeight);
    return collision(idleLength, limit, true, angle);
  }

  // Sample both legs of the trip. Water and sand can change the fastest route.
  function tripCost(item, angle, distance) {
    const length = distance-idleLength;
    const lift = item.speed < .64 && hasGear('spring') ? 1.55 : 1;
    const speed = 855*item.speed*lift*(run.strong ? 1.65 : 1)*(hasGear('reel') ? 1.4 : 1);
    let cost = .025;
    for (let i=0;i<6;i++) {
      const tip = clawMotion.point(pivot,angle,idleLength+length*(i+.5)/6);
      cost += length/6*(1/(castSpeed*travelFactor(tip,488/castSpeed)) + 1/(speed*travelFactor(tip,.49)));
    }
    return cost;
  }

  function choosePlan(action) {
    const choices = [];
    const budget = run.remaining/1000;
    const blocked = new Map();
    const slots = freeSlots();
    for (const item of objects.values()) {
      if (!canCatch(item)) continue;
      const blockers = new Set();
      const spot = markPosition(item);
      const dx = spot.x-pivot.x, dy = spot.y-pivot.y;
      const center = Math.atan2(dx,dy);
      const span = Math.asin(Math.min(1,(item.radius+(hasGear('grip')?10:0)) / Math.hypot(dx,dy)));
      for (const offset of [0,-.55,.55,-.88,.88]) {
        const angle = center + offset*span;
        if (Math.abs(angle) > maxAngle) continue;
        const hit = preview(angle);
        if (hit?.item !== item) {
          if (hit?.item) blockers.add(hit.item);
          continue;
        }
        const value = haulValue(item);
        const cost = tripCost(item,angle,hit.distance);
        const moving = carriers.has(item.id);
        // The Q action sets the risk and per-drop overhead of the route search.
        const time = cost + [.18,0,moving ? .45 : 0,.06+Math.abs(offset)*.45][action];
        if (cost + .07 <= budget) {
          choices.push({item,angle,value,time,cost,age:0});
        }
        blockers.clear();
        break;
      }
      for (const obstacle of blockers) {
        blocked.set(obstacle,Math.max(blocked.get(obstacle) || 0,haulValue(item)));
      }
    }

    // A valuable pocket may require a cheaper first haul. Only spend that
    // space if there is room and time to bring back both finds.
    for (const choice of choices) {
      const {item,value,cost} = choice;
      choice.priority = value;
      if (slots < 2 || budget < cost+2) continue;
      const pocket = stage().deposits.find(d=>d.revealBy===item.id && !gone(d.id));
      const reward = pocket ? (pocket.value ?? Math.round(specimens[pocket.type].value *
        sizes[pocket.size || 'standard'].value)) : 0;
      const behind = Math.max(reward,blocked.get(item) || 0);
      // Q-learning selects how strongly to favour opening a blocked route.
      if (behind > value) choice.priority += (behind-value)*[.35,.5,.6,.7][action];
    }
    choices.sort((a,b)=>b.priority-a.priority || b.value-a.value || a.time-b.time);
    const useful = choices.filter(c=>c.priority>0);
    if (!useful.length) return null;
    if (stage().hazard==='lava' && run.phase==='stable') {
      // Collect valuables on the far side before the second sale seals it.
      const buried=useful.find(c=>c.value>=32 && hazards.contact(stage().pool,pivot,c.angle,fieldScaleX)<Math.hypot(c.item.x-pivot.x,c.item.y-pivot.y));
      if (buried) return buried;
    }
    if (run.phase==='hot' && run.coolAt>2000 && slots<=3 && useful[0].priority<32) return null;

    // Normally there is ample time to fill the cart. Near the deadline,
    // compare combinations by total haul within both time and slot limits.
    const count = Math.min(slots,useful.length);
    if (useful.slice(0,count).reduce((t,c)=>t+c.cost,0)+.07<=budget) return useful[0];
    const routes=Array.from({length:count+1},()=>new Map());
    routes[0].set(0,{time:0});
    let best;
    for (const choice of useful) {
      if (!choice.value) continue;
      for (let n=count;n>0;n--) {
        for (const [haul,path] of routes[n-1]) {
          const time=path.time+choice.cost;
          const sum=haul+choice.value;
          if (time+.07>budget || time>=(routes[n].get(sum)?.time ?? Infinity)) continue;
          const route={time,sum,first:path.first || choice};
          routes[n].set(sum,route);
          if (!best || sum>best.sum || (sum===best.sum && time<best.time)) best=route;
        }
      }
    }
    return best?.first || null;
  }

  // Compare round trips for angles reachable with whole taps.
  // Turning at the swing limit gives a second set of reachable angles.
  function aimNow(target) {
    let best;
    for (const edge of [0, -1, 1]) {
      const start = edge ? edge*maxAngle : claw.angle;
      const out = Math.ceil(Math.abs(start-claw.angle)/nudgeStep);
      const nearest = Math.round((target.angle-start)/nudgeStep);
      for (const taps of [nearest,nearest-1,nearest+1]) {
        if (out+Math.abs(taps)>32) continue;
        const angle = start+taps*nudgeStep;
        if (Math.abs(angle)>maxAngle) continue;
        const hit = preview(angle);
        if (hit?.item !== target.item) continue;
        const cost = tripCost(target.item,angle,hit.distance);
        if (!best || cost<best.cost) best={edge,out,taps,cost};
      }
    }
    if (!best) return false;
    for (let i=0;i<best.out;i++) nudge(best.edge,false);
    for (let i=0;i<Math.abs(best.taps);i++) nudge(Math.sign(best.taps),false);
    return true;
  }

  function pilotCast(delta, action) {
    if (!canAim()) return;
    if (!plan || plan.age > .12 || objects.get(plan.item.id)!==plan.item) {
      if (action === undefined) {
        const row = mineQ[mineState()];
        action = row.indexOf(Math.max(...row));
      }
      plan = choosePlan(action);
      if (!plan) return;
      scan(plan.item,false);
    }
    plan.age += delta;
    if (plan.cost + .035 > run.remaining/1000) {
      plan = null;
      return;
    }
    if (!aimNow(plan)) {
      // A narrow gap can still require a fraction of a natural swing.
      for (let taps=0;taps<32 && Math.abs(plan.angle-claw.angle)>nudgeStep/2;taps++) {
        nudge(Math.sign(plan.angle-claw.angle),false);
      }
    }
    if (preview(claw.angle)?.item === plan.item) {
      cast();
      plan = null;
    }
  }

  function pilotMenu() {
    if (!minePilot.enabled) return;
    if (quiz.isOpen()) return quiz.pilotStep();
    if (element('tutorial').open) {
      if (!element('tutorial-next').disabled) element('tutorial-next').click();
      else if (!element('tutorial').querySelector('[data-tutorial-step="haul"]').hidden) {
        const target = document.querySelector('[data-tutorial-find]:not([hidden]):enabled');
        if (target) { target.click(); element('tutorial-drop').click(); }
      } else if (!element('tutorial-build').disabled) element('tutorial-build').click();
      else if (!element('tutorial-quiz').disabled) element('tutorial-quiz').click();
      return;
    }
    if (document.querySelector('dialog[open]')) return;
    if (scene==='mine') {
      if (shiftOver()) roundAction();
      // Reaching the quota unlocks departure, but does not end the shift.
      else if (targetMet() && canAim() && !objects.size && run.phase!=='hot') next();
    } else if (scene==='shop') {
      // Only the expedition's earned coins. buy checks stock and affordability.
      // Pack the two single-shift claw upgrades before permanent purchases.
      for (const id of ['reel','grip','potion','cart','spring','winch','pouch','study']) buy(id);
      descend();
    } else if (scene==='finish' && !run.bonusRoute && progress.cleared(graduation)) {
      enterExpert();
    } else minePilot.stop();
  }
  // Run menu actions only while the pilot is active, including outside the mine loop.
  function menuTick() {
    if (!minePilot.enabled) return;
    if (!document.hidden) pilotMenu();
    if (minePilot.enabled) menuFrame=requestAnimationFrame(menuTick);
  }

  showHome();
  soundLabel();
  function frame(now) {
    mineFrame = null;
    const delta = lastMineFrame === null ? 0 : Math.min(.10, Math.max(0, (now - lastMineFrame) / 1000));
    lastMineFrame = now;
    playFrame(delta, now);
    syncMineLoop();
  }
})();
