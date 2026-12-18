(() => {
  'use strict';

  const boundaries = {
    divergent: { title: 'Divergent boundary', motion: 'Plates move apart', arrows: ['←', '→'] },
    convergent: { title: 'Convergent boundary', motion: 'Plates move together', arrows: ['→', '←'] },
  };

  function displacement(deposit, phase) {
    if (deposit.appear || deposit.track || deposit.path || deposit.fall) return {x: 0, y: 0};
    const west = deposit.x < 540;
    if (phase === 'shifted') return west ? {x: -24, y: -41} : {x: 28, y: 42};
    if (phase === 'opened') return west ? {x: -37, y: 9} : {x: 39, y: 19};
    if (phase === 'uplifted') return {x: west ? 29 : -32, y: -Math.max(15, 63 - Math.abs(deposit.x - 540) * .13)};
    return {x: 0, y: 0};
  }

  // Distance along the claw's ray to the first edge of a hazard.
  function contact(pool, pivot, angle, scaleX = 1) {
    const vx = Math.sin(angle);
    const vy = Math.cos(angle);
    let nearest = Infinity;
    for (let i = 0; i < pool.outline.length; i += 1) {
      const [x, y] = pool.outline[i];
      const [nextX, nextY] = pool.outline[(i + 1) % pool.outline.length];
      const edgeX = (nextX - x) * scaleX;
      const edgeY = nextY - y;
      const divisor = vx * edgeY - vy * edgeX;
      if (Math.abs(divisor) < 1e-8) continue;
      const dx = x * scaleX - pivot.x;
      const dy = y - pivot.y;
      const alongClaw = (dx * edgeY - dy * edgeX) / divisor;
      const alongEdge = (dx * vy - dy * vx) / divisor;
      if (alongClaw >= 0 && alongEdge >= 0 && alongEdge <= 1) nearest = Math.min(nearest, alongClaw);
    }
    return nearest;
  }

  // Use the mine clock so the same hazard resumes after a pause or reload.
  function weather(layer, elapsed) {
    const spec = layer.sand || layer.ice;
    if (!spec || elapsed < spec.delay) return null;
    const t = elapsed - spec.delay;
    const beat = t % spec.period;
    const west = Math.floor(t / spec.period) % 2 === 0;
    if (layer.sand) {
      if (beat >= spec.duration) return null;
      const fraction = beat / spec.duration;
      const left = (west ? fraction : 1 - fraction) * (1000 + spec.width) - spec.width;
      return { kind: 'sand', left, right: left + spec.width, top: spec.top,
        direction: west ? 1 : -1, alert: {mode:'warn', text:west ? 'Sand moving east →' : '← Sand moving west'} };
    }
    const age = beat - spec.warning;
    if (age >= spec.duration) return null;
    const active = age >= 0;
    const side = west ? 'west' : 'east';
    const extent = active ? Math.min(1, age / .32, (spec.duration - age) / .4) : 1;
    const left = west ? 0 : 1000 - 440 * extent;
    const right = west ? 530 * extent : 1000;
    const {top, bottom} = spec;
    return { kind: 'ice', active, left, right, top, bottom,
      outline:[[left,top],[right,top],[right,bottom],[left,bottom]],
      alert: {mode:active ? 'water' : 'warn', text:(active ? 'Ice blocks ' : 'Ice forming · ') + side} };
  }

  function sandFactor(zone, tip, scaleX) {
    if (zone?.kind !== 'sand' || tip.y < zone.top) return 1;
    const x = tip.x / scaleX;
    return x >= zone.left && x <= zone.right ? .38 : 1;
  }

  // The clock is local to the shift. Warning areas and collisions stay in step
  // when a player pauses, retries, or reloads a mine.
  const slow = (name, style, tip, factor=.46) => ({name,style,effect:'Slows the claw',tip,factor});
  const stop = (name, style, tip) => ({name,style,effect:'Bounces the claw',tip,factor:1});
  const risks = {
    mud:slow('Mudflow','mud','Aim beside the muddy stream while it carries loose soil downhill.',.58),
    dust:slow('Dust devil','vortex','Wait for the spinning dust to pass or dig on the other side.',.55),
    gravel:slow('Gravel slide','gravel','Pick a shallow find above the sliding stones.'),
    fault:stop('Fault ledge','rock','A block of rock slides into the gap. Drop beyond the marked side.'),
    ash:slow('Ash cloud','ash','Try the clear side while fine volcanic ash drifts down.'),
    spatter:stop('Lava spray','fire','Wait for the glowing drops of lava to settle.'),
    kelp:slow('Kelp tangle','kelp','Avoid the swaying seaweed to keep your line moving quickly.'),
    breaker:stop('Breaking wave','wave','Watch the crest. Dig on the opposite side until it passes.'),
    fumes:slow('Gas plume','gas','Drop outside the rising volcanic gases.'),
    basalt:stop('Basalt ledge','rock','Aim past the end of the dark rock shelf.'),
    wind:slow('Crosswind','wind','Dig on the calm side until the gust dies down.'),
    slide:stop('Rockslide','gravel','Choose a find beyond the tumbling rocks.'),
    magnet:slow('Magnetic ore','magnet','Keep the metal claw outside the field around the magnetite.',.38),
    cave:stop('Cave-in','rock','Aim away from the crumbling roof until the debris clears.'),
    silt:slow('Silt cloud','silt','Dig above the fine sediment stirred up in the water.',.35),
    shard:stop('Crystal fall','shards','Let the loose crystals fall before digging beneath them.'),
    quick:slow('Quicksand','mud','Work around the patch of wet, loose sand.',.39),
    bank:stop('Dune slide','sand','Drop on the other side while the steep dune gives way.'),
    snow:slow('Snow squall','snow','Keep the claw out of the swirling snow.'),
    icicle:stop('Falling ice','shards','Use the clear side while the icicles fall.'),
    whirl:slow('Whirlpool','vortex','Aim beyond the spinning water to avoid the strong pull.',.33),
    jet:stop('Water jet','wave','Wait until the jet of water passes before dropping here.'),
    gale:slow('Summit gale','wind','Dip below the ridge on the calm side.',.38),
    avalanche:stop('Avalanche','snow','Watch the snow rush downhill. Dig away from its path.'),
  };
  // First warning, spacing, then [event, center x, top, width, height].
  // A barrier covers only part of one side. Existing ice and steam have
  // their own quiet intervals, so allow room for those between waves.
  const weatherPlans = {
    plates:   [ 8,13.8,['mud',315,285,250,205],['dust',783,201,191,260]],
    quakes:   [ 5,12,  ['gravel',740,248,215,218],['fault',296,295,219,59]],
    volcano:  [10,11.2,['ash',308,194,234,206],['spatter',742,284,148,124]],
    survey:   [ 5,11.7,['kelp',713,289,226,204],['breaker',297,263,238,71]],
    rift:     [ 2,10.5,['fumes',317,218,196,196],['basalt',737,282,231,67]],
    collision:[ 6,13.5,['wind',716,176,260,177],['slide',302,288,243,108]],
    copper:   [ 4,10.7,['magnet',285,227,210,206],['cave',727,286,221,73]],
    crystal:  [ 4,12,  ['silt',728,342,260,191],['shard',328,245,193,128]],
    dunes:    [ 5,10,  ['quick',288,292,231,211],['bank',734,232,208,117]],
    glacier:  [ 7,8,   ['snow',729,194,242,229],['icicle',331,246,205,118]],
    abyss:    [ 6,8,   ['whirl',310,248,230,244],['jet',761,243,211,135]],
    everest:  [ 5.2,6.7,['gale',303,178,257,219],['avalanche',726,243,218,119]],
  };
  function forecast(layer) {
    return weatherPlans[layer.id]?.slice(2).map(([kind])=>risks[kind]) ?? [];
  }
  const obstacleEffects = Object.fromEntries(Object.entries(risks)
    .filter(([,risk])=>risk.factor===1)
    .map(([kind,risk])=>[kind,{color:'#ffb176', cue:'rock', message:risk.name+'! '+risk.tip}]));

  function extraEvent(layer, elapsed) {
    const plan=weatherPlans[layer.id];
    if (!plan || elapsed<plan[0]) return null;
    const index=Math.floor((elapsed-plan[0])/plan[1]);
    const [kind,cx,top,width,height]=plan[2+index%2];
    const risk=risks[kind], blocking=risk.factor===1;
    const warning=2.15, duration=blocking?2.28:3.82;
    const age=elapsed-plan[0]-index*plan[1]-warning;
    if (age>=duration) return null;
    const x=index%4>=2?1000-cx:cx;
    const left=x-width/2,right=x+width/2,bottom=top+height;
    const active=age>=0;
    return {
      ...risk,kind,active,blocking,top,bottom,left,right,width,height,
      progress:active?age/duration:1+age/warning,
      outline:[[left,top],[right,top],[right,bottom],[left,bottom]],
      alert:{mode:!active?'warn':blocking?'danger':'water',
        text:risk.name+(active?(blocking?' · Bounce':' · Slow'):' soon')},
    };
  }
  function within(event,tip,scaleX) {
    const x=tip.x/scaleX;
    return x>=event.left && x<=event.right && tip.y>=event.top && tip.y<=event.bottom;
  }
  function dragFactor(event,tip,scaleX=1) {
    return event?.active && !event.blocking && within(event,tip,scaleX) ? event.factor : 1;
  }
  function obstacleHit(event,pivot,angle,scaleX,from,to) {
    if (!event?.active || !event.blocking) return null;
    const tip={x:pivot.x+from*Math.sin(angle),y:pivot.y+from*Math.cos(angle)};
    const distance=within(event,tip,scaleX)?from:contact(event,pivot,angle,scaleX);
    return distance>=from && distance<=to ? {distance,hazard:event.kind} : null;
  }
  function encounterState(layer, elapsed) {
    let steam = 'quiet';
    let steamBeat = 0;
    if (layer.steam && elapsed >= layer.steam.delay) {
      steamBeat = (elapsed - layer.steam.delay) % layer.steam.period;
      steam = steamBeat < 1.55 ? 'warning' : steamBeat < 3.8 ? 'burst' : 'quiet';
    }
    const tide = layer.tide;
    const water = tide && elapsed >= tide.delay ? (elapsed - tide.delay) % tide.period / tide.period : 0;
    const waterline = tide ? tide.low - (tide.low - tide.high) * (1 - Math.cos(water * 2 * Math.PI)) / 2 : Infinity;
    const falls = layer.deposits.filter(({fall}) => fall && elapsed >= fall.at - 2 && elapsed < fall.at);
    const activeFalls = layer.deposits.filter(({fall}) => fall && elapsed >= fall.at && elapsed < fall.at + fall.duration + 1);
    const falling = activeFalls.some(({fall}) => elapsed < fall.at + fall.duration + .3);
    const zone = weather(layer, elapsed);
    let alert = zone?.alert ?? null;
    if (falling) alert = {mode:'danger', text:'Rockfall in progress'};
    else if (falls.length) alert = {mode:'warn', text:'Rockfall warning'};
    else if (steam === 'burst') alert = {mode:'danger', text:layer.id === 'abyss' ? 'Vent burst' : 'Steam burst'};
    else if (steam === 'warning') alert = {mode:'warn', text:layer.id === 'abyss' ? 'Vent pressure rising' : 'Steam building'};
    else if (tide && waterline < 617) {
      const state = water > .36 && water < .64 ? 'high' : water < .5 ? 'rising' : 'falling';
      alert = {mode:'water', text:tide.name + ' ' + state};
    }
    const extra=extraEvent(layer,elapsed);
    if (extra && !falling && !falls.length && steam==='quiet' && !zone?.active) alert=extra.alert;
    return { steam, steamBeat, waterline, falls, activeFalls, alert, zone, extra };
  }

  function dropPosition(deposit, elapsed) {
    const { fall } = deposit;
    const fraction = Math.min(1, Math.max(0, (elapsed - fall.at) / fall.duration));
    return {
      x: fall.x + (deposit.x - fall.x) * fraction,
      y: fall.y + (deposit.y - fall.y) * fraction * fraction,
      fraction,
      landed: fraction === 1,
    };
  }

  function travel(path, elapsed) {
    const span = path.to - path.from;
    const progress = (elapsed * path.speed + path.offset) % (span * 2) / span;
    const forward = progress < 1;
    const across = forward ? progress : 2 - progress;
    return { x: path.from + across * span, progress, across, forward };
  }

  window.mineHazards = { contact, boundaries, displacement, encounterState, dropPosition, travel, sandFactor,
    forecast, obstacleEffects, dragFactor, obstacleHit };
})();
