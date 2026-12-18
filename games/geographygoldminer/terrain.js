(() => {
  'use strict';
  const {Model, tone, place} = window.artTools;
  const tau = Math.PI * 2;
  const loop = (n, fn) => Array.from({length:n}, (_,i)=>fn(i));
  const seed = x => () => (x = x * 48271 % 2147483647) / 2147483647;
  const blend = (a,b,m) => [16,8,0].reduce((s,i)=>s | Math.round(((a>>i)&255)*(1-m)+((b>>i)&255)*m)<<i,0);
  const up = [0,1,0];
  const grass = 'turf';
  function oval(m,x,y,z,rx,rz,color,part,angle=0,n=12) {
    m.face(loop(n,i=>place([rx*Math.cos(tau*i/n),0,rz*Math.sin(tau*i/n)],x,y,z,angle)),color,part,up,grass);
  }

  function base(m,w,d,shade) {
    const ring = (y,r) => loop(40,i=>{
      const a=tau*i/40;
      return [r*w*Math.cos(a),y,r*d*Math.sin(a)];
    });
    m.rings([ring(-.37,.915),ring(-.30,.972),ring(-.225,.975)],0x223947);
    m.rings([ring(-.226,.977),ring(-.193,.981),ring(-.168,.976)],0xe3aa58);
    m.rings([ring(-.169,.976),ring(-.099,1),ring(.0,.971)],shade,null,true,grass);
  }

  function tuft(m,x,y,z,s,part,random) {
    for(let a=0;a<4;a++) {
      const p=(u,v,w)=>place([u*s,v*s,w*s],x,y,z,a*1.725);
      m.face([p(-.33,.0,.16),p(.3,.0,.16),p(.11,.6+random()*.65,.48)],
        tone(0xb7c767,.74+random()*.45),part,[0,.92,.25],grass);
    }
  }

  // Rock courses built from matching irregular rings so that fractures continue around corners.
  function pillar(m,random,{x,y=0,z,w,d,h,color,part,angle=0,taper=.91,lean=0,rough=.055,foot=false,flat=false,finish}) {
    const edge=[[-.39,-.5],[.34,-.5],[.5,-.36],[.5,.36],[.33,.5],[-.36,.5],[-.5,.34],[-.5,-.34]];
    const ranks = flat ? [[0,.85],[.13,1],[.8,taper],[1,taper*.89]]
      : [[0,.99],[.20,1],[.50,.96],[.78,taper],[.939,taper*.97],[1,taper*.77]];
    const cracks=edge.map(()=>random()-.5);
    const patina=seed(11+Math.floor((x+z+9)*548));
    const bands=ranks.map(([v,r],j)=>edge.map(([a,b],i)=>{
      const offset = (cracks[i]*1.6+random()-.5)*rough;
      return place([(a*r+offset)*w+v*lean,(v+(!j||j===ranks.length-1?0:(random()-.5)*rough*1.2))*h,
        (b*r+offset*.6)*d],x,y,z,angle);
    }));
    m.face(bands[0],tone(color,.55),part,[0,-1,0],finish);
    for(let j=1;j<bands.length;j++) {
      const a=bands[j-1],b=bands[j];
      for(let i=0;i<a.length;i++) {
        const k=(i+1)%a.length;
        const tint=foot && j===1 ? blend(color,0x5f7031,.38):color;
        const c=tone(tint,(.86+.25*j/bands.length)*(.88+random()*.20));
        const p=[a[i],b[i],b[k],a[k]];
        if(!flat && random()<.38) {
          m.face(p.slice(0,3),c,part,null,finish);
          m.face([p[0],p[2],p[3]],tone(c,.96+random()*.08),part,null,finish);
        } else m.face(p,c,part,null,finish);
        // Small pale and ochre lichen patches lie flush with weathered stone.
        if ((part==='sarsens' || part==='lintels' || part==='heel') && !(i%2) && patina()<.61) {
          const normal=m.faces.at(-1).normal;
          const point=(u,v)=>a[i].map((q,n)=>q+u*(a[k][n]-q)+v*(b[i][n]-q)+.004*normal[n]);
          const cx=.13+.21*patina(),cy=.22+.31*patina();
          for(let l=0;l<4;l++) {
            const dx=cx+.13*(patina()-.5),dy=cy+.20*(patina()-.5);
            const width=.045+.053*patina();
            const height=width*w/(h*(ranks[j][0]-ranks[j-1][0]));
            const shade=patina()<.48 ? 0xbfb98a : 0x7d806c;
            m.face(loop(6,n=>{
              const t=(n+patina()*.41)*tau/6;
              return point(dx+width*Math.sin(t),dy+Math.min(.145,height)*Math.cos(t));
            }),blend(shade,c,.25),part,normal);
          }
        }
      }
    }
    m.face(bands.at(-1),tone(color,1.08),part,up,finish);
  }

  function stonehenge(){
    const m=new Model(-.48,.37,{sarsens:'sandstone',lintels:'sandstone',bluestones:'granite',heel:'sandstone',joint:'sandstone'});
    const r=seed(187);
    base(m,4.08,4.46,0x849b49);
    // Turf, worn tracks, outlying tufts and a path towards the Heel Stone.
    let inner=loop(48,i=>[.04*Math.sin(i*tau/48),.004,.04*Math.cos(i*tau/48)]);
    for(let j=1;j<=6;j++) {
      const outer=loop(48,i=>{
        const a=tau*i/48,rad=j*.625+r()*.15;
        return [rad*Math.sin(a),.005,rad*Math.cos(a)*1.09];
      });
      const tint=[0,0x94aa52,0x96a955,0x9da755,0x9caa51,0x91aa4e,0x91a955][j];
      for(let i=0;i<48;i++) {
        const k=(i+1)%48;
        m.face([inner[i],outer[i],outer[k],inner[k]],tone(tint,.93+r()*.115),null,up,grass);
      }
      inner=outer;
    }
    const stone=(x,z,w,d,h,angle,part,color,options={})=>{
      const y=options.y ?? .008;
      if(y<.02) {
        oval(m,x,.014,z,w*.85,d*.88,0x938c50,part,angle);
        oval(m,x,.017,z,w*.67,d*.69,0x5b612f,part,angle);
      }
      pillar(m,r,{x,y,z,w,d,h,color:tone(color,.92+r()*.13),part,angle,foot:y<.02,...options});
    };
    const pale=0xc7bfac, lintel=0xd7cbb0;
    const ring=loop(24,i=>{
      const a=tau*i/24,rad=2.48+(r()-.5)*.047;
      return [Math.sin(a)*rad,Math.cos(a)*rad,a];
    });
    for(let i=0;i<24;i++) {
      const [x,z,angle]=ring[i];
      if([0,1,7,9,14,19,22].includes(i))continue;
      if([10,16,21].includes(i)) stone(x,z,.49,.40,.28+r()*.40,angle,'sarsens',pale,{rough:.08});
      else stone(x,z,.46+r()*.09,.41,1.33,angle,'sarsens',pale,{lean:(r()-.5)*.052});
    }
    for(const i of [2,3,4,11,12,17]){
      const [x,z]=ring[i],[u,v]=ring[i+1];
      stone((x+u)/2,(z+v)/2,.676,.42,.26,Math.atan2(z-v,u-x),'lintels',lintel,{flat:true,y:1.327,taper:1,rough:.038});
    }
    const [tx,tz]=ring[20];
    m.column(tx,tz,[[1.33,.112],[1.40,.098],[1.475,.076],[1.49,.052]],0xe5d5af,'joint',12);
    for(const [x,z,a,h] of [[-1.35,.54,-1.46,1.65],[-1.02,-.67,-.81,1.93],[0,-1.27,0,2.18],[1.02,-.68,.79,1.93],[1.35,.54,1.46,1.67]]){
      for(const sign of [-1,1]){
        const [u,,v]=place([sign*.281,0,0],x,0,z,a);
        stone(u,v,.485,.52,h,a,'sarsens',0xcdbfa8,{lean:sign*.02,taper:.95,rough:.045});
      }
      stone(x,z,1.20,.53,.31,a,'lintels',lintel,{flat:true,y:h-.008,taper:1,rough:.025});
    }
    for(let i=0;i<21;i++) {
      const a=tau*(i+.68)/21;
      if(i===0||i===12||i===20)continue;
      stone(Math.sin(a)*1.918,Math.cos(a)*1.918,.23,.24,.32+r()*.51,a,'bluestones',0x8195a7,{rough:.089,taper:.74});
    }
    for(let i=0;i<7;i++){
      const a=(i-3)*.64;
      stone(.82*Math.sin(a),-.83*Math.cos(a),.24,.21,.47+r()*.29,a,'bluestones',0x8994a3,{rough:.082});
    }
    stone(-.11,.22,1.01,.38,.12,-.68,'bluestones',0x8c9e98,{rough:.075,flat:true});
    stone(.57,3.47,.68,.64,1.32,.28,'heel',0xb9aa8c,{rough:.108,taper:.69,lean:.11});
    stone(2.05,2.09,1.19,.47,.26,.71,'sarsens',pale,{flat:true});
    stone(-2.17,-1.84,1.28,.5,.33,-.65,'sarsens',pale,{flat:true});
    for(let i=0;i<128;i++){
      const a=r()*tau,rad=2.64+r()*1.13;
      const x=rad*Math.cos(a),z=1.08*rad*Math.sin(a);
      if(z>2 && x>-.6 && x<1.1)continue;
      tuft(m,x,.009,z,.039+r()*.07,null,r);
      if(i%4===0) {
        oval(m,x,.063,z,.027,.031,0xffdb76,null,0,7);
        oval(m,x+.051,.049,z-.031,.03,.029,0xf6f3ca,null,0,7);
      }
    }
    // Worn approach path through the gap in the outer stones.
    m.face([[-.21,.01,4.07],[-.11,.01,3.3],[-.07,.01,2.78],[.12,.01,1.61],[.27,.01,1.45],
      [.56,.01,2.3],[.34,.01,3.1],[.43,.01,4.05]],0xb0ab64,null,up,grass);
    m.part('sarsens','Sarsen uprights','Trace the outer ring of upright sarsens. Taller pairs of the same tough sandstone rise inside the ring.',[-2.21,1.03,1.22]);
    m.part('lintels','Lintels','A lintel bridges two upright stones. Together the three stones form a trilithon.',[0,2.34,-.99]);
    m.part('bluestones','Bluestones','Look between the tall uprights for the shorter inner ring. Several different kinds of rock share the name bluestone.',[-.6,.56,1.79]);
    m.part('heel','Heel Stone','This large unshaped stone stands beyond the entrance. At midsummer, the Sun rises near it when seen from inside the monument.',[.62,1.13,3.75],{yaw:.14,pitch:.39});
    m.part('joint','Stone joint','The raised knob is a tenon. It fits a socket under a lintel to keep it in place. Look for one exposed where a lintel is missing.',[tx,1.49,tz],{yaw:-.96,pitch:.54});
    return m;
  }

  function machu(){
    const m=new Model(-.33,.43,{terraces:'granite',walls:'granite',steps:'granite'});
    const r=seed(1371);
    const terr='terraces',walls='walls',steps='steps';
    const field=0x99bb50;
    // A cutaway of the ridge. The level surfaces recede to expose stone retaining walls.
    const outline=[[-3.48,-1.68],[-2.69,-2.68],[-1.84,-3.02],[1.18,-3.05],[2.71,-2.58],
      [3.32,-1.52],[3.39,.25],[3.06,1.68],[2.15,2.44],[.55,2.76],[-.85,2.76],[-2.71,2.33],[-3.55,.87]];
    const layers=(y,scale)=>outline.map(([a,b])=>[a*scale,y,b*scale]);
    m.rings([layers(-.45,.92),layers(-.34,.969),layers(-.29,.975)],0x213b43);
    m.rings([layers(-.301,.976),layers(-.267,.984),layers(-.24,.985)],0xe8bc71);
    m.rings([layers(-.24,.98),layers(-.09,1),layers(.0,.99)],0x596748,null,true,grass);
    m.face(layers(.001,.992),0x758e3d,null,up,grass);
    const color=0xc2b69f;
    const wallFace=(a,b,base,height,rows,scale,tint,group)=>{
      const [x,z]=a;
      const dx=b[0]-x,dz=b[1]-z;
      const len=Math.hypot(dx,dz);
      const co=dx/len,si=dz/len;
      const p=(u,v,w)=>[x+co*u+si*w,base+v,z+si*u-co*w];
      const dh=height/rows;
      for(let row=0;row<rows;row++){
        const span=scale*(1+r()*.24);
        const n=Math.max(1,Math.round(len/span));
        const edges=loop(n+1,i=>i===0 ? 0 : i===n ? len : len*(i+(r()-.5)*.28)/n);
        for(let i=0;i<n;i++){
          const u=edges[i]+.004,v=edges[i+1]-.004;
          const low=row*dh+.005,high=(row+1)*dh-.004;
          const d=.01+r()*.014;
          const k=Math.min(.021,dh*.14);
          const tile=tone(tint, .82+r()*.27);
          m.face([p(v-k,low,d),p(u+k,low,d),p(u,low+k,d),p(u+k*.5,high-k,d),p(u+k*1.9,high,d),
            p(v-k,high,d),p(v,high-k,d),p(v,low+k,d)],tile,group,[si,0,-co]);
          m.face([p(u+k*1.9,high,d),p(v-k,high,d),p(v,high+.004,0),p(u,high+.004,0)],
            tone(tile,1.08),group,up);
        }
      }
    };
    const levelH=.285;
    const front=i=>2.24-i*.392;
    for(let i=0;i<6;i++){
      const width=3.24-i*.295;
      const z=front(i);
      const feet=i*levelH;
      const corners=[[-width,-1.55],[-width+.55,-2.26],[-1.61,-2.5],[1.62,-2.45],[width*.73+.52,-2.1],
        [width,-1.26],[width-.02,z-.78],[width-.62,z-.17],[.43,z],[-.43,z],[-width+.88,z-.19],[-width-.02,z-.76]];
      const cut=y=>corners.map(([u,v])=>[u,y,v]);
      m.rings([cut(feet),cut(feet+levelH-.018)],0x655e53,terr);
      m.rings([cut(feet+levelH-.019),cut(feet+levelH)],tone(field,.93+.035*i),terr,false,grass);
      for(let k=0;k<corners.length;k++) {
        const a=corners[k],b=corners[(k+1)%corners.length];
        wallFace(a,b,feet,levelH-.029,k>=5?2:1,k>=5?.314:.53,color,terr);
        if(k>=5 && k!==8){
          const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
          const strip=(f,o=0)=> [a[0]+dx*f-dz*o/len,feet+levelH+.002,a[1]+dz*f+dx*o/len];
          m.face([strip(.01),strip(.99),strip(.94,.072),strip(.09,.084)],tone(field,.83),terr,up,grass);
          for(let j=0;j<len*2;j++) {
            const pos=strip(.12+r()*.76,.04);
            tuft(m,...pos,.04+r()*.045,terr,r);
          }
        }
      }
      // Stone flights with individual risers and narrow edging stones.
      for(let j=0;j<4;j++) {
        const y=feet+levelH*(j+1)/4;
        const stair=z+.402-(j+.5)*.098;
        m.box(0,y-.043,stair,.442,.116,.113,tone(0xffdfab,.91+r()*.1),steps);
        for(let s of [-1,1])m.box(s*.252,y-.016,stair,.067,.124,.108,0x998a6f,steps);
      }
    }
    // A folded green summit behind the settlement with pale exposed granite ribs.
    function peak(cx,cz,width,depth,h,base,lean) {
      const n=21, crags=loop(n,()=>r());
      let previous;
      for(let j=0;j<=8;j++){
        const v=j/8,extent=.07+Math.pow(1-v,.59);
        const curr=loop(n,i=>{
          const angle=tau*i/n;
          const rad=(.74+.24*crags[i]+.14*r())*extent;
          return [cx+lean*v+width*Math.cos(angle)*rad,base+h*(v+Math.sin(i*.78+j*.74)*.017),
            cz+depth*Math.sin(angle)*rad];
        });
        if(previous)for(let i=0;i<n;i++){
          const q=(i+1)%n;
          const tint=crags[i]>.69&&j>2&&j<8?blend(0x767969,0xbbbda6,r()*.65)
            :blend(0x315841,0x829836,Math.max(0,Math.min(1,.3*v+.5*crags[i]+.28*r())));
          const verts=[previous[i],curr[i],curr[q],previous[q]];
          m.face(verts.slice(0,3),tint,null,null,grass);
          m.face([verts[0],verts[2],verts[3]],tone(tint,.89+r()*.25),null,null,grass);
        }
        previous=curr;
      }
      m.face(previous,0x839044,null,up,grass);
    }
    peak(.45,-2.10,1.56,.87,3.39,.014,.31);
    peak(-.64,-2.37,1.32,.54,2.61,.009,-.26);
    peak(2.03,-1.62,.83,.78,2.18,.013,.10);
    const foundation=6*levelH;
    function house(x,y,z,w,d,h,angle,thatch,ruin=false) {
      const p=(u,v,b)=>place([u,v,b],x,y,z,angle);
      const stoneColor=tone(0xd3c5a9,.90+r()*.14);
      const corner=(u,v)=>{
        const [a,,b]=p(u,0,v);
        return [a,b];
      };
      const slabW=.082;
      const slab=(u,v,b,s,t,q,shade)=>m.box(...p(u,v,b),s,t,q,shade,walls,angle);
      const level=ruin?h*.63:h;
      slab(0,.018,0,w,.037,d,0x81745e);
      for(let side of [-1,1]){
        slab(side*(w-slabW)/2,level/2,0,slabW,level,d,0x857d6a);
        wallFace(corner(side*w/2,-side*d/2),corner(side*w/2,side*d/2),y,level,ruin?2:4,.215,stoneColor,walls);
        slab(side*(w-slabW)/2,level+.011,0,.104,.029,d+.032,stoneColor);
      }
      slab(0,level/2,-d/2+slabW/2,w,level,slabW,0x887e6d);
      wallFace(corner(-w/2,-d/2),corner(w/2,-d/2),y,level,ruin?2:4,.24,stoneColor,walls);
      const low=ruin?level*.74:level*.84;
      for(let side of [-1,1]) {
        const rows=ruin?2:4;
        for(let j=0;j<rows;j++) {
          const gap=w*(.143-.04*j/rows);
          const length=w/2-gap;
          const top=low/rows;
          const segments=1+(j%2);
          for(let k=0;k<segments;k++){
            const span=length/segments;
            slab(side*(gap+(k+.5)*span),top*(j+.5),d/2-slabW/2,span-.006,top-.008,slabW,tone(stoneColor,.83+r()*.28));
          }
        }
      }
      slab(0,low+(level-low)/2,d/2-slabW/2,w+.016,level-low,.104,stoneColor);
      if(ruin)return;
      // Gabled end walls have narrower incised openings, lintels and stone pegs.
      for(let side of [-1,1]){
        const pegY=level+h*.13;
        const offset=side*(d/2-.039);
        m.slab([[-w*.50,0],[w*.50,0],[0,.53*h]],...p(0,level,offset+.04),.08,stoneColor,walls,angle);
        slab(0,pegY,offset+side*.046,.077,.09,.01,0x574d43);
        for(let s of [-1,1])slab(s*w*.236,level+.032,offset+side*.06,.045,.045,.12,0xa48f70);
      }
      if(thatch)for(let side of [-1,1]){
        const edge=side*w*.622,top=level+h*.68,baseY=level-.045;
        const end=d/2+.10;
        const normal=[side*Math.cos(angle)*.62,.77,-side*Math.sin(angle)*.62];
        for(let i=0;i<14;i++){
          const z1=end*(i/7-1),z2=z1+end/7;
          const e=edge*(.988+r()*.03);
          m.face([p(0,top,z1),p(e,baseY,z1),p(e,baseY,z2),p(0,top,z2)],tone(0xd6a450,.86+r()*.23),walls,normal,grass);
          m.face([p(e,baseY,z1),p(e,baseY-.044,z1),p(e,baseY-.044,z2),p(e,baseY,z2)],0x926229,walls,[normal[0],0,normal[2]],grass);
        }
        slab(0,top,0,.055,.055,d+.24,0x996f37);
      }
    }
    house(-1.11,foundation,-1.48,.83,.66,.56,.01,true);
    house(-.32,foundation,-.93,.61,.64,.47,.14,false);
    house(.48,foundation,-.81,.73,.63,.41,.12,false,true);
    house(-1.13,foundation,-.48,.76,.59,.47,-.19,false);
    house(1.25,foundation,-1.04,.61,.63,.43,.22,true);
    house(-.67,foundation,-.20,.41,.38,.33,.12,false,true);
    // Round masonry tower with individual fitted blocks, window gaps and a dark open interior.
    const cx=1.05,cz=-.40,rad=.43;
    for(let j=0;j<4;j++)for(let k=0;k<13;k++){
      if(j===2 && [1,4,7,10].includes(k))continue;
      const a=tau*(k+(j%2)*.35)/13;
      m.box(cx+Math.sin(a)*rad,foundation+.058+j*.117,cz+Math.cos(a)*rad,.21,.112,.116,
        tone(0xe2d7b6,.83+r()*.2),walls,a);
    }
    for(let sign of [-1,1])for(let i=0;i<6;i++){
      const x=sign*(2.94-i*.152),z=-.91+i*.316,y=(i%2===0?.04:.06);
      pillar(m,r,{x,y,z,w:.59+r()*.28,h:.35+r()*.34,d:.59,color:0x738447,rough:.09,part:terr,taper:.48,finish:grass});
    }
    // Side spurs carry the lower watch huts. Small rough stones support the foundations.
    for (const [x,y,z,w,d,a,roof] of [[-2.29,.80,.92,.69,.68,-.15,true],[2.04,1.13,.61,.67,.51,.13,false],
      [-1.38,.57,1.57,.61,.44,.09,false],[-1.96,.57,1.56,.53,.37,.051,false]]) {
      m.box(x,y/2,z,w+.19,y,d+.17,0x918b77,terr,a);
      m.box(x,y,z,w+.22,.066,d+.18,0x93a243,terr,a);
      for(let side of [-1,1]) {
        const p=(u,v)=>{
          const [xx,,zz]=place([u,0,v],x,y,z,a);
          return [xx,zz];
        };
        const u=side*(w+.19)/2,v=(d+.17)/2;
        wallFace(p(u,-side*v),p(u,side*v),0,y,Math.ceil(y/.15),.29,color,terr);
        if(side===1)wallFace(p(u,v),p(-u,v),0,y,Math.ceil(y/.15),.29,color,terr);
      }
      house(x,y+.033,z,w,d,roof?.44:.38,a,roof,!roof);
    }
    for(let i=0;i<15;i++){
      const t=i/15*Math.PI;
      const x=3.18*Math.cos(t),z=2.67*Math.sin(t);
      if(Math.abs(x)<.66) continue;
      const h=.07+r()*.13;
      m.column(x,z,[[0,h*.41],[h*.7,h],[h*1.42,h*.65],[h*1.93,.015]],tone(0x568446,.81+r()*.42),null,7);
    }
    for(let i=0;i<96;i++){
      const a=tau*i/96;
      const x=3.24*Math.cos(a),z=2.67*Math.sin(a);
      if(Math.abs(x)<.6|| Math.abs(x)>3.1 || (x<0&&z>1.4))continue;
      const s=.076+r()*.179;
      m.column(x,.955*z,[[0,s*.51],[s*.78,s],[s*1.46,s*.68],[s*1.69,.018]],tone(0x598738,.74+r()*.47),null,6);
    }
    m.part(terr,'Terrace walls','These bands of fitted stone hold soil in place. Find the level ledges that farmers could use on a steep slope.',[-1.48,.89,1.44]);
    m.part(walls,'Fitted granite walls','Stoneworkers shaped local granite into blocks for these rooms. Look for doorways that are narrower at the top. The straw roofs show how some houses may have looked.',[-1.11,2.20,-.18],{yaw:-.28,pitch:.36});
    m.part(steps,'Stone stairs','Follow the narrow staircase from the foot of the terraces up to the stone rooms.',[0,.66,1.73]);
    return m;
  }

  // A stationary granite relief. Each row is a contour of a sculpture, with
  // stone left proud at the brow, hairline and cheeks and cut back at the eyes.
  function portrait(m,index,cx,base,cz,w,h,yaw,tilt) {
    const beard=index===3, stache=index===2;
    const tint=[0xe2dacc,0xe8e1d1,0xd9cdbc,0xe5dbca][index];
    const jaw=[.84,.755,.87,.75][index], nose=[.33,.28,.26,.33][index];
    const hair=[.881,.828,.86,.824][index];
    const contours=[[0,.27,.39],[.04,.50,.63],[.09,jaw*.85,.695],[.185,jaw,.684],
      [.295,.80,.71],[.45,.94,.75],[.58,.94,.69],[.71,.916,.70],[.83,.88,.63],[.93,.71,.48],[.985,.42,.29],[1,.30,.15]];
    const gaussian=x=>Math.exp(-x*x);
    function sample(u,v) {
      const k=Math.max(1,contours.findIndex(([y])=>v<=y));
      const [v0,r0,d0]=contours[k-1],[v1,r1,d1]=contours[k];
      const t=(v-v0)/(v1-v0);
      const width=r0+t*(r1-r0);
      const q=Math.abs(u);
      const dent=(x,y,dx,dy)=>gaussian((q-x)/dx)*gaussian((v-y)/dy);
      const orbit=.53+.02*(q-.35);
      const socket=dent(.40,orbit,.273,.068);
      const eyelid=dent(.392,orbit-.005,.164,.033);
      const shadow=dent(.392,orbit-.003,.185,.013);
      const brow=dent(.394,.607-.23*(q-.385)**2,.308,.042);
      const cheek=dent(.533,.416,.252,.089);
      const side=dent(.801,.40,.235,.086);
      const chin=dent(.0,.116,.398,.081);
      const mouthV=[.256,.245,.247,.269][index]-.024*(q/.40)**2;
      const lip=dent(0,mouthV,.332,.012);
      const lips=dent(.135,mouthV+.014,.178,.015)*.75+dent(.07,mouthV-.021,.24,.018);
      const jawCrease=dent(.462-.274*(v-.27)/.136,.337,.057,.069);
      const ridge=dent(0,.458,.144,.139);
      const tip=dent(0,.373,.149,.051);
      const wing=dent(.16,.356,.081,.025);
      const nostril=dent(.126,.338,.051,.012);
      const furrow=dent(.105,.63,.038,.047);
      const swept=hair-[.22,.26,.115,.19][index]*q**4+.056*Math.sin(4*u+1.8*index)+.018*Math.cos(13*u);
      const hairline=1/(1+Math.exp((swept-v)*95));
      const tuft=hairline*(.071+.023*Math.sin(27*u+24*v)+.012*Math.cos(14*u-22*v));
      const curls=index<2?dent(.956,.631,.136,.172)*(.123+.042*Math.sin(v*56)):0;
      const whiskers=stache?dent(.176,mouthV+.036-.091*q**2,.256,.026)*1.14+dent(.407,.247,.063,.059):0;
      const beardCut=beard?Math.min(1,dent(.63,.227,.28,.17)+dent(.08,.105,.7,.112)):0;
      const ear=dent(.995,.413,.062,.104);
      const rim=stache?gaussian((Math.hypot((q-.41)/.265,(v-.51)/.066)-1)/.17):0;
      const z0=(d0+t*(d1-d0))*Math.sqrt(1-.93*u*u);
      const relief= .124*brow-.132*socket+.104*eyelid-.032*shadow+.065*cheek-.035*side+
        (beard?.125:.085)*chin-.044*lip+.057*lips-.026*jawCrease+ridge*nose*.601+tip*.191+
        wing*.138-.066*nostril-.026*furrow+tuft+curls+whiskers*.116+beardCut*(.068+.014*Math.sin(24*u+17*v))+.034*rim;
      const x=(u*width+Math.sign(u)*(.042*ear+.066*hairline))*w*.5;
      const y=v*h+tilt*x;
      const z=(z0+relief+ear*.119)*w*.88+(index===1?-.16*(v-.3):0);
      const shade=1-.102*socket-.195*shadow-.076*hairline-.22*lip-.244*nostril-.23*whiskers-.154*beardCut-.08*rim;
      return {p:place([x,y,z],cx,base,cz,yaw),shade};
    }
    // More samples through the eyes and the mouth keep these recesses readable from a distance.
    const cuts=[0,.04,.09,.13,.17,.205,.224,.237,.248,.26,.272,.286,.308,.323,.336,.346,.358,.372,.39,.415,.45,.473,.492,.507,.516,.527,.536,.545,.558,.576,.596,.619,.643,.686,.733,.77,.8,.84,.865,.90,.93,.968,.987,1];
    const cols=34;
    const grid=cuts.map(v=>loop(cols+1,i=>sample(i*2/cols-1,v)));
    for(let i=0;i<grid.length-1;i++){
      const a=grid[i],b=grid[i+1];
      for(let j=0;j<cols;j++){
        const vertices=[a[j],a[j+1],b[j+1],b[j]];
        const shade=vertices.reduce((sum,p)=>sum+p.shade,0)/4;
        m.face(vertices.map(pt=>pt.p),tone(tint,shade),'faces');
      }
      for(let s of [-1,1]){
        const at=s===1?cols:0;
        const back=v=>place([s*.355*w,h*v,-.63],cx,base,cz,yaw);
        const wall=[a[at].p,back(cuts[i]),back(cuts[i+1]),b[at].p];
        m.face(s===1?wall:wall.reverse(),tone(tint,.86),'faces');
      }
    }
    for(const j of [0,grid.length-1]){
      const top=grid[j].map(pt=>pt.p);
      m.face([...top,place([w*.35,h*cuts[j],-.63],cx,base,cz,yaw),place([-w*.35,h*cuts[j],-.63],cx,base,cz,yaw)],tint,'faces',j?up:[0,-1,0]);
    }
    // Recessed eyes. Small planes of rock preserved under the brow catch the light.
    for(const sign of [-1,1]) {
      const eye=(q,v,push)=>{
        const [x,y,z]=sample(sign*q,v).p;
        return [x,y,z+push];
      };
      const pos=(i,dist,slope)=>{
        const t=i/10,q=.217+t*.348,v=.527-.019*(t-.5);
        return eye(q,v+slope*Math.sin(Math.PI*t),dist);
      };
      for(let i=0;i<10;i++){
        const shadow=i>=3&&i<=5;
        const upper=a=>pos(a,.024,.014);
        const lower=a=>pos(a,.026,-.016);
        m.face([upper(i),upper(i+1),lower(i+1),lower(i)],tone(tint,shadow?.53:.85),'faces',[0,-.04,.98]);
        m.face([upper(i),upper(i+1),pos(i+1,.036,.022),pos(i,.036,.022)],tone(tint,.61),'faces',[0,-.5,.82]);
        m.face([lower(i),lower(i+1),pos(i+1,.024,-.023),pos(i,.024,-.023)],tone(tint,.80),'faces',[0,.37,.92]);
      }
    }
    // Engraved rim and bridge on the third carving.
    if(stache) {
      for(const sign of [-1,1]) {
        let last;
        for(let k=0;k<=32;k++) {
          const arc=tau*k/32;
          const coords=t=>sample(sign*(.396+t*.246*Math.cos(arc)),.513+t*.06*Math.sin(arc)).p;
          const band=[coords(1.075),coords(.94)].map(([x,y,z])=>[x,y,z+.026]);
          if(last)m.face([last[0],last[1],band[1],band[0]],0xb8a990,'faces',[0,.23,.97]);
          last=band;
        }
      }
    }
  }

  function rushmore() {
    const m=new Model(-.16,.172,{faces:'granite',outcrop:'granite',debris:'granite'});
    const r=seed(139);
    base(m,4.07,2.67,0x597743);
    const granite=0xb4a796;
    const crag=(x,z,w,d,h,angle,lean,base=0,rough=.072)=>{
      pillar(m,r,{x,y:base,z,w,d,h,color:tone(granite,.79+r()*.27),part:'outcrop',angle,lean,taper:.72,rough});
    };
    // Faceted ridge, granite buttresses, shoulders and the broken slope below.
    crag(0,-.48,5.24,2.61,3.48,.04,-.11,0,.045);
    for(let i=0;i<13;i++){
      const x=-2.81+5.63*i/12;
      crag(x,-1.01+r()*.23,.75+r()*.55,1.32+r()*.55,3.86-.15*x*x+r()*.43,
        .18-r()*.56,.22*(r()-.5)-.14*x);
    }
    for(let s of [-1,1]) {
      for(let j=0;j<5;j++) {
        const x=s*(2.43+.22*j);
        crag(x,.15+r()*.25,1.23-j*.076,1.87-.136*j,
          3.33-.451*j+r()*.33,.21+r()*.33,-s*.41);
      }
    }
    const sculptures=[
      [-1.86,1.43,.726,1.45,2.26,-.18,-.012],
      [-.53,1.79,.51,1.32,2.08,.125,.112],
      [.605,1.42,.385,1.235,1.91,-.102,.009],
      [1.81,1.32,.65,1.23,2.23,.16,-.065],
    ];
    for(let i=0;i<4;i++){
      const [x,y,z,w,h,angle]=sculptures[i];
      crag(x,z-.625,w*1.52,1.515,y+h+.032,angle,(r()-.5)*.24,0,.036);
      crag(x-.09,z-.1,w*.895,1.12,y+.53,angle-.16,-.05,.1,.049);
      crag(x,z+.18,w*1.26,1.33,y-.23,angle,.07,.018,.044);
      crag(x-.48,z-.065,.52,.79,y+.69,.26,.13,.03,.067);
      const coat=tone(0xc9bcab,1.0-r()*.06);
      const shape=(lo,hi,ri,ro,fl,fb)=>[[x-ri,lo,z-.31],[x+ri,lo,z-.31],[x+ro,lo,z+fb],
        [x+ri*.68,hi,z+fl],[x-ri*.88,hi-.08,z+fl],[x-ro,lo,z+fb]];
      const low=shape(.24,.24,w*.56,w*.65,.69,.56);
      const near=shape(y-.46,y-.34,w*.46,w*.49,.58,.41);
      const high=shape(y+.08,y+.30,w*.31,w*.42,.56,.38);
      m.rings([low,near,high],tone(coat,.92),'outcrop',true);
      if(i===0){
        const panel=(points,color)=>m.face(points.map(([u,v,z])=>[x+u,v,z]),color,'outcrop',[.05,.3,.95]);
        panel([[-.95,.47,1.79],[-.25,.49,1.74],[-.24,1.20,1.33],[-.57,1.4,1.15]],0xbdb09f);
        panel([[-.46,.6,1.83],[-.23,1.47,1.22],[-.26,.64,1.78]],0x8c8378);
        panel([[-.27,.88,1.66],[.19,.57,1.83],[.42,1.12,1.43],[-.11,1.30,1.45]],0xbeb4a4);
        panel([[-.18,1.21,1.53],[.34,1.12,1.44],[.39,1.36,1.28],[-.32,1.45,1.30]],0xd1c7b3);
        panel([[-.23,.53,1.84],[-.06,1.3,1.6],[-.3,1.44,1.29]],0xddd3c2);
        panel([[.48,.54,1.78],[.64,.81,1.51],[.38,1.33,1.19],[.28,1.05,1.54]],0xa49989);
      }
      portrait(m,i,...sculptures[i]);
    }
    for(let i=0;i<14;i++){
      const x=-2.97+i*.449;
      const z=1.59-.064*x*x;
      crag(x,z,.6+r()*.37,.61,.71+r()*.67,.25-r()*.65,.12,.0,.126);
    }
    for(let i=0;i<42;i++){
      const x=(r()-.5)*6.12,z=(1.75+r()*.645)*Math.sqrt(1-(x/3.8)**2);
      const size=.15+r()*.31;
      pillar(m,r,{x,z,w:size*1.33,d:size,h:size*(.48+r()*.74),color:tone(granite,.73+r()*.33),angle:r()*3,
        part:'debris',taper:.62,flat:true,rough:.188});
    }
    for(let i=0;i<39;i++){
      const side=i%2===0?1:-1,angle=r()*1.09-.12;
      const x=side*(3.56+r()*.28)*Math.cos(angle),z=(2.25+r()*.22)*Math.sin(angle);
      const h=.19+r()*.55,d=h*.25;
      const tint=tone(0x305d42,.77+r()*.77);
      for(let j=0;j<3;j++){
        const y=.015+h*.207*j,rad=d*(1-.17*j);
        m.column(x,z,[[y,rad],[y+h*.555,.003]],tone(tint,.88+j*.17),null,6,i);
      }
    }
    // The far side remains uncarved. Split the granite into broad shelves
    // and continue the tree line around the foot of the model.
    for(let i=0;i<19;i++){
      const x=-2.8+i*.309,z=-2.36*Math.sqrt(1-(x/3.69)**2);
      const h=.31+r()*.52;
      for(let j=0;j<3;j++){
        const y=.015+h*.216*j,rad=h*.278*(1-.16*j);
        m.column(x,z,[[y,rad],[y+h*.55,.003]],tone(0x39633f,.86+j*.18),null,5,i);
      }
      if(i%2===0)pillar(m,r,{x,z:z+.55,w:.97,d:.79,h:h*2.6,color:tone(granite,.74+r()*.27),part:'outcrop',rough:.12,flat:true,taper:.7});
    }
    m.part('faces','Four carved faces','From left to right the portraits show Washington, Jefferson, Theodore Roosevelt and Lincoln. Look for the glasses carved on the third portrait.',[-.57,3.02,1.47],{yaw:0,pitch:.05});
    m.part('outcrop','Granite outcrop','The rough mountain and smooth portraits are part of the same solid granite. Follow the change in texture around each carving.',[2.66,2.44,.96]);
    m.part('debris','Rock at the base','Workers removed rock to shape the monument. Compare the loose fragments on the slope with the solid granite above.',[-1.05,.39,2.04]);
    return m;
  }

  window.terrainArtists = {stonehenge,machu,rushmore};
})();
