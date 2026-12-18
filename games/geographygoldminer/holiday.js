(() => {
  'use strict';

  const { specimens } = window.GGM;
  const { materials } = window.rockLessons;
  const santaFlight = 4.8;
  const sleighFrom = -95;
  const sleighTo = 1095;
  const giftSpots = {
    abyss: [[315,148],[546,156],[709,143]],
    everest: [[306,147],[553,148],[724,147]],
    plates: [[320,165],[523,179],[747,167]],
    quakes: [[334,165],[543,167],[705,174]],
    volcano: [[298,163],[525,173],[755,168]],
    survey: [[270,172],[520,168],[718,166]],
    rift: [[332,167],[540,158],[760,173]],
    collision: [[285,174],[501,170],[747,177]],
    copper: [[342,151],[551,159],[747,168]],
    crystal: [[280,181],[554,153],[780,178]],
    dunes: [[324,155],[546,149],[697,159]],
    glacier: [[334,154],[517,153],[805,153]],
  };

  // Independent rolls let a saved shift keep the same visitors and gift positions.
  function roll(seed, channel) {
    let value = seed ^ Math.imul(channel, 0x9e3779b9);
    value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
    value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
    return ((value ^ (value >>> 16)) >>> 0) / 0x100000000;
  }

  function stealCount(seed) { return roll(seed, 2) < .5 ? 1 : 2; }

  function start() {
    return { seed: Math.floor(Math.random() * 0x100000000), stolen: [], glinchDone: false };
  }

  function maySteal(layer, deposit) {
    const family = specimens[deposit.type].family;
    return (family === 'Mineral' || family.endsWith(' rock')) && !materials.includes(deposit.type) &&
      !deposit.fall && !deposit.appear && !deposit.animal && !deposit.track && !deposit.revealBy &&
      !layer.deposits.some((other) => other.revealBy === deposit.id);
  }

  function restore(layer, saved, fallbackSeed) {
    const seed = Number.isSafeInteger(saved?.seed) && saved.seed >= 0 && saved.seed < 0x100000000
      ? saved.seed : fallbackSeed;
    const eligible = new Set(layer.deposits.filter((deposit) => maySteal(layer, deposit)).map(({id}) => id));
    const ids = Array.isArray(saved?.stolen) ? saved.stolen.filter((id) => eligible.has(id)) : [];
    const stolen = [...new Set(ids)].slice(0, stealCount(seed));
    return { seed, stolen, glinchDone: saved?.glinchDone === true || stolen.length === stealCount(seed) };
  }

  function plan(layer, seed) {
    const santaAt = roll(seed, 3) < .48 ? 15 + roll(seed, 4) * 6 : null;
    const gifts = [];
    if (santaAt !== null) {
      const spots = giftSpots[layer.id];
      const positions = roll(seed, 5) < .58 ? [spots[0], spots[2]] : spots;
      const greenFirst = roll(seed, 6) < .5;
      for (const [index, [x, y]] of positions.entries()) {
        const release = (x - 59 - sleighFrom) / (sleighTo - sleighFrom);
        gifts.push({
          id: 'holiday-present-' + index, type: 'present', x, y,
          art: index % 2 === (greenFirst ? 0 : 1) ? 'christmas-gift-green' : 'christmas-gift-red',
          fall: { at: santaAt + santaFlight * release, x: x - 29, y: 63, duration: .72 },
        });
      }
    }
    return { glinchAt: 4.5 + roll(seed, 1) * 2.8, stealCount: stealCount(seed), left: roll(seed, 7) < .5, santaAt, gifts };
  }

  function createVisitors({ fieldScaleX, moveSprite, getTargets, takeRock, save, reducedMotion, sound }) {
    const glinch = document.getElementById('holiday-glinch');
    const santa = document.getElementById('holiday-santa');
    const message = document.getElementById('holiday-notice');
    let visit, schedule, task, exit, position, nextAt, noteUntil;
    let santaArrived, giftsAnnounced;

    function paint(actor, point, pose, facing = 1) {
      if (actor.hidden) actor.hidden = false;
      moveSprite(actor, point.x * fieldScaleX, point.y);
      if (actor.dataset.pose !== pose) actor.dataset.pose = pose;
      const direction = facing < 0 ? 'left' : 'right';
      if (actor.dataset.facing !== direction) actor.dataset.facing = direction;
    }

    function note(text, tone, elapsed) {
      message.dataset.tone = tone;
      message.textContent = text;
      noteUntil = elapsed + 3;
    }

    function stop() {
      task?.target.node.classList.remove('glinch-target');
      task = exit = position = null;
      glinch.hidden = santa.hidden = true;
      message.textContent = '';
      noteUntil = 0;
    }

    function reset(state, itinerary, elapsed) {
      stop();
      visit = state;
      schedule = itinerary;
      nextAt = schedule.glinchAt;
      santaArrived = schedule.santaAt !== null && elapsed >= schedule.santaAt;
      const lastGift = schedule.gifts.at(-1);
      giftsAnnounced = Boolean(lastGift && elapsed >= lastGift.fall.at + lastGift.fall.duration);
    }

    function depart(elapsed) {
      if (position) exit = { from: position, starts: elapsed, to: position.x < 500 ? -42 : 1042 };
    }

    function chooseTarget(elapsed) {
      const targets = getTargets();
      if (!targets.length) {
        visit.glinchDone = true;
        save();
        depart(elapsed);
        return;
      }
      const target = targets[Math.floor(roll(visit.seed, 14 + visit.stolen.length) * targets.length)];
      const from = position || { x: schedule.left ? -40 : 1040, y: target.y + 17 };
      const travel = position ? 1.14 : 1.9;
      task = { target, from, starts: elapsed, reaches: elapsed + travel, steals: elapsed + travel + .35 };
      target.node.classList.add('glinch-target');
      if (!position) note('Christmas Glinch incoming!', 'warning', elapsed);
    }

    function moveGlinch(elapsed) {
      if (exit) {
        const distance = (elapsed - exit.starts) / 1.15;
        if (distance >= 1) {
          glinch.hidden = true;
          exit = null;
        } else {
          const x = exit.from.x + (exit.to - exit.from.x) * distance;
          paint(glinch, { x, y: exit.from.y }, 'carry', exit.to - exit.from.x);
        }
        return;
      }
      if (visit.glinchDone) return;
      if (!task && elapsed >= nextAt) chooseTarget(elapsed);
      if (!task) return;
      const { target, from, starts, reaches, steals } = task;
      const progress = Math.min(1, (elapsed - starts) / (reaches - starts));
      const destinationX = target.x / fieldScaleX;
      const facing = destinationX >= from.x ? 1 : -1;
      position = {
        x: from.x + (destinationX - facing * 16 - from.x) * progress,
        y: from.y + (target.y + 17 - from.y) * progress,
      };
      if (elapsed < steals) {
        const pose = elapsed >= reaches ? 'grab' :
          (!reducedMotion && Math.floor((elapsed - starts) * 8) % 2 ? 'step-b' : 'step-a');
        paint(glinch, position, pose, facing);
        return;
      }
      target.node.classList.remove('glinch-target');
      task = null;
      nextAt = elapsed + .4;
      if (!takeRock(target)) return;
      visit.stolen.push(target.id);
      visit.glinchDone = visit.stolen.length >= schedule.stealCount;
      if (visit.glinchDone) depart(elapsed);
      paint(glinch, position, 'carry', facing);
      note('Glinch stole ' + target.specimen.name.toLowerCase() + '!', 'warning', elapsed);
      save();
    }

    function flySanta(elapsed) {
      if (schedule.santaAt === null || elapsed < schedule.santaAt) return;
      if (!santaArrived) {
        santaArrived = true;
        note('Santa is bringing presents!', 'bonus', elapsed);
        sound.playCue('dock');
      }
      const flight = (elapsed - schedule.santaAt) / santaFlight;
      if (flight < 1) {
        const tossing = schedule.gifts.some((gift) => {
          const difference = elapsed - gift.fall.at;
          return difference > -.17 && difference < .26;
        });
        const x = sleighFrom + (sleighTo - sleighFrom) * flight;
        const y = 53 + (reducedMotion ? 0 : Math.sin(flight * Math.PI * 4) * 4);
        paint(santa, { x, y }, tossing ? 'drop' : 'fly');
      } else if (!santa.hidden) santa.hidden = true;

      const lastGift = schedule.gifts.at(-1);
      if (!giftsAnnounced && elapsed >= lastGift.fall.at + lastGift.fall.duration) {
        giftsAnnounced = true;
        note('Catch Santa’s presents for ' + specimens.present.value + ' coins each!', 'bonus', elapsed);
      }
    }

    function update(elapsed) {
      if (noteUntil && elapsed >= noteUntil) {
        message.textContent = '';
        noteUntil = 0;
      }
      moveGlinch(elapsed);
      flySanta(elapsed);
    }

    return { reset, update, stop };
  }

  window.mineHoliday = { start, restore, plan, maySteal, createVisitors };
})();
