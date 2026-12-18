(() => {
  'use strict';

  const { specimens, stages } = window.GGM;
  const { projects, materials, canBuild } = window.rockLessons;
  const dialog = document.getElementById('workshop');
  const counter = document.getElementById('workshop-progress');
  const crate = document.getElementById('workshop-crate');
  const gallery = document.getElementById('workshop-projects');
  const room = document.getElementById('hall-room');
  const status = document.getElementById('workshop-status');
  const shelf = document.getElementById('exhibit-shelf');
  const shelfProgress = document.getElementById('exhibit-shelf-progress');
  const source = window.fieldGuide.source;
  const exhibitShow = window.exhibitShow;
  const { quizPassed, stockExhibitMaterials, buySample, price } = window.expeditionProgress;
  const supplyKeys = [
    'ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown',
    'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight',
  ];
  let visit;

  function specimenImage(id) {
    return '<img src="' + GGM.asset(id + '.webp') + '" alt="">';
  }

  function modelImage(project) {
    if (project.art) return '<img class="model-art" src="' + GGM.asset(project.art + '.webp') + '" alt="" loading="lazy">';
    return '<span class="mineral-tray" aria-hidden="true">' + Object.keys(project.materials)
      .map(specimenImage).join('') + '</span>';
  }

  function exhibitCount(run) {
    const unlocked = run.built.filter((id) => quizPassed(run, 'exhibits', id)).length;
    const medals = run.built.filter(id => run.hunts[id] === window.modelLab.hunts[id].length).length;
    return run.built.length + ' of ' + Object.keys(projects).length + ' built · ' + unlocked + ' brought to life · ' + medals + ' hunts complete';
  }

  function materialNames(project) {
    return Object.keys(project.materials).map((id) => specimens[id].name);
  }

  shelf.innerHTML = Object.entries(projects).map(([id, project]) => {
    const names = materialNames(project);
    return `<button class="exhibit-slot" type="button" data-exhibit="${id}" aria-haspopup="dialog">
      <span class="exhibit-model" aria-hidden="true">${modelImage(project)}</span>
      <strong>${project.name}</strong>
      <span class="exhibit-material">${names.length === 1 ? names[0] : names.length + ' minerals'}</span>
      <span class="exhibit-state"></span>
      <progress aria-hidden="true"></progress>
    </button>`;
  }).join('');

  function updateShelf(run) {
    shelfProgress.textContent = exhibitCount(run);
    for (const slot of shelf.querySelectorAll('[data-exhibit]')) {
      const id = slot.dataset.exhibit;
      const built = run.built.includes(id);
      const ready = canBuild(run, id);
      let collected = 0;
      let needed = 0;
      for (const [material, count] of Object.entries(projects[id].materials)) {
        needed += count;
        collected += Math.min(run.materials[material] ?? 0, count);
      }
      slot.dataset.state = built ? 'displayed' : ready ? 'ready' : 'collecting';
      slot.querySelector('.exhibit-state').textContent = built ?
        (quizPassed(run, 'exhibits', id) ? 'Scene unlocked' : 'Exhibit quiz ready') +
          ((run.hunts[id] ?? 0) === window.modelLab.hunts[id].length ? ' · ★ Hunt complete' :
           ' · Hunt ' + (run.hunts[id] ?? 0) + '/3') :
        ready ? 'Ready to build' : collected + ' / ' + needed + ' samples';
      const meter = slot.querySelector('progress');
      meter.max = needed;
      meter.value = built ? needed : collected;
    }
  }

  function projectCost(id, project, run) {
    const upcoming = stages.slice(run.stage + 1);
    return Object.entries(project.materials).map(([material, count]) => {
      const owned = run.materials[material] ?? 0;
      const inStock = owned >= count;
      const next = !inStock && upcoming.find((mine) =>
        mine.deposits.some((deposit) => deposit.type === material));
      return `<li class="${inStock ? 'usable' : ''}">
        ${specimenImage(material)}
        <span>${specimens[material].name}${next ? '<small>Next at ' + next.name + '</small>' : ''}</span>
        <b>${owned} / ${count}</b>
        ${inStock ? '' : `<button type="button" class="secondary" data-sample-buy="${material}" data-for="${id}"
          aria-label="Buy one ${specimens[material].name} sample for ${price(material)} coins" ${run.coins < price(material) ? 'disabled' : ''}>
          Buy 1 · ${price(material)} coins</button>`}
      </li>`;
    }).join('');
  }

  function projectCard(id, project, run, completed) {
    const built = run.built.includes(id);
    const ready = canBuild(run, id);
    const workbench = built ? '<p class="project-plaque">Made with ' + materialNames(project).join(', ') + '</p>' :
      `<ul class="project-cost" aria-label="Samples saved and needed">${projectCost(id, project, run)}</ul>
       <button type="button" class="${ready ? 'primary' : 'secondary'}" data-build="${id}" ${ready ? '' : 'disabled'}>
         ${ready ? project.action : 'Collect more samples'}
       </button>`;
    const art = built
      ? `<button class="project-art project-play" type="button" data-play-exhibit="${id}" aria-haspopup="dialog"
            aria-label="Explore ${project.name}">
          ${modelImage(project)}<span class="display-label">Explore exhibit</span>
        </button>`
      : '<div class="project-art">' + modelImage(project) + '</div>';
    return `<article class="project-card${built ? ' built' : ''}${completed ? ' just-built' : ''}"
      id="project-${id}" tabindex="-1" aria-labelledby="project-title-${id}">
        ${art}
        <div class="project-details">
          <p class="project-place">${project.place}</p>
          <h3 id="project-title-${id}">${project.name}</h3>
          <p>${project.explanation}</p>
          <p class="project-fact">${project.fact}</p>
          <p class="project-source">${source(project.source)}</p>
          ${workbench}
        </div>
      </article>`;
  }

  function updateWallet(run) {
    counter.textContent = exhibitCount(run);
    document.getElementById('hall-coins').textContent = run.coins + ' coins';
    for (const button of gallery.querySelectorAll('[data-sample-buy]')) {
      button.disabled = price(button.dataset.sampleBuy) > run.coins;
    }
  }

  function render(completed) {
    const { run } = visit;
    updateWallet(run);
    const stocked = materials.filter((id) => run.materials[id] > 0);
    crate.innerHTML = stocked.length
      ? '<ul class="crate-list">' + stocked.map((id) => '<li>' + specimenImage(id) +
        '<span>' + specimens[id].name + '</span><b>×' + run.materials[id] + '</b></li>').join('') + '</ul>'
      : '<p>Your crate is empty.</p>';
    gallery.innerHTML = Object.entries(projects).map(([id, project]) =>
      projectCard(id, project, run, completed === id)).join('');
    room.innerHTML = '<p>Tap a model to inspect it.</p>' +
      Object.entries(projects).map(([id, project]) => {
        const built = run.built.includes(id);
        return `<button class="room-model" type="button" data-case="${id}" data-displayed="${built}"
          aria-label="${project.name}${built ? ', explore exhibit' : ', building plans'}">
          ${modelImage(project)}
        </button>`;
      }).join('');
  }

  function focusExhibit(id) {
    const exhibit = document.getElementById('project-' + id);
    exhibit.focus({ preventScroll: true });
    exhibit.scrollIntoView({ block: 'start', inline: 'nearest' });
  }

  function playExhibit(id) {
    if (!visit?.run.built.includes(id)) return;
    const { run, onChange } = visit;
    exhibitShow.open(id, modelImage(projects[id]), run, () => {
      updateWallet(run);
      onChange();
    });
  }

  function inspectExhibit(id) {
    focusExhibit(id);
    playExhibit(id);
  }

  function open(run, build, onChange, projectId) {
    visit = { run, build, onChange, recentKeys: [] };
    status.textContent = '';
    render();
    dialog.showModal();
    dialog.querySelector('.workshop-content').scrollTop = 0;
    if (Object.hasOwn(projects, projectId)) inspectExhibit(projectId);
  }

  room.addEventListener('click', (event) => {
    const display = event.target.closest('[data-case]');
    if (display) inspectExhibit(display.dataset.case);
  });

  gallery.addEventListener('click', (event) => {
    const purchase = event.target.closest('[data-sample-buy]');
    if (purchase && visit) {
      const {sampleBuy: material, for: id} = purchase.dataset;
      if (!buySample(visit.run, id, material)) return;
      visit.onChange();
      window.mineAudio.playCue('buy');
      render();
      const card = document.getElementById('project-' + id);
      const message = 'Added 1 ' + specimens[material].name + ' sample. −' + price(material) + ' coins.';
      status.textContent = message;
      const button = card.querySelector('[data-sample-buy="' + material + '"]:enabled, [data-build]:enabled');
      (button || card).focus({preventScroll:true});
      const feedback = document.createElement('p');
      feedback.className = 'sample-feedback';
      feedback.textContent = message;
      card.querySelector('.project-details').append(feedback);
      return;
    }
    const replay = event.target.closest('[data-play-exhibit]');
    if (replay) {
      playExhibit(replay.dataset.playExhibit);
      return;
    }
    const button = event.target.closest('[data-build]');
    if (!button || !visit || !visit.build(button.dataset.build)) return;
    const id = button.dataset.build;
    render(id);
    status.textContent = 'Added ' + projects[id].name + ' to your exhibit.';
    inspectExhibit(id);
  });

  dialog.addEventListener('keydown', (event) => {
    if (!dialog.open || !visit || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const { recentKeys } = visit;
    recentKeys.push(event.key);
    if (recentKeys.length > supplyKeys.length) recentKeys.shift();
    if (!supplyKeys.every((key, index) => recentKeys[index] === key)) return;

    recentKeys.length = 0;
    event.preventDefault();
    const focused = document.activeElement;
    stockExhibitMaterials(visit.run);
    visit.onChange();
    render();
    status.textContent = visit.run.built.length === Object.keys(projects).length
      ? 'All models are built. Open any exhibit to take or review its quiz.'
      : 'Sample crate stocked. All remaining models are ready to build.';
    if (!focused?.isConnected) {
      status.tabIndex = -1;
      status.focus();
    }
  });

  dialog.addEventListener('close', () => { visit = null; });

  window.mineWorkshop = { open, updateShelf };
})();
