(() => {
  'use strict';

  window.createMineEffects = function (canvas, pivot, reducedMotion) {
    const context = canvas.getContext('2d');
    const { width, height } = canvas;
    const dust = Array.from({length: 19}, (_, i) => ({
      x: (i * 137.91 + 53) % width, y: 125 + (i * 103.61) % (height - 145),
      radius: 0.9 + (i % 4) * 0.52, phase: i * 1.73,
    }));
    let particles = [];
    let rings = [];
    let elapsed = 0;

    function path(points, color, lineWidth) {
      context.beginPath();
      for (const [index, point] of points.entries()) {
        if (index) context.lineTo(...point);
        else context.moveTo(...point);
      }
      context.strokeStyle = color;
      context.lineWidth = lineWidth;
      context.stroke();
    }

    function shape(x, y, w, h, radius, fill) {
      context.beginPath();
      context.roundRect(x, y, w, h, radius);
      context.fillStyle = fill;
      context.fill();
    }

    function circle(x, y, radius, fill) {
      context.beginPath();
      context.arc(x, y, radius, 0, Math.PI * 2);
      context.fillStyle = fill;
      context.fill();
    }

    function burst(x, y, color, count = 15, direction = 'all') {
      if (reducedMotion) return;
      for (let i = 0; i < count; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const velocity = 46 + Math.random() * 185;
        const life = .35 + Math.random() * .52;
        particles.push({
          x, y, vx: Math.cos(angle) * velocity,
          vy: direction === 'up' ? -Math.abs(Math.sin(angle)) * velocity : Math.sin(angle) * velocity,
          size: 2 + Math.random() * 3.8, life, span: life,
          color: i % 3 === 0 ? '#fff7ce' : color, diamond: i % 2 === 0, glint:i%4===0,
        });
      }
    }

    function pulse(x, y, color, count = 2) {
      if (reducedMotion) return;
      for (let i = 0; i < count; i += 1) {
        rings.push({ x, y, color, delay: i * .14, duration: .75, age: 0 });
      }
    }

    function splash(x, y, color) {
      if (reducedMotion) return;
      burst(x, y, color, 10, 'up');
      rings.push({ x, y, color, delay: 0, duration: .48, age: 0, flatten: .20, speed: 80 });
    }

    function renderParticles(delta, tint) {
      if (reducedMotion) return;
      context.fillStyle = tint;
      for (const particle of dust) {
        const offset = Math.sin(elapsed * 0.6 + particle.phase);
        context.globalAlpha = 0.13 + 0.13 * (0.5 + offset * 0.5);
        circle(particle.x + offset * 12,
          120 + ((particle.y - 120 - elapsed * 13 + 20 * height) % (height - 120)), particle.radius, tint);
      }
      for (const ring of rings) {
        ring.age += delta;
        const age = ring.age - ring.delay;
        if (age < 0 || age > ring.duration) continue;
        context.globalAlpha = 0.65 * (1 - age / ring.duration);
        context.beginPath();
        const radius = 9 + age * (ring.speed ?? 168);
        context.ellipse(ring.x, ring.y, radius, radius * (ring.flatten ?? 1), 0, 0, Math.PI * 2);
        context.lineWidth = 2+1.8*(1-age/ring.duration);
        context.strokeStyle = ring.color;
        context.stroke();
      }
      rings = rings.filter((ring) => ring.age < ring.delay + ring.duration);
      for (const spark of particles) {
        spark.x += spark.vx * delta;
        spark.y += spark.vy * delta;
        spark.vy += 214 * delta;
        spark.life -= delta;
        if (spark.life <= 0) continue;
        context.globalAlpha = Math.min(1, spark.life / (spark.span * 0.46));
        if (spark.glint){
          glow(spark.x,spark.y,spark.size*2.4,spark.color,.48);
          star(spark.x,spark.y,spark.size*(1+.55*Math.sin(14*spark.life)), '#fffacd');
        }else if (spark.diamond) {
          context.save();
          context.translate(spark.x, spark.y);
          context.rotate(elapsed * 4.8);
          context.fillStyle = spark.color;
          context.fillRect(-spark.size / 2, -spark.size / 2, spark.size, spark.size);
          context.restore();
        } else {
          circle(spark.x, spark.y, spark.size / 2, spark.color);
        }
      }
      particles = particles.filter((spark) => spark.life > 0);
      context.globalAlpha = 1;
    }

    const tau = Math.PI * 2;
    const steel = '#142235';
    const gold = '#ffbe48';
    const mine = canvas.id === 'action-canvas';
    const hud = mine ? {
      wallet: document.getElementById('wallet').parentElement,
      cart: document.querySelector('#cart-chip .cart-picture'),
      haul: document.getElementById('haul-meter').parentElement,
    } : null;
    let coins = [], grabTime = -1, previousMode = '', previousItem = null;
    let snapTime = -1, celebrationTime = -3;
    let endX = 24, endY = 9;

    if (mine && !reducedMotion) {
      // Measure in the browser's layout pass, away from the frame that credits a catch.
      const coinTarget = new ResizeObserver(() => {
        const frame = canvas.getBoundingClientRect();
        if (!frame.width || !frame.height) return;
        const destination = hud.wallet.getBoundingClientRect();
        const x = width * (destination.x + destination.width * .5 - frame.x) / frame.width;
        const y = height * (destination.y + destination.height * .64 - frame.y) / frame.height;
        endX = Math.max(24, Math.min(width - 24, x));
        endY = Math.max(9, Math.min(height - 15, y));
      });
      coinTarget.observe(canvas);
      coinTarget.observe(hud.wallet);
    }

    function gradient(a,b,c,d,stops) {
      const fill = context.createLinearGradient(a,b,c,d);
      stops.forEach((color,i)=>fill.addColorStop(i / (stops.length - 1),color));
      return fill;
    }

    function glow(x,y,r,color,strength) {
      const g = context.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);
      g.addColorStop(1,color+'00');
      context.save();
      context.globalAlpha *= strength;
      context.fillStyle=g;
      context.fillRect(x-r,y-r,r*2,r*2);
      context.restore();
    }

    function star(x,y,r,color) {
      context.beginPath();
      context.moveTo(x,y-r);
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2;
        context.quadraticCurveTo(x+r*.105*(Math.cos(a)+Math.sin(a)),y+r*.105*(Math.sin(a)-Math.cos(a)),
          x+r*Math.cos(a),y+r*Math.sin(a));
      }
      context.fillStyle=color;
      context.fill();
    }

    function glimmer(node,keyframes,ms) {
      if (!node?.animate || reducedMotion) return;
      node.animate(keyframes,{duration:ms,easing:'cubic-bezier(.2,.67,.32,1)'});
    }

    // Cart and balance feedback are purely visual. The game already credited the haul.
    function bank(paid,met,first) {
      if (!mine) return;
      hud.haul.classList.toggle('met-goal',met);
      if (reducedMotion) return;
      glimmer(hud.cart,[
        {transform:'translateY(-4px) rotate(-6deg)'},
        {transform:'translateY(2px) rotate(4deg)'},
        {transform:'translateY(-1px) rotate(-2deg)'},
        {transform:'none'}],420);
      if(!paid)return;
      const premium=paid>=50;
      const n=premium?6:3;
      for(let i=0;i<n;i++){
        coins.push({x:pivot.x-15, y:pivot.y+53, endX, endY, age:-i*.049, span:premium?.62:.48,
          arc:premium?62+12*i:58+10*i, size:premium?12:9});
      }
      if(coins.length>20)coins=coins.slice(-20);
      glimmer(hud.wallet.querySelector('.reward-glow'),[
        {opacity:0}, {opacity:.06,offset:.47}, {opacity:1,offset:.62}, {opacity:0}],995);
      glimmer(hud.haul.querySelector('.reward-glow'),[{opacity:1},{opacity:0}],500);
      if (first) {
        celebrationTime=elapsed;
        for (const s of [-1,1]) {
          const x=pivot.x+185*s;
          pulse(x,141,'#fff1bb',1);
          burst(x,141,'#ffcd57',23);
          burst(x,141,'#8ef8e1',12,'up');
        }
      }
    }

    function renderCoins(delta) {
      if(reducedMotion || !coins.length)return;
      for(const p of coins){
        p.age+=delta;
        if(p.age<0 || p.age>=p.span)continue;
        const t=p.age/p.span;
        const x=p.x+(p.endX-p.x)*t;
        const y=p.y+(p.endY-p.y)*t - Math.sin(Math.PI*t)*p.arc;
        const radius=p.size*(.6+.55*Math.sin(Math.PI*t));
        context.save();
        context.globalAlpha=Math.min(1,(1-t)*7);
        glow(x,y,radius*2.1,'#ffcb32',.54);
        context.translate(x,y);
        context.rotate(.24*t);
        context.scale(.26+.74*Math.abs(Math.cos(t*9)),1);
        circle(0,0,radius+1.2,'#743316');
        circle(0,0,radius,gradient(0,-radius,0,radius,['#fff8bf','#ffbe28','#ca6116']));
        circle(0,0,radius*.75,'#b16717');
        circle(0,.7,radius*.63,'#ffbe2e');
        star(0,-1,radius*.65,'#fff8c8');
        context.restore();
      }
      coins=coins.filter(p=>p.age<p.span);
    }

    function rivet(x,y,r=2.5) {
      circle(x,y,r+1,steel);
      circle(x,y,r,'#a17032');
      circle(x,y-.5,r*.70,'#ffe5a7');
    }

    function drawWinch(claw,light) {
      context.save();
      context.translate(pivot.x,pivot.y);
      const plate=gradient(0,-34,0,12,['#95bfd4','#3e5b73','#1f354b','#274966']);
      const brass=gradient(0,-36,0,10,['#fff1b0','#f7bf57','#c67021','#e6973b']);
      // Riveted A-frame, twin running lights, a turning six-spoke flywheel and safety strip.
      shape(-58,11,116,10,3,steel);
      shape(-56,12,112,3,1,'#63859c');
      shape(-52,6,104,8,2,'#79451e');
      shape(-51,6,102,6,2,'#f8ac37');
      for(let i=-46;i<=46;i+=10)path([[i,11],[i+3,7]],'#5d3928',4);
      shape(-31,-31,62,39,10,steel);
      shape(-28,-28,56,35,7,plate);
      for(const s of [-1,1]){
        const brace=[[s*47,7],[s*33,-29],[s*25,-33],[s*8,-33]];
        path(brace,steel,11);
        path(brace,brass,6.5);
        path([[s*44,3],[s*31,-29],[s*17,-32]],'#fff4bb',1.7);
        circle(s*40,-11,5.2,steel);
        circle(s*40,-11,3,light);
        if(!reducedMotion && claw.mode!=='aim')glow(s*40,-11,10,light,.75);
        rivet(s*45,6,2.5);
        rivet(s*23,-21,2.1);
        rivet(s*23,1,2.1);
      }
      context.translate(0,-10);
      circle(0,0,23.5,steel);
      circle(0,0,21.2,gradient(0,-22,0,20,['#fff3b0','#edb04a','#b5662a']));
      circle(0,0,17.1,'#6b351d');
      circle(0,0,15,'#18364c');
      context.rotate(claw.length/19);
      for(let i=0;i<6;i++){
        context.rotate(tau/6);
        path([[0,-4],[0,-15]],'#d8822b',5.4);
        path([[0,-6],[0,-15]],'#ffd579',2.4);
        circle(0,-19,1.2,'#8f4f17');
      }
      circle(0,0,9.2,steel);
      circle(0,0,7.2,'#f2ae48');
      circle(0,0,5.2,'#2b3b4d');
      circle(0,0,3.3,light);
      context.restore();
    }

    function drawCable(claw,tip,light) {
      const rope=[[pivot.x,pivot.y],[tip.x,tip.y]];
      path(rope,steel,7);
      path(rope,claw.heavy?'#ce7f34':'#bf8f49',4.7);
      context.setLineDash([3,5]);
      context.lineDashOffset=-claw.length;
      path(rope,'#ffefa5',3.5);
      context.setLineDash([]);
      context.lineDashOffset=0;
      if(claw.mode==='reel' && claw.grabbed && !reducedMotion) {
        const drift=(elapsed*320)%36;
        context.save();
        context.translate(pivot.x,pivot.y);context.rotate(-claw.angle);
        for(let y=claw.length-drift-17;y>28;y-=36){
          path([[-5,y],[0,y-5],[5,y]],steel,4.1);
          path([[-5,y],[0,y-5],[5,y]],light,2.1);
        }
        context.restore();
      }
    }

    function drawGripper(claw,tip,wide,light) {
      context.save();
      context.translate(tip.x,tip.y);
      context.rotate(-claw.angle);
      const grabbed=!!claw.grabbed;
      const open=wide?34:25;
      const shut=wide?23:17;
      const grip=grabbed?(reducedMotion?1:Math.min(1,(elapsed-grabTime)*12)):0;
      const jaw=open-(open-shut)*grip;
      const alloy=gradient(0,3,0,34,['#fffbbe','#ffbf43','#cb701e','#f3b748']);
      const limb=gradient(0,0,0,26,['#fde09e','#8e5839','#ffe09a']);
      const sway=claw.mode==='cast'&&!reducedMotion?2:0;
      for(const s of [-1,1]){
        const a=s*(jaw+sway),b=s*(jaw*.62+2);
        const arm=[[s*4,2],[b,8],[a,21],[a-s*2,31],[a-s*10,36]];
        path(arm,steel,10.3);
        path(arm,alloy,6.2);
        path([[s*7,2],[b,7],[a,20]],'#fff1b4',1.8);
        path([[a-s*2,31],[a-s*10,36]],'#fff5cf',2.3);
        path([[s*5,-3],[b,6]],limb,3.1);
        rivet(b,8,3.3);
      }
      shape(-10,-10,20,17,5,steel);
      shape(-7,-9,14,14,4,alloy);
      circle(0,-2,5.8,steel);
      circle(0,-2,3.7,light);
      glow(0,-2,8,light,.48);
      context.restore();
    }

    function draw(delta, claw, tip, guide, tint, wide) {
      elapsed += delta;
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      context.clearRect(0, 0, width, height);
      context.lineCap = 'round';
      context.lineJoin = 'round';
      if(claw.mode==='cast' && previousMode!=='cast')snapTime=elapsed;
      if(claw.grabbed && !previousItem)grabTime=elapsed;
      previousMode=claw.mode;
      previousItem=claw.grabbed;
      const load=claw.grabbed;
      const value=load?.value??(load?.specimen?.value*(load?.size?.value??1));
      const premium=value>=50 || load?.type==='gold'||load?.type==='treasure';
      const good=claw.target?.node?.classList.contains('aligned');
      const light=claw.blocked?'#ff7872':premium?'#ffe183':claw.heavy?'#ff9f63':
        good?'#68ffbb':load?'#62ffd9':claw.mode==='cast'?'#fff0b8':'#94edff';
      if(guide){
        context.setLineDash([7,9]);
        context.lineDashOffset=reducedMotion?0:-elapsed*50;
        const line=[[tip.x,tip.y],[guide.x,guide.y]];
        path(line,'#1a264b99',4.3);
        path(line,'#fff1aa',2.1);
        context.setLineDash([]);
        context.lineDashOffset=0;
        circle(guide.x,guide.y,5.8,steel);
        circle(guide.x,guide.y,3.9,'#fff1b3');
      }
      if(!reducedMotion && elapsed-snapTime<.21 && claw.mode==='cast'){
        const k=(elapsed-snapTime)/.21;
        context.save();
        context.translate(tip.x,tip.y);
        context.rotate(-claw.angle);
        context.globalAlpha=1-k;
        for(const s of [-1,1]){
          const x=s*(24+k*9);
          path([[x,-4],[x,-23-k*18]],'#ffec98',2.8);
          path([[x+s*7,7],[x+s*7,-16]],'#fffdd4',2);
        }
        context.restore();
      }
      if(load && premium) {
        const x=tip.x+26*Math.sin(claw.angle),y=tip.y+26*Math.cos(claw.angle);
        const r=(load.radius||24)+6;
        glow(x,y,r*1.6,'#ffd842',.29);
        for(let i=0;i<4;i++){
          const a=(reducedMotion?0:elapsed*4)+i*Math.PI/2;
          star(x+Math.sin(a)*r,y+Math.cos(a)*r,i%2?5:8,'#fffac9');
        }
      }
      renderParticles(delta,tint);
      drawCable(claw,tip,light);
      drawWinch(claw,light);
      if (claw.heavy && !reducedMotion) {
        context.globalAlpha = .45 + Math.abs(Math.sin(claw.effort * 15)) * .45;
        path([[pivot.x - 51, pivot.y - 25], [pivot.x - 61, pivot.y - 34]], '#ffdc93', 3.4);
        path([[pivot.x - 44, pivot.y - 40], [pivot.x - 51, pivot.y - 51]], '#ffdc93', 3.4);
        context.globalAlpha = 1;
      }
      drawGripper(claw,tip,wide,light);
      renderCoins(delta);
      if(!reducedMotion && elapsed-celebrationTime<1.16){
        const k=(elapsed-celebrationTime)/1.16;
        context.save();
        context.globalAlpha=.95*(1-k);
        for(let i=0;i<28;i++){
          const a=i*2.4;
          const x=pivot.x+Math.sin(a)*(129+k*width*.32);
          const y=150+Math.cos(a)*(45+k*125)+k*k*110;
          star(x,y,5+3*Math.cos(i+k*10),i%3?'#ffe178':'#8bffe5');
        }
        context.restore();
      }
    }

    function clear() {
      particles = []; rings = []; coins = [];
      previousMode=''; previousItem=null; snapTime=grabTime=-1;
      celebrationTime=-3;
      if(hud)hud.haul.classList.remove('met-goal');
    }

    return { draw, burst, pulse, splash, bank, clear };
  };
})();
