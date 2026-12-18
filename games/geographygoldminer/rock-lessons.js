(() => {
  'use strict';

  const rocks = {
    obsidian: {
      sample: 1, type: 'Extrusive igneous rock', makeup: 'Silica-rich volcanic glass',
      texture: 'Glassy, with curved breaks. Usually black, sometimes brown or green.',
      use: 'People made points, scrapers, and other cutting tools with it. Polished obsidian also served as a mirror.',
    },
    granite: {
      sample: 2, type: 'Intrusive igneous rock', makeup: 'Mostly quartz and feldspar, often with darker minerals',
      texture: 'Coarse, speckled crystals visible without a magnifying glass.',
      use: 'Granite supports heavy loads, resists wear, and takes a polish. It is used for buildings and monuments.',
    },
    granodiorite: {
      type: 'Intrusive igneous rock', makeup: 'Quartz, feldspars, and darker minerals',
      texture: 'Coarse interlocking crystals with a usually speckled gray look.',
      use: 'This tough stone can be shaped for monuments. The Rosetta Stone is a carved slab of granodiorite.',
      reference: 'rosetta',
    },
    basalt: {
      sample: 3, type: 'Extrusive igneous rock', makeup: 'Mostly feldspar and dark minerals such as pyroxene',
      texture: 'Dark gray to black. Its grains are usually too small to see clearly.',
      use: 'Crushed basalt supports roads. Cut slabs can become floor tiles or monuments.',
      note: 'Basalt forms much of Earth’s ocean floor. On Mars, repeated flows of basaltic lava built Olympus Mons.',
      reference: 'olympus',
    },
    sandstone: {
      sample: 8, type: 'Sedimentary rock', makeup: 'Sand-sized particles held together by mineral cement',
      texture: 'Gritty, with visible grains about 0.06–2 mm across.',
      use: 'Sandstone serves as building stone. Pore spaces in some sandstone hold groundwater.',
    },
    limestone: {
      sample: 10, type: 'Sedimentary rock', makeup: 'Mostly calcite (calcium carbonate)',
      texture: 'Often pale gray or cream. Some limestone contains shells or fossils.',
      use: 'Limestone is used for building stone and to make lime that can reduce soil acidity.',
      note: 'Limestone at Giza was used for the pyramids. The Great Sphinx was carved directly out of the rock there.',
      reference: 'sphinx',
    },
    marble: {
      sample: 12, type: 'Metamorphic rock', makeup: 'Interlocking grains, often mostly calcite',
      texture: 'Crystals can sparkle like grains of sugar. White stone may have colored veins.',
      use: 'Marble can be carved and polished for floors, sculptures, and monuments.',
      note: 'Heat and pressure rearrange the crystals in limestone as it becomes marble.',
    },
    conglomerate: {
      type: 'Sedimentary rock', makeup: 'Rounded gravel in a finer matrix, bound by mineral cement',
      texture: 'Look for rounded pieces larger than 2 mm. Sandstone is made mostly of smaller grains.',
      use: 'Its rounded pebbles are clues that water or waves moved the sediment before it hardened.',
    },
  };

  const minerals = {
    talc: {
      hardness: 1, formula: 'Mg₃Si₄O₁₀(OH)₂', color: 'Pale green, gray, or white',
      texture: 'Thin flakes with a pearly shine and a soapy feel. A fingernail can scratch it.',
      use: 'Finely ground talc is used as a filler in products such as paint.',
    },
    calcite: {
      hardness: 3, formula: 'CaCO₃', color: 'Often clear or white',
      texture: 'It can split into slanted blocks. Clear pieces may make printed lines look doubled.',
      use: 'Calcite is the main mineral in many limestones and marbles.',
    },
    fluorite: {
      hardness: 4, formula: 'CaF₂', color: 'Green, purple, clear, or other colors',
      texture: 'It often grows in cubes and has a glassy shine.',
      use: 'Some fluorite glows under ultraviolet light. Mineral collectors call this fluorescence.',
    },
    corundum: {
      hardness: 9, formula: 'Al₂O₃', color: 'Many colors, including red ruby and blue sapphire',
      texture: 'Look for six-sided crystals that may have a barrel shape.',
      use: 'Hard corundum can be used in abrasives, which grind and polish other materials.',
    },
    diamond: {
      hardness: 10, formula: 'C', color: 'Often clear, yellowish, or brown',
      texture: 'Rough crystals can have eight triangular faces. Diamond is made of carbon.',
      use: 'Diamond’s scratch resistance makes it useful on cutting and grinding tools.',
    },
  };

  const projects = {
    pyramid: {
      name: 'Great Pyramid of Giza', place: 'Giza, Egypt', art: 'model-pyramid',
      materials: { limestone: 5 }, action: 'Stack limestone blocks',
      explanation: 'Builders used local limestone for much of Khufu’s pyramid and a finer limestone for its smooth outer casing.',
      fact: 'The original pyramid was 146.5 m tall.', source: 'giza',
    },
    point: {
      name: 'Obsidian point', place: 'Museum tool replica', art: 'model-point',
      materials: { obsidian: 4 }, action: 'Mount the replica',
      explanation: 'Obsidian breaks with sharp edges. People used this volcanic glass for tools such as arrowheads and scrapers.',
      fact: 'The Smithsonian collection includes an obsidian point from New Mexico.', source: 'obsidianPoint',
    },
    stele: {
      name: 'Code of Hammurabi', place: 'Ancient Babylon', art: 'model-stele',
      materials: { basalt: 5 }, action: 'Carve the stele',
      explanation: 'An ancient Babylonian law collection was carved on a tall pillar of basalt called a stele.',
      fact: 'The real stele is 225 cm tall and is held by the Louvre.', source: 'hammurabi',
    },
    taj: {
      name: 'Taj Mahal', place: 'Agra, India', art: 'model-taj',
      materials: { marble: 5 }, action: 'Build the marble model',
      explanation: 'White marble could be shaped and polished for the domes, towers, and surfaces of this 17th-century tomb.',
      fact: 'Shah Jahan built it in memory of Mumtaz Mahal.', source: 'tajMahal',
    },
    rushmore: {
      name: 'Mount Rushmore', place: 'South Dakota, United States', art: 'model-rushmore',
      materials: { granite: 4 }, action: 'Sculpt the outcrop',
      explanation: 'The sculpture’s four faces were carved into a large, solid granite outcrop in the Black Hills.',
      fact: 'Each face is about 18 m tall.', source: 'rushmore',
    },
    petra: {
      name: 'Petra’s Treasury', place: 'Petra, Jordan', art: 'model-petra',
      materials: { sandstone: 4 }, action: 'Carve the façade',
      explanation: 'Nabataean builders carved the entrance of the Treasury directly into a red sandstone cliff.',
      fact: 'The Treasury, or Al-Khazneh, is one of many rock-cut buildings at Petra.', source: 'petra',
    },
    machu: {
      name: 'Machu Picchu', place: 'Cusco region, Peru', art: 'model-machu',
      materials: { granite: 3 }, action: 'Build the terraces',
      explanation: 'Inca stoneworkers used local granite on a steep Andean ridge. Stone retaining walls support the stepped terraces.',
      fact: 'The Inca built Machu Picchu in the fifteenth century.', source: 'machu',
    },
    stonehenge: {
      name: 'Stonehenge', place: 'Wiltshire, England', art: 'model-stonehenge',
      materials: { sandstone: 3 }, action: 'Raise the sarsens',
      explanation: 'Use sandstone to model Stonehenge’s larger sarsens. Sarsen is a very hard sandstone. Some horizontal sarsen lintels still rest on two upright stones.',
      fact: 'From inside the monument, the midsummer Sun rises near the Heel Stone.', source: 'stonehenge',
    },
    rosetta: {
      name: 'Rosetta Stone', place: 'Found near Rashid, Egypt', art: 'model-rosetta',
      materials: { granodiorite: 3 }, action: 'Carve the stone replica',
      explanation: 'The surviving piece of this granodiorite slab carries the same decree in hieroglyphic, Demotic, and ancient Greek writing.',
      fact: 'The Greek text helped scholars decipher Egyptian hieroglyphs.', source: 'rosetta',
    },
    tray: {
      name: 'Mineral study tray', place: 'Classroom comparison set',
      materials: { talc: 2, calcite: 2, fluorite: 2, corundum: 2, diamond: 2 },
      action: 'Assemble the tray',
      explanation: 'Display the five lesson minerals by Mohs hardness, from talc at 1 to diamond at 10.',
      fact: 'A harder mineral can scratch a softer one.', source: 'mohs',
    },
  };

  const materials = [...new Set(Object.values(projects).flatMap((project) => Object.keys(project.materials)))];

  function canBuild(run, projectId) {
    const project = Object.hasOwn(projects, projectId) && projects[projectId];
    return project && !run.built.includes(projectId) &&
      Object.entries(project.materials).every(([id, quantity]) => (run.materials[id] ?? 0) >= quantity);
  }

  window.rockLessons = { rocks, minerals, projects, materials, canBuild };
})();
