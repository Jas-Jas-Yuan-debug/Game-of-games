/* Control Room. Only the five positions are stored. A practice session owns
   its own inputs, timers, and projectiles and cannot change a boss record. */
(() => {
  'use strict';
  const dialog = $('control-school'), field = $('school-field'), padArea = $('school-pads');
  const canvas = $('school-scene'), c = canvas.getContext('2d'), help = $('school-help');
  const dock = arenaWrap.querySelector('.touch');
  const live = {stick:$('joystick'), fire:$('fire'), dodge:dock.querySelector('[data-action=dodge]'), skill:$('touch-skill'), cycle:$('touch-cycle')};
  const names = Object.keys(live), editor = {};
  const storeKey = 'barra-man-controls-v1';
  const badgeSelector = 'a[href*="netlify.com"],iframe[src*="netlify"],[id*="netlify"][id*="badge"]';
  const arrangementHelp = 'Drag the joystick and each button where your thumbs rest. Choose Practice to try them.';
  const keyboardHelp = 'A / D move · W or Space jumps · J fires · Shift dodges · K uses a skill · L shuffles';
  const touchHelp = 'Slide left or right to move. Push up to jump. Hold FIRE to shoot.';
  const goals = {move:'Move', jump:'Jump', fire:'Fire', dodge:'Dodge', skill:'Skill', cycle:'Shuffle'};
  const checks = {}, mastered = new Set();
  let saved = null, draft, practicing, layout, previewBox, animFrame, lastTick, fitFrame, toastTimer;
  let actor, held, stickInput, shots, clock, flash, tapFire, jump, dash, skill;
  const samples=[0,2,6];
  const sampleLabel=document.createElement('div');
  sampleLabel.id='school-skill';
  sampleLabel.setAttribute('role','status');
  field.append(sampleLabel);
  let sample=0, zones, practiceCool;
  const pointers = new Map();
  for (const name of names) {
    const el = editor[name] = live[name].cloneNode(true);
    el.removeAttribute('id');
    el.removeAttribute('data-action');
    el.removeAttribute('aria-disabled');
    el.removeAttribute('style');
    el.dataset.pad = name;
    el.tabIndex = 0;
    el.setAttribute('aria-describedby','school-help');
    if (name === 'skill') {
      el.querySelector('small').textContent = 'SKILL';
      el.querySelector('.skill-icon').removeAttribute('data-icon');
    }
    padArea.append(el);
  }
  for (const [key,text] of Object.entries(goals)) {
    const tag = checks[key] = document.createElement('span');
    tag.textContent = text;
    $('school-goals').append(tag);
  }
  try {
    const value = JSON.parse(localStorage.getItem(storeKey));
    const valid=name=>Array.isArray(value?.[name]) && value[name].length===2 &&
      value[name].every(n=>Number.isFinite(n) && n>=0 && n<=1);
    if (names.every(name => name==='cycle' || valid(name))) {
      // Keep all four original custom positions. Place the new control last
      // so only it moves when the preferred spot is occupied.
      if (!valid('cycle')) {
        const [x,y]=value.skill;
        value.cycle=[clamp(x+(x>.5?-.1:.1),0,1),y];
      }
      saved=value;
    }
  } catch {}
  function activate(next) {
    saved = next;
    document.body.classList.toggle('school-layout', !!saved);
    dock.classList.toggle('arranged', !!saved);
    if (!saved) {
      for (const pad of Object.values(live)) {
        for (const prop of ['--px','--py','--diam']) pad.style.removeProperty(prop);
      }
    }
    queueFit();
  }
  function persist(next) {
    activate(next);
    try {
      if (next) localStorage.setItem(storeKey, JSON.stringify(next));
      else localStorage.removeItem(storeKey);
      return true;
    } catch {return false}
  }

  // Positions are fractions of each control's available travel. The outer
  // edge always stays reachable, even if this device changes orientation.
  function sizeSet(box) {
    const unit = Math.min(innerWidth,innerHeight);
    const d = Math.round(clamp(unit * .095, 52, 70));
    const limit = Math.min(box.h*.61,box.w*.31);
    return {stick:Math.round(Math.min(limit,d*1.62)),fire:Math.round(d*1.21),skill:d,dodge:d,cycle:d};
  }
  function defaults(box) {
    const s = sizeSet(box), edge = Math.min(30,box.w*.021);
    const x = (n,right) => clamp(1-right/(box.w-s[n]),0,1);
    const y = (n,bottom) => clamp(1-bottom/(box.h-s[n]),0,1);
    const base = Math.min(16,box.h*.033);
    if (innerHeight<=540 && innerWidth>innerHeight) {
      const top = base+s.fire+10;
      return {
        stick:[edge/(box.w-s.stick),y('stick',base)],
        cycle:[(edge+(s.stick-s.cycle)/2)/(box.w-s.cycle),y('cycle',base+s.stick+11)],
        fire:[x('fire',edge+20),y('fire',base)],
        dodge:[x('dodge',edge+s.skill+10),y('dodge',top)],
        skill:[x('skill',edge),y('skill',top)]
      };
    }
    return {
      stick:[edge/(box.w-s.stick),y('stick',base+6)],
      fire:[x('fire',edge),y('fire',base+7)],
      dodge:[x('dodge',edge+s.fire+Math.round(s.dodge*.37)),y('dodge',base)],
      skill:[x('skill',edge+s.fire+2),y('skill',base+s.dodge+13)],
      cycle:[x('cycle',edge+s.fire+s.skill+16),y('cycle',base+s.dodge+13)]
    };
  }
  const normal = (p,box) => [clamp(p.x/(box.w-p.d),0,1),clamp(p.y/(box.h-p.d),0,1)];
  function available(p,placed,box) {
    if (p.x<0 || p.y<0 || p.x+p.d>box.w+.01 || p.y+p.d>box.h+.01) return false;
    if (box.blocks?.some(b => p.x < b.right && p.x+p.d > b.left && p.y < b.bottom && p.y+p.d > b.top)) return false;
    return !Object.values(placed).some(q => {
      const offset = (p.d-q.d)/2;
      return Math.hypot(p.x-q.x+offset, p.y-q.y+offset) < (p.d+q.d)/2+7;
    });
  }
  function arrange(coords,box) {
    const sizes = sizeSet(box), placed = {};
    for (const name of names) {
      const d = sizes[name];
      const x = coords[name][0]*(box.w-d), y = coords[name][1]*(box.h-d);
      let p = {x,y,d};
      // A small phone can collapse a tablet layout. Reflow only the colliding
      // controls, leaving the original coordinates intact for the next rotation.
      if (!available(p,placed,box)) {
        let best = Infinity;
        for (let iy=0; iy<=Math.ceil((box.h-d)/6); iy++) {
          const cy = Math.min(box.h-d,iy*6);
          if ((cy-y)**2 >= best) continue;
          for (let ix=0; ix<=Math.ceil((box.w-d)/6); ix++) {
            const cx = Math.min(box.w-d,ix*6);
            const distance = (cx-x)**2 + (cy-y)**2;
            const q = {x:cx,y:cy,d};
            if (distance<best && available(q,placed,box)) {best=distance;p=q}
          }
        }
      }
      placed[name] = p;
    }
    return placed;
  }
  function place(el,p,left=0,top=0) {
    el.style.setProperty('--diam', p.d+'px');
    el.style.setProperty('--px', (left+p.x)+'px');
    el.style.setProperty('--py', (top+p.y)+'px');
  }
  function fitLive() {
    if (!saved || !touchDevice.matches || !document.body.classList.contains('is-fighting')) return;
    const a = arenaWrap.getBoundingClientRect(), r = dock.getBoundingClientRect();
    const inset = getComputedStyle(arenaWrap);
    const left = a.left + Math.max(12,parseFloat(inset.paddingLeft));
    const right = a.right - Math.max(12,parseFloat(inset.paddingRight));
    const top = toolbar.getBoundingClientRect().bottom + 8;
    const bottom = Math.min(a.bottom,innerHeight) - Math.max(14,parseFloat(inset.paddingBottom));
    const box = {w:right-left,h:bottom-top,blocks:[]};
    if (box.w<220 || box.h<110 || r.width===0) return;
    for (const badge of document.querySelectorAll(badgeSelector)) {
      const b = badge.getBoundingClientRect();
      if (!b.width || !b.height || b.top>bottom || b.bottom<top || b.right<left || b.left>right) continue;
      box.blocks.push({left:b.left-left-9,top:b.top-top-9,right:b.right-left+9,bottom:b.bottom-top+9});
    }
    const pocket=$('pocket-skill').getBoundingClientRect();
    if (pocket.height) box.blocks.push({left:0,right:box.w,top:pocket.top-top-5,bottom:pocket.bottom-top+5});
    const positions = arrange(saved,box);
    for (const name of names) place(live[name],positions[name],left-r.left,top-r.top);
  }
  function fitEditor() {
    if (!dialog.open) return;
    previewBox = {w:padArea.clientWidth,h:padArea.clientHeight};
    if (previewBox.w<200 || previewBox.h<100) return;
    if (!draft) draft = defaults(previewBox);
    layout = arrange(draft,previewBox);
    for (const name of names) place(editor[name],layout[name]);
    const ratio = Math.min(devicePixelRatio || 1, 2, 1920/field.clientWidth);
    const width = Math.round(field.clientWidth*ratio), height = Math.round(field.clientHeight*ratio);
    if (width!==canvas.width || height!==canvas.height) {canvas.width=width;canvas.height=height}
    draw();
  }
  function queueFit() {
    if (fitFrame) return;
    fitFrame = requestAnimationFrame(() => {fitFrame=0;fitLive();fitEditor()});
  }
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(queueFit);
    for (const el of [arenaWrap,toolbar,dock,padArea]) observer.observe(el);
  }
  new MutationObserver(queueFit).observe(document.body,{attributes:true,attributeFilter:['class']});
  new MutationObserver(entries => {
    if (!touchDevice.matches || !document.body.classList.contains('is-fighting')) return;
    if (entries.some(e => [...e.addedNodes,...e.removedNodes].some(n => n.nodeType===1 &&
        (n.matches(badgeSelector)||n.querySelector(badgeSelector))))) {
      if (saved) queueFit();
      else requestAnimationFrame(clearBadge);
    }
  }).observe(document.body,{childList:true,subtree:true});
  window.addEventListener('resize',queueFit);
  window.addEventListener('scroll',() => {if (saved && mode==='fight' && touchDevice.matches) queueFit()},{passive:true});
  activate(saved);
  function move(name,x,y) {
    const d=layout[name].d, others={...layout};
    delete others[name];
    const p={x:clamp(x,0,previewBox.w-d),y:clamp(y,0,previewBox.h-d),d};
    const canPlace=available(p,others,previewBox);
    editor[name].classList.toggle('blocked',!canPlace);
    const message = canPlace ? arrangementHelp : 'Leave a little space between controls so you can tap each one.';
    if (help.textContent!==message) help.textContent=message;
    if (!canPlace) return;
    layout[name]=p;
    draft[name]=normal(p,previewBox);
    place(editor[name],p);
  }

  function showHint() {
    if (!practicing) {help.textContent=arrangementHelp;return}
    if (mastered.size===Object.keys(goals).length) help.textContent='All six moves complete! Try another skill or save your layout.';
    else if (!touchDevice.matches) help.textContent=keyboardHelp;
    else if (!mastered.has('move') || !mastered.has('jump')) help.textContent=touchHelp;
    else if (!mastered.has('fire') || !mastered.has('dodge')) help.textContent='Hold FIRE to shoot. Tap DODGE to dash in the direction you face.';
    else help.textContent='Tap SKILL to try a sample. Tap SHUFFLE to cycle through three skills. Win cores to use them in battle.';
  }
  function mark(key) {
    if (mastered.has(key)) return;
    checks[key].classList.add('done');
    checks[key].setAttribute('aria-label',goals[key]+' complete');
    mastered.add(key);
    showHint();
  }
  function release(id) {
    const input = pointers.get(id);
    if (!input) return;
    pointers.delete(id);
    const pad = editor[input.name];
    pad.classList.remove('moving','blocked','engaged','pressed');
    if (input.name==='stick') {
      stickInput={};
      pad.style.removeProperty('--stick-x');pad.style.removeProperty('--stick-y');
    }
    if (pad.hasPointerCapture(id)) pad.releasePointerCapture(id);
    if (!practicing) showHint();
  }
  function clear() {
    for (const id of [...pointers.keys()]) release(id);
    held={};stickInput={};jump=0;dash=skill=tapFire=false;
  }
  function steer(e) {
    const input = pointers.get(e.pointerId);
    if (!input) return;
    if (practicing) {
      if (input.name==='stick' && sampleStick(editor.stick,e,stickInput)) jump=jumpGrace;
    } else {
      const r=padArea.getBoundingClientRect();
      move(input.name,e.clientX-r.left-input.dx,e.clientY-r.top-input.dy);
    }
  }
  for (const [name,el] of Object.entries(editor)) {
    el.onpointerdown = e => {
      if (e.button!==0 || [...pointers.values()].some(p=>p.name===name)) return;
      e.preventDefault();
      const r=el.getBoundingClientRect();
      pointers.set(e.pointerId,{name,dx:e.clientX-r.left,dy:e.clientY-r.top});
      el.setPointerCapture(e.pointerId);
      if (!practicing) {el.classList.add('moving');return}
      el.classList.add(name==='stick'?'engaged':'pressed');
      if (name==='fire') tapFire=true;
      if (name==='dodge') dash=true;
      if (name==='skill') skill=true;
      if (name==='cycle') shuffleSample();
      steer(e);
    };
    el.onpointermove=steer;
    el.onpointerup=e=>{if (!practicing) steer(e);release(e.pointerId)};
    el.onpointercancel=el.onlostpointercapture=e=>release(e.pointerId);
    el.oncontextmenu=e=>e.preventDefault();
    el.onkeydown = e => {
      if (practicing) return;
      const offset={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.code];
      if (!offset) return;
      e.preventDefault();
      const inc=e.shiftKey ? 16:4;
      move(name,layout[name].x+inc*offset[0],layout[name].y+inc*offset[1]);
    };
  }
  dialog.addEventListener('keydown', e => {
    if (!practicing || e.metaKey || e.ctrlKey || e.altKey ||
        !['KeyA','KeyD','Space','KeyW','ShiftLeft','ShiftRight','KeyJ','KeyK','KeyL'].includes(e.code)) return;
    if (e.key!=='Shift') e.preventDefault();
    if (newJumpPress(e,held)) jump=jumpGrace;
    if (!e.repeat && e.key==='Shift') dash=true;
    if (!e.repeat && e.code==='KeyK') skill=true;
    if (!e.repeat && e.code==='KeyL') shuffleSample();
    if (!e.repeat && e.code==='KeyJ') tapFire=true;
    held[e.code]=true;
  });
  window.addEventListener('keyup',e=>{if (dialog.open) held[e.code]=false});
  window.addEventListener('blur',()=>{if(dialog.open) clear()});
  document.addEventListener('visibilitychange',()=>{if(dialog.open && document.hidden) clear()});

  // These sample casts use the real art and a short practice-only cooldown.
  function showSample() {
    const i=samples[sample];
    SkillArt.update(editor.skill,i);
    if (practicing) editor.skill.setAttribute('aria-label','Try '+skills[i].name);
    sampleLabel.style.setProperty('--core',skills[i].color);
    sampleLabel.textContent='Practice · '+skills[i].name;
  }
  function shuffleSample() {
    sample=(sample+1)%samples.length;
    showSample();
    mark('cycle');
  }
  // Keep the actual ballistic constants, dodge timing, and art in practice.
  function resetScene() {
    actor={x:.41,dir:1,y:0,vy:0,dash:0,inv:0,grabGuard:0,cool:0,moving:false};
    shots=[];zones=[];clock=flash=lastTick=practiceCool=sample=0;
    showSample();
  }
  function worldWidth() {
    return clamp(canvas.width*365/canvas.height,390,1520);
  }
  // Keep the target clear of the action buttons on short portrait screens.
  function targetX() {
    return field.clientWidth<420 && field.clientHeight<480 ? .63 : .73;
  }
  function step(dt) {
    clock+=dt;
    if (!practicing) return;
    const w=worldWidth(), p=actor;
    advanceDash(p,dt);
    p.cool=Math.max(0,p.cool-dt);
    const input=Number(!!(held.KeyD || stickInput.right))-Number(!!(held.KeyA || stickInput.left));
    if (input && p.dash<=dashEnd) {p.dir=input;mark('move')}
    p.moving=!!input;
    if (jump>0 && p.y>=0) {p.vy=-625;jump=0;mark('jump')}
    jump=Math.max(0,jump-dt);
    if (dash && p.dash<=0) {startDash(p);mark('dodge')}
    dash=false;
    const speed=p.dash>dashEnd ? 720*p.dashDir : 270*input;
    p.x=clamp(p.x+speed*dt/w,42/w,1-42/w);
    p.vy+=1550*dt;
    p.y=Math.min(0,p.y+p.vy*dt);
    if (!p.y) p.vy=0;
    const laser=equippedArmor==='aurora' || equippedArmor==='prism';
    if (p.cool<=0 && (tapFire || held.KeyJ || editor.fire.classList.contains('pressed'))) {
      shots.push({x:p.x*w+p.dir*42,y:p.y-9,vx:p.dir*(laser?1420:670),vy:0,r:6,laser,
        col:equippedArmor==='prism'?'#ff9275':undefined});
      p.cool=laser?.26:.175;
      mark('fire');
    }
    tapFire=false;
    flash=Math.max(0,flash-dt);
    practiceCool=Math.max(0,practiceCool-dt);
    zones=zones.filter(zone=>(zone.life-=dt)>0);
    if (skill && practiceCool<=0) {
      practiceCool=.65;
      const avatar={...p,x:p.x*w};
      castSkill(skills[samples[sample]],avatar,{x:targetX()*w,y:-9},zones,()=>{flash=.24});
      mark('skill');
    }
    skill=false;
    shots=shots.filter(s=>{
      const x=s.x;
      s.x+=s.vx*dt;
      const goal=w*targetX();
      if (Math.abs(s.y+9)<35 && Math.min(x,s.x)<goal+19 && Math.max(x,s.x)>goal-19) {
        flash=.2;return false;
      }
      return s.x>-20 && s.x<w+20;
    });
  }
  const scenery = new Image();
  scenery.onload=()=>{if(dialog.open) draw()};
  function draw() {
    if (!dialog.open || !actor || !canvas.width || !canvas.height) return;
    const w=worldWidth(), scale=canvas.width/w,h=canvas.height/scale;
    const ground=h*(field.clientWidth<420 && field.clientHeight<480 ? .60 : .71), baseY=ground-29, t=reduced?0:clock;
    c.setTransform(scale,0,0,scale,0,0);
    c.fillStyle='#0a1b35';c.fillRect(0,0,w,h);
    if (scenery.naturalWidth) {
      const factor=Math.max(w/scenery.naturalWidth,h/scenery.naturalHeight);
      const sw=scenery.naturalWidth*factor,sh=scenery.naturalHeight*factor;
      c.drawImage(scenery,(w-sw)/2,(h-sh)*.77,sw,sh);
    }
    const shade=c.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'#04091842');shade.addColorStop(.59,'#03132d45');
    shade.addColorStop(.75,'#00142fad');shade.addColorStop(1,'#07162bf5');
    c.fillStyle=shade;c.fillRect(0,0,w,h);
    if (!practicing) {
      c.fillStyle='#9efaff58';
      for (let x=w/2%32;x<w;x+=32)
        for (let y=ground%32;y<h;y+=32) c.fillRect(x,y,1.3,1.3);
    }
    c.fillStyle='#88e6ff2b';
    for (let i=-12;i<=12;i++) {
      const x=w/2+i*w/18;
      Art.line(c,[[x,ground],[w/2+(x-w/2)*1.55,h]],'#9accff38',1);
    }
    for (const frac of [.09,.23,.46,.8]) c.fillRect(0,ground+frac*(h-ground),w,1);
    c.fillStyle='#beeeffad';c.fillRect(0,ground,w,1.5);
    if (!reduced) {
      for(let i=0;i<48;i++){
        c.fillStyle=i%3?'#f1faffad':'#97dcffb0';
        c.fillRect((i*139+t*6)%w,(i*71+t*(8+i%10))%ground,i%3+1,i%3+1);
      }
    }
    // A floating, faceted core that lights up when hit.
    const tx=w*targetX(), ty=baseY-9+Math.sin(t*3)*3;
    c.save();c.translate(tx,ty);
    const hit=flash>0;
    Art.glow(c,0,0,hit?72:53,hit?'#fff5a4':'#43dcff');
    c.strokeStyle=hit?'#fff3ab':'#bdeaff';c.lineWidth=1.7;
    for(let i=0;i<4;i++) {
      c.beginPath();c.arc(0,0,hit?36:30,t*.6+i*Math.PI/2,t*.6+i*Math.PI/2+.94);c.stroke();
    }
    Art.poly(c,[[0,-22],[16,-4],[0,23],[-16,-4]],hit?'#ffab35':'#198ee9','#e8fbff',1.8);
    Art.poly(c,[[0,-22],[16,-4],[3,2],[-16,-4]],'#cbffff','#fff',.8);
    Art.poly(c,[[0,-22],[3,2],[-16,-4]],hit?'#ffff7b':'#61f3fb','#fff',.8);
    Art.poly(c,[[0,23],[3,2],[16,-4]],hit?'#ffffd8':'#83eaff','#fff',.8);
    if (hit && !reduced) for (let i=0;i<9;i++) {
      c.rotate(Math.PI*2/9);WinterArt.crystal(c,0,-32-(.2-flash)*120,flash*26,'#fff6b4');
    }
    c.restore();
    const p=actor, x=p.x*w, y=baseY+p.y, pose=p.dash>dashEnd?'dash':p.y<0?'air':p.moving?'run':'idle';
    c.fillStyle='#010d27aa';c.beginPath();c.ellipse(x,ground,39,5,0,0,Math.PI*2);c.fill();
    Art.glow(c,x,y,70,'#45b7ee');
    c.save();c.translate(x,y);c.scale(p.dir,1);
    if (pose==='dash' && !reduced) for(let i=3;i>0;i--) {
      c.globalAlpha=.48/i;
      WinterArt.hero(c,-26*i,0,1,t,pose,equippedArmor,p);
    }
    c.globalAlpha=1;
    WinterArt.hero(c,0,0,1,t,pose,equippedArmor,p);
    c.restore();
    c.save();c.translate(0,baseY);
    for(const s of shots) {
      if(reduced)WinterEffects.shot(c,s,t,true);
      else CombatInk.projectile(c,s);
    }
    for (const zone of zones) WinterEffects.skill(c,zone,{x,y:p.y},t,reduced);
    c.restore();
  }
  function tick(now) {
    animFrame=0;
    if (!dialog.open) return;
    if (!lastTick || now-lastTick>=1000/(practicing?75:30)-1) {
      step(lastTick?Math.min(.034,(now-lastTick)/1000):0);
      lastTick=now;
      draw();
    }
    if (practicing || !reduced) animFrame=requestAnimationFrame(tick);
  }
  function setPractice(state) {
    clear();
    practicing=state;
    dialog.classList.toggle('practicing',state);
    $('school-arrange').setAttribute('aria-pressed',String(!state));
    $('school-try').setAttribute('aria-pressed',String(state));
    $('school-goals').hidden=!state;
    $('school-presets').hidden=state;
    for (const [name,el] of Object.entries(editor)) {
      const label = name==='stick' ? 'Joystick' : goals[name];
      el.setAttribute('aria-label',state ? label : 'Move '+label+' by dragging or using the arrow keys');
      el.classList.remove('blocked');
    }
    showHint();
    resetScene();
    fitEditor();
    if (!animFrame) animFrame=requestAnimationFrame(tick);
  }
  function open() {
    if (dialog.open) return;
    draft=saved ? Object.fromEntries(names.map(n=>[n,saved[n].slice()])) : null;
    mastered.clear();
    for (const tag of Object.values(checks)) {tag.classList.remove('done');tag.removeAttribute('aria-label')}
    if (!scenery.src) scenery.src=WinterArt.imagePath('winter-lab');
    openDialog(dialog);
    setPractice(false);
    dialog.scrollTop=0;
  }
  function toast(text) {
    const el=$('control-toast') || document.createElement('div');
    el.id='control-toast';el.setAttribute('role','status');
    ($('settings').open?$('settings'):document.body).append(el);
    el.textContent=text;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.remove(),2700);
  }
  $('open-tutorial').onclick=$('settings-tutorial').onclick=open;
  $('school-arrange').onclick=()=>setPractice(false);
  $('school-try').onclick=()=>setPractice(true);
  $('school-flip').onclick=()=>{
    clear();
    for (const n of names) draft[n][0]=1-draft[n][0];
    fitEditor();
  };
  $('school-reset').onclick=()=>{
    clear();
    draft=defaults(previewBox);
    fitEditor();
    showHint();
  };
  $('reset-pads').addEventListener('click',()=>{persist(null);toast('Original controls restored')});
  $('school-save').onclick=()=>{
    const stored=persist(draft);
    dialog.close();
    toast(stored?'Control layout saved':'Layout active for this session only');
  };
  $('school-cancel').onclick=()=>dialog.close();
  dialog.addEventListener('close',()=>{
    clear();
    cancelAnimationFrame(animFrame);animFrame=0;
  });
})();

