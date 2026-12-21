(() => {
  'use strict';

  const { specimens, sizes } = window.GGM;
  const { projects } = window.rockLessons;
  const { keepSample } = window.expeditionProgress;
  const motion = window.clawMotion;
  const sound = window.mineAudio;
  const quiz = window.fieldQuiz;
  const element = (id) => document.getElementById('tutorial-' + id);
  const dialog = document.getElementById('tutorial');
  const steps = Array.from(dialog.querySelectorAll('[data-tutorial-step]'));
  const title = element('title');
  const back = element('back');
  const next = element('next');
  const canvas = element('canvas');
  const drop = element('drop');
  const left = element('left');
  const right = element('right');
  const haulStatus = element('haul-status');
  const modelStatus = element('build-status');
  const build = element('build');
  const quizButton = element('quiz');
  const { width, height } = canvas;
  const pivot = { x: width / 2, y: 58 };
  const idleLength = 37;
  const maxAngle = .67;
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const finds = Array.from(dialog.querySelectorAll('[data-tutorial-find]'), (node) => {
    const type = node.dataset.tutorialFind;
    const specimen = specimens[type];
    const size = sizes[node.dataset.size];
    const value = Math.round(specimen.value * size.value);
    node.querySelector('b').textContent = '+' + value;
    node.setAttribute('aria-label', 'Aim at ' + specimen.name + ', worth ' + value + ' coins');
    return { node, type, name: specimen.name, value, radius: Math.max(29, specimen.radius * size.scale),
      x: Number(node.dataset.x), y: Number(node.dataset.y), collected: false };
  });
  const haulTarget = finds.reduce((sum, item) => sum + item.value, 0);
  const practiceQuestions = [{
    prompt: 'What brings a finished exhibit to life?',
    choices: ['Buying a Survey Lamp', 'Answering its exhibit questions correctly', 'Reaching a mine’s haul target'],
    answer: 1,
    hint: 'Think about what you do after building a model in the Exhibit Hall.',
    explanation: 'The exhibit quiz unlocks its scene. In the real Exhibit Hall, each model has three questions.',
  }];
  let lesson;
  let effects;
  let claw;
  let frame;
  let previousTime;

  element('haul-meter').max = haulTarget;
  element('limestone-required').textContent = projects.pyramid.materials.limestone;

  function activeStep() { return steps[lesson.index].dataset.tutorialStep; }
  function haulMet() { return lesson.haul >= haulTarget; }
  function canAim() { return dialog.open && activeStep() === 'haul' && !haulMet() && claw.mode === 'aim'; }

  function navigation() {
    const step = steps[lesson.index];
    const last = activeStep() === 'build';
    back.disabled = lesson.index === 0;
    next.disabled = (activeStep() === 'haul' && !haulMet()) || (last && !lesson.lit);
    next.textContent = last ? (lesson.start ? 'Enter Fossil Basin' : 'Finish tutorial') : step.dataset.next;
  }

  function controls() {
    const available = canAim();
    for (const button of [drop,left,right]) button.setAttribute('aria-disabled', String(!available));
    for (const item of finds) item.node.disabled = !available;
  }

  function scores() {
    const samples = Object.values(lesson.materials).reduce((sum, count) => sum + count, 0);
    element('haul').textContent = lesson.haul + ' / ' + haulTarget;
    element('haul-meter').value = lesson.haul;
    element('coins').textContent = lesson.coins;
    element('crate').textContent = samples + (samples === 1 ? ' sample' : ' samples');
  }

  function place(item, spot = item) {
    item.node.style.left = (100 * spot.x / width) + '%';
    item.node.style.top = (100 * spot.y / height) + '%';
  }

  function aimAt(item) {
    if (!canAim() || item.collected) return;
    claw.angle = Math.atan2(item.x - pivot.x, item.y - pivot.y);
    claw.hold = true;
    haulStatus.textContent = 'Lined up with ' + item.name.toLowerCase() + '. Drop the claw when you’re ready.';
    drop.focus({ preventScroll: true });
  }

  function nudge(amount) {
    if (!canAim()) return;
    claw.angle = Math.max(-maxAngle, Math.min(maxAngle, claw.angle + amount));
    claw.hold = true;
    drop.focus({ preventScroll: true });
  }

  function cast() {
    if (!canAim()) return;
    const direction = { x: Math.sin(claw.angle), y: Math.cos(claw.angle) };
    const limit = motion.limit(pivot, claw.angle, width, height);
    let distance = limit, target = null;
    for (const item of finds) {
      if (item.collected) continue;
      const contact = motion.contact(pivot, direction, item, item.radius, idleLength);
      if (contact < distance) {
        distance = contact;
        target = item;
      }
    }
    Object.assign(claw, { mode: 'cast', target, distance });
    haulStatus.textContent = 'The claw is dropping.';
    controls();
    sound.activate();
    sound.playCue('cast');
  }

  function finishCatch() {
    const item = claw.grabbed;
    Object.assign(claw, { mode: 'aim', grabbed: null, target: null, hold: false,
      phase: Math.asin(claw.angle / maxAngle) });
    if (item) {
      item.collected = true;
      item.node.hidden = true;
      item.node.classList.remove('tutorial-hauling');
      lesson.haul += item.value;
      lesson.coins += item.value;
      const kept = keepSample(lesson, item.type);
      haulStatus.textContent = item.name + ' earned you ' + item.value + ' coins and added ' + item.value +
        ' to your haul.' + (kept ? ' A sample went into your crate.' : '') +
        (haulMet() ? ' Haul target met!' : ' Aim for the other find.');
      effects.burst(pivot.x, pivot.y + 39, '#ffe1a3', 17, 'up');
      sound.playCue(haulMet() ? 'clear' : 'recover');
      scores();
    } else {
      haulStatus.textContent = 'The claw came back empty. Adjust your aim and try again.';
      sound.playCue('miss');
    }
    controls();
    navigation();
    if (haulMet() && [left,right,drop].includes(document.activeElement)) next.focus({ preventScroll: true });
  }

  function moveClaw(delta) {
    if (claw.mode === 'aim') {
      if (!claw.hold && !motionPreference.matches && !haulMet()) {
        claw.phase += delta * 1.38;
        claw.angle = Math.sin(claw.phase) * maxAngle;
      }
      return;
    }
    if (claw.mode === 'cast') {
      claw.length = Math.min(claw.distance, claw.length + delta * (motionPreference.matches ? 1120 : 575));
      if (claw.length === claw.distance) {
        claw.mode = 'reel';
        claw.grabbed = claw.target;
        if (claw.grabbed) {
          claw.grabbed.node.classList.add('tutorial-hauling');
          sound.playCue('hit');
        }
      }
      return;
    }
    claw.length = Math.max(idleLength, claw.length - delta * (motionPreference.matches ? 1050 : 465));
    if (claw.grabbed) place(claw.grabbed, motion.point(pivot, claw.angle, claw.length + 23));
    if (claw.length === idleLength) finishCatch();
  }

  function draw(delta) {
    const tip = motion.point(pivot, claw.angle, claw.length);
    const guide = canAim() ? motion.point(pivot, claw.angle, motion.limit(pivot, claw.angle, width, height)) : null;
    effects.draw(delta, claw, tip, guide, '#f5bc71', false);
  }

  function animate(now) {
    if (!dialog.open || activeStep() !== 'haul') return;
    const delta = previousTime ? Math.min(.05,(now - previousTime) / 1000) : 0;
    previousTime = now;
    if (!document.hidden) {
      moveClaw(delta);
      draw(delta);
    }
    frame = requestAnimationFrame(animate);
  }

  function stopPractice() {
    cancelAnimationFrame(frame);
    frame = undefined;
    previousTime = undefined;
  }

  function showStep(index) {
    stopPractice();
    lesson.index = index;
    steps.forEach((step, position) => { step.hidden = position !== index; });
    title.textContent = steps[index].dataset.title;
    element('count').textContent = 'Tutorial · ' + (index + 1) + ' of ' + steps.length;
    navigation();
    element('body').scrollTop = 0;
    title.focus({ preventScroll: true });
    if (activeStep() === 'haul') {
      scores();
      controls();
      draw(0);
      frame = requestAnimationFrame(animate);
    }
    if (activeStep() === 'build' && !lesson.built) {
      modelStatus.textContent = 'You have one limestone sample for the practice pyramid.';
    }
  }

  function open(start) {
    const rule = window.expeditionProgress.rules(0, 'challenge');
    document.getElementById('challenge-info').textContent =
      rule.slots + ' slots · First goal of ' + rule.quota + ' coins in ' + rule.seconds + 's';
    if (dialog.open) return;
    lesson = { index: 0, start, haul: 0, coins: 0, materials: {}, built: false, lit: false };
    claw = { length: idleLength, angle: -.14, phase: -.21, mode: 'aim', grabbed: null, hold: false };
    effects = window.createMineEffects(canvas,pivot,motionPreference.matches);
    for (const item of finds) {
      item.collected = false;
      item.node.hidden = false;
      item.node.classList.remove('tutorial-hauling');
      place(item);
    }
    haulStatus.textContent = 'This practice mine has no timer.';
    modelStatus.textContent = '';
    element('display').dataset.view = 'plans';
    element('display-label').textContent = 'Great Pyramid practice model';
    build.disabled = false;
    quizButton.disabled = true;
    dialog.showModal();
    showStep(0);
  }

  build.addEventListener('click', () => {
    if (lesson.built || !lesson.materials.limestone) return;
    lesson.materials.limestone -= 1;
    lesson.built = true;
    element('display').dataset.view = 'built';
    modelStatus.textContent = 'Pyramid built. Take the practice quiz to light it.';
    build.disabled = true;
    quizButton.disabled = false;
    quizButton.focus({ preventScroll: true });
    sound.playCue('buy');
  });

  quizButton.addEventListener('click', () => {
    if (!lesson.built || lesson.lit) return;
    quiz.open({
      kind: 'Practice exhibit quiz',
      wallet: lesson,
      practice: true,
      onPenalty: scores,
      title: 'Great Pyramid practice model',
      questions: practiceQuestions,
      position: 0,
      backLabel: 'Back to practice',
      continueLabel: 'Light the pyramid',
      onCorrect() {},
      onComplete() {
        lesson.lit = true;
        element('display').dataset.view = 'lit';
        element('display-label').textContent = 'Practice pyramid lit';
        modelStatus.textContent = 'Your exhibit is lit. You’re ready for the expedition!';
        quizButton.disabled = true;
        sound.playCue('clear');
        navigation();
        next.focus({ preventScroll: true });
      },
    });
  });

  back.addEventListener('click', () => showStep(lesson.index - 1));
  next.addEventListener('click', () => {
    if (next.disabled) return;
    if (lesson.index < steps.length - 1) {
      showStep(lesson.index + 1);
      return;
    }
    const start = lesson.start;
    dialog.close();
    start?.();
  });
  drop.addEventListener('click', cast);
  left.addEventListener('click', () => nudge(-.09));
  right.addEventListener('click', () => nudge(.09));
  for (const item of finds) item.node.addEventListener('click', () => aimAt(item));

  dialog.addEventListener('keydown', (event) => {
    if (!canAim() || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      nudge(event.key === 'ArrowLeft' ? -.09 : .09);
    } else if (event.code === 'Space' && !event.repeat && !event.target.closest('button,a,input,summary')) {
      event.preventDefault();
      cast();
    }
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    stopPractice();
    lesson = null;
  });

  function advancePractice(delta) {
    if (dialog.open && activeStep() === 'haul') moveClaw(delta);
  }
  document.addEventListener('visibilitychange', () => { previousTime = undefined; });
  window.expeditionTutorial = { open, advancePractice };
})();
