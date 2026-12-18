(() => {
  'use strict';

  const { specimens, stages, sources } = window.GGM;
  const { rocks: classRocks, minerals: classMinerals, projects } = window.rockLessons;
  const dialog = document.getElementById('guide');
  const content = document.getElementById('book-content');
  const preview = document.getElementById('image-dialog');
  let collection = [];
  let selectedSpecimen = 'limestone';
  const scratchSamples = { 'scratch-first': 'fluorite', 'scratch-second': 'calcite' };

  const familyDescriptions = {
    'Igneous rock': 'Igneous rocks form when melted rock cools and hardens. Underground it is called magma. At the surface it is called lava.',
    'Sedimentary rock': 'Sedimentary rocks often form when layers of sediment are pressed and cemented together.',
    'Metamorphic rock': 'Heat and pressure change an existing rock while it stays solid.',
    'Mineral': 'Minerals are natural solids with a particular composition and crystal structure. Rocks can contain several minerals.',
  };

  function source(key) {
    const [label, url] = sources[key];
    return '<a target="_blank" rel="noopener noreferrer" href="' + url + '">' + label + '</a>';
  }

  function cite(...keys) {
    return '<p class="guide-sources">' + keys.map(source).join(' · ') + '</p>';
  }

  function art(file, alt, caption) {
    return '<figure class="guide-figure"><button type="button" data-enlarge="' + file +
      '"><img src="' + GGM.asset(file + '.webp') + '" alt="' + alt + '">Enlarge image</button><figcaption>' + caption + '</figcaption></figure>';
  }

  function catalogEntry(key) {
    const stone = specimens[key];
    return '<article class="catalog-entry"><button class="specimen-trigger" type="button" data-enlarge="' + key +
      '" aria-label="Enlarge illustration of ' + stone.name + '"><img class="specimen-art" src="' + GGM.asset(key + '.webp') + '" alt="Illustration of ' + stone.name +
      '"></button><h4>' + stone.name + '</h4>' + (collection.includes(key) ? '<span class="logged">✓ Found on this run</span>' : '') +
      '<p>' + stone.formation + '</p><p class="field-tip">' + stone.clue +
      '</p><p class="specimen-source">' + source(stone.source) + '</p></article>';
  }

  function specimenOptions(ids, chosen) {
    return ids.map((id) => '<option value="' + id + '"' + (id === chosen ? ' selected' : '') + '>' +
      specimens[id].name + '</option>').join('');
  }

  function lessonProfile(id) {
    const specimen = specimens[id];
    const rock = classRocks[id];
    const mineral = classMinerals[id];
    const profile = rock || mineral;
    const project = Object.values(projects).find((entry) => Object.hasOwn(entry.materials, id));
    const mines = stages.filter((stage) => stage.deposits.some((deposit) => deposit.type === id));
    const data = [
      ['How it forms', specimen.formation],
      [rock ? 'What it contains' : 'Formula', rock ? rock.makeup : mineral.formula],
      ['Look and feel', profile.texture],
      ['Uses and clues', profile.use],
    ];
    if (mineral) data.splice(2, 0, ['Mohs hardness', mineral.hardness + ' out of 10'], ['Color', mineral.color]);
    const description = data.map(([label, value]) => '<div><dt>' + label + '</dt><dd>' + value + '</dd></div>').join('');
    const readMore = [specimen.source];
    if (project) readMore.push(project.source);
    if (rock?.reference) readMore.push(rock.reference);
    return `<div class="lesson-portrait">
        <button class="specimen-trigger" type="button" data-enlarge="${id}"
          aria-label="Enlarge illustration of ${specimen.name}"><img src="${GGM.asset(id + '.webp')}"
          alt="Illustration of ${specimen.name}"></button>
        ${rock?.sample ? '<p>Class sample ' + rock.sample + '</p>' : ''}
        ${collection.includes(id) ? '<p class="lesson-found">✓ Logged in your guide</p>' : ''}
      </div>
      <div class="lesson-reading">
        <p class="lesson-type">${rock ? rock.type : 'Mineral'}</p>
        <h3>${specimen.name}</h3>
        <dl class="lesson-data">${description}</dl>
        ${rock?.note ? '<p class="lesson-note">' + rock.note + '</p>' : ''}
        <dl class="lesson-route">
          ${project ? '<div><dt>Workshop project</dt><dd>' + project.name + '</dd></div>' : ''}
          <div><dt>Where to mine it</dt><dd>${mines.map((stage) => stage.name).join(', ')}</dd></div>
        </dl>
        ${cite(...readMore)}
      </div>`;
  }

  function scratchRank(id) {
    const rank = classMinerals[id].hardness;
    const steps = Array.from({ length: 10 }, (_, index) => {
      const tick = index + 1;
      return '<li' + (tick === rank ? ' class="rank-mark"' : '') + '>' + tick + '</li>';
    }).join('');
    return `<div class="scratch-reading">
      <div><img src="${GGM.asset(id + '.webp')}" alt=""><strong>Mohs rank ${rank}</strong></div>
      <ol class="rank-scale" aria-hidden="true">${steps}</ol>
    </div>`;
  }

  function scratchOutcome() {
    const [first, second] = Object.values(scratchSamples);
    const a = classMinerals[first].hardness;
    const b = classMinerals[second].hardness;
    if (a === b) return 'Both samples have the same Mohs rank.';
    const [harder, softer] = a > b ? [first, second] : [second, first];
    return specimens[harder].name + ' can scratch ' + specimens[softer].name.toLowerCase() + '.';
  }

  function classroomPage() {
    const groups = Object.keys(familyDescriptions).map((family) => {
      const ids = Object.keys(family === 'Mineral' ? classMinerals : classRocks)
        .filter((id) => specimens[id].family === family);
      return '<optgroup label="' + (family === 'Mineral' ? 'Minerals' : family + 's') + '">' +
        specimenOptions(ids, selectedSpecimen) + '</optgroup>';
    }).join('');
    return `<div class="lesson-intro">
        <h3>Class specimens</h3>
        <p>A mineral has a particular chemical makeup and crystal structure. Rocks may contain one or more minerals, bits of older rocks, or volcanic glass.</p>
      </div>
      <label class="lesson-picker">Explore a specimen
        <select id="lesson-specimen">${groups}</select>
      </label>
      <article id="lesson-profile" class="lesson-profile">${lessonProfile(selectedSpecimen)}</article>
      <section class="lesson-panel">
        <h3>Compare mineral hardness</h3>
        <p>Choose two minerals. A higher Mohs rank means it is harder to scratch. The ranks show order, and the gaps between ranks vary.</p>
        <div class="scratch-pair">
          ${Object.entries(scratchSamples).map(([key, id], index) => `<div class="scratch-sample">
            <label class="lesson-picker">Sample ${index === 0 ? 'A' : 'B'}
              <select id="${key}">${specimenOptions(Object.keys(classMinerals), id)}</select>
            </label>
            <div id="${key}-rank">${scratchRank(id)}</div>
          </div>`).join('')}
        </div>
        <p id="scratch-outcome" role="status" class="scratch-outcome">${scratchOutcome()}</p>
        ${cite('mohs')}
      </section>
      <section class="lesson-panel">
        <h3>Read the rock cycle</h3>
        <div class="cycle-processes">
          <article><h4>Igneous</h4><p>Melted rock cools and hardens. Compare basalt at the surface with granite underground.</p></article>
          <article><h4>Sedimentary</h4><p>Erosion moves sediment. It settles, then pressure and mineral cement can turn it into rock.</p></article>
          <article><h4>Metamorphic</h4><p>Heat and pressure change rock while it stays solid. Limestone can become marble.</p></article>
        </div>
      </section>
      <details class="lesson-references">
        <summary>Class materials used</summary>
        <ul>
          <li>Geo5 40 Rocks and Minerals, slides 8–15 and 16–24</li>
          <li>Geo5 41 Identifying Rocks, slides 12–19</li>
          <li>Geo5 41 Identifying Rocks Table, rock cycle diagram</li>
          <li>Geo5 41 Identifying Rocks booklet, pages 2–7</li>
        </ul>
      </details>`;
  }

  function rockPages() {
    return '<h3>How rocks and minerals form</h3><p>Compare the illustrated textures, grains, and layers. In the mine, each specimen can come in different sizes. Tap it to see its size and sale price.</p>' +
      Object.entries(familyDescriptions).map(([family, description]) => {
        const keys = Object.keys(specimens).filter((key) => specimens[key].family === family);
        const label = family === 'Mineral' ? 'Minerals' : family + 's';
        return '<section class="book-family"><h3>' + label + '</h3><p>' + description +
          '</p><div class="catalog-grid">' + keys.map(catalogEntry).join('') + '</div></section>';
      }).join('') + cite('rocks');
  }

  function fossilPages() {
    return '<h3>Fossils across an ocean</h3><div class="catalog-grid">' + catalogEntry('meso') + catalogEntry('fern') + '</div>' +
      '<section class="guide-article"><h3>Fish fossil slab</h3>' +
      '<p>Look for a skull, ribs, and a tail in the slab. Haul it to the surface to log the find. Some fossil slabs lie over buried treasure chests.</p>' +
      art('skeleton', 'Illustration of a fish skeleton on a dark slab of rock.', 'Fish fossil slab from the mine.') + '</section>' +
      '<section class="guide-article"><h3>Mesosaurus and Pangaea</h3>' +
      '<p>Scientists found Mesosaurus fossils in eastern South America and southern Africa. On the map, the blue fossil band crosses the join between those landmasses. Glossopteris leaves trace a wider band across several southern landmasses.</p>' +
      '<p>Fossils like these helped Alfred Wegener argue that continents were once joined. Pangaea was the supercontinent that held most of Earth’s land together. It broke apart over millions of years.</p>' +
      art('fossil-map', 'A fossil map showing the blue Mesosaurus band crossing South America and Africa.', 'Published USGS map of fossil locations on joined landmasses.') +
      cite('fossils', 'wegener', 'meso') + '</section>' +
      '<section class="guide-article"><h3>What carries continents?</h3>' +
      '<p>Continents ride on slow-moving pieces of Earth’s outer shell called tectonic plates. At divergent boundaries, plates move apart. At convergent boundaries, they move together and one can sink beneath another. At transform boundaries, plates slide past each other.</p>' +
      art('plate-map', 'World map outlining tectonic plates and continents.', 'The heavy lines show tectonic plate boundaries.') + cite('plates', 'boundaries') + '</section>';
  }

  function hazardPages() {
    return '<h3>When the mine changes</h3><p>A dashed path marks a coming rockfall. Steam sends the claw back during a burst. If the water rises, the claw moves more slowly below the waterline.</p>' +
      '<section class="guide-article"><h3>Read the warning outlines</h3>' +
      '<p>A cyan zone slows the claw. An orange barrier sends an empty claw back. Try a shallow find or look across the mine for a clear path. Use Pause to scout the mine without losing time.</p>' +
      stages.map(layer=>'<details><summary>'+layer.name+'</summary>'+window.mineHazards.forecast(layer).map(r=>'<p><b>'+r.name+'</b> · '+r.effect+'. '+r.tip+'</p>').join('')+'</details>').join('')+'</section>' +
      '<section class="guide-article"><h3>Wind and ice</h3>' +
      '<p><b>Sunset Dunes.</b> Wind can carry loose grains away and drop them where the air slows. This builds dunes. In this mine, the golden band shows blowing sand. Keep your claw outside it for a faster haul.</p>' +
      '<p><b>Aurora Glacier.</b> A glacier is a huge mass of ice that moves slowly. It carries rocks that scrape the ground. In this mine, a dashed line warns where ice will block a drop. Aim on the other side until the ice clears.</p></section>' +
      '<section class="guide-article"><h3>Expert field notes</h3>' +
      '<p><b>Deep Sea.</b> At a mid-ocean ridge, plates pull apart. Lava cools quickly into fine-grained basalt. Hot water from seafloor vents mixes with cold seawater and leaves solid minerals behind.</p>' +
      '<p><b>Mount Everest.</b> The Indian and Eurasian plates pushed together and lifted ancient seabed. Marine fossils in limestone high in the Himalayas tell us where the rock formed.</p></section>' +
      '<section class="guide-article"><h3>Read the plate arrows</h3>' +
      '<p><b>← Divergent →</b> At Rift Foundry, the arrows point away from each other. Crust stretches and can break into valleys. Magma can rise through the gap and cool into rock.</p>' +
      '<p><b>→ Convergent ←</b> At Collision Range, the arrows point toward each other. Where two continental plates collide, the crust can fold and rise to build mountains.</p>' +
      '<p>Real plates usually move only centimeters per year. The mines speed up their motion so you can see it happen.</p>' +
      cite('rift','collision') + '</section>' +
      '<section class="guide-article"><h3>Earthquake and rockfall</h3>' +
      '<p>An earthquake starts when rock suddenly slips along a break called a fault. Seismic waves carry shaking away from that slip. A fault can shift the ground, and shaking can loosen rocks. In Fault Line, a slip moves deposits and leaves rubble in the claw’s path.</p>' +
      '<p>In 2019, the Ridgecrest earthquakes in California cracked the ground and caused rockfalls.</p>' +
      '<table class="guide-table"><thead><tr><th scope="col">Local date</th><th scope="col">Magnitude</th></tr></thead><tbody><tr><td>July 4, 2019</td><td>6.4</td></tr><tr><td>July 5, 2019</td><td>7.1</td></tr></tbody></table>' +
      art('trona-highway', 'Cracked, displaced pavement on Highway 178 near Trona.', 'Ground movement during the 2019 Ridgecrest earthquakes shifted this highway.') +
      '<p>Scientists can estimate chances of future shaking. Earthquake early warnings are sent after an earthquake begins, sometimes before the strongest shaking reaches nearby places.</p>' +
      cite('ridgecrest', 'ridgecrestNumbers', 'trona', 'quake', 'forecast') + '</section>' +
      '<section class="guide-article"><h3>Volcanic vent and lava</h3>' +
      '<p>Molten rock is called lava when it reaches the surface. A flow can cover the ground and block a route. A rigid crust forms as the flow cools. Some lava hardens into fine-grained basalt. Silica-rich lava that cools quickly can form obsidian.</p>' +
      '<p>In Magma Works, hot lava blocks the claw. Work around it while it cools. Afterward you can reach fresh basalt and an older obsidian seam.</p>' +
      '<div class="thermal-note"><img src="' + GGM.asset('hot-crust.webp') + '" alt="Illustration of dark lava crust with glowing cracks"><p>The game speeds up cooling. A thick lava flow can stay hot deep inside long after its surface has hardened.</p></div>' +
      art('mauna-loa', 'A line of bright lava fountains at Mauna Loa, Hawaiʻi.', 'Lava fountains at Mauna Loa in November 2022.') +
      '<p>Scientists watch for signals such as more small earthquakes, changing gas, or ground swelling to help forecast eruptions.</p>' +
      cite('mauna','igneous','volcano','monitor','cooling') + '</section>';
  }

  function mapsPage() {
    return '<h3>Reading a hazard map</h3>' +
      '<p>A <b>map key</b> explains the colors and symbols. A <b>compass rose</b> shows directions. Use the <b>scale bar</b> to compare a distance on the map with a distance on Earth.</p>' +
      art('pinatubo-annotated', 'Hazard map with Mount Pinatubo, Clark Air Base and Manila labeled.', 'The orange areas show where hot flows of ash, rock, and gas moved. North is up.') +
      '<p>Manila is southeast of Mount Pinatubo. The summit is roughly two 10 km scale-bar lengths from Clark Air Base.</p>' +
      '<section class="guide-article"><h3>Find a place with coordinates</h3>' +
      '<p>Latitude measures north or south from the Equator, which is 0°. Longitude measures east or west from the Prime Meridian, which is 0°. Pinatubo is at about <b>15.1° N, 120.4° E</b>. Latitude comes first.</p></section>' + cite('pinatubo','coordinates');
  }

  const pages = { classroom: classroomPage, specimens: rockPages, fossils: fossilPages, hazards: hazardPages, maps: mapsPage };

  function openPage(key) {
    content.innerHTML = pages[key]();
    content.scrollTop = 0;
    for (const button of dialog.querySelectorAll('[data-book]')) button.setAttribute('aria-pressed', String(button.dataset.book === key));
  }

  dialog.querySelector('.book-tabs').addEventListener('click', (event) => {
    const section = event.target.closest('[data-book]')?.dataset.book;
    if (section) openPage(section);
  });

  function previewImage(src, alt, caption = '') {
    if (preview.open) return;
    const image = document.getElementById('full-image');
    const captionElement = document.getElementById('full-image-caption');
    image.src = src;
    image.alt = alt;
    captionElement.textContent = caption;
    captionElement.hidden = !caption;
    preview.showModal();
    preview.querySelector('.evidence-scroll').scrollTop = 0;
  }

  content.addEventListener('click', (event) => {
    const button = event.target.closest('[data-enlarge]');
    if (!button) return;
    previewImage(GGM.asset(button.dataset.enlarge + '.webp'), button.querySelector('img').alt);
  });

  content.addEventListener('change', (event) => {
    const { id, value } = event.target;
    if (id === 'lesson-specimen') {
      selectedSpecimen = value;
      document.getElementById('lesson-profile').innerHTML = lessonProfile(value);
    } else if (Object.hasOwn(scratchSamples, id)) {
      scratchSamples[id] = value;
      document.getElementById(id + '-rank').innerHTML = scratchRank(value);
      document.getElementById('scratch-outcome').textContent = scratchOutcome();
    }
  });

  function open(key, recorded) {
    collection = recorded;
    openPage(key);
    if (!dialog.open) dialog.showModal();
  }

  window.fieldGuide = { open, source, previewImage };
})();
