(() => {
  'use strict';

  const { projects } = window.rockLessons;
  const element = (id) => document.getElementById('model-' + id);
  const dialog = element('viewer');
  const canvas = element('canvas');
  const surface = element('surface');
  const pins = element('pins');
  const partButtons = element('part-buttons');
  const context = canvas.getContext('2d');
  const layer = document.createElement('canvas');
  const layerContext = layer.getContext('2d');
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const {offsets, hunts, scenes, reward} = window.modelLab;
  const progress = window.expeditionProgress;
  let keyLight = [-.47, .72, .51];
  let spinFrame = null;
  let spinAt;
  const add = (a,b) => a.map((v,i)=>v+b[i]);
  const fillLight = [.78, .30, -.54];
  const finishStyles = {
    display: [6, 0, 1, .035], limestone: [14, 9, 2, .018], glass: [4, 0, 5, .39],
    basalt: [12, 6, 0, .035], marble: [5, 0, 13, .12], granite: [13, 6, 3, .039],
    sandstone: [12, 4, 5, .023], crystal: [5, 0, 8, .32], water: [3, 0, 14, .24], turf: [7, 1, 2, .02],
  };
  const finishes = Object.fromEntries(Object.entries(finishStyles).map(([name,[grit,pits,band,shine]],index) =>
    [name, { index, shine, grain: makeGrain(grit,pits,band) }]));
  const grains = Object.values(finishes).map((finish) => finish.grain);
  const crossingPositions = [];
  const crossingDepths = [];
  let model;
  let gpu;
  let hardwareFrame = false;
  let raster;
  let paintQueued = false;
  let drag;
  const cinema=window.createExhibitCinema(invalidate,flyTo,cancelFlight);
  const filmPanel = key => document.getElementById('film-'+key);
  let flight=0;
  function cancelFlight(){
    if(flight)cancelAnimationFrame(flight);
    flight=0;
    if(model)model.flying=false;
  }
  function flyTo(part){
    cancelFlight();
    const from={...model.view}, begin=performance.now();
    const to={...part.view,zoom:model.solo||model.spread?1:model.movie?1.13:1.22};
    const angle=Math.atan2(Math.sin(to.yaw-from.yaw),Math.cos(to.yaw-from.yaw));
    const target=model.spread||model.solo?model.volume.center:
      model.volume.center.map((v,i)=>v+(part.anchor[i]-v)*(model.movie ? .32 : .52));
    const origin=model.movie?.target??from.target??model.volume.center;
    const quiet=matchMedia('(prefers-reduced-motion: reduce)').matches;
    function frame(t){
      const u=quiet?1:clamp((t-begin)/540,0,1),k=u*u*(3-2*u);
      model.view={yaw:from.yaw+angle*k,pitch:from.pitch+(to.pitch-from.pitch)*k,
        zoom:from.zoom+(to.zoom-from.zoom)*k,target:origin.map((v,i)=>v+(target[i]-v)*k)};
      if(model.movie)model.movie.target=model.view.target;
      model.flying=u<1;
      invalidate();
      flight=model.flying?requestAnimationFrame(frame):0;
    }
    frame(begin);
  }

  function makeGrain(grit, pits, band) {
    const pixels = new Int8Array(128 * 128);
    let seed = 37;
    for (let y = 0; y < 128; y++) {
      for (let x = 0; x < 128; x++) {
        seed = Math.imul(1664525, seed) + 1013904223 | 0;
        const noise = (seed >>> 24) / 255;
        const contour = Math.sin((x * .049 + y * .127) * Math.PI + Math.sin(x * .13) * .76);
        pixels[y * 128 + x] = (noise - .50) * grit - (noise < .13 ? pits : 0) +
          (Math.max(0, contour - .58) * 1.8 - .12) * band;
      }
    }
    return pixels;
  }

  function bounds(faces) {
    const low = [Infinity,Infinity,Infinity], high = [-Infinity,-Infinity,-Infinity];
    for (const { points } of faces) {
      for (const point of points) {
        for (let axis = 0; axis < 3; axis++) {
          low[axis] = Math.min(low[axis], point[axis]);
          high[axis] = Math.max(high[axis], point[axis]);
        }
      }
    }
    return {
      center: low.map((value, axis) => (value + high[axis]) / 2),
      radius: Math.hypot(...high.map((value, axis) => value - low[axis])) / 2,
      floor: low[1],
    };
  }

  function orbit(view, volume) {
    const sinYaw = Math.sin(view.yaw), cosYaw = Math.cos(view.yaw);
    const sinPitch = Math.sin(view.pitch), cosPitch = Math.cos(view.pitch);
    const distance = volume.radius * 5.5;
    const direction = [sinYaw * cosPitch, sinPitch, cosYaw * cosPitch];
    const [cx, cy, cz] = volume.center;
    return {
      distance,
      direction,
      right: [cosYaw,0,-sinYaw],
      up: [-sinYaw * sinPitch,cosPitch,-cosYaw * sinPitch],
      eye: volume.center.map((value, axis) => value + direction[axis] * distance),
      position([px, py, pz]) {
        const x = px - cx, y = py - cy, z = pz - cz;
        const forward = x * sinYaw + z * cosYaw;
        return [x * cosYaw - z * sinYaw, y * cosPitch - forward * sinPitch,
          y * sinPitch + forward * cosPitch];
      },
    };
  }

  function framing(art, volume) {
    const { distance, position } = orbit(art.view, volume);
    let halfWidth = .01, halfHeight = .01;
    for (const { points } of art.faces) {
      for (const point of points) {
        const [x, y, z] = position(point);
        const perspective = distance / (distance - z);
        halfWidth = Math.max(halfWidth, Math.abs(x) * perspective);
        halfHeight = Math.max(halfHeight, Math.abs(y) * perspective);
      }
    }
    return { halfWidth, halfHeight };
  }

  function camera(width, height) {
    const { view, volume, frame } = model;
    const target = model.movie?.target ?? view.target ?? volume.center;
    const { distance, eye, position, direction, right, up } = orbit(view, {...volume,center:target});
    const scale = Math.min(width * .445 / frame.halfWidth, height * .45 / frame.halfHeight) * view.zoom;
    const specular = keyLight.map((channel, axis) => channel + direction[axis]);
    const length = Math.hypot(...specular);
    const textureBasis = (axis) => [dot(axis, right), dot(axis, up), dot(axis, direction)];
    return {
      distance,
      eye, direction, target,
      focal: scale * distance,
      sheen: specular.map((coordinate) => coordinate / length),
      grainU: textureBasis([32,0,22]),
      grainV: textureBasis([0,31,13]),
      project(point) {
        const [x, y, z] = position(point);
        const zoom = scale * distance / (distance - z);
        return [width / 2 + x * zoom, height / 2 - y * zoom, z];
      },
    };
  }

  function dot(a, b) {
    return a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
  }

  function fillColor(color, normal, view, finish, selected) {
    const highlight = [255, 224, 158];
    const amount = selected ? .15 : 0;
    const brightness = .60 + Math.max(0,dot(normal,keyLight)) * .42 + Math.max(0,dot(normal,fillLight)) * .13;
    const glint = Math.max(0,dot(normal,view.sheen)) ** 15 * finish.shine;
    const cool = Math.max(0,dot(normal,fillLight)) * 8;
    return highlight.map((target, index) => {
      const original = ((color >> ((2 - index) * 8)) & 255);
      const lit = original * brightness + (255-original) * glint + cool * index * .5;
      return clamp(Math.round(lit * scenes[model.style].light[index] * (1 - amount) + target * amount), 0, 255);
    });
  }

  function clearRaster(width, height, ratio) {
    if (raster?.width !== width || raster.height !== height) {
      canvas.width = layer.width = width;
      canvas.height = layer.height = height;
      raster = { width, height, image: layerContext.createImageData(width, height),
        depth: new Float32Array(width * height), parts: new Uint8Array(width * height),
        finishes: new Uint8Array(width * height) };
    } else {
      raster.image.data.fill(0);
      raster.depth.fill(0);
      raster.parts.fill(0);
    }
    raster.ratio = ratio;
  }

  function rasterFace(points, [red, green, blue], part, finish) {
    const { width, height, depth, parts, image, finishes } = raster;
    const colors = image.data;
    const rows = points.map((point) => point[1]);
    const top = Math.max(0, Math.ceil(Math.min(...rows) - .5));
    const bottom = Math.min(height, Math.ceil(Math.max(...rows) - .5));
    for (let row = top; row < bottom; row++) {
      let crossings = 0;
      const y = row + .5;
      let previous = points[points.length - 1];
      for (const point of points) {
        if ((point[1] > y) !== (previous[1] > y)) {
          const fraction = (y - previous[1]) / (point[1] - previous[1]);
          const x = previous[0] + (point[0] - previous[0]) * fraction;
          let slot = crossings++;
          while (slot > 0 && crossingPositions[slot - 1] > x) {
            crossingPositions[slot] = crossingPositions[slot - 1];
            crossingDepths[slot] = crossingDepths[slot - 1];
            slot--;
          }
          crossingPositions[slot] = x;
          crossingDepths[slot] = previous[2] + (point[2] - previous[2]) * fraction;
        }
        previous = point;
      }
      for (let i = 0; i + 1 < crossings; i += 2) {
        const left = crossingPositions[i], right = crossingPositions[i + 1];
        const leftDepth = crossingDepths[i], rightDepth = crossingDepths[i + 1];
        const start = Math.max(0, Math.ceil(left - .5));
        const end = Math.min(width, Math.ceil(right - .5));
        if (start >= end) continue;
        // Reciprocal distance varies linearly across a planar surface in screen space.
        const step = (rightDepth - leftDepth) / (right - left);
        let value = leftDepth + (start + .5 - left) * step;
        for (let pixel = row * width + start; pixel < row * width + end; pixel++, value += step) {
          if (value <= depth[pixel]) continue;
          depth[pixel] = value;
          parts[pixel] = part;
          finishes[pixel] = finish;
          const offset = pixel * 4;
          colors[offset] = red;
          colors[offset + 1] = green;
          colors[offset + 2] = blue;
          colors[offset + 3] = 255;
        }
      }
    }
  }

  function applyGrain(view) {
    const { width, height, ratio, depth, finishes, image } = raster;
    const colors = image.data;
    const [ur, uu, uz] = view.grainU, [vr, vu, vz] = view.grainV;
    const focal = view.focal * ratio;
    // Rebuild each visible pixel's position from its depth so the grain stays on the stone as it turns.
    for (let row = 0; row < height; row++) {
      const vertical = (height / 2 - row - .5) / focal;
      for (let column = 0; column < width; column++) {
        const pixel = row * width + column;
        const inverse = depth[pixel];
        if (!inverse) continue;
        const distance = 1 / inverse;
        const forward = view.distance - distance;
        const horizontal = (column + .5 - width / 2) / focal;
        const u = Math.floor((horizontal * ur + vertical * uu) * distance + forward * uz) & 127;
        const v = Math.floor((horizontal * vr + vertical * vu) * distance + forward * vz) & 127;
        const grain = grains[finishes[pixel]][v * 128 + u];
        const offset = pixel * 4;
        colors[offset] += grain;
        colors[offset + 1] += grain;
        colors[offset + 2] += grain;
      }
    }
  }

  function sampleAt(x, y) {
    if (!raster) return null;
    const column = Math.floor(x * raster.ratio), row = Math.floor(y * raster.ratio);
    if (column < 0 || column >= raster.width || row < 0 || row >= raster.height) return null;
    if (hardwareFrame) return gpu.sample(column,row);
    const index = row * raster.width + column;
    return { part: raster.parts[index], depth: raster.depth[index] };
  }

  function placePins(view, width, height) {
    if (pins.hidden) return;
    const used = [];
    for (const [index, part] of model.art.parts.entries()) {
      const markerPoint = add(part.anchor, model.shifts[part.id]);
      const [x,y,depth] = view.project(markerPoint);
      const marker = pins.children[index];
      const covered = hardwareFrame ? null : sampleAt(x, y);
      marker.hidden = model.solo || x < 15 || x > width - 15 || y < 15 || y > height - 15 ||
        Boolean(covered?.depth && covered.part !== index + 1 &&
          view.distance - 1 / covered.depth > depth + model.volume.radius * .055);
      if (marker.hidden) continue;
      // Leave small details visible by placing each number just outside its anchor.
      const angle = Math.atan2(y-height/2,x-width/2);
      const gap = width < 430 ? 25 : 34;
      let px=x, py=y;
      for (const direction of [angle,angle+.9,angle-.9,angle+1.8,angle-1.8,angle+Math.PI]) {
        px = clamp(x+gap*Math.cos(direction),18,width-18);
        py = clamp(y+gap*Math.sin(direction),18,height-18);
        if (Math.hypot(px-x,py-y) > 20 && !used.some(([u,v])=>Math.hypot(u-px,v-py)<35)) break;
      }
      used.push([px,py]);
      marker.style.left = px + 'px';
      marker.style.top = py + 'px';
      marker.style.setProperty('--lead',Math.hypot(px-x,py-y)+'px');
      marker.style.setProperty('--bearing',Math.atan2(y-py,x-px)+'rad');
    }
  }

  function draw() {
    paintQueued = false;
    if (!model || !dialog.open || !context || !layerContext) return;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    // Keep rotations responsive, then restore the detailed surface on release.
    if (gpu === undefined) gpu = window.createStudioRenderer();
    const rotating = drag?.moved || model.spin || model.sliding || model.flying || model.movie?.running;
    const ratio = gpu ? Math.min(rotating ? 1.35 : 2, Math.sqrt((rotating ? 910000 : 2200000)/(width*height))) :
      rotating ? Math.min(.95, Math.sqrt(195000 / (width * height))) : clamp(devicePixelRatio || 1, 1.5, 1.85);
    const pixelsWide = Math.round(width * ratio), pixelsHigh = Math.round(height * ratio);
    hardwareFrame = false;
    const view = camera(width,height);
    let rendered;
    if(gpu) {
      try {
        rendered = gpu.render(model,view,pixelsWide,pixelsHigh,ratio,model.movie?.sun ?? keyLight,scenes[model.style].light);
      } catch (error) { console.warn('Canvas fallback',error); }
      if (!rendered) gpu=null;
    }
    if(rendered) {
      if(canvas.width!==pixelsWide || canvas.height!==pixelsHigh) {
        canvas.width=pixelsWide;
        canvas.height=pixelsHigh;
      }
      raster={width:pixelsWide,height:pixelsHigh,ratio};
      hardwareFrame=true;
    } else {
      if(!raster?.image)raster=null;
      clearRaster(pixelsWide, pixelsHigh, ratio);
    }
    const renderer = hardwareFrame ? 'webgl' : 'canvas';
    if (surface.dataset.renderer !== renderer) surface.dataset.renderer = renderer;
    context.resetTransform();
    context.clearRect(0, 0, pixelsWide, pixelsHigh);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if(model.movie)cinema.sky(context,view,width,height);
    const { center, floor } = model.volume;
    const [shadowX, shadowY] = view.project([center[0],floor,center[2]]);
    const shadowWidth = Math.min(width * .46, height * .51) * model.view.zoom;
    const shadow = context.createRadialGradient(shadowX,shadowY,0,shadowX,shadowY,shadowWidth);
    shadow.addColorStop(0, '#080512a8');
    shadow.addColorStop(1, '#08051200');
    context.save();
    context.translate(0,shadowY);
    context.scale(1,.28);
    context.translate(0,-shadowY);
    context.fillStyle = shadow;
    context.fillRect(shadowX-shadowWidth,shadowY-shadowWidth,2*shadowWidth,2*shadowWidth);
    context.restore();

    if(rendered) {
      context.resetTransform();
      context.drawImage(rendered,0,0);
    } else {
    const projections = new Map();
    for (const face of model.faces) {
      const reversed = dot(face.normal, view.eye) <= face.plane;
      if (reversed && !model.solo && !model.spread) continue;
      const points = face.points.map((point) => {
        let projected = projections.get(point);
        if (!projected) {
          const [x,y,z] = view.project(model.movie ? add(point,model.shifts[face.part] ?? [0,0,0]) : point);
          projected = [x * ratio, y * ratio, 1 / (view.distance - z)];
          projections.set(point, projected);
        }
        return projected;
      });
      const color = fillColor(face.color, reversed ? face.normal.map(v => -v) : face.normal, view, face.finish,
        !model.solo && face.part !== null && face.part === model.selected);
      if(model.movie) {
        const f=model.movie,amount=f.beams[face.partIndex]||0;
        const y=(face.points[0][1]-model.volume.floor)/model.volume.radius;
        for(let j=0;j<3;j++) color[j]=color[j]*.94+f.amber[j]*(amount*56+98*Math.exp(-Math.abs(y-f.band)*14))+f.azure[j]*f.power*24;
      }
      rasterFace(points, color, face.partIndex, face.finish.index);
    }
    if (!rotating) applyGrain(view);
    layerContext.putImageData(raster.image, 0, 0);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.drawImage(layer, 0, 0);
    }
    if(model.movie) {
      context.setTransform(ratio,0,0,ratio,0,0);
      cinema.sparks(context,view,width,height);
      context.resetTransform();
    }
    placePins(view, width, height);
  }

  function invalidate() {
    if (paintQueued) return;
    paintQueued = true;
    requestAnimationFrame(draw);
  }

  function showPart(id, orient = false) {
    if(model.movie){cinema.ignite(id,false);return;}
    const part = model.art.parts.find((item) => item.id === id);
    if (!part) return;
    if (model.mode === 'hunt' && (model.solved || model.step === hunts[model.id].length)) return;
    model.selected = id;
    cancelFlight();
    if (orient || model.solo) {
      spin(false);
      if(model.solo)Object.assign(model.view,part.view,{zoom:1,target:null});
      else flyTo(part);
    }
    if (model.solo) reshape();
    element('solo').disabled = false;
    if (model.mode === 'hunt') mission();
    element('detail-title').textContent = part.name;
    element('detail-text').textContent = part.note;
    for (const button of dialog.querySelectorAll('button[data-model-part]')) {
      button.setAttribute('aria-pressed', String(button.dataset.modelPart === id));
    }
    invalidate();
  }

  function partButton(part, index, pin) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = pin ? 'model-pin' : 'secondary model-part-button';
    button.dataset.modelPart = part.id;
    button.setAttribute('aria-pressed','false');
    if (pin) {
      button.textContent = index + 1;
      button.setAttribute('aria-label', part.name);
      button.title = part.name;
    } else {
      button.textContent = (index + 1) + '  ' + part.name;
    }
    return button;
  }

  function adjust(control) {
    if (!model) return;
    cancelFlight();
    if(model.movie)cinema.pause();
    const { view } = model;
    if (control === 'reset') {
      spin(false);
      model.solo = false;
      element('spread').value = 0;
      element('light').value = -43;
      lighting();
      reshape();
      Object.assign(view, model.art.view, {zoom:1,target:null});
      if(model.movie)model.movie.target=model.volume.center;
    }
    if (control === 'left') view.yaw -= .25;
    if (control === 'right') view.yaw += .25;
    if (control === 'up') view.pitch = clamp(view.pitch + .15, -.17, 1.32);
    if (control === 'down') view.pitch = clamp(view.pitch - .15, -.17, 1.32);
    if (control === 'in') view.zoom = clamp(view.zoom * 1.17, .64, 2.35);
    if (control === 'out') view.zoom = clamp(view.zoom / 1.17, .64, 2.35);
    invalidate();
  }

  // Translate face vertices and their pins together, without changing the cached mesh.
  function reshape() {
    cancelFlight();
    model.view.target=null;
    const {art, original, id, selected, solo} = model;
    const spread = element('spread');
    spread.disabled = solo;
    model.spread = solo ? 0 : Number(spread.value) / 100;
    element('percent').textContent = solo ? 'Solo' : spread.value + '%';
    element('solo').setAttribute('aria-pressed',String(solo));
    element('solo').textContent = solo ? 'Show whole model' : 'Isolate selected part';
    model.shifts = Object.fromEntries(art.parts.map(part =>
      [part.id, offsets[id][part.id].map(v=>v*model.spread)]));
    const shifted = new Map();
    model.faces = solo ? original.filter(face=>face.part === selected) : !model.spread ? original :
      original.map(face => {
        const offset = model.shifts[face.part];
        if (!offset) return face;
        if (!shifted.has(face.part)) shifted.set(face.part,new Map());
        const cache = shifted.get(face.part);
        const points = face.points.map(p => {
          if (!cache.has(p)) cache.set(p,add(p,offset));
          return cache.get(p);
        });
        return {...face, points, plane:face.plane+dot(face.normal,offset)};
      });
    model.volume = bounds(model.faces);
    const view = solo ? art.parts.find(p=>p.id===selected).view : art.view;
    model.frame = framing({view,faces:model.faces},model.volume);
    element('markers').disabled = solo;
    invalidate();
  }

  function spin(on) {
    if (spinFrame !== null) cancelAnimationFrame(spinFrame);
    spinFrame = null;
    if (!model) return;
    if(on){
      cancelFlight();
      if(model.movie)cinema.pause();
      model.view.target=null;
    }
    model.spin = on;
    element('spin').textContent = on ? 'Stop' : 'Spin';
    element('spin').setAttribute('aria-pressed',String(on));
    if (!on) { invalidate(); return; }
    spinAt = performance.now();
    function turn(time) {
      if (!model?.spin || !dialog.open) return;
      if (time-spinAt >= 33) {
        model.view.yaw += Math.min(100,time-spinAt)*.00055;
        spinAt=time;
        invalidate();
      }
      spinFrame = requestAnimationFrame(turn);
    }
    spinFrame = requestAnimationFrame(turn);
  }

  function lighting() {
    const angle = Number(element('light').value)*Math.PI/180;
    keyLight = [.8*Math.sin(angle),.6,.8*Math.cos(angle)];
    invalidate();
  }

  function balance() {
    element('balance').textContent = model.run.coins + ' coins';
  }

  function backdrop(id) {
    model.style = id;
    surface.style.backgroundImage = id === 'studio' ? '' :
      'linear-gradient(#20182a22,#1f172748), url("' + GGM.asset('exhibit-scene-' + id + '.webp') + '")';
    const caption = element('caption');
    caption.hidden = model.run.sceneStyle === id;
    caption.textContent = 'Preview · ' + scenes[id].name;
    invalidate();
  }

  function displayScenes() {
    const {run, style} = model;
    element('styles').querySelector('p').textContent = run.practice ?
      'Try buying scenery with practice coins. Your expedition stays unchanged.' :
      'Preview a backdrop. Buy it once to use it on every model this expedition.';
    const scene = scenes[style];
    const owned = run.scenes.includes(style);
    const active = run.sceneStyle === style;
    const action = element('equip');
    for (const tile of element('swatches').children) {
      const id = tile.dataset.style;
      tile.setAttribute('aria-pressed',String(id === style));
      tile.querySelector('small').textContent = id === run.sceneStyle ? 'In use' :
        run.scenes.includes(id) ? 'Owned' : scenes[id].cost + ' coins';
    }
    action.textContent = active ? 'In use' : owned ? 'Use this scene' : run.coins < scene.cost ?
      'Need ' + (scene.cost-run.coins) + ' more coins' : 'Buy & use · ' + scene.cost + ' coins';
    action.disabled = active || (!owned && run.coins < scene.cost);
  }

  function clearChoice() {
    model.selected = null;
    element('solo').disabled = true;
    for (const el of dialog.querySelectorAll('[data-model-part]')) el.setAttribute('aria-pressed','false');
    invalidate();
  }

  function mission(message = '') {
    const {id,run,step,solved,selected} = model;
    const questions = hunts[id];
    const complete = step === questions.length;
    const won = run.hunts[id] === questions.length;
    const submit = element('submit');
    const part = model.art.parts.find(p => p.id === selected);
    element('step').textContent = complete ? 'Hunt complete!' : 'Clue ' + (step+1) + ' of ' + questions.length;
    element('medal').textContent = won ? '★ Collected' : '+' + reward + ' coins';
    element('clue').textContent = complete ? 'You found all three details. You can replay this hunt for practice.' : questions[step][1];
    element('answer').textContent = message || (complete ? 'Reward already collected.' :
      solved ? 'Correct!' : part ? 'Selected · ' + part.name : 'Choose a part on the model or below.');
    submit.disabled = !complete && !selected;
    submit.textContent = complete ? 'Replay for practice' : solved ? 'Next clue →' : 'Check answer';
    partButtons.hidden = complete || solved;
    element('mission').querySelector('small').hidden = complete || solved;
    balance();
  }

  function check() {
    const {step,id,run,selected,solved} = model;
    const questions = hunts[id];
    if (step === questions.length || solved) {
      model.step = solved ? step+1 : 0;
      model.solved = false;
      clearChoice();
      mission();
      return;
    }
    if (!selected) return;
    if (questions[step][0] !== selected) {
      const loss = progress.penalty(run);
      clearChoice();
      mission((loss ? '−' + loss + (loss === 1 ? ' coin. ' : ' coins. ') : '') + 'Look again. Try another part.');
      model.onChange();
      return;
    }
    const prize = progress.completeClue(run,id,step);
    const part = model.art.parts.find(p=>p.id===selected);
    const last = step+1 === questions.length;
    model.solved = !last;
    if (last) model.step++;
    mission(last ? (prize ? '★ +' + prize + ' coins added to your wallet!' : 'Practice complete!') :
      'Correct! ' + part.note);
    window.mineAudio.playCue(last ? 'clear' : 'recover');
    model.onChange();
  }

  function switchMode(mode) {
    cancelFlight();
    const wasFilm=model.mode==='film', film=mode==='film';
    const allowed=model.run.practice || progress.quizPassed(model.run,'exhibits',model.id);
    if(wasFilm)cinema.exit();
    if(film||wasFilm){
      if(!wasFilm)model.oldPins=!pins.hidden;
      model.solo=false;
      model.view={...model.art.view,zoom:1};
      element('spread').value=0;
      reshape();
      clearChoice();
      pins.hidden=film||!model.oldPins;
      element('markers').setAttribute('aria-pressed',String(!pins.hidden));
    }
    dialog.classList.toggle('cinematic',film&&allowed);
    filmPanel('director').hidden=filmPanel('track').hidden=!film||!allowed;
    filmPanel('lock').hidden=!film||allowed;
    element('help').textContent=film&&allowed?'Drag to orbit. Tap the model to light a detail. Slide through the show to freeze a moment.':
      'Drag to rotate. Tap a pin to inspect it. Pull apart separates the model into sections.';
    model.mode = mode;
    spin(false);
    for (const tab of dialog.querySelectorAll('[data-lab]')) tab.setAttribute('aria-pressed',String(tab.dataset.lab===mode));
    element('mission').hidden = mode !== 'hunt';
    element('styles').hidden = mode !== 'style';
    element('notes').hidden = element('solo').hidden = element('source').hidden = mode !== 'study';
    partButtons.hidden = mode === 'style' || film;
    backdrop(model.run.sceneStyle);
    if (model.solo) {
      model.solo = false;
      model.view.zoom = 1;
      reshape();
    }
    balance();
    if(film){
      if(allowed)cinema.begin(model);
    } else if (mode === 'hunt') {
      if (!model.solved) {
        clearChoice();
        model.view={...model.art.view,zoom:1};
      }
      mission();
    } else if (mode === 'style') {
      element('purchase').textContent = '';
      displayScenes();
    } else if (model.selected) showPart(model.selected);
    else {
      element('detail-title').textContent = 'Explore the parts';
      element('detail-text').textContent = projects[model.id].explanation;
    }
  }

  for (const [id,scene] of Object.entries(scenes)) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.dataset.style = id;
    tile.innerHTML = '<span></span><b>' + scene.name + '</b><small></small>';
    if (id !== 'studio') tile.firstChild.style.backgroundImage = 'url("' + GGM.asset('exhibit-scene-' + id + '.webp') + '")';
    tile.addEventListener('click',()=>{
      element('purchase').textContent='';
      backdrop(id);
      displayScenes();
    });
    element('swatches').append(tile);
  }

  element('equip').addEventListener('click',()=>{
    const {run,style} = model;
    const owned = run.scenes.includes(style);
    if (!progress.setScene(run,style)) return;
    model.onChange();
    balance();
    backdrop(style);
    displayScenes();
    if (!owned) window.mineAudio.playCue('buy');
    element('purchase').textContent = scenes[style].name + (run.practice ? ' applied in practice.' : ' is now on all your 3D models.');
  });
  element('solo').addEventListener('click',()=>{
    if (!model.selected) return;
    spin(false);
    model.solo = !model.solo;
    const part = model.art.parts.find(p=>p.id===model.selected);
    Object.assign(model.view,model.solo ? part.view : model.art.view,{zoom:1});
    reshape();
  });
  element('submit').addEventListener('click',check);
  element('spin').addEventListener('click',()=>spin(!model.spin));
  filmPanel('quiz').addEventListener('click',()=>{
    const start=model.startQuiz;
    if(!start)return;
    dialog.close();
    start();
  });
  element('markers').addEventListener('click',()=>{
    pins.hidden = !pins.hidden;
    element('markers').setAttribute('aria-pressed',String(!pins.hidden));
  });
  for (const tab of dialog.querySelectorAll('[data-lab]')) tab.addEventListener('click',()=>switchMode(tab.dataset.lab));
  for (const id of ['spread','light']) {
    const slider = element(id);
    slider.addEventListener('input',()=>{
      model.sliding = true;
      if (id==='spread') reshape(); else lighting();
    });
    slider.addEventListener('change',()=>{
      model.sliding = false;
      invalidate();
    });
  }

  document.getElementById('lab-demo').addEventListener('click', () => {
    // Never load or save an expedition from this practice session.
    const demo = {screen:'shop', built:['taj'], coins:200, earned:0, scenes:['studio'],
      sceneStyle:'studio', hunts:{}, practice:true};
    window.mineAudio.activate();
    open('taj', demo, () => {}, 'film');
  });

  function open(id, run, onChange, mode='study',startQuiz=null) {
    if (dialog.open) return;
    cinema.exit();
    cancelFlight();
    const project = projects[id];
    const art = window.exhibitModels.get(id);
    const partIndices = new Map(art.parts.map((part, index) => [part.id, index + 1]));
    const faces = art.faces.map((face) => ({
      ...face, plane: dot(face.normal, face.points[0]), partIndex: partIndices.get(face.part) ?? 0,
      finish: finishes[face.finish ?? art.finishes[face.part]] ?? finishes.display,
    }));
    model = {id, run, onChange, startQuiz, art, original:faces, view:{...art.view,zoom:1}, selected:null,
      style:run.sceneStyle, step:run.hunts[id] ?? 0, solved:false, solo:false, spin:false, sliding:false};
    element('spread').value = 0;
    element('light').value = -43;
    element('solo').disabled = true;
    element('markers').setAttribute('aria-pressed','true');
    pins.hidden = false;
    lighting();
    reshape();
    drag = null;
    element('title').textContent = project.name;
    element('kind').textContent = run.practice ? 'Practice' : '3D study model';
    dialog.querySelector('form button').textContent = run.practice ? 'Exit demo' : 'Back to exhibit';
    element('help').textContent = run.practice ?
      'Drag to rotate. Try a hunt or spend practice coins on scenery. This demo resets when you leave.' :
      'Drag or use arrow keys to rotate. Tap a part to inspect it. Pull apart separates features for study.';
    element('source').innerHTML = window.fieldGuide.source(project.source);
    canvas.setAttribute('aria-label', '3D model of ' + project.name);
    pins.replaceChildren(...art.parts.map((part, index) => partButton(part, index, true)));
    partButtons.replaceChildren(...art.parts.map((part, index) => partButton(part, index, false)));
    switchMode(mode);
    dialog.showModal();
    dialog.querySelector('.model-workspace').scrollTop = 0;
    draw();
  }

  dialog.addEventListener('click', (event) => {
    const part = event.target.closest('button[data-model-part]');
    if (part) showPart(part.dataset.modelPart, !part.classList.contains('model-pin'));
    const control = event.target.closest('button[data-model-control]');
    if (control) adjust(control.dataset.modelControl);
  });

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag) return;
    cancelFlight();
    if(model.movie)cinema.pause();
    spin(false);
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    const { yaw, pitch } = model.view;
    drag = { pointer: event.pointerId, x: event.clientX, y: event.clientY, yaw, pitch, moved: false };
  });
  canvas.addEventListener('touchstart', (event) => {
    // The canvas handles its own taps and drags through pointer events.
    if (event.cancelable) event.preventDefault();
  }, { passive: false });
  canvas.addEventListener('pointermove', (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx,dy) < 5) return;
    drag.moved = true;
    model.view.yaw = drag.yaw - dx * .012;
    model.view.pitch = clamp(drag.pitch + dy * .012, -.17, 1.32);
    invalidate();
  });
  canvas.addEventListener('pointerup', (event) => {
    if (drag?.pointer !== event.pointerId) return;
    const moved = drag.moved;
    drag = null;
    if (moved) invalidate();
    else {
      const frame = canvas.getBoundingClientRect();
      const hit = sampleAt(event.clientX - frame.left, event.clientY - frame.top);
      if (hit?.part) showPart(model.art.parts[hit.part - 1].id);
    }
  });
  function cancelDrag(event) {
    if (drag?.pointer !== event.pointerId) return;
    if (drag.moved) invalidate();
    drag = null;
  }
  canvas.addEventListener('pointercancel', cancelDrag);
  canvas.addEventListener('lostpointercapture', cancelDrag);
  canvas.addEventListener('wheel', (event) => {
    if (document.activeElement !== canvas || !event.deltaY) return;
    event.preventDefault();
    adjust(event.deltaY < 0 ? 'in' : 'out');
  }, { passive: false });

  const keys = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    '+': 'in', '=': 'in', '-': 'out', Home: 'reset',
  };
  canvas.addEventListener('keydown', (event) => {
    if (!keys[event.key] || event.ctrlKey || event.altKey || event.metaKey) return;
    event.preventDefault();
    adjust(keys[event.key]);
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    cinema.exit();
    cancelFlight();
    spin(false);
    model = null;
    drag = null;
  });
  new ResizeObserver(invalidate).observe(surface);

  window.exhibitModelViewer = { open };
})();
