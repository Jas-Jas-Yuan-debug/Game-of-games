(() => {
  'use strict';

  const { stages, specimens, gear } = window.GGM;
  const { projects, materials, canBuild } = window.rockLessons;
  const holiday = window.mineHoliday;
  const { hunts, scenes, reward } = window.modelLab;
  const quizBank = window.expeditionQuizzes;
  const saveKey = 'geography-gold-mine-expedition-v4';
  const expertKey = saveKey + '-expert';
  const checkpointKey = saveKey + '-graduation';
  const normalCount = stages.findIndex(stage => stage.expert);
  const cartUpgrade = gear.find(item => item.id === 'cart');
  const legacyKey = 'geography-gold-mine-prospecting-v3';
  const bonusSeconds = 12;
  // Original stage settings are kept for saved shifts already in progress.
  const targets = {
    challenge:[285,305,320,355,375,385,425,475,510,565],
    expert:   [350,380,395,445,465,475,520,585,610,700],
  };
  const seconds = [58,55,54,52,50,50,48,48,46,45];

  function rules(stage, difficulty, cart = 0) {
    if (stages[stage].expert) {
      const {quota, seconds} = stages[stage];
      return {quota, seconds, slots:14+cart};
    }
    if (difficulty === 'classic') {
      const {quota, seconds} = stages[stage];
      return {quota, seconds, slots:null};
    }
    const expert = difficulty === 'expert';
    return {quota:targets[expert ? 'expert' : 'challenge'][stage],
      seconds:seconds[stage] - (expert ? 6 : 0), slots:(expert ? 14 : 15) + cart};
  }

  const previousQuotas = [135,174,192,220,250,270,288,320];
  const oneMineIds = gear.filter((item) => item.nextMine).map(({id}) => id);
  const permanentIds = gear.filter((item) => !item.limit && !item.nextMine).map(({id}) => id);
  const number = (value, fallback = 0) => Number.isSafeInteger(value) && value >= 0 ? value : fallback;
  const allowed = (values, keys) => Array.isArray(values) ? keys.filter((key) => values.includes(key)) : [];
  const entry = ({coins, earned, best, pipes, materials}) => ({
    coins, earned, best, pipes, materials: { ...materials },
  });

  function materialCounts(saved) {
    return Object.fromEntries(materials.filter((id) => number(saved?.[id]) > 0)
      .map((id) => [id, saved[id]]));
  }

  function startMine(run, stage, duration, quota = rules(stage,run.difficulty).quota) {
    Object.assign(run, {
      stage, screen: 'mine', duration, quota, slots:rules(stage,run.difficulty,run.cart).slots, remaining: duration, entry: entry(run),
      haul: 0, streak: 0, sold: [], discarded: [], receipts: [], markedMinerals: [],
      phase: 'stable', coolAt: 0, discovery: null, holiday: holiday.start(),
    });
  }

  function start() {
    const run = {
      difficulty:'challenge', cart:0, bonusRoute:false, stars:[],
      coins: 0, earned: 0, best: 0, collection: [], owned: [], packedGear: [], mineGear: [],
      scenes: ['studio'], sceneStyle: 'studio', hunts: {},
      materials: {}, built: [], quizzes: { mines: {}, exhibits: {} },
      pipes: 2, bonus: 0, potion: 0, strong: false,
    };
    startMine(run, 0, rules(0,run.difficulty).seconds * 1000);
    return run;
  }

  function cleared(run) {
    return run?.stage === normalCount - 1 && run.screen === 'finish' &&
      run.haul >= run.quota && quizPassed(run, 'mines', stages[run.stage].id);
  }

  // The outpost after Aurora Glacier is the starting point for an Expert trip.
  function prepareExpert(finished) {
    if (!cleared(finished)) return null;
    const trip = structuredClone(finished);
    trip.screen = 'shop';
    trip.bonusRoute = true;
    return trip;
  }

  function advance(run) {
    if (run.stage >= stages.length - 1 || (run.stage === normalCount - 1 && !run.bonusRoute)) return;
    if (run.bonusRoute) run.difficulty = 'expert';
    const index = run.stage + 1;
    if (run.difficulty === 'classic') run.difficulty = 'challenge';
    const duration = (rules(index, run.difficulty).seconds + run.bonus * bonusSeconds) * 1000;
    run.bonus = 0;
    run.strong = run.potion === 1;
    run.potion = 0;
    run.mineGear = run.packedGear;
    run.packedGear = [];
    startMine(run, index, duration);
  }

  function retry(run) {
    Object.assign(run, run.entry);
    startMine(run, run.stage, run.duration, run.quota);
  }

  function keepSample(run, id) {
    if (!materials.includes(id)) return false;
    run.materials[id] = (run.materials[id] ?? 0) + 1;
    return true;
  }

  function build(run, id) {
    if ((run.screen !== 'shop' && run.screen !== 'finish') || !canBuild(run, id)) return false;
    for (const [material, count] of Object.entries(projects[id].materials)) {
      run.materials[material] -= count;
    }
    run.built.push(id);
    return true;
  }

  function price(id) {
    return 25 + Math.round(specimens[id].value / 5) * 5;
  }

  function atHall(run) {
    return run.screen === 'shop' || run.screen === 'finish';
  }

  function buySample(run, project, id) {
    if (!atHall(run) || run.built.includes(project) || !materials.includes(id) ||
        !((projects[project]?.materials[id] ?? 0) > (run.materials[id] ?? 0)) ||
        run.coins < price(id)) return false;
    run.coins -= price(id);
    keepSample(run, id);
    return true;
  }

  function setScene(run, id) {
    if (!atHall(run) || !Object.hasOwn(scenes,id)) return false;
    if (!run.scenes.includes(id)) {
      if (run.coins < scenes[id].cost) return false;
      run.coins -= scenes[id].cost;
      run.scenes.push(id);
    }
    run.sceneStyle = id;
    return true;
  }

  function penalty(wallet) {
    const loss = wallet.coins ? Math.max(1, Math.round(wallet.coins / 10)) : 0;
    wallet.coins -= loss;
    return loss;
  }

  function completeClue(run,id,position) {
    if (!atHall(run) || !run.built.includes(id) || (run.hunts[id] ?? 0) !== position ||
        position >= hunts[id].length) return 0;
    run.hunts[id] = position + 1;
    if (run.hunts[id] !== hunts[id].length) return 0;
    run.coins += reward;
    run.earned += reward;
    return reward;
  }

  function stockExhibitMaterials(run) {
    const required = {};
    for (const [id, project] of Object.entries(projects)) {
      if (run.built.includes(id)) continue;
      for (const [material, quantity] of Object.entries(project.materials)) {
        required[material] = (required[material] ?? 0) + quantity;
      }
    }
    for (const [material, quantity] of Object.entries(required)) {
      run.materials[material] = Math.max(run.materials[material] ?? 0, quantity);
    }
  }

  function quizCount(run, kind, id) {
    return run.quizzes[kind][id] ?? 0;
  }

  function quizPassed(run, kind, id) {
    return quizCount(run, kind, id) >= quizBank[kind][id].length;
  }

  function readQuizzes(saved, built) {
    const result = { mines: {}, exhibits: {} };
    const groups = { mines: stages.map(({ id }) => id), exhibits: built };
    for (const [kind, ids] of Object.entries(groups)) {
      for (const id of ids) {
        const count = Math.min(quizBank[kind][id].length, number(saved?.[kind]?.[id]));
        if (count) result[kind][id] = count;
      }
    }
    return result;
  }

  function load(key = saveKey) {
    try {
      const current = localStorage.getItem(key);
      const saved = JSON.parse(current ?? (key === saveKey ? localStorage.getItem(legacyKey) : null));
      if (!saved || !Number.isInteger(saved.stage) || !stages[saved.stage]) return null;
      const isLegacy = current === null;
      const layer = stages[saved.stage];
      const record = { ...start(), stage: saved.stage };
      record.cart = Math.min(cartUpgrade.limit,number(saved.cart));
      record.bonusRoute = key === expertKey;
      if (record.bonusRoute ? saved.stage < normalCount - 1 : layer.expert) return null;
      const oldQuota = previousQuotas[saved.stage] ?? layer.quota;
      record.difficulty = ['expert','challenge'].includes(saved.difficulty) ? saved.difficulty : 'classic';
      if (layer.expert) record.difficulty = 'expert';
      const settings = rules(saved.stage,record.difficulty,record.cart);
      record.slots = settings.slots;
      record.quota = record.difficulty === 'classic' && saved.quota === oldQuota ? oldQuota : settings.quota;
      record.holiday = holiday.restore(layer, saved.holiday, record.holiday.seed);
      const gifts = holiday.plan(layer, record.holiday.seed).gifts;
      const ids = [...layer.deposits, ...gifts].map(({id}) => id);
      record.sold = allowed(saved.sold, ids);
      const minerals = layer.deposits.filter(d=>record.sold.includes(d.id) && specimens[d.type].family==='Mineral');
      record.markedMinerals = allowed(saved.markedMinerals,[...new Set(minerals.map(d=>d.type))]).slice(0,3);
      record.stars = allowed(saved.stars,stages.slice(0,record.stage+1).map(d=>d.id));
      record.discarded = allowed(saved.discarded, ids).filter((id) => !record.sold.includes(id));
      record.owned = allowed(saved.owned, permanentIds);
      record.collection = allowed(saved.collection, Object.keys(specimens).filter((id) =>
        !['Debris', 'Treasure'].includes(specimens[id].family)));
      record.built = allowed(saved.built, Object.keys(projects));
      record.scenes.push(...allowed(saved.scenes,Object.keys(scenes).filter(id => id !== 'studio')));
      if (record.scenes.includes(saved.sceneStyle)) record.sceneStyle = saved.sceneStyle;
      for (const id of record.built) record.hunts[id] = Math.min(hunts[id].length,number(saved.hunts?.[id]));
      record.quizzes = readQuizzes(saved.quizzes, record.built);
      const beforeWorkshop = saved.materials == null;
      // Older expeditions recorded each discovery without keeping a sample count.
      record.materials = beforeWorkshop
        ? Object.fromEntries(materials.filter((id) => record.collection.includes(id)).map((id) => [id, 1]))
        : materialCounts(saved.materials);
      for (const key of ['coins', 'earned', 'haul', 'streak', 'best']) record[key] = number(saved[key]);
      record.pipes = Math.min(5, number(saved.pipes, 2));
      record.bonus = Math.min(1, number(saved.bonus));
      record.potion = Math.min(1, number(saved.potion));
      record.strong = saved.strong === true;
      const base = settings.seconds * 1000;
      record.duration = saved.duration === base + bonusSeconds * 1000 ? saved.duration : base;
      record.remaining = Math.min(record.duration, number(saved.remaining, record.duration));
      record.entry = {
        coins: number(saved.entry?.coins, Math.max(0, record.coins - record.haul)),
        earned: number(saved.entry?.earned, Math.max(0, record.earned - record.haul)),
        best: number(saved.entry?.best, record.best),
        pipes: Math.min(5, number(saved.entry?.pipes, record.pipes)),
        materials: beforeWorkshop ? { ...record.materials } : materialCounts(saved.entry?.materials),
      };
      if (Array.isArray(saved.receipts)) {
        record.receipts = saved.receipts.filter((receipt) => specimens[receipt?.type]?.value > 0 &&
          number(receipt.amount) > 0).slice(0, 3);
      }
      const changes = { quake: 'shifted', divergent: 'opened', convergent: 'uplifted' };
      if (changes[layer.hazard] === saved.phase && saved.phase) record.phase = saved.phase;
      if (layer.hazard === 'lava' && saved.phase === 'cooled') record.phase = 'cooled';
      if (layer.hazard === 'lava' && saved.phase === 'hot') {
        const cooling = isLegacy ? number(saved.coolAt) - Date.now() : record.remaining - number(saved.coolAt);
        record.phase = cooling > 0 ? 'hot' : 'cooled';
        record.coolAt = Math.max(0, record.remaining - Math.min(10000, Math.max(0, cooling)));
      }
      if (record.collection.includes(saved.discovery) && specimens[saved.discovery]?.family === 'Rare fossil') {
        record.discovery = saved.discovery;
      }
      const last = record.bonusRoute ? stages.length - 1 : normalCount - 1;
      if (record.haul >= record.quota) {
        if (saved.screen === 'shop' && record.stage < last) record.screen = 'shop';
        if (saved.screen === 'finish') {
          if (record.stage === last) record.screen = 'finish';
          else if (layer.id === 'crystal' || (isLegacy && layer.id === 'survey')) record.screen = 'shop';
        }
      }
      if (record.bonusRoute && record.stage === normalCount-1 && record.screen !== 'shop') return null;
      // Give older purchases one final use in the current or upcoming mine.
      const oldMineGear = allowed(saved.owned, oneMineIds);
      if (record.screen === 'mine') {
        record.mineGear = [...new Set([...allowed(saved.mineGear, oneMineIds), ...oldMineGear])];
      } else if (record.screen === 'shop') {
        record.packedGear = [...new Set([...allowed(saved.packedGear, oneMineIds), ...oldMineGear])];
      }
      return record;
    } catch {
      return null;
    }
  }

  function save(run) {
    try {
      const data = JSON.stringify({
        ...run, remaining: Math.ceil(run.remaining), coolAt: Math.ceil(run.coolAt),
      });
      localStorage.setItem(run.bonusRoute ? expertKey : saveKey, data);
      if (cleared(run)) localStorage.setItem(checkpointKey, data);
    }
    catch { /* Storage is optional on shared classroom devices. */ }
  }

  window.expeditionProgress = { normalCount, cleared, prepareExpert, checkpoint:()=>load(checkpointKey), loadExpert:()=>load(expertKey), rules, bonusSeconds, price, buySample, setScene, penalty, completeClue, start, load, save, advance, retry, keepSample, build, stockExhibitMaterials, quizCount, quizPassed };
})();
