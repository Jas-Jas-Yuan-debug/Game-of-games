(() => {
  'use strict';
  // Each entry selects the principal detail, its lighting palette and an orbit.
  const films={
    pyramid:['The golden passage','entrance',0,-.85,'Watch the sunlight climb the limestone courses. Can you light the entrance?'],
    point:['Volcanic twilight','glass',1,1.15,'Move the light across the volcanic glass. Look for the bright reflections.'],
    stele:['Voices of Babylon','relief',0,-.83,'Side light brings out the raised scene and the rows of wedge marks.'],
    taj:['Moon over Agra','dome',1,1.12,'Follow the light from the reflecting pool to the top of the marble dome.'],
    rushmore:['Granite at dusk','outcrop',0,-.64,'Watch the mountain change color as the sun sets over the granite ridge.'],
    petra:['The rose city','pavilion',2,.94,'Look for the round pavilion above the columns carved in sandstone.'],
    machu:['Cloud forest sunrise','terraces',1,-1.27,'Watch bands of light climb the terraces. Find the stairs between the levels.'],
    stonehenge:['Solstice sky','lintels',0,1.4,'Look for the lintels as sunlight spills through the gaps in the ring.'],
    rosetta:['Three scripts, one stone','demotic',2,.78,'Light each band in turn. Which one lies between the picture signs and Greek?'],
    tray:['Crystal spectrum','diamond',1,-1.32,'Turn the crystals under the lights. Which mineral has the highest Mohs rank?']
  };
  const themes=[
    ['#ffbe50','#ff795e','#ffc978','#57284c','#180f31','#ffe69f'],
    ['#ffbd55','#35e3ff','#54baff','#135881','#091638','#bcfffa'],
    ['#ff8195','#9677ff','#ed8dfc','#572780','#170f3b','#ffe1a8']
  ];
  const by=id=>document.getElementById('film-'+id);
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
  const clamp=x=>Math.max(0,Math.min(1,x));
  const mix=(a,b,k)=>a+(b-a)*k;
  function ease(a,b,x){const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
  function hash(i){const a=Math.sin(i*157.91+.51)*9865;return a-Math.floor(a)}
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const {soundtrack,playCue:sound}=window.mineAudio;
  const duration=soundtrack.duration*1000;
  const colors=[...document.querySelectorAll('[data-lights]')];

  window.createExhibitCinema=(invalidate,flyTo,cancelFlight)=>{
    let m,f,raf=0,startTime=0,endTime=0;
    function palette(i) {
      f.theme=themes[i];
      f.amber=rgb(f.theme[0]);f.azure=rgb(f.theme[1]);
      colors.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===i)));
      invalidate();
    }
    function controls(){
      const ended = f.t >= 1;
      const toggle = by('toggle');
      const label = f.running ? 'Ⅱ Pause' : ended ? '↻ Replay' : '▶ Play';
      if (toggle.textContent !== label) toggle.textContent = label;
      const end = by('end');
      if (end.hidden !== ended) {
        end.hidden = ended;
        end.textContent = ended ? 'Restart' : 'Skip to lights';
      }
      const seek = by('seek');
      const value = Math.round(1000 * f.t);
      if (seek.valueAsNumber !== value) seek.value = value;
      const percent = Math.round(100 * f.t) + ' percent';
      if (seek.getAttribute('aria-valuetext') !== percent) seek.setAttribute('aria-valuetext', percent);
    }
    function pose(t) {
      if(m.flying)cancelFlight();
      const {art,volume,view,id}=m, base=art.view;
      const [,hero,,turn]=films[id];
      const part=art.parts.find(part=>part.id===hero)??art.parts[0];
      const enter=ease(0,.45,t), sweep=ease(.34,.76,t), reveal=ease(.68,.998,t);
      const detail=ease(.36,.64,t)*(1-reveal);
      const quiet=motion.matches;
      f.t=t; f.clock=t*duration/1000;
      f.build=quiet||id==='rushmore'||id==='point'?1:ease(.025,.45,t);
      const apart=(1-f.build)*.6;
      for(const p of art.parts) {
        m.shifts[p.id]=window.modelLab.offsets[id][p.id].map(v=>apart*v);
      }
      const camera=quiet?1:t;
      view.yaw=base.yaw+(quiet?0:turn*(1-enter)-.34*turn*Math.sin(sweep*Math.PI));
      view.pitch=base.pitch+(quiet?0:.21*(1-enter)-Math.min(.16,base.pitch*.58)*detail);
      view.zoom=quiet?1:mix(.59,1,enter)+detail*(id==='tray'?.43:.37)+.025*reveal;
      f.target=volume.center.map((v,i)=>mix(v,part.anchor[i],quiet?0:detail*.52));
      const lightAngle=-1.72+2.57*camera;
      f.sun=[.8*Math.sin(lightAngle),.60,.8*Math.cos(lightAngle)];
      const maxH=(volume.center[1]-volume.floor)*2/volume.radius;
      f.band=mix(-.21,maxH+.3,sweep);
      f.power=.08+.74*ease(.34,.75,t);
      f.beams.fill(0);
      if(t<1)for(let i=0;i<art.parts.length;i++){
        const when=.36+clamp((art.parts[i].anchor[1]-volume.floor)/(maxH*volume.radius))*.31;
        f.beams[i+1]=.65*ease(when,when+.06,t)*(1-reveal*.74);
      }
      applyLights();
      const shot=t<.37?'01   /   '+(f.build===1?'First light':'Assembly'):t<.71?'02   /   Light sweep':t<1?'03   /   Reveal':'';
      const caption = by('shot');
      if (caption.hidden !== !shot) caption.hidden = !shot;
      if (caption.textContent !== shot) caption.textContent = shot;
      controls();
      invalidate();
    }
    function applyLights() {
      for(const i of f.lit)f.beams[i+1]=1;
      if(f.lit.size===m.art.parts.length)f.power=1;
    }
    function paint(time) {
      if(!f)return;
      const prev=f.t;
      if(f.running){
        // Follow the soundtrack clock when audio is available.
        const position=soundtrack.position();
        const t=clamp(Math.max(prev,position??(time-startTime)/duration));
        if(position!==null)startTime=time-t*duration;
        if(t>=1){
          f.running=false;
          soundtrack.stop();
        }
        pose(t);
        if(position===null){
          for(const [threshold,note] of [[.33,'shimmer'],[.54,'sparkle'],[.725,'finale']]){
            if(prev<threshold && t>=threshold && t-threshold<.12)sound(note);
          }
        }
      }
      if(time<endTime&&!motion.matches){
        f.burst=clamp(1-(endTime-time)/1900);
        f.clock+=.02;
        invalidate();
      }else if(f.burst>=0){
        f.burst=-1;invalidate();
      }
      raf=f.running||time<endTime?requestAnimationFrame(paint):0;
    }
    function schedule(){if(!raf)raf=requestAnimationFrame(paint)}
    function pause(){
      if(!f)return;
      f.running=false;
      soundtrack.stop();
      controls();
      invalidate();
    }
    function play(){
      if(f.t>=1)pose(0);
      f.running=true;startTime=performance.now()-f.t*duration;
      if(!soundtrack.play(f.t) && f.t===0)sound('rise');
      controls();schedule();
    }
    function mark(){
      const n=f.lit.size,total=m.art.parts.length;
      by('score').textContent=n+' / '+total;
      by('finale').textContent=n===total?'✦ Celebrate again':'✦ Light everything';
      [...by('buttons').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(f.lit.has(i))));
    }
    function flash(done){
      if(!motion.matches){
        endTime=performance.now()+1900;
        f.burst=0;f.grand=done;
        schedule();
      }
      sound(done?'finale':'sparkle');
      mark();invalidate();
    }
    function ignite(id,aim=true){
      if(!f)return;
      const i=m.art.parts.findIndex(p=>p.id===id);
      if(i<0)return;
      pause();
      if(f.t<1)pose(1);
      const p=m.art.parts[i];
      if(aim && !motion.matches)flyTo(p);
      f.lit.add(i);applyLights();
      const done=f.lit.size===m.art.parts.length;
      by('note').textContent=(done?'All lit! ':'')+p.note;
      f.anchor=p.anchor;flash(done);
    }
    function begin(model){
      m=model;
      const [title,,index,,cue]=films[m.id];
      f=m.movie={t:0,beams:new Float32Array(8),lit:new Set(),running:false,burst:-1};
      by('place').textContent=window.rockLessons.projects[m.id].place;
      by('name').textContent=title;
      by('cue').textContent=cue;
      by('note').textContent='Tap a part on the model or choose its name to make it glow.';
      by('buttons').replaceChildren(...m.art.parts.map(p=>{
        const b=document.createElement('button');
        b.type='button';b.textContent=p.name;b.addEventListener('click',()=>ignite(p.id));
        return b;
      }));
      palette(index);mark();pose(motion.matches?1:0);
      if(!motion.matches)play();
    }
    function exit(){
      if(raf)cancelAnimationFrame(raf);
      raf=0;endTime=0;by('shot').hidden=true;
      soundtrack.stop();
      if(m)m.movie=null;
      f=m=null;
    }
    by('toggle').onclick=()=>{
      if(f.running){pause();return;}
      if(f.t>=1){f.lit.clear();mark();by('note').textContent='Tap a part to light it up.';}
      play();
    };
    by('end').onclick=()=>{pause();pose(1)};
    by('seek').oninput=()=>{const value=Number(by('seek').value);pause();pose(value/1000)};
    by('finale').onclick=()=>{
      pause();pose(1);
      m.art.parts.forEach((p,i)=>f.lit.add(i));applyLights();
      by('note').textContent='All parts lit! Drag to orbit, try a new color or replay the show.';
      f.anchor=m.volume.center;flash(true);
    };
    colors.forEach((button,i)=>button.onclick=()=>{palette(i);sound('sparkle')});
    motion.addEventListener('change',()=>{if(f&&motion.matches){pause();endTime=0;pose(1)}});
    function glow(ctx,x,y,r,color,opacity){
      if(opacity<=0||r<=0)return;
      const g=ctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color);g.addColorStop(1,color+'00');ctx.globalAlpha=clamp(opacity);
      ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
    }
    function path(ctx,x,y,size,color,alpha){
      ctx.globalAlpha=clamp(alpha);ctx.fillStyle=color;ctx.beginPath();
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4,l=i%2?size*.19:size;
        ctx.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l*1.22);
      }
      ctx.fill();
    }
    // Distant silhouettes for the light show. They move more slowly than the model.
    function backdrop(ctx,w,h,yaw){
      const id=m.id;
      const [gold,blue,,haze,night,sun]=f.theme;
      const draw=(x,y,s,shape)=>{
        ctx.save();ctx.translate(x*w,y*h);ctx.scale(s*h,s*h);
        ctx.fillStyle=night;ctx.strokeStyle=night;ctx.globalAlpha=.78;
        shape();ctx.restore();
      };
      function triangle(x,y,width,height){
        ctx.beginPath();ctx.moveTo(x-width,y);ctx.lineTo(x,y-height);ctx.lineTo(x+width,y);ctx.fill();
      }
      function cedar(){
        ctx.fillRect(-.023,-.79,.046,.93);
        for(let i=0;i<4;i++)triangle(0,-.57+i*.18,.12+i*.055,.43);
      }
      function pyramid(){
        triangle(0,.12,1.51,1.12);
        ctx.globalAlpha=.43;ctx.fillStyle=haze;
        ctx.beginPath();ctx.moveTo(-.52,.12);ctx.lineTo(0,-1);ctx.lineTo(1.51,.12);ctx.fill();
      }
      function pavilion(){
        ctx.fillRect(-.45,0,.9,.08);ctx.fillRect(-.37,-.52,.74,.07);
        for(let i=0;i<4;i++)ctx.fillRect(-.33+i*.20,-.46,.06,.55);
        ctx.beginPath();ctx.moveTo(-.27,-.52);
        ctx.bezierCurveTo(-.36,-.72,-.12,-.78,0,-.92);
        ctx.bezierCurveTo(.12,-.78,.36,-.72,.27,-.52);ctx.fill();
        ctx.fillRect(-.012,-1.05,.024,.24);
        ctx.globalAlpha=.84;ctx.fillStyle=gold;
        for(let j=0;j<3;j++)ctx.fillRect(-.22+j*.2,-.26,.037,.079);
      }
      function mesa(){
        ctx.beginPath();ctx.moveTo(-.56,.17);
        for(const [x,y] of [[-.32,-.34],[-.31,-.67],[-.21,-.69],[-.19,-.94],[.04,-1],[.12,-.98],[.17,-.75],[.28,-.73],[.30,-.38],[.59,.17]])ctx.lineTo(x,y);
        ctx.fill();ctx.globalAlpha=.26;ctx.fillStyle=haze;
        for(let j=0;j<4;j++)ctx.fillRect(-.18+j*.07,-.92+j*.02,.037,.71);
      }
      const pan=Math.sin(yaw)*.066;
      if(id==='taj'){
        ctx.globalAlpha=.7;ctx.fillStyle=night;ctx.fillRect(0,.658*h,w,.28*h);
        for(const x of [.085,.18,.79,.90])draw(x-pan,.66,x===.085||x===.90?.134:.09,pavilion);
        for(let i=0;i<24;i++)draw((i+.5)/24-pan,.67,.027+hash(i+19)*.045,cedar);
      }else if(id==='pyramid'){
        draw(.145-pan,.64,.13,pyramid);draw(.88-pan,.63,.096,pyramid);
        draw(.953-pan,.648,.061,pyramid);
      }else if(id==='petra'){
        ctx.globalAlpha=.8;ctx.fillStyle=night;ctx.fillRect(0,h*.696,w,h*.304);
        for(let i=0;i<10;i++)draw((i>4?.80:-.03)+i%5*.054-pan,.7,.16+hash(i+4)*.26,mesa);
      }else if(id==='rushmore'||id==='stonehenge'){
        for(let i=0;i<77;i++){
          let x=i/68-.06-pan;
          draw(x,.67+.039*Math.sin(x*16),(.045+hash(i+132)*.114)*(id==='rushmore'?1:.46),cedar);
        }
      }else if(id==='machu'){
        ctx.save();ctx.scale(1,.088);
        for(let i=0;i<13;i++){
          const x=((hash(i*25)+f.clock*.006-pan+2)%1.4)-.23;
          glow(ctx,w*x,(.44+hash(i+47)*.26)*h/.088,h*.41,sun,.24);
        }
        ctx.restore();
      }else if(id==='stele'||id==='rosetta'){
        for(let i=0;i<42;i++){
          const x=(i/37-.06-pan)*w,top=(.65-.11*hash(i+71))*h;
          ctx.globalAlpha=.62;ctx.fillStyle=night;ctx.fillRect(x,top,w*.032,h*.16);
          ctx.fillRect(x-w*.003,top,w*.038,h*.009);
          if(i%4===0)ctx.fillRect(x+w*.007,top-h*.025,w*.018,h*.03);
          ctx.fillStyle=gold;ctx.fillRect(x+3,top+h*.025,2,3);
        }
      }
    }
    function sky(ctx,view,w,h){
      const [gold,blue,sky,haze,night,sun]=f.theme;
      const clock=f.clock, t=f.t, yaw=m.view.yaw;
      const lightX=w*((m.id==='petra'?.86:.74)+Math.sin(yaw)*.13);
      const lightY=h*(.52-.315*ease(.13,.83,t));
      const bg=ctx.createLinearGradient(0,0,0,h);
      bg.addColorStop(0,night);bg.addColorStop(.49,haze);bg.addColorStop(.71,sky);bg.addColorStop(1,night);
      ctx.save();ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
      ctx.globalCompositeOperation='lighter';
      glow(ctx,lightX,lightY,h*.47,blue,.33);
      glow(ctx,lightX,lightY,h*.26,sun,.34);
      if(['point','tray','stonehenge'].includes(m.id)){
        for(let j=0;j<19;j++){
          const t=j/18;
          ctx.globalAlpha=.012+.065*t*t;
          ctx.fillStyle=j>15?sun:blue;
          ctx.beginPath();
          for(let i=0;i<=130;i++){
            const u=i/130,z=u*7+clock*.25+yaw*.6;
            const height=h*(.26+.07*Math.cos(1.4*z)+.06*Math.sin(2.78*z)+.021*Math.sin(6*z+t*.9));
            ctx.lineTo(w*u,height*(.05+.95*t));
          }
          for(let i=130;i>=0;i--){
            const u=i/130,z=u*7+clock*.25+yaw*.6;
            const height=h*(.26+.07*Math.cos(1.4*z)+.06*Math.sin(2.78*z)+.021*Math.sin(6*z+t*.9));
            ctx.lineTo(w*u,height*(.05+.95*t)-.044*h);
          }
          ctx.fill();
          ctx.globalCompositeOperation='destination-over';
          ctx.globalCompositeOperation='lighter';
        }
      }
      if(m.id==='taj'||m.id==='stonehenge'||m.id==='machu'||m.id==='petra'||m.id==='pyramid'){
        ctx.globalAlpha=.94;ctx.fillStyle=sun;ctx.beginPath();
        ctx.arc(lightX,lightY,h*.061,0,Math.PI*2);ctx.fill();
      }
      for(let i=0;i<130;i++){
        const x=(hash(i+1)-.034*yaw+2)%1*w,y=hash(i+212)*h*.62;
        const size=.45+hash(i+18)*1.16,alpha=.61+.33*Math.sin(i+clock*1.3);
        if(i%13===0)path(ctx,x,y,3*size,sun,alpha);
        else{ctx.globalAlpha=alpha;ctx.fillStyle='#eaf9ff';ctx.fillRect(x,y,size,size)}
      }
      for(let i=-3;i<4;i++){
        const x=lightX+(i*.37+Math.sin(clock*.22)*.18)*w;
        ctx.globalAlpha=.04;ctx.fillStyle=blue;ctx.beginPath();
        ctx.moveTo(lightX,lightY);ctx.lineTo(x,h);ctx.lineTo(x+w*.13,h);ctx.fill();
      }
      // Cut-paper horizons at different depths follow the camera.
      ctx.globalCompositeOperation='source-over';
      for(let layer=0;layer<3;layer++){
        ctx.fillStyle=layer===0?haze:night;
        ctx.globalAlpha=.46+.18*layer;ctx.beginPath();ctx.moveTo(0,h);
        for(let i=0;i<=92;i++){
          const x=i/92,u=x*7+yaw*(.39+.22*layer)+layer*21;
          const valley=m.id==='machu'||m.id==='petra'||m.id==='rushmore';
          const dunes=m.id==='pyramid'||m.id==='taj'||m.id==='stonehenge';
          const line=.59+.066*layer+(.044*Math.sin(3*u)+.045*Math.cos(1.2*u)+(dunes?0:.019*Math.sin(14*u)))*(valley?1.62:dunes?.47:.75);
          ctx.lineTo(w*x,h*line);
        }
        ctx.lineTo(w,h);ctx.fill();
        if(layer===0)backdrop(ctx,w,h,yaw);
      }
      ctx.globalCompositeOperation='lighter';
      const [gx,gy]=view.project([m.volume.center[0],m.volume.floor,m.volume.center[2]]);
      ctx.translate(gx,gy);ctx.scale(1,.20+.18*Math.abs(Math.sin(m.view.pitch)));
      const radius=Math.min(w*.44,h*.7)*m.view.zoom;
      glow(ctx,0,0,radius*1.37,blue,.23);
      for(let i=0;i<4;i++){
        ctx.globalAlpha=i===1?.58:.21;ctx.strokeStyle=i===2?gold:blue;
        ctx.lineWidth=i===1?2.5:1.2;ctx.setLineDash(i===3?[2,9]:[]);
        ctx.beginPath();ctx.arc(0,0,radius*(.77+i*.086),0,Math.PI*2);ctx.stroke();
      }
      ctx.restore();
    }

    function sparks(ctx,view,w,h){
      const [gold,blue]=f.theme;
      ctx.save();ctx.globalCompositeOperation='lighter';
      const t=f.t, clock=f.clock;
      const [cx,cy]=view.project(m.volume.center);
      if(t>.025 && t<.9){
        const y=view.project([m.volume.center[0],m.volume.floor+f.band*m.volume.radius,m.volume.center[2]])[1];
        const opacity=ease(.31,.43,t)*(1-ease(.66,.77,t));
        ctx.save();ctx.translate(cx,y);ctx.scale(1,.04);
        glow(ctx,0,0,w*.48,gold,opacity*.5);ctx.restore();
        for(let i=0;i<72;i++) {
          const u=(clock*.46+hash(i*7))%1;
          const a=hash(i+3)*6.28+clock*1.6;
          const x=cx+Math.sin(a)*w*(.20+.16*hash(i*17));
          const py=(1-u)*h;
          path(ctx,x,py,1.1+2.1*hash(175+i),i%2?blue:gold,Math.sin(u*3.14)*.8);
        }
      }
      for(const ix of f.lit){
        const [x,y]=view.project(m.art.parts[ix].anchor);
        glow(ctx,x,y,h*.084,ix%2?blue:gold,.47);
        path(ctx,x,y,h*.019,'#fff3ca',.92);
      }
      const celebration=f.burst>=0?f.burst:(t-.73)/.27;
      if(celebration>=0 && celebration<1){
        const full=f.burst<0||f.grand;
        for(let i=0;i<(full?5:1);i++) {
          const u=(celebration-i*.092)*1.6;
          if(u<0||u>=1)continue;
          const [x,y]=full?[[w*.22,h*.28],[w*.76,h*.25],[w*.13,h*.48],[w*.89,h*.45],[w*.48,h*.18]][i]:view.project(f.anchor);
          const color=i%2?blue:gold;
          glow(ctx,x,y,h*.22,color,.31*(1-u));
          for(let k=0;k<34;k++){
            const speed=h*(.11+.14*hash(k+i*9)),a=k*.1848;
            const pos=v=>[x+Math.cos(a)*speed*v*(1.65-.65*v),y+Math.sin(a)*speed*v*(1.65-.65*v)+h*.15*v*v];
            const [px,py]=pos(u);
            ctx.strokeStyle=color;ctx.lineWidth=1.25;ctx.globalAlpha=.7*(1-u);
            ctx.beginPath();ctx.moveTo(...pos(Math.max(0,u-.10)));ctx.lineTo(px,py);ctx.stroke();
            path(ctx,px,py,(1-u)*(2+hash(k)*3),k%3?color:'#fff',1-u);
          }
        }
      }
      ctx.restore();
    }
    return {begin,exit,sky,sparks,pause,ignite};
  };
})();
