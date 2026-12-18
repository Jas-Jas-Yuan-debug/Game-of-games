(() => {
  'use strict';

  const note = (title, text) => ({ title, text });
  const question = (reading, prompt, choices, answer, explanation) => ({ reading, prompt, choices, answer, explanation });

  window.exhibitLessons = {
    pyramid: {
      notes: {
        history: note('A tomb for Khufu',
          'The Great Pyramid of Giza was built in Egypt as a tomb for Pharaoh Khufu about 4,500 years ago. It originally rose 146.5 metres. Inside, passages lead to chambers, including the King’s Chamber.'),
        core: note('Limestone from nearby',
          'Workers took most of the limestone from quarries near the building site. Limestone is a sedimentary rock, often made mostly of the mineral calcite. Using local rock kept the journey short for most of the heavy blocks.'),
        casing: note('Stone for the finish',
          'Finer white limestone came from Tura across the Nile. Stoneworkers smoothed it to make the casing, a layer over the whole outside. Granite from Aswan was used inside, including in the King’s Chamber.'),
      },
      sources: ['giza', 'pyramidCasing', 'pyramidQuarries', 'limestone'],
      questions: [
        question('history', 'What was the Great Pyramid built for?', ['A hall for trade', 'A tomb for Khufu', 'A temple for watching the stars'], 1,
          'The Great Pyramid was the tomb of Pharaoh Khufu.'),
        question('core', 'Why was local limestone practical for most of the blocks?', ['The blocks had a shorter trip from quarry to building site', 'Every block could be polished to look like glass', 'Local stone was needed only on the roof'], 0,
          'With a quarry nearby, workers had less distance to move most of the heavy stone.'),
        question('casing', 'Which material gave the pyramid its smooth outer casing?', ['Basalt from the volcanoes', 'Granite from Aswan', 'Fine white limestone from Tura'], 2,
          'Stoneworkers smoothed the finer Tura limestone for the outer surface.'),
      ],
    },
    point: {
      notes: {
        use: note('A point in a museum',
          'A stone point is a tool with a narrow tip. People in many places made points and other tools from obsidian. The Smithsonian has a real obsidian point found in New Mexico.'),
        glass: note('Glass from a volcano',
          'Obsidian forms when lava rich in silica cools quickly. As the lava hardens, few crystals have time to grow. Most of the stone is natural glass, which is why it often looks shiny.'),
        edge: note('Why the edge mattered',
          'Obsidian breaks along smooth, curved surfaces. Where those surfaces meet, the edge can be very sharp. That sharpness made obsidian useful for cutting tools and points.'),
      },
      sources: ['obsidianPoint', 'obsidianTools'],
      questions: [
        question('use', 'What does the Smithsonian object in the reading show?', ['People polished obsidian for pyramid walls', 'People used obsidian as mortar', 'People used obsidian to make points'], 2,
          'The Smithsonian object is a point made from obsidian.'),
        question('glass', 'How did the material for the point form?', ['Lava cooled quickly and formed glass', 'Heat and pressure changed limestone into marble', 'Loose sand grains were cemented together'], 0,
          'Rapid cooling lets natural volcanic glass form before many crystals can grow.'),
        question('edge', 'What property made obsidian useful for cutting?', ['Its crystals grew in soft layers', 'Its curved breaks could leave a sharp edge', 'Its sand grains bent under pressure'], 1,
          'A sharp edge can form where two curved fracture surfaces meet.'),
      ],
    },
    stele: {
      notes: {
        history: note('Laws on a standing stone',
          'Hammurabi ruled Babylon nearly 3,800 years ago. His legal decisions about subjects such as families, property, and trade were carved on an upright stone called a stele. A carving at the top shows the king with the sun god Shamash.'),
        basalt: note('Basalt from cooled lava',
          'The stele is made of dark basalt. Basalt is an igneous rock that forms as lava cools, usually with tiny crystals. Feldspar and pyroxene are common minerals in basalt.'),
        writing: note('A surface for small marks',
          'Scribes used cuneiform, a kind of writing made of wedge-shaped signs. On this stele, the fine-grained basalt provided a solid surface for carving many small signs close together. The signs still survive on the stone today.'),
      },
      sources: ['hammurabi', 'hammurabiLouvre', 'granodiorite'],
      questions: [
        question('history', 'What did the writing on Hammurabi’s stele record?', ['The journeys of ships', 'Legal decisions for Babylon', 'The height of nearby mountains'], 1,
          'The stele recorded decisions about subjects including families, property, and trade.'),
        question('basalt', 'What cooling process formed the stone used for the stele?', ['Cooling seawater built up layers of shells', 'Cooling underground formed large quartz crystals', 'Cooling lava hardened into basalt'], 2,
          'Basalt forms as lava cools and typically contains tiny mineral crystals.'),
        question('writing', 'Why was the fine-grained basalt useful for the stele?', ['Its sand layers could be taken apart like pages', 'It gave carvers a solid surface for small wedge-shaped signs', 'Its crystals could be pressed into clay'], 1,
          'The solid, fine-grained surface let carvers place many small cuneiform signs close together.'),
      ],
    },
    taj: {
      notes: {
        history: note('A garden tomb in Agra',
          'The Taj Mahal is in Agra, India. In the 1600s, Shah Jahan ordered it built in memory of Mumtaz Mahal. The white tomb stands at the end of a garden with a long reflecting pool.'),
        marble: note('The white marble surface',
          'Much of the main tomb’s brickwork is covered with white marble. Marble can form when heat and pressure change limestone deep underground. Calcite is a common mineral in marble that formed from limestone.'),
        inlay: note('Color set into stone',
          'Marble can be carved and polished smooth. Artisans used inlay to decorate the Taj Mahal. They fitted pieces of colored stone, including jasper and carnelian, into the pale marble to make patterns that stand out.'),
      },
      sources: ['tajMahal', 'tajInlay', 'metamorphic'],
      questions: [
        question('history', 'Why did Shah Jahan have the Taj Mahal built?', ['To honor the memory of Mumtaz Mahal', 'To mark an important mountain pass', 'To store the city’s trade goods'], 0,
          'He ordered it built in memory of Mumtaz Mahal.'),
        question('marble', 'Which mineral is common in marble that formed from limestone?', ['Pyroxene', 'Calcite', 'Fluorite'], 1,
          'Calcite is a common mineral in marble formed from limestone.'),
        question('inlay', 'How did artisans use colored stones on the Taj Mahal?', ['They ground the stones into the garden soil', 'They fitted pieces into the marble to make patterns', 'They stacked them to make the brick walls'], 1,
          'Colored pieces set into the pale marble form inlay patterns.'),
      ],
    },
    rushmore: {
      notes: {
        history: note('Four faces in the Black Hills',
          'Mount Rushmore is in the Black Hills of South Dakota. Workers carved the faces of George Washington, Thomas Jefferson, Theodore Roosevelt, and Abraham Lincoln directly into the mountainside. Work took place from 1927 to 1941.'),
        granite: note('A rock face fit for carving',
          'Granite commonly contains quartz and feldspar. For this sculpture, Gutzon Borglum chose a large stretch of fine-grained Harney Peak granite. The carving area had relatively few natural cracks, so workers had a broad, solid surface for the faces.'),
        care: note('Protecting the carving',
          'Granite wears away slowly. Water can still enter cracks, freeze, and expand as it turns to ice. Over time this can widen the cracks. The park seals cracks to help keep water out of the carved rock.'),
      },
      sources: ['rushmore', 'rushmoreReport', 'rushmoreCare', 'granodiorite'],
      questions: [
        question('history', 'How did workers make the faces at Mount Rushmore?', ['They carved them into the mountainside', 'They built them from bricks and covered them with stone', 'They shaped loose sand into four figures'], 0,
          'The workers carved the four faces straight into the mountainside.'),
        question('granite', 'What made this area of granite a good place for the sculpture?', ['It formed a broad surface with relatively few cracks', 'It separated into many thin sheets', 'It had soft layers that dissolved in the rain'], 0,
          'A broad, relatively unbroken stretch of granite gave sculptors room for the four large faces.'),
        question('care', 'Why does the park seal cracks in the granite?', ['Sealing turns the granite into marble', 'Sealing exposes new quartz crystals', 'Sealing keeps out water that could freeze and widen the cracks'], 2,
          'Water expands as it freezes, so keeping it out helps protect the carving.'),
      ],
    },
    petra: {
      notes: {
        history: note('A trading city in Jordan',
          'Petra was a Nabataean city where traders and their caravans met. Visitors reach the Treasury, also called Al-Khazneh, through a narrow gorge known as the Siq. Columns and carved figures decorate its façade, or front.'),
        sandstone: note('Quartz grains and red layers',
          'Sandstone forms when sand grains are held together by natural mineral cement. Quartz makes up many of the grains in Petra’s sandstone. Iron minerals such as hematite give some bands in the cliffs their red color.'),
        carving: note('Building into the cliff',
          'The tall sandstone cliff gave the Nabataeans the stone and a surface to work on in the same place. They cut the columns, doorway, and chamber into the cliff. The decorated front is part of the hillside itself.'),
      },
      sources: ['petra', 'petraTreasury', 'petraSandstone'],
      questions: [
        question('history', 'Who carved the Treasury at Petra?', ['The Inca', 'The builders of Stonehenge', 'The Nabataeans'], 2,
          'The Nabataeans built Petra into an important trading city and carved its Treasury.'),
        question('sandstone', 'What gives some of Petra’s sandstone layers their red color?', ['Calcite from seashells', 'Clear crystals of diamond', 'Iron minerals such as hematite'], 2,
          'Iron minerals in the rock can color sandstone layers red.'),
        question('carving', 'How did the cliff help the builders make the Treasury?', ['It supplied loose bricks for a freestanding wall', 'It provided a tall rock face they could carve in place', 'It gave them a flat space for a wooden building'], 1,
          'The sandstone cliff itself supplied the surface and material for the carved building.'),
      ],
    },
    machu: {
      notes: {
        history: note('An Inca city on a ridge',
          'The Inca built Machu Picchu high in the Andes of Peru in the 1400s. Retaining walls hold the soil in place and make a series of level terraces on the steep ridge. Some terraces provided space for growing crops.'),
        quarry: note('Granite from the ridge',
          'A quarry within the site still contains granite blocks. The builders could get stone from the ridge itself. Granite contains minerals such as quartz and feldspar and is a durable rock for walls and steps.'),
        joints: note('Blocks that fit together',
          'In some of the finest walls, stoneworkers carefully shaped the sides of neighboring blocks so they fit tightly together. This type of building is called dry-stone work. The fitted surfaces form the joints between the stones.'),
      },
      sources: ['machu', 'machuQuarry', 'machuWalls', 'granodiorite'],
      questions: [
        question('history', 'What did retaining walls do at Machu Picchu?', ['They marked the edge of a reflecting pool', 'They held soil to make level terraces on the ridge', 'They joined the roofs into one long slope'], 1,
          'Retaining walls hold soil in place so a steep slope can have level terraces.'),
        question('quarry', 'Why was granite a practical building material at Machu Picchu?', ['It was light enough to float up from the coast', 'It melted easily into a paste', 'It was durable and could be quarried on the ridge'], 2,
          'Granite was available on the ridge and made durable walls and steps.'),
        question('joints', 'What holds the blocks together in the dry-stone walls described?', ['Surfaces shaped to fit closely together', 'Clay baked in the joints', 'Wooden pins between the blocks'], 0,
          'The stoneworkers shaped neighboring blocks so their sides fit tightly.'),
      ],
    },
    stonehenge: {
      notes: {
        history: note('Uprights and lintels',
          'People began building Stonehenge on Salisbury Plain in what is now England thousands of years ago. The main stone circle went up around 2500 BCE. The horizontal stones across the tops of uprights are called lintels.'),
        sarsen: note('A hard sandstone for large stones',
          'Many of the large stones came from West Woods. These stones are called sarsens. Silica, the substance that makes up quartz, cements the sand grains tightly together. The resulting hard sandstone makes durable uprights and lintels.'),
        joints: note('Stones carried and fitted',
          'Many of the smaller bluestones, including rocks such as dolerite, came from the Preseli Hills of Wales. On the larger stones, builders fitted knobs called tenons into holes in the undersides of lintels. The joints help hold the top stones in place.'),
      },
      sources: ['stonehenge', 'stonehengeBuild', 'sarsen'],
      questions: [
        question('history', 'Which part of Stonehenge is a lintel?', ['One of the upright stones', 'A path outside the circle', 'A horizontal stone across the top'], 2,
          'A lintel bridges the space between upright stones.'),
        question('sarsen', 'What makes sarsen a hard sandstone?', ['Silica binds its sand grains together', 'Thin sheets of mica make it bend', 'Air pockets open up between the grains'], 0,
          'Silica cement holds the sand grains tightly, making sarsen a hard rock.'),
        question('joints', 'Why did the builders fit knobs into holes under the lintels?', ['To leave gaps between the upright stones', 'To collect rainwater between the stones', 'To help keep the heavy top stones in place'], 2,
          'The knobs and holes fit together to help keep the lintels in place.'),
      ],
    },
    rosetta: {
      notes: {
        decree: note('One decree in three scripts',
          'In 196 BCE, priests in Egypt issued a decree, an official statement, honoring Ptolemy V. On the Rosetta Stone, the decree appears in hieroglyphs, Demotic, and Greek. Hieroglyphs and Demotic are two ways of writing the Egyptian language.'),
        stone: note('Hard stone for a public message',
          'The decree called for copies to be inscribed on hard stone and placed in temples. This copy is carved in granodiorite, a hard, speckled rock containing quartz, feldspar, and darker minerals. A hard surface helps carved signs survive.'),
        comparison: note('A clue in the Greek text',
          'Scholars could read the ancient Greek part. Because the versions recorded the same decree, scholars could compare names and words across them. This helped them work out what some of the Egyptian hieroglyphs meant.'),
      },
      sources: ['rosetta', 'rosettaTexts', 'granodioriteMinerals'],
      questions: [
        question('decree', 'Which scripts carry the decree on the Rosetta Stone?', ['Greek, Latin, and cuneiform', 'Hieroglyphs, Demotic, and Greek', 'Hieroglyphs, Latin, and runes'], 1,
          'Two scripts write Egyptian, and the third writes Greek.'),
        question('stone', 'Why did hard granodiorite suit the decree?', ['It was soft enough to erase often', 'Its hard surface could preserve the carved signs', 'Its crystals could be moved to rearrange words'], 1,
          'The decree called for hard stone, a lasting surface for the carved message.'),
        question('comparison', 'Why could scholars use the Greek text to study hieroglyphs?', ['Both parts recorded the same decree', 'Greek used the same signs as Demotic', 'The Greek section contained a map of Egypt'], 0,
          'Readers could use the known Greek wording to compare names and signs across the versions.'),
      ],
    },
    tray: {
      notes: {
        scale: note('A test for scratches',
          'The Mohs scale ranks how hard it is to scratch a mineral. A mineral higher on the scale can scratch one lower on the scale. Comparing scratches can help you identify a sample, even when its color looks like another mineral.'),
        minerals: note('Five minerals in the tray',
          'Talc has rank 1, calcite 3, fluorite 4, corundum 9, and diamond 10. Talc scratches easily. Calcite is common in rocks like limestone and marble. Try comparing calcite and fluorite in the exhibit’s scratch test.'),
        work: note('Hard grains can do work',
          'Diamond is the hardest mineral on the Mohs scale. Even tiny grains of diamond can scratch many other materials. That makes them useful in tools that cut or grind hard surfaces, including stone.'),
      },
      sources: ['mohs', 'limestone', 'metamorphic', 'diamondTools'],
      questions: [
        question('scale', 'What property does the Mohs scale compare?', ['How hard minerals are to scratch', 'How much light minerals reflect', 'How heavy minerals feel'], 0,
          'The Mohs scale ranks minerals by scratch resistance.'),
        question('minerals', 'Which result would you expect when you compare fluorite and calcite?', ['Calcite scratches fluorite', 'Fluorite scratches calcite', 'They have the same rank'], 1,
          'Fluorite ranks 4 and calcite ranks 3, so fluorite can scratch calcite.'),
        question('work', 'Why are tiny diamond grains used in some cutting tools?', ['They are hard enough to scratch many other materials', 'They dissolve the surface they touch', 'They make other rocks softer'], 0,
          'Diamond’s high hardness lets its grains wear away other materials.'),
      ],
    },
  };
})();
