(() => {
  'use strict';

  const { dropPosition, travel } = window.mineHazards;
  const TAU = 2 * Math.PI;
  const unit = (value) => Math.min(1, Math.max(0, value));
  const ease = (value) => 1 - (1 - unit(value)) ** 3;
  const mix = (a, b, amount) => a + (b - a) * amount;
  const grain = (index) => ((index * 16807) % 257) / 257;
  const faultLine = [[768,114],[742,164],[722,202],[692,248],[661,300],[630,350],
    [602,399],[570,447],[535,503],[507,554],[492,591],[479,620]];
  const riftLine = [[509,123],[505,177],[521,227],[505,294],[534,346],
    [519,418],[537,485],[521,555],[527,620]];

  window.createGeologyView = (canvas, reducedMotion) => {
    const terrain = document.getElementById('terrain-canvas').getContext('2d');
    const effects = canvas.getContext('2d');
    let context;
    let terrainKey;
    const height = canvas.height;
    const layouts = new WeakMap();
    let previous;
    let lastPaint = -Infinity;

    function path(points, closed = false) {
      context.beginPath();
      for (const [index, [x, y]] of points.entries()) {
        if (index) context.lineTo(x, y);
        else context.moveTo(x, y);
      }
      if (closed) context.closePath();
    }

    function fill(points, color) {
      path(points, true);
      context.fillStyle = color;
      context.fill();
    }

    function line(points, color, width = 1) {
      path(points);
      context.strokeStyle = color;
      context.lineWidth = width;
      context.stroke();
    }

    function oval(x, y, rx, ry, color, border = null, width = 1) {
      context.beginPath();
      context.ellipse(x, y, rx, ry, 0, 0, TAU);
      if (color) {
        context.fillStyle = color;
        context.fill();
      }
      if (border) {
        context.strokeStyle = border;
        context.lineWidth = width;
        context.stroke();
      }
    }

    function halo(x, y, radius, start, end, flatten = 1) {
      context.save();
      context.translate(x, y);
      context.scale(1, flatten);
      const gradient = context.createRadialGradient(0, 0, 1, 0, 0, radius);
      gradient.addColorStop(0, start);
      gradient.addColorStop(1, end);
      oval(0, 0, radius, radius, gradient);
      context.restore();
    }

    function vertical(top, bottom, stops) {
      const gradient = context.createLinearGradient(0, top, 0, bottom);
      for (const [offset, color] of stops) gradient.addColorStop(offset, color);
      return gradient;
    }

    function debris(x, y, fraction, palette, count, spread = 82) {
      if (fraction < 0 || fraction >= 1) return;
      context.save();
      context.globalAlpha = (1 - fraction) * .72;
      for (let i = 0; i < count; i++) {
        const px = x + (grain(i * 3 + 23) - .5) * spread * ease(fraction);
        const py = y + (grain(i * 5 + 31) - .69) * 60 * Math.sin(fraction * Math.PI * .84);
        const size = 2 + grain(i + 31) * 7 * (1 - fraction);
        fill([[px-size,py],[px-size*.18,py-size*.83],[px+size,py-size*.28],
          [px+size*.50,py+size*.62]], palette[i % palette.length]);
      }
      context.restore();
    }

    function fault(shifted, age) {
      if (!shifted) {
        line(faultLine, '#162734a8', 5);
        line(faultLine, '#adc4c74d', 1.6);
        return;
      }
      const slip = ease(age / .75);
      const west = faultLine.map(([x,y], i) => [x - (4 + i % 4) * slip, y - slip * 12]);
      const east = faultLine.map(([x,y], i) => [x + (5 + (i * 3) % 6) * slip, y + slip * 19]);
      fill([...west, ...[...east].reverse()], '#171825e8');
      line(east, '#17242fbb', 18);
      line(west, '#cbbba586', 9);
      line(west, '#e2d9c39e', 2.2);
      line(east, '#7f9da388', 3.7);
      for (const [i,[x,y]] of faultLine.entries()) {
        if (i % 2 === 0) continue;
        const leftY = y - 14 * slip, rightY = y + 17 * slip;
        line([[x-93,leftY+6],[x-55,leftY+14],[x-27,leftY+5],[x-8,leftY]], '#d3c5b167', 2.1);
        line([[x+10,rightY],[x+38,rightY-7],[x+88,rightY+1]], '#91a6ac7c', 2.1);
      }
      if (age < .95) {
        const end = Math.min(faultLine.length, 2 + Math.floor(age * 19));
        context.save();
        context.globalAlpha = 1 - age / .95;
        line(west.slice(0,end), '#e7f4e993', 11);
        line(west.slice(0,end), '#fff0d0', 3);
        context.restore();
        debris(618,368,age/.95,['#bca390','#c9bdad','#81949c'],23,190);
      }
    }

    function rift(open, age) {
      const opening = open ? ease(age / .96) : 0;
      const banks = [-1,1].map((sign) => riftLine.map(([x,y], i) =>
        [x + sign * (7 + (i * 9 % 7) + opening * (24 + i % 3 * 4)), y]));
      const [west,east] = banks;
      fill([...west,...[...east].reverse()], vertical(125,620,[[0,'#12262cdd'],[.56,'#19262de8'],[1,'#5a3440ef']]));
      for (const [index,bank] of banks.entries()) {
        const inside = bank.map(([x,y], i) => [x + (index ? -1 : 1) * (3 + opening * (7 + i % 4)), y + 3]);
        fill([...bank,...inside.reverse()], index ? '#45767bb4' : '#6b92908a');
        line(bank, '#101b2abb', 8.5);
        line(bank, index ? '#83bab2c4' : '#afdccebb', 2.8);
      }
      if (!open) return;
      const warming = riftLine.slice(5).map(([x,y], i) => [x + Math.sin(i * 4) * 5, y]);
      line(warming, '#ca694267', 13);
      line(warming, '#ecab71ba', 3);
      if (age < 1) {
        debris(503,389,age,['#748f96','#88b1a9','#e3bb8a'],17,125);
        debris(553,468,age,['#819f9d','#bf937b','#c2baa1'],15,130);
      }
    }

    function folds(lifted, age) {
      const amount = lifted ? ease(age / .86) : 0;
      const edges = Array.from({ length: 8 }, (_, row) => {
        const floor = 384 + row * 40;
        const ridge = mix(37,120,amount) - row * 5;
        return Array.from({ length: 41 }, (_, i) => {
          const x = i * 25;
          const offset = (x - 548) / mix(196,138,amount);
          const peak = Math.exp(-(offset ** 2));
          const flank = Math.sin(x / 118 + row * .43) * 11;
          return [x, floor - peak * ridge + flank];
        });
      });
      for (let row = 0; row < edges.length - 1; row++) {
        fill([...edges[row],...edges[row+1].slice().reverse()], row % 2 === 0 ? '#a9684854' : '#613c5463');
        line(edges[row], '#3624339d', 7);
        line(edges[row], row % 2 ? '#dab1ae7e' : '#ffba7fa0', lifted ? 3.3 : 2.1);
        line(edges[row].map(([x,y]) => [x,y+7]), '#271d2f52', 2.1);
      }
      if (lifted && age < 1.08) {
        debris(515,300,age/1.08,['#c69e82','#e1b692','#997780'],24,235);
      }
    }

    function layout(layer) {
      if (layouts.has(layer)) return layouts.get(layer);
      const rails = layer.deposits.filter(({track}) => track);
      const tunnels = layer.deposits.filter(({animal}) => animal === 'mole' || animal === 'beetle');
      const railArt = rails.map(({ track, y }) => {
        const from = track.from - 36, to = track.to + 36, level = y + 43;
        const sleepers = new Path2D(), edges = new Path2D();
        for (let x = from + 4; x < to; x += 27) {
          sleepers.moveTo(x-5,level-6);
          sleepers.lineTo(x+4,level+9);
          edges.moveTo(x-6,level-5);
          edges.lineTo(x+3,level+7);
        }
        return { from, to, level, sleepers, edges };
      });
      const details = { rails, railArt, tunnels };
      layouts.set(layer,details);
      return details;
    }

    function tunnels(deposits) {
      for (const { path: route, y, animal, sway } of deposits) {
        const {from,to} = route;
        const height = y + window.GGM.creatures[animal].cargoOffset;
        const tunnel = Array.from({length: 19}, (_, i) => {
          const fraction = i / 18;
          return [mix(from,to,fraction), height + Math.sin(Math.PI*fraction) * sway];
        });
        const ceiling = tunnel.map(([x,y], i) => [x,y-26+Math.sin(i*1.8)*5]);
        const floor = tunnel.map(([x,y], i) => [x,y+22+Math.sin(i*1.4)*6]);
        fill([[from-19,height],...ceiling,[to+19,height],...floor.reverse()],
          vertical(height-25,height+36,[[0,'#201622e7'],[1,'#50372ba8']]));
        line(ceiling,'#71504783',3);
      }
    }

    function railBeds(rails, palette) {
      for (const { from, to, level, sleepers, edges } of rails) {
        line([[from,level+5],[to,level+5]], '#21192abb', 21);
        context.strokeStyle = '#4d3437';
        context.lineWidth = 6.5;
        context.stroke(sleepers);
        context.strokeStyle = '#9d736362';
        context.lineWidth = 2.3;
        context.stroke(edges);
        for (const offset of [-4,4]) {
          line([[from,level+offset],[to,level+offset]], '#1b1420f0', 5);
          line([[from,level+offset-1],[to,level+offset-1]], palette, 2);
        }
        for (const end of [from,to]) {
          line([[end,level-15],[end,level+7]], '#422939', 9);
          line([[end-4,level-15],[end+4,level-15]], '#d29c76', 3);
        }
      }
    }

    function cartSignals(rails, time, color) {
      for (const [i,{track,y}] of rails.entries()) {
        const { x, forward } = travel(track,time);
        const direction = forward ? 1 : -1;
        const lampX = x + direction * 32, lampY = y + 38;
        halo(lampX,lampY,27,color.halo,color.clear,.48);
        line([[lampX-6*direction,lampY-3],[lampX,lampY],[lampX-6*direction,lampY+3]],color.line,1.8);
        if (reducedMotion) continue;
        for (let j = 0; j < 4; j++) {
          const state = (time * 4.1 + j * .271 + i * .193) % 1;
          const px = x - direction * (22 + state * 44), py = y + 42 - Math.sin(state * Math.PI) * (4+j*2);
          context.globalAlpha = .72 * (1 - state);
          line([[px,py],[px-6*direction,py+2]],j%2 ? color.line : '#fff2bc',1.3);
        }
        context.globalAlpha = 1;
      }
    }

    // One extra wavelength allows a seamless scroll through the pool outline.
    const period = 280;
    let currents;
    function createCurrents() {
      const tile = document.createElement('canvas');
      tile.width = 420 + period;
      tile.height = 352;
      const pen = tile.getContext('2d');
      pen.lineJoin = 'round';
      for (let row = 0; row < 8; row++) {
        pen.beginPath();
        for (let x = 0; x <= tile.width; x += 7) {
          const angle = x * TAU / period;
          const y = 46 + row*34 + Math.sin(angle+row*1.4)*(7+row%4*2)+Math.cos(angle*2+row)*5;
          pen.lineTo(x,y);
        }
        pen.strokeStyle = '#9e402b8d';
        pen.lineWidth = 5.2;
        pen.stroke();
        pen.strokeStyle = row%2 ? '#ffb353b2' : '#ffe583a3';
        pen.lineWidth = 1.8;
        pen.stroke();
      }
      return tile;
    }

    function lavaBed(pool, hot) {
      const { x,y,outline } = pool;
      const hotColor = context.createRadialGradient(919,244,12,x,y,252);
      hotColor.addColorStop(0,'#ffeb97');
      hotColor.addColorStop(.33,'#f3a144');
      hotColor.addColorStop(.62,'#e47232');
      hotColor.addColorStop(.84,'#b8492d');
      hotColor.addColorStop(1,'#67293b');
      const stoneColor = vertical(201,484,[[0,'#62505c'],[.55,'#4a3e51'],[1,'#302635']]);
      if (hot) halo(x+11,y-14,245,'#ff902047','#ff6c1c00',.76);
      fill(outline,hot ? hotColor : stoneColor);
      line([...outline,outline[0]], '#382230ec', 12);
      line([...outline,outline[0]], hot ? '#bf7049' : '#b28a7ca0', hot ? 5.6 : 2.2);
      if (hot) line([...outline,outline[0]],'#ffd680be',2.1);
      context.save();
      path(outline,true);
      context.clip();
      for (let i = 0; i < 34; i++) {
        const px = 554 + grain(i*17+64) * 413, py = 187 + grain(i*13+2) * 320;
        const radius = 5 + (i % 9) * 2.8;
        const crust = Array.from({length: 6}, (_, index) => {
          const theta = index * TAU / 6 + i;
          return [px + Math.sin(theta) * radius * (1 + index * .075),
            py + Math.cos(theta) * radius * .69];
        });
        fill(crust, hot ? (i%3 ? '#5a273962' : '#7d372442') : (i % 3 ? '#221c2a56' : '#a07d7948'));
        line(crust.slice(0,4), hot ? '#ffd27573' : '#ac858476', 1.3);
      }
      context.restore();
    }

    function lava(pool, time) {
      context.save();
      path(pool.outline,true);
      context.clip();
      for (let i = 0; i < 5; i++) {
        const flow = .5 + .5 * Math.sin(time*1.65 + i*2.3);
        halo(693+i*54,374-i*23,33+flow*29,`rgba(255, 220, 109, ${.18 + .24*flow})`,'#ffc15c00',.64);
      }
      currents ??= createCurrents();
      context.save();
      context.transform(1,-.1,0,1,555,175);
      context.drawImage(currents,period - time*110 % period,0,420,352,0,0,420,352);
      context.restore();
      for (let i = 0; i < 13; i++) {
        const state = (time*.82 + grain(i+213)) % 1;
        const px = 577 + grain(i*7+31)*372, py = 216 + grain(i*9+71)*250;
        context.globalAlpha = .90 * (1 - state);
        oval(px,py,2+state*13,1.3+state*7,null,'#fff5c1',1.9);
      }
      context.restore();
      if (!reducedMotion) {
        for (let i = 0; i < 13; i++) {
          const state = (time * .67 + grain(i+29)) % 1;
          const px = 615+grain(i*12+20)*289+Math.sin(time+i)*8, py = 312+grain(i*7)*71-state*110;
          context.globalAlpha = (1 - state) * .81;
          line([[px,py],[px+2.5,py-3.5]],i%2 ? '#ffea94' : '#f7a04e',1.8);
        }
        context.globalAlpha = 1;
      }
    }

    function steam(vent, state, beat, time) {
      const {x,top,bottom,width,outline} = vent;
      const mouth = [[x-41,bottom+8],[x-24,bottom-4],[x-13,bottom-1],[x+1,bottom-10],
        [x+17,bottom-2],[x+35,bottom-5],[x+42,bottom+8]];
      fill(mouth,'#231d2ce8');
      line(mouth.slice(1,-1),'#d59b779e',3.4);
      oval(x,bottom-4,17,4,'#211827');
      if (state === 'quiet') return;

      const burst = state === 'burst';
      const pressure = reducedMotion ? .72 : unit(beat / 1.55);
      const glow = burst ? '#f7f3d5' : '#ffd493';
      const column = vertical(top,bottom,[[0,'#deecf44f'],[.59,'#c9effa96'],[1,'#fff0cbec']]);
      context.save();
      fill(outline,burst ? '#b9e7f118' : '#f4bb701b');
      context.setLineDash(burst ? [14,5] : [8,8]);
      context.lineDashOffset = reducedMotion ? 0 : -time * 18;
      line([...outline,outline[0]],burst ? '#e0f3f6be' : '#ffd69ec6',2.6);
      context.setLineDash([]);
      path(outline,true);
      context.clip();
      if (burst) {
        const rise = reducedMotion ? 1 : Math.max(.55,ease((beat-1.55)/.38));
        const summit = bottom - (bottom-top)*rise;
        const tilt = Math.sin(time * 4) * 9;
        context.beginPath();
        context.moveTo(x-8,bottom);
        context.bezierCurveTo(x-2,bottom-61,x-37,summit+53,x-15+tilt,summit+9);
        context.bezierCurveTo(x-6+tilt,summit-9,x+15+tilt,summit,x+13+tilt,summit+14);
        context.bezierCurveTo(x+36,summit+48,x+9,bottom-48,x+12,bottom);
        context.closePath();
        context.fillStyle = column;
        context.fill();
      }
      for (let i = 0; i < (burst ? 12 : 5); i++) {
        const rise = ((i*.129+time*(burst ? 1.2 : .61)) % 1) * (burst ? 1 : .15 + pressure*.17);
        const drift = Math.sin(i*2.4+time*4.2)*(3+rise*11);
        context.globalAlpha = .52 * (1 - rise) + .14;
        oval(x+drift,bottom-12-(bottom-top-8)*rise,8+rise*24,8+rise*15,column);
      }
      context.restore();
      halo(x,bottom-5,53,burst ? '#e7ffff7c' : '#ffc87986','#ffeac200',.55);
      oval(x,bottom-4,14+pressure*10,5+pressure*2,null,glow,2);
    }

    function water(surface, time, deep) {
      const edge = Array.from({length:67}, (_, i) => {
        const x = i * 1000 / 66;
        return [x,surface + Math.sin(i*.37+time*2.45)*4.8 + Math.cos(i*.16-time*1.6)*2.3];
      });
      const tint = deep ? ['#5a6fa8a5','#2f285db6','#c3cfff'] : ['#387e9399','#173c63b4','#b3f9ed'];
      context.save();
      const body = [...edge,[1000,620],[0,620]];
      fill(body,vertical(surface-9,620,[[0,tint[0]],[1,tint[1]]]));
      path(body,true);
      context.clip();
      for (let i = 0; i < 21; i++) {
        const sweep = (grain(i+140) + time*.14) % 1;
        const x = grain(i*7+9)*1039-30, y = surface+13+grain(i*17+3)*149;
        const length = 11 + grain(i+37) * 38;
        context.globalAlpha = (.31-Math.min(.23,(y-surface)*.0012)) * (.45+Math.sin(sweep*Math.PI)*.55);
        line([[x+sweep*25,y],[x+sweep*25+length*.65,y-2],[x+sweep*25+length,y+1]],tint[2],1.8);
        if (i%3 === 0) oval(x,y+13-sweep*11,1.5+sweep,1.5+sweep,null,tint[2],1.2);
      }
      context.restore();
      line(edge,tint[0],9.5);
      line(edge,tint[2],2.8);
      for (let i = 2; i < edge.length - 2; i += 5) {
        const from = reducedMotion ? i : i + Math.floor(time*.84) % 2;
        const foam = edge.slice(from,from+3).map(([x,y]) => [x,y+4]);
        line(foam,deep ? '#b6c3ff9a' : '#a7edeabf',1.7);
      }
    }

    function warnings(falls, time) {
      for (const target of falls) {
        const {fall,x,y} = target;
        const pressure = reducedMotion ? .72 : unit((time - fall.at + 2) / 2);
        context.save();
        line([[fall.x-34,fall.y-9],[fall.x-15,fall.y+4],[fall.x+2,fall.y-4],
          [fall.x+14,fall.y+11],[fall.x+32,fall.y+5]], '#241a28eb', 8);
        halo(fall.x,fall.y,43,'#f1ba7c7d','#fac78e00',.64);
        context.setLineDash([7,7]);
        context.lineDashOffset = -pressure*16;
        line([[fall.x,fall.y+18],[x,y-37]], '#ffd79cce', 2.5);
        halo(x,y,72,'#ffa65f44','#ffa65f00',.73);
        oval(x,y,57,43,'#512a382e','#ffd89c',2.9);
        context.setLineDash([]);
        for (const fraction of [.32,.66]) {
          const px = mix(fall.x,x,fraction), py = mix(fall.y+22,y-46,fraction);
          line([[px-7,py-4],[px,py+3],[px+7,py-4]],'#ffdda3',2.6);
        }
        if (!reducedMotion) {
          debris(fall.x,fall.y+12,pressure*.83,['#d7b297','#c4917f','#aa7769'],15,88);
          oval(x,y,34+pressure*12,25+pressure*8,null,'#ffd18b84',1.4);
        }
        context.restore();
      }
    }

    function rockfall(deposits, time) {
      for (const deposit of deposits) {
        const { fall } = deposit;
        const position = dropPosition(deposit, time);
        if (!position.landed) {
          const tail = dropPosition(deposit, time - .15);
          const length = Math.hypot(position.x-tail.x,position.y-tail.y);
          if (!reducedMotion && length > 3) {
            line([[tail.x,tail.y],[position.x,position.y]], '#d9ad8d42', 27);
            line([[tail.x-15,tail.y],[position.x-16,position.y+10]], '#ffe5b684', 3);
            debris(tail.x,tail.y-.5,.43,['#dcb29b','#a78278'],11,69);
          }
          oval(deposit.x,deposit.y+25,41,16,'#1e172cb0');
          continue;
        }
        if (reducedMotion) continue;
        const impact = unit(time - fall.at - fall.duration);
        const y = deposit.y+23;
        context.save();
        context.globalAlpha = (1-impact)**2;
        halo(deposit.x,y,40+impact*91,'#d9ab9a90','#d9ab9a00',.36);
        oval(deposit.x,y,26+impact*112,9+impact*23,null,'#f3c5a290',2.2);
        context.restore();
        debris(deposit.x,y,impact,['#c4917b','#e2bb9a','#937476'],24,231);
      }
    }

    function sandstorm({left, right, top, direction}, time) {
      const span = right - left;
      const haze = context.createLinearGradient(left,0,right,0);
      haze.addColorStop(0,'#ff9d2800');
      haze.addColorStop(.22,'#de862261');
      haze.addColorStop(.5,'#ffbb478c');
      haze.addColorStop(.78,'#de862261');
      haze.addColorStop(1,'#ff9d2800');
      context.fillStyle = haze;
      context.fillRect(left,top,span,height-top);
      context.save();
      context.setLineDash([9,8]);
      for (const x of [left,right]) line([[x,top],[x,height]],'#ffcb73aa',1.7);
      context.restore();
      for (let i=0; i<88; i++) {
        const f = (grain(i*7) + time*(.8+grain(i+19))) % 1;
        const x = left + span * (direction > 0 ? f : 1-f);
        const y = top + 10 + grain(i*17+2)*(height-top-19) + 5*Math.sin(f*TAU+i);
        const length = Math.min(span*f, i%6 === 0 ? 57 : 2+grain(i)*8);
        line([[x-direction*length,y+2],[x,y]],i%3 ? '#ffcd75a6' : '#fff3bea3',i%2 ? 1.6 : 2.5);
      }
      for (const y of [top+15, height-32]) {
        for (const dx of [-18,0,18]) {
          const x = left + span/2 + dx;
          line([[x-direction*9,y-8],[x,y],[x-direction*9,y+8]],'#fff2b5',3);
        }
      }
    }

    function iceShelf({outline,left,right,top,bottom,active}) {
      context.save();
      if (!active) {
        context.setLineDash([10,7]);
        fill(outline,'#aeecff1c');
        line([...outline,outline[0]],'#bdefff',2.6);
        context.restore();
        return;
      }
      const blue = context.createLinearGradient(0,top,0,bottom);
      blue.addColorStop(0,'#e4ffff');
      blue.addColorStop(.29,'#7cd9f9');
      blue.addColorStop(1,'#2077b5');
      fill(outline,blue);
      path(outline,true);
      context.clip();
      for (let x=left,i=1; x<right; i++) {
        const span = 37+40*grain(i);
        const crack = x+span*.55;
        fill([[x,top],[crack,top+16],[x+span,bottom],[x,bottom]],i%2 ? '#03488954' : '#baffff66');
        line([[x,top],[crack,top+16],[crack-6,top+24],[x+span,bottom]],'#edffffd9',2);
        line([[crack,top+16],[x+span*.85,top+8]],'#ebffffa6',1.6);
        x+=span;
      }
      context.restore();
      line([...outline,outline[0]],'#d4ffff',2);
    }

    // Paint the same rectangle used for collision. The dashed border closes
    // before impact. Solid borders and distinct icons keep the cue readable
    // when the colors look similar or the player has reduced motion enabled.
    function fieldEvent(event, time) {
      const {width:w,height:h,blocking,active,kind,style,progress}=event;
      const ink=blocking?'#ffb16c':'#84f2fc';
      const dark=blocking?'#4e232a':'#133447';
      const trail=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
      // Decorrelate particle positions from their speeds and sizes.
      const grain=i=>{
        let a=Math.imul(i+257,0x9e3779b9);
        a=Math.imul(a^(a>>>15),0x7feb352d);
        return ((a^(a>>>16))>>>0)/4294967296;
      };
      const drift=(i,speed)=> (grain(i*11+6)+time*speed)%1;
      context.save();
      context.translate(event.left,event.top);
      context.save();
      context.beginPath();
      context.rect(0,0,w,h);
      context.clip();
      context.fillStyle=dark+(active?'66':'37');
      context.fillRect(0,0,w,h);
      if(!active){
        for(let x=-h;x<w;x+=28)line([[x,0],[x+h,h]],ink+'3b',5);
      }else if(style==='vortex'){
        const sea=kind==='whirl';
        const pale=sea?'#bcffff':'#ffe3ad';
        for(let i=0;i<17;i++){
          const u=i/16;
          const x=w*(.5+.14*Math.sin(u*6-time*2.5)), y=h*(.96-.91*u);
          const r=w*(.072+.32*u);
          oval(x,y,r,r*.18,sea?'#00d4e13d':'#eeac595c',pale+'6a',1.8);
          context.beginPath();
          const a=time*4-i*.51;
          context.ellipse(x,y,r,r*.18,0,a,a+2.4);
          context.strokeStyle=pale;context.lineWidth=2.7;context.stroke();
        }
        for(let i=0;i<19;i++){
          const f=drift(i,.5),a=time*6+i;
          oval(w*(.5+(.14+.34*f)*Math.cos(a)),h*(1-f),3,2,pale);
        }
      }else if(style==='kelp'){
        for(let k=0;k<7;k++){
          const base=16+k*(w-32)/6;
          const frond=trail(19,i=>[base+Math.sin(i*.52+time*2+k)*i*.65,h-i*h*(.035+grain(k*9+7)*.02)]);
          line(frond,'#094c4c',6);
          line(frond,'#9acf66',2.8);
          for(let i=2;i<19;i+=2){
            const [x,y]=frond[i],s=i%4?1:-1;
            const leaf=[[x,y],[x+12*s,y-6],[x+18*s,y-20],[x+6*s,y-12]];
            fill(leaf,k%2?'#3cbd8c':'#67cd6d');
            line(leaf.slice(0,3),'#c8ed77',1.8);
          }
        }
      }else if(style==='wave'){
        const jet=kind==='jet';
        for(let k=0;k<4;k++){
          const edge=trail(49,i=>[w*i/48,h*(.22+.18*k+.11*Math.sin(i*.34-time*5+k))]);
          fill([...edge,[w,h],[0,h]],k%2?'#1383bfac':'#48cde8c2');
          line(edge,'#9deefa',4);
          line(edge,'#e3fcff',1.6);
        }
        for(let i=0;i<20;i++){
          const a=drift(i,.81);
          oval(w*grain(i+42)+a*12,h*(.12+grain(i*17)*.8)-a*23,2+a*5,2+a*5,null,'#cefffabf',1.7);
        }
        if(jet)for(let i=0;i<4;i++)line(trail(16,k=>[w*(.14+i*.23)+6*Math.sin(k*.38-time*6),h*k/15]),'#ebffffb5',4);
      }else if(style==='magnet'){
        for(let side of [-1,1])for(let k=0;k<6;k++){
          context.save();
          context.translate(w/2+side*k*w*.039,h/2);
          context.rotate(side*.22);
          oval(0,0,w*(.063+k*.042),h*(.15+k*.065),null,'#f0a7ff94',2.2);
          const a=time*3+k;
          oval(w*(.063+k*.042)*Math.cos(a),h*(.15+k*.065)*Math.sin(a),3,3,'#ffdeff');
          context.restore();
        }
        halo(w/2,h/2,w*.38,'#f5a2ff99','#ca59ff00');
      }else if(style==='rock'){
        const basalt=kind==='basalt';
        const colors=basalt?['#3d3551','#827188','#a59fb1']:['#714738','#b57c51','#ecc98d'];
        for(let i=0;i<7;i++){
          const x=i*w/7,d=w/7,r=grain(i*17)*.25+.65;
          const top=h*(1-r)*.7,base=h*(r+.08);
          fill([[x,top],[x+d*.56,top-5],[x+d,top+1],[x+d,base-4],[x+d*.34,base],[x,base-6]],colors[0]);
          fill([[x+1,top],[x+d*.56,top-5],[x+d*.60,base-11],[x+1,base-6]],colors[1]);
          fill([[x,top],[x+d*.55,top-5],[x+d,top+1],[x+d*.5,top+10]],colors[2]);
          line([[x+d*.68,top+6],[x+d*.46,top+h*.38],[x+d*.69,base-3]],'#301c3697',1.5);
        }
        debris(w/2,h*.42,time%1,colors,23,w);
      }else if(style==='shards'){
        const tint=kind==='icicle'?'#92edff':'#daafff';
        for(let i=0;i<13;i++){
          const x=(i+.5)*w/13,y=h*1.45*drift(i,.64+grain(i+11)*.4)-.28*h;
          const s=4+grain(i+8)*7;
          fill([[x-s,y],[x,y-1.2*s],[x+s,y],[x+2,y+3*s]],tint);
          fill([[x,y-1.2*s],[x+s,y],[x+2,y+3*s]],'#3c69bf');
          line([[x-s,y],[x,y-1.2*s],[x+s,y]],'#f2ffff',2.5);
          line([[x,y-1.2*s],[x-4,y-3*s]],tint+'99',2.2);
        }
      }else if(style==='fire'){
        halo(w/2,h,w*.8,'#ffaf44e8','#ff5b1100');
        for(let i=0;i<27;i++){
          const a=drift(i,.6+grain(i)*.57);
          const x=w*(.5+(grain(i*3)-.5)*a*1.5), y=h*(1-4*a*(1-a)*(.32+grain(i+18)*.68));
          line([[x-(x-w/2)*.12,y+(1-2*a)*64],[x,y]],'#ff7a33ae',6);
          oval(x,y,4,6,'#ffef80','#fe682b',2.2);
        }
      }else if(kind==='quick'){
        fill([[0,0],[w,0],[w,h],[0,h]],'#c88738ae');
        for(let k=0;k<9;k++){
          const s=1-((time*.32+k/9)%1);
          oval(w*.5,h*.5,w*.72*s,h*.62*s,'#68361b23','#ffe186bb',3);
        }
        for(let k=0;k<16;k++){
          const a=drift(k,.57),x=w*grain(k),y=h*grain(k*3+21);
          oval(x,y,2+7*a,2+4*a,'#9c62349a','#ffe4b4',1.9);
        }
      }else if(style==='mud'||style==='sand'||style==='gravel'){
        const sand=style==='sand'||kind==='quick',lo=sand?'#d58f3b':'#885341',hi=sand?'#ffde92':'#d29c68';
        for(let i=0;i<11;i++){
          const y=((i+time*2.3)%11-1)*h/9;
          const edge=trail(19,j=>[w*j/18,y+Math.sin(j*.64+y*.038)*7+(sand?(j-9)*3:0)]);
          line(edge,lo+'c2',h*.13);
          line(edge,i%2?hi:hi+'7e',2.7);
        }
        for(let k=0;k<(style==='gravel'?27:14);k++){
          const s=(style==='gravel'?15:6)*(.5+grain(k));
          const x=grain(k*5)*w,y=drift(k,.28+.65*grain(k+3))*h;
          fill([[x-s,y],[x-s*.52,y-s],[x+s,y-.5*s],[x+s*.45,y+s*.61]],'#5e4242');
          fill([[x-s,y],[x-s*.52,y-s],[x+s,y-.5*s],[x,y]],hi);
        }
      }else if(style==='snow'||style==='wind'){
        for(let i=0;i<13;i++){
          const x=drift(i,.67+grain(i)*.6)*(w+110)-110;
          const y=h*grain(i*3+9);
          line(trail(15,k=>[x+k*7,y+Math.sin(k*.29+i)*5]),'#c2f2ff9c',i%2?1.7:3.8);
        }
        if(style==='snow'){
          for(let i=0;i<60;i++){
            const r=grain(i+7)*(blocking?7:3)+1;
            oval(drift(i,.52+grain(i+291)*.19)*w,drift(i+4,.54+grain(i+129)*.21)*h,r,r,'#e8fdffcb');
          }
          if(blocking)for(let i=0;i<8;i++)
            halo(i*32,drift(i,.75)*h,48,'#ffffffdf','#ccf4ff00');
        }
      }else{
        const gas=style==='gas';
        const tint=gas?'#f2ed6a':style==='ash'?'#cec0c8':'#bdab95';
        for(let i=0;i<25;i++){
          const f=drift(i,.32),x=w*grain(i*19)+Math.sin(time*2+i)*13,y=h*(gas?1-f:f);
          halo(x,y,w*.23,tint+'ae',tint+'00');
          oval(x,y,2,2,tint);
        }
      }
      context.restore();
      const rim=[[0,0],[w,0],[w,h],[0,h],[0,0]];
      line(rim,dark,5);
      if(!active)context.setLineDash([11,7]);
      line(rim,ink,active?3.3:2.6);
      context.setLineDash([]);
      const until=active?1-progress:progress;
      line([[0,0],[w*until,0]],'#fff9dc',5);
      // Repeat the effect cue at each corner so a moving find cannot hide it.
      for(const x of [0,w]){
        oval(x,0,14,14,dark,ink,2);
        if(!active){
          line([[x,-7],[x,1]],ink,3.7);
          oval(x,6,1.8,1.8,ink);
        }else if(blocking){
          line([[x-6,-6],[x-6,3],[x+4,3],[x+4,-5]],ink,2.6);
          line([[x,-2],[x+4,-7],[x+8,-2]],ink,2.6);
        }else{
          for(let dy of [-5,1])line([[x-6,dy],[x,dy+5],[x+6,dy]],ink,2.5);
        }
      }
      context.restore();
    }

    function beginLayer(target) {
      context = target;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.scale(canvas.width / 1000, canvas.height / height);
      context.lineJoin = 'round';
      context.lineCap = 'round';
    }

    return (phase, layer, elapsed, encounter, phaseAge, force = false) => {
      const { rails, railArt, tunnels: burrows } = layout(layer);
      const { waterline, falls, activeFalls } = encounter;
      const submerged = waterline < 619;
      const transition = !reducedMotion && phaseAge < 1.15;
      const animate = !reducedMotion && (transition || phase === 'hot' || encounter.steam !== 'quiet' || falls.length);
      const key = [layer.id,phase,transition,encounter.zone?.kind,encounter.zone?.active,encounter.steam,encounter.extra?.kind,encounter.extra?.active,submerged,activeFalls.length,...falls.map(({id}) => id)].join('|');
      if (!force && key === previous) {
        if (!encounter.zone && !encounter.extra && !animate && !submerged && !activeFalls.length && !rails.length) return;
        // The claw and collision checks keep every game frame. Refresh decorative layers at about 30 Hz.
        if (elapsed - lastPaint < .032) return;
      }
      previous = key;
      lastPaint = elapsed;
      const time = reducedMotion ? 0 : elapsed;
      const age = reducedMotion ? Infinity : phaseAge;
      const deep = layer.id === 'crystal';
      const copper = layer.id === 'copper';
      // The rails, tunnels and cooled terrain only change on a shift or resize.
      const baseKey = layer.id + ':' + phase;
      if (force || terrainKey !== baseKey) {
        if (terrain.canvas.width !== canvas.width || terrain.canvas.height !== canvas.height) {
          terrain.canvas.width = canvas.width;
          terrain.canvas.height = canvas.height;
        }
        beginLayer(terrain);
        if (layer.hazard === 'quake') fault(phase === 'shifted',age);
        if (layer.hazard === 'divergent') rift(phase === 'opened',age);
        if (layer.hazard === 'convergent') folds(phase === 'uplifted',age);
        tunnels(burrows);
        railBeds(railArt,copper ? '#e1a278d1' : deep ? '#caaadfc9' : '#c6b098bf');
        if (phase === 'hot' || phase === 'cooled') lavaBed(layer.pool,phase === 'hot');
        terrainKey = transition && layer.hazard !== 'lava' ? null : baseKey;
      }
      beginLayer(effects);
      context.save();
      if (phase === 'hot') lava(layer.pool,time);
      if (layer.hazard === 'lava' && transition) {
        const pulse = 1 - age / 1.15;
        const color = phase === 'hot' ? `rgba(255, 195, 91, ${pulse*.4})` : `rgba(214, 208, 208, ${pulse*.26})`;
        halo(918,270,86,color,'#fbe7ab00',.65);
      }
      cartSignals(rails,elapsed,deep ? {halo:'#c2afff8c',clear:'#b0a3ff00',line:'#dbc8ff'} :
        {halo:'#ffc983af',clear:'#ffc78300',line:'#ffce92'});
      if (submerged) water(waterline,time,deep);
      if (layer.steam) steam(layer.steam,encounter.steam,encounter.steamBeat,time);
      if (encounter.zone?.kind === 'sand') sandstorm(encounter.zone,time);
      if (encounter.zone?.kind === 'ice') iceShelf(encounter.zone);
      if (encounter.extra) fieldEvent(encounter.extra,time);
      warnings(falls,elapsed);
      rockfall(activeFalls,elapsed);
      context.restore();
    };
  };
})();
