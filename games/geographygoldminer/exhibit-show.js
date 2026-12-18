(() => {
  'use strict';

  const { projects, minerals } = window.rockLessons;
  const { specimens } = window.GGM;
  const { exhibits: exhibitQuestions } = window.expeditionQuizzes;
  const lessons = window.exhibitLessons;
  const readingImages = window.exhibitReadingImages;
  const { quizCount, quizPassed } = window.expeditionProgress;
  const quiz = window.fieldQuiz;
  const modelViewer = window.exhibitModelViewer;
  const dialog = document.getElementById('exhibit-show');
  const stage = document.getElementById('exhibit-show-stage');
  const title = document.getElementById('exhibit-show-title');
  const material = document.getElementById('exhibit-show-material');
  const caption = document.getElementById('exhibit-show-caption');
  const fact = document.getElementById('exhibit-show-fact');
  const replay = document.getElementById('exhibit-show-replay');
  const discover = document.getElementById('exhibit-show-discover');
  const read = document.getElementById('exhibit-show-read');
  const unlock = document.getElementById('exhibit-show-unlock');
  const inspectModel = document.getElementById('exhibit-show-model');
  const cinema = document.getElementById('exhibit-cinema');
  const reading = document.getElementById('exhibit-reading');
  const readingTitle = document.getElementById('exhibit-reading-title');
  const readingContents = reading.querySelector('.exhibit-notes-content');
  const readingQuiz = document.getElementById('exhibit-reading-quiz');
  let activeId;
  let run;
  let onChange;
  let assetsReady;
  let animationRequest = 0;
  let samples = [];

  function art(asset, className = '') {
    return '<img class="' + className + '" src="' + GGM.asset('exhibit-' + asset + '.webp') + '" alt="" draggable="false">';
  }

  function backdrop(place, className = '') {
    return art('scene-' + place, 'show-backdrop ' + className);
  }

  function walker(name, className = '') {
    return '<span class="show-walker ' + className + '">' +
      art(name + '-step-1') + art(name + '-step-2', 'alternate-step') + '</span>';
  }

  function specks(points, className = 'show-drift') {
    return '<span class="' + className + '">' + points.map(([x, y], index) =>
      '<i style="--x:' + x + '%;--y:' + y + '%;--order:' + index + '"></i>'
    ).join('') + '</span>';
  }

  function hardnessTray() {
    return '<div class="show-hardness-tray" role="group" aria-label="Compare mineral hardness">' +
      Object.keys(projects.tray.materials).map((id, order) => `
        <button type="button" class="show-mineral" data-sample="${id}" aria-pressed="false"
            aria-label="${specimens[id].name}, Mohs rank ${minerals[id].hardness}" style="--order:${order}">
          <img src="${GGM.asset(id + '.webp')}" alt="">
          <b>${minerals[id].hardness}</b><span>${specimens[id].name}</span>
        </button>`).join('') + '</div>';
  }

  const effects = {
    pyramid: {
      replay: 'Meet Osiris', discover: 'Light the passage', pin: 'Passage',
      intro: 'In this imagined scene, Osiris, the Egyptian god of the afterlife, appears beside the Great Pyramid as sunlight crosses its limestone blocks.',
      detail: 'Follow the lamplight along blocks of limestone. Finer limestone once covered the outside of the Great Pyramid.',
      props: '<span class="show-sunbeam"></span>' + backdrop('passage', 'show-passage') + '<span class="show-torchlight"></span>' +
        walker('pharaoh', 'show-passage-royal') + art('prop-lamp', 'show-lamp') + walker('osiris', 'show-legend show-osiris'),
    },
    point: {
      replay: 'Tilt the point', discover: 'Compare the glass', pin: 'Glass',
      intro: 'Tilt the obsidian point to catch a flash on its dark, glassy surface.',
      detail: 'Look at the rough rock beside the point. Both are obsidian, a volcanic glass that can break into very sharp edges.',
      props: art('prop-obsidian', 'show-rough-glass') + '<span class="show-glint"></span>',
    },
    stele: {
      scene: 'assembly',
      replay: 'Convene the assembly', discover: 'Read the marks', pin: 'Writing',
      intro: 'In this imagined scene, the legendary Gilgamesh calls the assembly to hear the judgments inscribed on Hammurabi’s stele.',
      detail: 'Compare the clay tablet with the basalt stele. The wedge-shaped marks are a kind of writing called cuneiform.',
      overlay: '<span class="show-wedges"><i></i><i></i><i></i><i></i></span>',
      props: walker('gilgamesh', 'show-legend show-gilgamesh') + art('scribe', 'show-scribe') + art('prop-tablet', 'show-tablet'),
    },
    taj: {
      replay: 'Watch the moon rise', discover: 'Ripple the pool', pin: 'Pool',
      intro: 'Watch moonlight settle on the marble dome and its reflection in the pool.',
      detail: 'Tap different spots in the pool. The ripples stretch and bend the reflected towers as they pass.',
      props: '<span class="show-moon"></span><span class="show-water-shine"></span>' +
        '<span class="show-ripples"><i></i><i></i><i></i></span>',
    },
    rushmore: {
      replay: 'Spotlight the faces', discover: 'Try the chisel', pin: 'Chisel',
      intro: 'Follow the light from one granite face to the next.',
      detail: 'Watch the chisel send out puffs of stone dust. The four faces were carved into a granite outcrop.',
      props: art('carving-tools', 'show-mallet') + '<span class="show-quarry-light"></span>' +
        specks([[59,51],[61,55],[64,52],[65,48],[56,49],[61,45],[62,51],[58,55]], 'show-chips'),
    },
    petra: {
      replay: 'Send the caravan', discover: 'Find the rock layers', pin: 'Sandstone',
      intro: 'A camel caravan crosses the sandstone canyon. Watch the dust rise behind it.',
      detail: 'A closer look shows bands of sand grains cemented into sandstone. Builders carved the Treasury straight into the cliff.',
      props: walker('camel', 'show-camel far') + walker('camel', 'show-camel near') +
        art('prop-sandstone', 'show-sandstone'),
    },
    machu: {
      replay: 'Meet the stoneworker', discover: 'Trace the terraces', pin: 'Terraces',
      intro: 'An Inca stoneworker lifts a shaped block while mist drifts across the Andean ridge.',
      detail: 'Follow the light up the granite retaining walls. Each wall holds a level terrace on the steep slope.',
      overlay: '<span class="show-terrace-light"></span>',
      props: '<span class="show-andes-mist"></span>' + art('inca-builder', 'show-guide-figure show-inca'),
    },
    stonehenge: {
      replay: 'Watch solstice sunrise', discover: 'Find the lintels', pin: 'Lintels',
      intro: 'Watch the midsummer sunrise light up the stones. Stonehenge’s axis points toward the sunrise near the Heel Stone.',
      detail: 'Look across the tops of the uprights. Each stone laid across that gap is a lintel.',
      overlay: '<span class="show-lintel-light"></span>',
      props: '<span class="show-solstice-sun"></span><span class="show-solstice-glow"></span>',
    },
    rosetta: {
      replay: 'Meet the scribe', discover: 'Compare the scripts', pin: 'Scripts',
      intro: 'An imagined scribe opens a scroll beside the broken granodiorite slab.',
      detail: 'Tap a script to find its band on the stone. All three sections carry the same decree.',
      overlay: '<span class="show-script-highlight"></span>',
      props: art('rosetta-scribe', 'show-guide-figure show-rosetta-scribe'),
    },
    tray: {
      replay: 'Light the tray', discover: 'Clear choices',
      intro: 'Tap any two minerals. A higher Mohs rank means a mineral is harder to scratch.',
    },
  };
  const scripts = {
    hieroglyphs: { label: 'Hieroglyphs', note: 'Top · Egyptian hieroglyphs use picture-shaped signs. Some signs stand for sounds.' },
    demotic: { label: 'Demotic', note: 'Middle · Demotic is a flowing script used to write Egyptian.' },
    greek: { label: 'Ancient Greek', note: 'Bottom · Scholars could read ancient Greek and use the matching decree to compare the scripts.' },
  };
  const scriptChoices = '<div class="show-translations" role="group" aria-label="Scripts on the Rosetta Stone" hidden>' +
    Object.entries(scripts).map(([id, { label }]) =>
      '<button type="button" class="secondary" data-script="' + id + '" aria-pressed="false">' + label + '</button>'
    ).join('') + '</div>';
  const dust = specks([[8,69],[14,56],[21,72],[28,33],[36,59],[43,22],
    [52,58],[63,36],[70,65],[77,20],[83,71],[90,49],[93,27],[68,47]]);
  const flashes = specks([[32,54],[38,34],[44,43],[48,60],[55,30],[60,48],[66,56],[73,27]], 'show-flashes');

  async function animate(action, message) {
    const request = ++animationRequest;
    stage.classList.remove('playing');
    stage.dataset.action = action;
    delete stage.dataset.script;
    const translations = stage.querySelector('.show-translations');
    if (translations) {
      translations.hidden = action !== 'detail';
      for (const button of translations.children) button.setAttribute('aria-pressed', 'false');
    }
    caption.textContent = message;
    await assetsReady;
    if (request !== animationRequest || !dialog.open) return;
    void stage.offsetWidth;
    stage.classList.add('playing');
  }

  function markSamples(scratched) {
    for (const button of stage.querySelectorAll('[data-sample]')) {
      const { sample } = button.dataset;
      button.setAttribute('aria-pressed', String(samples.includes(sample)));
      button.classList.toggle('is-scratched', scratched === sample);
    }
  }

  function chooseSample(id) {
    if (samples.includes(id)) {
      samples = samples.filter((sample) => sample !== id);
    } else {
      samples = samples.length === 2 ? [id] : [...samples, id];
    }
    if (samples.length < 2) {
      markSamples();
      const [first] = samples;
      const message = first
        ? specimens[first].name + ' is rank ' + minerals[first].hardness + '. Tap one more mineral to compare.'
        : effects.tray.intro;
      animate('inspect', message);
      return;
    }
    const [harder, softer] = [...samples].sort((a, b) => minerals[b].hardness - minerals[a].hardness);
    markSamples(softer);
    const result = `${specimens[harder].name} (${minerals[harder].hardness}) can scratch ` +
      `${specimens[softer].name.toLowerCase()} (${minerals[softer].hardness}).`;
    animate('scratch', result);
  }

  function playIntro() {
    if (activeId === 'tray') {
      samples = [];
      markSamples();
    }
    animate('intro', effects[activeId].intro);
  }

  function explore(x = 50, y = 84) {
    if (activeId === 'tray') {
      samples = [];
      markSamples();
      animate('inspect', effects.tray.intro);
      return;
    }
    if (activeId === 'taj') {
      stage.style.setProperty('--tap-x', x + '%');
      stage.style.setProperty('--tap-y', y + '%');
    }
    animate('detail', effects[activeId].detail);
  }

  function isUnlocked() {
    return quizPassed(run, 'exhibits', activeId);
  }

  function updateAvailability() {
    const ready = isUnlocked();
    cinema.hidden = !ready;
    read.classList.toggle('primary', !ready);
    read.classList.toggle('secondary', ready);
    replay.hidden = !ready;
    discover.hidden = !ready;
    stage.classList.toggle('show-preview', !ready);
    const pin = stage.querySelector('.show-pin');
    if (pin) pin.hidden = !ready;
    for (const button of stage.querySelectorAll('[data-sample]')) button.disabled = !ready;
    const answered = quizCount(run, 'exhibits', activeId);
    let quizLabel = 'Take exhibit quiz';
    if (ready) quizLabel = 'Review exhibit quiz';
    else if (answered) quizLabel = 'Resume exhibit quiz · ' + answered + ' / 3';
    unlock.textContent = readingQuiz.textContent = quizLabel;
    if (ready) return;
    stage.dataset.action = 'preview';
    caption.textContent = 'Answer three questions to unlock a 3D light show. You can change the colors and light the model yourself.';
  }

  function creditLink(text, href) {
    const link = document.createElement('a');
    link.textContent = text;
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }

  function readingFigure(illustration) {
    const figure = document.createElement('figure');
    figure.className = 'exhibit-notes-photo';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'exhibit-notes-photo-button';
    button.dataset.readingImage = illustration.asset;
    button.setAttribute('aria-label', 'Enlarge image. ' + illustration.alt);
    button.setAttribute('aria-haspopup', 'dialog');
    const image = document.createElement('img');
    image.src = GGM.asset(illustration.asset + '.webp');
    image.alt = illustration.alt;
    image.width = illustration.width;
    image.height = illustration.height;
    image.loading = 'lazy';
    image.decoding = 'async';
    const label = document.createElement('span');
    label.setAttribute('aria-hidden', 'true');
    label.textContent = 'Enlarge image';
    button.append(image, label);
    button.addEventListener('click', () => window.fieldGuide.previewImage(image.src, image.alt, illustration.caption));
    const caption = document.createElement('figcaption');
    caption.textContent = illustration.caption;
    const credit = document.createElement('small');
    credit.className = 'exhibit-notes-photo-credit';
    credit.append(creditLink(illustration.credit, illustration.source), ' · ',
      creditLink(illustration.license, illustration.licenseUrl), ' · WebP copy');
    caption.append(credit);
    figure.append(button, caption);
    return figure;
  }

  function openReading() {
    if (reading.open) return;
    const lesson = lessons[activeId];
    const pictures = readingImages[activeId] ?? {};
    readingTitle.textContent = projects[activeId].name;
    document.getElementById('exhibit-reading-place').textContent = projects[activeId].place;
    const sections = Object.entries(lesson.notes).map(([key, note]) => {
      const section = document.createElement('section');
      const heading = document.createElement('h3');
      const copy = document.createElement('p');
      heading.textContent = note.title;
      copy.textContent = note.text;
      const illustration = pictures[key];
      if (illustration) {
        const text = document.createElement('div');
        text.append(heading, copy);
        section.classList.add('exhibit-note-with-photo');
        section.append(text, readingFigure(illustration));
      } else {
        section.append(heading, copy);
      }
      return section;
    });
    document.getElementById('exhibit-reading-sections').replaceChildren(...sections);
    document.getElementById('exhibit-reading-sources').innerHTML = lesson.sources.map((key) =>
      '<li>' + window.fieldGuide.source(key) + '</li>').join('');
    readingContents.querySelector('details').open = false;
    reading.showModal();
    readingContents.scrollTop = 0;
    readingTitle.focus({ preventScroll: true });
  }

  function startQuiz() {
    if (quiz.isOpen()) return;
    const id = activeId;
    const review = isUnlocked();
    const refresh = () => {
      updateAvailability();
      if (!review && isUnlocked()) {
        playIntro();
        watchShow();
      } else {
        unlock.focus();
      }
    };
    quiz.open({
      kind: review ? 'Exhibit quiz review' : 'Exhibit quiz',
      wallet: run,
      onPenalty: onChange,
      title: projects[id].name,
      questions: exhibitQuestions[id],
      notes: lessons[id].notes,
      position: review ? 0 : quizCount(run, 'exhibits', id),
      backLabel: 'Back to exhibit',
      continueLabel: review ? 'Return to exhibit' : '✦ Start the 3D light show',
      onCorrect(count) {
        if (review) return;
        run.quizzes.exhibits[id] = count;
        onChange();
      },
      onComplete: refresh,
      onDismiss: refresh,
    });
  }

  function showScript(id) {
    stage.dataset.script = id;
    for (const button of stage.querySelectorAll('[data-script]')) {
      button.setAttribute('aria-pressed', String(button.dataset.script === id));
    }
    caption.textContent = scripts[id].note;
  }

  function open(id, model, expedition, saveChange) {
    const effect = effects[id];
    const project = projects[id];
    activeId = id;
    run = expedition;
    onChange = saveChange;
    samples = [];
    title.textContent = project.name;
    material.textContent = id === 'tray' ? 'Mohs hardness' : specimens[Object.keys(project.materials)[0]].name;
    fact.textContent = project.explanation + ' ' + project.fact;
    replay.textContent = effect.replay;
    discover.textContent = effect.discover;
    stage.dataset.effect = id;
    stage.classList.remove('playing');
    delete stage.dataset.script;
    const modelArt = id === 'tray' ? '' : '<span class="show-model">' + model + (effect.overlay ?? '') + '</span>';
    const reflection = id === 'taj' ? '<span class="show-reflection">' + model + '</span>' : '';
    stage.innerHTML = `<div class="show-scenery" aria-hidden="true">
      ${backdrop(effect.scene ?? id)}<span class="show-light"></span>${reflection}
      ${modelArt}${effect.props ?? ''}${dust}${flashes}
    </div>
    ${id === 'tray' ? hardnessTray() :
      '<button class="show-pin" type="button" aria-label="' + effect.discover + ' in the scene"><span aria-hidden="true">+</span>' +
        effect.pin + '</button>'}
    ${id === 'rosetta' ? scriptChoices : ''}`;
    const images = Array.from(stage.querySelectorAll('img'));
    for (const image of images) image.loading = 'eager';
    assetsReady = Promise.allSettled(images.map((image) => image.decode?.()));
    updateAvailability();
    dialog.showModal();
    dialog.querySelector('.exhibit-show-content').scrollTop = 0;
    if (isUnlocked()) playIntro();
    else read.focus({ preventScroll: true });
  }

  function watchShow() {
    if (isUnlocked()) modelViewer.open(activeId,run,onChange,'film',startQuiz);
  }
  cinema.addEventListener('click',watchShow);
  function inspect3D() {
    modelViewer.open(activeId, run, onChange,'study',startQuiz);
  }

  stage.addEventListener('click', (event) => {
    if (!dialog.open || quiz.isOpen()) return;
    if (!isUnlocked()) {
      inspect3D();
      return;
    }
    const script = event.target.closest('button[data-script]');
    if (script) {
      showScript(script.dataset.script);
      return;
    }
    const sample = event.target.closest('[data-sample]');
    if (sample) {
      chooseSample(sample.dataset.sample);
      return;
    }
    if (event.target.closest('.show-pin')) {
      explore();
      return;
    }
    if (event.target.closest('.show-model')) {
      inspect3D();
      return;
    }
    if (activeId === 'tray') return;
    if (activeId === 'taj') {
      const frame = stage.getBoundingClientRect();
      const y = (event.clientY - frame.top) / frame.height;
      if (y >= .70) {
        explore((event.clientX - frame.left) / frame.width * 100, y * 100);
        return;
      }
    }
    playIntro();
  });
  replay.addEventListener('click', playIntro);
  discover.addEventListener('click', () => explore());
  read.addEventListener('click', openReading);
  unlock.addEventListener('click', startQuiz);
  readingQuiz.addEventListener('click', () => {
    reading.close();
    startQuiz();
  });
  inspectModel.addEventListener('click', inspect3D);
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    animationRequest += 1;
    stage.classList.remove('playing');
  });

  window.exhibitShow = { open };
})();
