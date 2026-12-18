(() => {
  'use strict';
  // Part movement in model coordinates. These are study views, not construction sequences.
  const offsets = {
    pyramid: {blocks:[0,.65,0], casing:[1.65,.35,1.3], entrance:[-.85,.7,1.75]},
    point: {glass:[-1.12,.6,0], edge:[1.04,.6,0], stem:[0,.05,1]},
    stele: {basalt:[-.95,0,0], relief:[1.2,.4,.6], writing:[1.4,0,.6]},
    taj: {dome:[0,2.5,0], arch:[0,.35,1.2], minarets:[0,.8,0], platform:[0,0,0], pool:[0,0,1.45]},
    rushmore: {faces:[0,1.45,1.9], outcrop:[0,0,-1], debris:[0,0,1.8]},
    petra: {layers:[0,0,-1.6], facade:[0,.5,1.35], door:[-1.4,0,2.6], pavilion:[.7,1.7,1.65]},
    machu: {terraces:[-.9,.35,1], walls:[.45,1.9,-.3], steps:[1.45,.25,1.7]},
    stonehenge: {sarsens:[0,.25,0], lintels:[0,1.9,0], bluestones:[0,.98,0], heel:[.5,0,1.15], joint:[0,.9,0]},
    rosetta: {stone:[-1.1,0,0], hieroglyphs:[1.2,.6,.75], demotic:[1.2,.25,.75], greek:[1.2,0,.75]},
    tray: {talc:[-1.15,.6,.6], calcite:[0,.6,1], fluorite:[1.15,.6,.6], corundum:[-.6,1.5,-.8], diamond:[.6,1.5,-.8]},
  };
  const hunts = {
    pyramid: [
      ['casing','Find the pale, smooth covering that once faced the outside of the pyramid.'],
      ['entrance','Which opening would lead into the passages?'],
      ['blocks','Find the rows of stones that get narrower as they rise.']],
    point: [
      ['glass','Find the broad, shiny central surface. This rock cooled so fast that crystals barely grew.'],
      ['edge','Where do small curved surfaces catch the light around the outside?'],
      ['stem','Which narrow section sits closest to the display stand?']],
    stele: [
      ['writing','Find the rows of tiny wedge-shaped signs.'],
      ['relief','Where are the two raised figures above the text?'],
      ['basalt','Which part is the solid pillar made from cooled lava?']],
    taj: [
      ['minarets','Find the four slender towers at the corners.'],
      ['pool','Where would you see the building reflected in water?'],
      ['dome','Which large curved marble roof rises above the center?']],
    rushmore: [
      ['outcrop','Which part of the mountain is the solid granite behind the carvings?'],
      ['debris','Find the loose rock below the portraits.'],
      ['faces','Where did sculptors carve four portraits into the rock?']],
    petra: [
      ['layers','Find the bands of sediment in the cliff around the building.'],
      ['door','Which dark opening leads into the rock?'],
      ['pavilion','Find the round structure above the columns.']],
    machu: [
      ['steps','Which narrow path of stone steps connects the levels?'],
      ['terraces','Find the long walls that hold back soil to make flat land on the slope.'],
      ['walls','Which fitted granite blocks form rooms near the top?']],
    stonehenge: [
      ['lintels','Find the horizontal stones that bridge the gaps between tall stones.'],
      ['heel','Which large stone stands outside the ring near the entrance?'],
      ['bluestones','Find the smaller stones inside the ring of tall uprights.']],
    rosetta: [
      ['demotic','Where does the flowing Demotic writing sit between the other scripts?'],
      ['greek','Which band holds the ancient Greek text that helped scholars read the other scripts?'],
      ['hieroglyphs','Find the picture signs above the other two scripts.']],
    tray: [
      ['fluorite','Which mineral grows in cubes and has Mohs hardness 4?'],
      ['talc','Find the softest mineral, shown as a stack of thin sheets.'],
      ['diamond','Which clear crystal has Mohs hardness 10 and can scratch every other sample here?']],
  };
  const scenes = {
    studio:{name:'Studio', cost:0, light:[1,1,1]},
    pyramid:{name:'Desert sunset', cost:90, light:[1.11,.97,.82]},
    machu:{name:'Andes valley', cost:125, light:[.98,1.08,1.03]},
    point:{name:'Crystal night', cost:150, light:[.88,.95,1.20]},
  };
  window.modelLab = {offsets, hunts, scenes, reward:60};
})();