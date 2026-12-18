(() => {
  'use strict';
  const {Model, tone, place, stand} = window.artTools;
  const TAU = Math.PI * 2;
  const around = (n, fn) => Array.from({length:n}, (_,i) => fn(TAU*i/n,i));
  const noise = n => .5 + .5*Math.sin(n*41.79 + Math.cos(n*79.84)*27.8);
  const rect = (x,y,w,h) => [[x-w/2,y],[x+w/2,y],[x+w/2,y+h],[x-w/2,y+h]];
  const ellipse = (x,y,rx,ry,n=12) => around(n,t=>[x+rx*Math.cos(t),y+ry*Math.sin(t)]);
  const star = (x,y,r) => around(16,(t,i)=>[x+Math.cos(t)*r*(i%2?.6:1),y+Math.sin(t)*r*(i%2?.6:1)]);
  function wall(m, part, x, y, z, angle=0) {
    const at = (u,v,w) => place([u,v,w],x,y,z,angle);
    const normal = [Math.sin(angle),0,Math.cos(angle)];
    return {
      at, normal,
      plane(shape,depth,color) {
        m.face(shape.map(([u,v])=>at(u,v,depth)),color,part,normal);
      },
      block(u,v,w,width,height,depth,color) {
        m.box(...at(u,v,w),width,height,depth,color,part,angle);
      },
      slab(shape,depth,thickness,color) {
        m.slab(shape,...at(0,0,depth),thickness,color,part,angle);
      },
    };
  }
  function paving(m,x,y,z,w,d,color,part,finish) {
    m.face([[x-w/2,y,z-d/2],[x-w/2,y,z+d/2],[x+w/2,y,z+d/2],[x+w/2,y,z-d/2]],color,part,[0,1,0],finish);
  }

  // Axial garden, octagonal tomb and four faces with recessed pointed portals.
  function taj() {
    const m = new Model(-.25,.21,{dome:'marble',arch:'marble',minarets:'marble',platform:'marble',pool:'water'});
    const ivory=0xfff7e4, white=0xfffcf3, ochre=0xd8b67b, gold=0xecaf45, warm=0xead6b7, ink=0x73574b;
    const center=-1.02, base=.48, roof=2.54;
    stand(m,7.26,8.46,0x558865);
    m.box(0,.162,center,6.56,.32,5.63,0xd4bdab,'platform');
    for(const [y,w,d,h,color] of [[.061,6.67,5.74,.10,warm],[.101,6.61,5.68,.025,ink],
      [.331,6.59,5.67,.042,ochre],[.371,6.69,5.75,.047,ivory],[.434,6.72,5.78,.082,white]]){
      m.box(0,y,center,w,h,d,color,'platform');
    }

    // The domed chhatris are open between their tiny supports.
    function chhatri(x,z,y,r,part) {
      const turn=(profile,color,sides=12)=>m.column(x,z,profile.map(([h,b])=>[y+h*r,b*r]),color,part,sides);
      turn([[0,.96],[.13,1],[.20,.92]],warm);
      turn([[.17,.67],[.92,.65]],0x867065,8);
      around(8,a=>m.box(x+.82*r*Math.cos(a), y+.57*r, z+.82*r*Math.sin(a), .22*r,.82*r,.20*r,ivory,part,-a));
      turn([[.96,.86],[1.06,1.16],[1.17,1.16],[1.21,.91]],ivory);
      turn([[1.18,.89],[1.44,.91],[1.77,.81],[2.02,.59],[2.28,.16]],ivory);
      turn([[2.25,.25],[2.45,.13],[2.57,.2],[2.9,.025]],gold,8);
    }
    function archShape(x,y,w,h) {
      const arc = [[.5,0],[.5,.63],[.486,.72],[.45,.79],[.39,.85],[.32,.90],[.21,.94],[.09,.971],[0,1]];
      return [...arc.slice(0,-1).reverse().map(([a,b])=>[-a,b]),...arc].map(([a,b])=>[x+a*w,y+b*h]);
    }
    function alcove(f,x,y,z,w,h,main=false) {
      f.plane(rect(x,y-.012,w*1.22,h*1.12),z,0xc7a994);
      f.plane(rect(x,y,w*1.15,h*1.08),z+.005,white);
      f.plane(archShape(x,y,w*1.08,h*1.015),z+.010,ink);
      f.plane(archShape(x,y,w*1.025,h*.994),z+.015,warm);
      f.plane(archShape(x,y,w*.95,h*.965),z+.020,0x665361);
      // A receding reveal and inner panel, built from real depth rings.
      const opening = archShape(x,y,w*.934,h*.956), rear=archShape(x,y,w*.735,h*.855);
      const inset = main ? .163 : .048;
      const front = z+.026+inset;
      // Rebuild the opening above a solid backing, with a raised ivory border.
      const band=archShape(x,y,w*1.033,h);
      for(let i=0;i<opening.length;i++){
        const u=(i+opening.length-1)%opening.length;
        if(opening[i][1]===y && opening[u][1]===y) continue;
        m.face([f.at(...opening[u],front),f.at(...opening[i],front),f.at(...band[i],front),f.at(...band[u],front)],ivory,'arch',f.normal);
        m.face([f.at(...opening[u],front),f.at(...rear[u],z+.024),f.at(...rear[i],z+.024),f.at(...opening[i],front)],i<8?0x947976:0xb99881,'arch');
        m.face([f.at(...band[u],z),f.at(...band[u],front),f.at(...band[i],front),f.at(...band[i],z)],warm,'arch');
      }
      f.plane(rear,z+.026,main ? 0xb79d91 : 0x665366);
      f.plane(archShape(x,y,w*.38,h*.50),z+.03,main?ivory:0xae9582);
      f.plane(archShape(x,y,w*.30,h*.445),z+.035,0x38273a);
      if(main){
        f.plane(archShape(x,y+h*.535,w*.26,h*.23),z+.035,0x604c58);
        for(let k=-2;k<=2;k++){
          f.plane(rect(x+k*w*.053,y,w*.009,h*(.38-.02*Math.abs(k))),z+.041,0xc4a390);
          f.plane(rect(x+k*w*.043,y+h*.535,w*.009,h*(.194-.02*Math.abs(k))),z+.041,0xc4a390);
        }
        for(let k=1;k<5;k++) f.plane(rect(x,y+k*h*.068,w*.28,.009),z+.040,0xc4a390);
        for(const sign of [-1,1]){
          // Narrow paired strips of contrasting stone surround the arch.
          f.plane(rect(x+sign*w*.579,y,w*.012,h*1.066),z+.017,ink);
          f.plane(rect(x+sign*w*.554,y,w*.007,h*1.045),z+.017,ochre);
          for(let j=0;j<6;j++) {
            const px=x+sign*.304*w, py=y+.129+j*.148;
            f.plane([[px,py-.053],[px+.033,py],[px,py+.053],[px-.033,py]],z+.037,0x87625a);
            f.plane([[px,py-.032],[px+.014,py],[px,py+.032],[px-.014,py]],z+.039,warm);
          }
          const cx=x+sign*w*.43, cy=y+h*.97;
          f.plane(star(cx,cy,.084),z+.012,ink);
          f.plane(star(cx,cy,.059),z+.016,ochre);
          f.plane(ellipse(cx,cy,.022,.022),z+.02,0x448885);
        }
        f.plane(rect(x,y+h*1.065,w*1.17,.015),z+.018,ink);
        f.plane(rect(x,y+h*1.044,w*1.115,.01),z+.018,ochre);
      }
    }
    // The corners of the main building are cut back, with paired niches on all eight sides.
    const radius=1.77, cut=1.14;
    const corners=[[-cut,-radius],[cut,-radius],[radius,-cut],[radius,cut],[cut,radius],[-cut,radius],[-radius,cut],[-radius,-cut]];
    const levels=[[base,1],[base+.1,1.016],[base+.145,1],[roof-.125,1],[roof-.085,1.022],[roof-.036,1.022],[roof,1]];
    m.rings(levels.map(([y,s])=>corners.map(([x,z])=>[x*s,y,z*s+center])),ivory,'arch');
    for(let side=0;side<8;side++){
      const face=side*Math.PI/4, diag=side%2;
      const r=diag ? (cut+radius)/Math.SQRT2 : radius;
      const f=wall(m,'arch',r*Math.sin(face),base,center+r*Math.cos(face),face);
      if(!diag){
        f.block(0,1.105,.077,1.39,2.21,.16,ivory);
        f.block(0,2.245,.078,1.444,.074,.21,warm);
        f.block(0,2.3,.078,1.48,.047,.23,white);
        f.block(0,2.196,.160,1.366,.035,.027,ochre);
        alcove(f,0,.035,.165,1.10,1.98,true);
        for(const s of [-1,1]){
          f.block(s*.699,1.123,.151,.078,2.22,.105,warm);
          f.block(s*.70,2.25,.151,.112,.103,.139,ivory);
          const [tx,,tz]=f.at(s*.70,0,.151);
          m.column(tx,tz,[[2.757,.047],[2.82,.069],[2.90,.017],[3.032,.009]],gold,8);
        }
      }
      for(const u of diag ? [0] : [-.93,.93]) {
        for(let level=0;level<2;level++){
          alcove(f,u,.14+.925*level,.006,diag?.625:.32,.788);
          f.block(u,.10+.927*level,.025,diag?.813:.401,.052,.09,warm);
          for(const side of [-1,1]) {
            const x=u+(diag?.236:.122)*side;
            f.plane(star(x,.922+.925*level,.027),.019,ink);
            f.plane(ellipse(x,.922+.925*level,.012,.012,8),.021,ochre);
          }
        }
      }
      const width=diag ? .892 : 2.28;
      f.plane(rect(0,1.932,width,.029),.048,ochre);
      for(const sign of [-1,1]) f.block(sign*(width/2-.013),1.04,.024,.06,2.09,.065,warm);
    }
    // High drum, bulbous marble dome, fluted lotus crown and gilded finial.
    m.column(0,center,[[2.51,.946],[2.608,1.004],[2.655,.97],[2.905,.97],[2.951,1.003],[2.982,.966]],ivory,'dome',36);
    m.column(0,center,[[2.661,.976],[2.694,.976]],ochre,'dome',36);
    m.column(0,center,[[2.866,.976],[2.881,.976]],ink,'dome',36);
    around(48,t=>{
      const f=wall(m,'dome',Math.sin(t)*.976,2.713,center+Math.cos(t)*.976,t);
      f.plane([[0,0],[.052,.067],[0,.138],[-.052,.067]],.001,ochre);
      f.plane([[0,.027],[.028,.067],[0,.111],[-.028,.067]],.004,ivory);
    });
    m.column(0,center,[[2.968,.951],[3.076,1.02],[3.24,1.08],[3.39,1.104],[3.51,1.104],[3.66,1.082],[3.763,1.05],
      [3.91,.98],[4.06,.875],[4.187,.746],[4.296,.595],[4.385,.437],[4.47,.267],[4.539,.19],[4.607,.079]],white,'dome',48);
    around(24,t=>{
      const p=(a,r,y)=>[Math.sin(a)*r,y,center+Math.cos(a)*r];
      const left=p(t-.115,.261,4.491),right=p(t+.115,.261,4.491),low=p(t,.391,4.427),high=p(t,.07,4.64);
      m.face([low,right,high],gold,'dome');m.face([low,high,left],ochre,'dome');
    });
    m.column(0,center,[[4.613,.089],[4.654,.113],[4.689,.062],[4.732,.053],[4.786,.088],[4.852,.049],[4.965,.023],[5.13,.006]],gold,'dome',16);
    m.slab([[-.119,.046],[-.061,-.044],[0,-.057],[.061,-.044],[.119,.046],[.056,-.012],[0,-.024],[-.056,-.012]],0,4.99,center+.01,.024,gold,'dome');
    for(const x of [-1.106,1.106])for(const dz of [-1.106,1.106]) chhatri(x,dz+center,roof,.335,'dome');

    for(const x of [-2.874,2.874])for(const dz of [-2.424,2.424]){
      const z=center+dz, id='minarets';
      m.column(x,z,[[.475,.273],[.52,.273],[.58,.237],[.61,.207],[.68,.186],[3.12,.115]],ivory,id,16);
      for(const [y,r] of [[1.45,.166],[2.29,.145],[3.035,.124]]){
        m.column(x,z,[[y-.085,r],[y-.045,r+.037],[y-.01,r+.052],[y+.029,r+.062],[y+.091,r+.060],[y+.093,r]],warm,id,16);
        m.column(x,z,[[y-.003,r+.062],[y+.018,r+.068]],ochre,id,16);
        m.column(x,z,[[y+.072,r+.069],[y+.102,r+.066]],white,id,16);
      }
      chhatri(x,z,3.115,.166,id);
    }
    for(let s=0;s<4;s++){
      const a=Math.PI*s/2, lateral=s%2;
      const f=wall(m,'platform',Math.sin(a)*(lateral?3.281:2.816),.114,center+Math.cos(a)*(lateral?3.281:2.816),a);
      const count=lateral?19:23;
      for(let i=0;i<count;i++){
        const x=(i-(count-1)*.5)*(lateral?5.6:6.5)/count;
        f.plane(archShape(x,0,.226,.201),.002,0xa68276);
        f.plane(archShape(x,0,.194,.182),.006,0xe9cdae);
      }
    }
    for(const s of [-1,1]){
      paving(m,s*2.565,.478,center,.081,5.566,0xba8b66,'platform');
      paving(m,0,.478,center+s*2.158,5.117,.079,0xba8b66,'platform');
      for(let k=-6;k<=6;k++){
        m.box(.329*k,.48,center+s*2.311,.105,.008,.105,0xb2927e,'platform',Math.PI/4);
      }
    }
    // A short garden vista for the tabletop model.
    for(let step=0;step<7;step++){
      m.box(0,.427-step*.061,1.902+step*.075,1.525,.096,.166,step%2?warm:ivory,'platform');
    }
    m.box(0,.06,3.265,1.11,.12,1.703,0xe0bb94,'platform');
    m.box(0,.123,3.276,.945,.011,1.589,0x269ba5,'pool');
    for(let i=0;i<18;i++){
      const z=2.51+i*.084;
      paving(m,Math.sin(i*4)*.129,.131,z,.24+.36*noise(i),.018,i%2?0xa3ded5:0x5abdbf,'pool');
    }
    for(let k=0;k<4;k++) m.column(0,2.644+k*.407,[[.13,.047],[.183,.032],[.21,.012]],ivory,'pool',8);
    for(const s of [-1,1]){
      for(const [x,w] of [[.79,.441],[1.885,1.35],[2.89,.45]]){
        paving(m,s*x,.009,2.716,w,1.623,x===.79?0xd49a7a:0x699456,'platform',x===.79?'display':'turf');
      }
      for(let k=0;k<6;k++){
        const z=2.15+k*.33, x=s*1.15;
        m.column(x,z,[[.009,.082],[.157,.143],[.408,.125],[.732,.032],[.785,.009]],0x246451,'platform',7);
      }
      for(let k=0;k<4;k++){
        const z=2.17+k*.39;
        m.box(s*2.075,.079,z,1.29,.147,.25,k%2?0x367960:0x458a61,'platform');
        m.box(s*2.075,.151,z,1.22,.052,.201,k%2?0x458464:0x5d9b62,'platform');
        for(let j=0;j<7;j++){
          const x=s*(1.57+j*.166);
          m.column(x,z+.033*Math.cos(j+k),[[.165,.042],[.211,.049],[.229,.02]],
            [0xff926a,0xfbbb66,0xf27768,0xffcd85][(j+k)%4],'platform',6);
        }
      }
    }
    m.part('dome','Marble dome','The dome curves out beyond its round base. Look for a ring of lotus petals below the golden spire.',[.12,3.89,center+1.0],{yaw:-.19,pitch:.32});
    m.part('arch','Main arch','The entrance sits inside a much larger pointed arch. Look for inlaid designs in the marble on each side.',[0,1.66,1.10],{yaw:.055,pitch:.11});
    m.part('minarets','Four minarets','A tower stands at each corner of the marble platform. How many balconies can you count on each one?',[2.874,2.37,1.53],{yaw:-.46,pitch:.29});
    m.part('platform','Marble platform','The platform lifts the tomb and four minarets above the garden. Look for a row of small arches along its edge.',[1.81,.313,1.87],{yaw:-.41,pitch:.36});
    m.part('pool','Reflecting pool','Follow the line of fountains toward the main arch. The pool mirrors the marble tomb. This model shows a short stretch of the garden.',[0,.18,3.38],{yaw:-.08,pitch:.50});
    return m;
  }

  function petra() {
    const m=new Model(-.206,.148,{layers:'sandstone',facade:'sandstone',door:'sandstone',pavilion:'sandstone'});
    const rose=0xe29065, coral=0xcd6c4b, cream=0xffc085, terra=0xad5843, sand=0xf9a974, deep=0x703e3e;
    stand(m,6.8,4.27,0xc58862);
    // Three profiles of the same stratum cross the cliff, the two jambs and the back.
    const strata=[0,.07,.20,.48,.55,.59,.82,1.11,1.39,1.52,1.72,1.78,1.85,2.09,2.27,2.57,2.64,2.75,3.08,3.32,3.53,3.60,3.75,4.02,4.27,4.41,4.55,4.76,4.84,5.09,5.295,5.58];
    const hues=[0xb76751,0xd18564,0xd88765,0x9d5146,0xb85946,0xca7052,0xd87a54,0xd18557,0xdd955b,0xb85c50,0xaf5749,0xd58265,0xcd795d];
    const outlines=[
      [[-2.82,-1.69],[-1.08,-1.72],[.03,-1.77],[1.48,-1.73],[2.78,-1.57],[2.78,-.505],[1.06,-.505],[-.83,-.505],[-2.82,-.505]],
      [[2.099,-.731],[2.724,-1.63],[3.08,-1.365],[3.23,-.65],[3.281,.27],[3.24,.91],[3.11,1.19],[2.78,1.228],[2.642,1.102],[2.537,1.14],[2.391,1.13],[2.261,.975],[2.172,.716],[2.076,.182]],
    ];
    for(const side of [0,1,-1]){
      const profile=outlines[side?1:0];
      const rings=strata.map((y,j)=>{
        const rain=.025*Math.sin(j*1.42)+.013*Math.cos(3*j);
        const row=profile.map(([x,z],i)=>{
          const u=x*(side||1), clipping=i===0||i>=11;
          const sweep=(Math.sin(.73*y+1.4*u)*.053+.06*u-.056*z)*Math.min(1,y*1.6);
          const height=y+sweep;
          const jag=(noise(i*307+j*11+side*59)-.5)*.134;
          const scarp=Math.max(0,y-4.17);
          return [
            u+(side||1)*(rain+jag+(clipping? .006 : -.19*scarp)),
            height-(j===strata.length-1?.133*noise(i+2):0),
            z+(side?rain+jag-.42*scarp:0),
          ];
        });
        return side<0?row.reverse():row;
      });
      for(let j=1;j<rings.length;j++) {
        const lo=rings[j-1],hi=rings[j];
        for(let i=0;i<lo.length;i++){
          const k=(i+1)%lo.length;
          const col=tone(hues[(j+5)%hues.length],.955+.111*noise(i*3.91+j*19));
          m.face([lo[i],hi[i],lo[k]],col,'layers');
          m.face([lo[k],hi[i],hi[k]],tone(col,.96+.065*noise(j*3+i)),'layers');
        }
      }
      m.face(rings.at(-1),0xe89667,'layers',[0,1,0]);
      m.face(rings[0],terra,'layers',[0,-1,0]);
    }
    m.box(0,5.28,-.619,4.583,.155,.746,terra,'layers');
    // Header tying the rock around the carved façade into a single cliff.
    for(let j=0;j<3;j++){
      const row=(n)=>Array.from({length:20},(_,i)=>{
        const x=(i-9.5)*.243;
        return [x,4.967+n*.169+.054*x+.04*Math.sin(i+2*n)+.042*noise(i+11*n),.255+.156*Math.sin(i*.6)-.025*n];
      });
      const bottom=row(j),top=row(j+1);
      for(let i=1;i<bottom.length;i++) {
        const a=bottom[i-1],b=bottom[i],c=top[i],d=top[i-1];
        const col=tone(hues[j+4],.80+noise(i*5.6+j)*.27);
        m.face([a,b,d],col,'layers');
        m.face([d,b,c],tone(col,1.064),'layers');
        if(!j)m.face([a,[a[0],a[1],-.58],[b[0],b[1],-.58],b],deep,'layers',[0,-1,0]);
        if(j===2)m.face([d,c,[c[0],c[1],-.58],[d[0],d[1],-.58]],rose,'layers',[0,1,0]);
      }
    }

    const band=(x,y,z,width,id,rows)=>{
      for(const [height,overhang,depth,c] of rows){
        m.box(x,y+height/2,z+depth/2,width+overhang,height,depth,c,id);
        y+=height;
      }
    };
    // Aedicules and acanthus capitals stand clear of the recessed panels.
    const column=(x,y,z,h,r,id)=>{
      const tower=(levels,c,n=12)=>m.column(x,z,levels.map(([v,w])=>[y+v*h,w*r]),c,id,n);
      tower([[0,1.51],[.038,1.51],[.056,1.18],[.064,1.32],[.088,1.22],[.095,1.04]],rose);
      tower([[.095,1.04],[.155,1.05],[.747,.883],[.812,.886],[.824,1.058]],sand,16);
      tower([[.823,1.07],[.844,1.097],[.864,.935],[.925,1.304],[.962,1.356]],rose);
      tower([[.962,1.45],[.98,1.55],[1,1.50]],cream);
      for(let i=-3;i<=3;i++){
        const a=.424*i;
        const f=wall(m,id,x+r*Math.sin(a),y,z+r*Math.cos(a),a);
        const t=.302*r;
        f.plane([[-t*.47,h*.855],[t*.47,h*.855],[t,h*.917],[0,h*.95],[-t,h*.916]],.39*r,cream);
        f.plane(ellipse(0,h*.949,t*.69,t*.7,8),.435*r,terra);
        f.plane(ellipse(0,h*.949,t*.43,t*.43,8),.455*r,cream);
      }
    };
    function figure(x,y,z,size,id){
      const f=wall(m,id,x,y,z);
      const cast=(shape,d,c)=>f.slab(shape.map(([u,v])=>[u*size,v*size]),d*size,.053*size,c);
      f.block(0,-.02,.036,.338*size,.076*size,.204*size,sand);
      f.block(0,-.095,.018,.255*size,.088*size,.127*size,rose);
      cast([[-.089,.005],[.081,.005],[.062,.175],[.056,.375],[-.066,.377],[-.032,.203]],.057,rose);
      cast([[-.13,.126],[.107,.136],[.068,.317],[.121,.445],[.053,.49],[-.075,.483],[-.098,.414],[-.076,.32]],.096,sand);
      cast([[-.147,.245],[-.106,.271],[-.057,.481],[-.119,.442]],.067,rose);
      cast([[.046,.455],[.138,.317],[.16,.466],[.133,.477],[.117,.408],[.093,.481]],.095,cream);
      cast(ellipse(0,.538,.065,.092,10),.069,rose);
      cast(ellipse(.011,.538,.048,.061,9),.11,cream);
      cast([[.012,.552],[.021,.519],[.028,.524],[.023,.553]],.124,sand);
      cast([[-.071,.572],[-.038,.629],[.041,.632],[.066,.576],[.014,.588]],.114,rose);
      cast([[-.106,.449],[.008,.362],[.071,.45],[.108,.446],[.025,.321],[-.029,.316]],.111,rose);
      f.block(0,.323*size,.109*size,.16*size,.018*size,.014*size,terra);
      for(let j=-1;j<=1;j++){
        const u=j*.062;
        f.plane([[u*size,.14*size],[(u+.022)*size,.14*size],[u*.6*size,.336*size]],.098*size,cream);
      }
    }

    m.box(0,2.546,-.303,4.31,4.97,.49,0x88443a,'facade');
    m.box(0,1.211,.017,4.131,2.2,.15,terra,'facade');
    for(let j=0;j<4;j++){
      const top=.032+j*.071;
      m.box(0,top,.779-j*.084,4.23,.076,1.397-j*.157,j%2?rose:sand,'facade');
      m.box(0,top+.038,.779-j*.084,4.23,.013,1.4-j*.157,cream,'facade');
    }
    const fd=wall(m,'door',0,.28,.098);
    fd.plane(rect(0,0,1.393,1.398),0,coral);
    fd.plane(rect(0,0,1.185,1.301),.013,deep);
    fd.plane(rect(0,0,.938,1.227),.021,0x271623);
    fd.plane(rect(.033,.015,.682,.934),.024,0x39202b);
    for(const s of [-1,1]){
      fd.block(s*.531,.632,.093,.132,1.264,.176,rose);
      fd.block(s*.468,.632,.148,.038,1.27,.09,sand);
      fd.block(s*.626,.582,.051,.043,1.166,.092,deep);
      const x=s*1.602;
      m.box(x,1.072,.169,.694,1.593,.145,coral,'facade');
      m.box(x,1.073,.246,.515,1.47,.033,terra,'facade');
      figure(x,.628,.279,1.286,'facade');
    }
    band(0,1.511,.098,1.23,'door',[[.052,.04,.209,cream],[.11,.041,.19,rose],[.038,.115,.223,cream],[.059,.192,.24,sand]]);
    for(const x of [-1.949,-1.237,-.623,.623,1.237,1.949])column(x,.282,.622,1.596,.113,'facade');
    band(0,1.872,.069,4.17,'facade',[[.056,.063,.719,cream],[.082,0,.663,rose],[.035,.047,.695,deep],
      [.126,.029,.669,rose],[.047,.099,.71,sand],[.066,.185,.769,cream]]);
    const base=wall(m,'facade',0,0,0);
    for(let i=-18;i<=18;i++){
      const u=i*.112;
      base.block(u,2.105,.76,.055,.059,.072,i%2?sand:cream);
    }
    // Lower triangular pediment and its raking cornice.
    const triangle=[[-1.524,0],[1.524,0],[0,.543]];
    base.slab(triangle.map(([x,y])=>[x,y+2.202]),.796,.576,coral);
    base.plane([[-1.192,2.254],[1.192,2.254],[0,2.689]],.804,terra);
    base.plane([[-.984,2.275],[.984,2.275],[0,2.641]],.813,rose);
    for(const s of [-1,1]){
      const ridge=(a,b)=>[[0,2.76+a],[s*1.544,2.20+a],[s*1.544,2.20+b],[0,2.76+b]];
      base.slab(s===1?ridge(-.043,.037):ridge(-.043,.037).reverse(),.87,.321,cream);
      const x=1.44*s;
      base.plane(ellipse(x,2.35,.089,.09),.873,cream);
      base.plane(ellipse(x,2.35,.053,.051),.875,coral);
    }
    base.plane(star(0,2.405,.119),.821,sand);
    base.plane(ellipse(0,2.405,.055,.055),.824,terra);
    // Flanking niches with two broken pediments, both facing the central urn.
    const upper=wall(m,'pavilion',0,0,0);
    for(const s of [-1,1]){
      const x=s*1.515;
      upper.block(x,3.562,.109,1.009,2.677,.348,terra);
      upper.block(x,3.413,.305,.832,1.175,.047,coral);
      upper.block(x,3.411,.332,.546,1.071,.027,terra);
      band(x,2.243,.127,.972,'pavilion',[[.403,.023,.471,rose],[.058,.107,.552,sand],[.047,.051,.499,deep],[.081,.109,.576,cream]]);
      for(const dx of [-.372,.372])column(x+dx,2.826,.618,1.147,.091,'pavilion');
      figure(x,3.04,.354,1.173,'pavilion');
      band(x,3.968,.119,.946,'pavilion',[[.058,.033,.632,sand],[.101,-.01,.601,rose],[.041,.063,.657,cream]]);
      const orient=p=>s===1?p:p.reverse();
      upper.slab(orient([[s*.966,4.164],[s*2.061,4.164],[s*1.102,4.541]]),.719,.443,coral);
      upper.slab(orient([[s*.94,4.531],[s*2.135,4.142],[s*2.135,4.229],[s*.94,4.627]]),.793,.441,sand);
      for(const [u,v] of [[s*1.033,4.653],[s*2.005,4.341]]){
        for(const [r,d,col] of [[.091,.713,rose],[.071,.724,cream],[.043,.733,terra],[.021,.738,cream]]){
          upper.plane(ellipse(u,v,r,r),d,col);
        }
      }
    }
    const cylinder=(profile,c,n=24)=>m.column(0,.373,profile,c,'pavilion',n);
    cylinder([[2.693,.554],[2.766,.594],[2.795,.677],[2.832,.706],[2.855,.66]],sand);
    cylinder([[2.85,.502],[3.93,.502]],terra);
    for(let i=-3;i<=3;i++){
      const a=i*.84+.422;
      column(.601*Math.sin(a),2.845,.373+.601*Math.cos(a),1.094,.071,'pavilion');
    }
    figure(0,3.035,.884,1.072,'pavilion');
    cylinder([[3.923,.54],[3.966,.738],[4.04,.719],[4.133,.678],[4.172,.748],[4.209,.748]],sand);
    cylinder([[4.011,.719],[4.038,.72]],deep);
    cylinder([[4.209,.673],[4.27,.568],[4.381,.394],[4.479,.197],[4.516,.119]],cream);
    cylinder([[4.50,.116],[4.544,.162],[4.598,.103],[4.658,.157],[4.728,.162],[4.781,.133],[4.818,.07],[4.852,.11],[4.917,.009]],sand,16);
    for(let k=0;k<24;k++){
      const x=(k%2?-1:1)*(1.77+noise(k)*1.22), z=1.142+noise(k*7)*.509;
      m.stone(x,-.014,z,.077+noise(k+2)*.206,.034+noise(k*2)*.131,.182,tone(rose,.8+noise(k+19)*.29),'layers',k,.69);
    }
    m.part('layers','Sandstone layers','Follow the bands from one side of the cliff to the other. Each band began as a layer of sediment.',[-2.62,3.26,1.28],{yaw:-.49,pitch:.22});
    m.part('facade','Rock-cut façade','The Nabataeans carved these columns and the triangular pediment out of the sandstone cliff.',[-1.203,2.29,.889],{yaw:-.035,pitch:.092});
    m.part('door','Carved doorway','Look between the central pair of columns. The entrance leads to a chamber cut into the sandstone.',[0,.954,.211],{yaw:.046,pitch:.03});
    m.part('pavilion','Upper pavilion','The round upper pavilion sits between two sloping pediments. Look above its columns for the carved urn.',[0,4.029,1.124],{yaw:.169,pitch:.21});
    return m;
  }

  function pyramid() {
    const m=new Model(-.48,.235,{blocks:'limestone',casing:'limestone',entrance:'limestone'});
    const half=2.887, height=3.675, courses=26, rise=height/courses, run=half/courses;
    const limestone=0xe3b478, seam=0x886344;
    const slope=y=>half*(1-y/height);
    // A square cut plinth with a weathered desert paving apron.
    for(const [y,size,h,col] of [[-.274,6.784,.15,0x40333b],[-.188,6.753,.031,0xb39452],[-.101,6.691,.164,0xb6784c]]){
      m.box(0,y,0,size,h,size,col);
    }
    for(let i=0;i<4;i++){
      const angle=i*TAU*.25;
      const f=wall(m,null,0,0,0,angle);
      for(let k=0;k<19;k++){
        const x=(k-9)*.349;
        f.block(x,-.060+.019*noise(k),3.121,.346,.091,.429,tone(0xe6b87b,.856+noise(k*3.4+i)*.165));
      }
    }

    // Every course has its own projecting tread. Each block has a narrow bevel,
    // two jambs and a recessed joint so the courses catch moving light.
    for(let k=0;k<courses;k++){
      const low=k*rise, high=low+rise, edge=half-k*run;
      const count=Math.max(1,Math.round((courses-k)*.667));
      m.box(0,low+rise*.481,0,2*edge-.039,rise*.995,2*edge-.039,seam,'blocks');
      for(let side=0;side<4;side++){
        const angle=side*TAU*.25;
        const at=(x,y,z)=>place([x,y,z],0,0,0,angle);
        const joints=[-edge,...Array.from({length:count-1},(_,i)=>{
          const shift=(k%2?.21:-.21)+.172*(noise(i*15.49+k)-.5);
          return -edge+2*edge*(i+1+shift)/count;
        }),edge];
        for(let n=0;n<count;n++){
          const seed=347*k+83*n+side*37;
          const x0=joints[n]+.004, x1=joints[n+1]-.004;
          const y0=low+.003, y1=high-.004;
          const z=edge+.025*noise(seed), bevel=.011+noise(seed+57)*.016;
          const back=z-run-.012;
          const col=tone(limestone,.808+.294*noise(seed+712));
          const lf=at(x0+.003,y0,z),rf=at(x1-.003,y0,z),rt=at(x1-.003,y1-bevel,z);
          const ul=at(x0+bevel*.37,y1,z-bevel),ur=at(x1-bevel*.37,y1,z-bevel);
          const bl=at(x0,y1,back),br=at(x1,y1,back);
          const left=at(x0,y0,back),right=at(x1,y0,back);
          const chip=bevel*.81, g=at(x0+.003+chip,y1-bevel,z), b=at(x0+.003,y1-bevel-chip,z);
          const notch=at(x0+.006,y1-bevel-.006,z-.012);
          m.face([lf,rf,rt,g,b],col,'blocks');
          m.face([b,g,notch],tone(col,.729),'blocks');
          m.face([g,rt,ur,ul],tone(col,1.073),'blocks');
          m.face([ul,notch,g],tone(col,.95),'blocks');
          m.face([ul,b,notch],tone(col,.868),'blocks');
          m.face([ul,ur,br,bl],tone(col,1.038),'blocks');
          m.face([lf,b,ul,bl,left],tone(col,.873),'blocks');
          m.face([rf,right,br,ur,rt],tone(col,.932),'blocks');
        }
      }
    }
    m.box(0,height-.005,0,2*run,.014,2*run,0xe6b673,'blocks');

    // A fitted strip of fine limestone follows the original casing plane.
    // Each row wraps the outer corner. Its top and edges show the wedge depth.
    for(const side of [0,1]){
      const at=(x,y,z)=>place([x,y,z],0,0,0,side*TAU/4);
      const sign=side===0?1:-1;
      const exposed=side===0?[5,5,4,4,3,3,2,2,1]:[4,4,3,2,2,1];
      for(const [k,count] of exposed.entries()){
        const y0=k*rise+.0025, y1=(k+1)*rise-.0025;
        const width=side===0?.351:.34;
        for(let n=0;n<count;n++){
          const col=tone(0xfff6d5,.956+.042*noise(k*89+n));
          const left=n*width+.002,right=(n+1)*width-.003;
          const pt=(d,y,lift=0)=>{
            const z=slope(y)+run+.028;
            return at(sign*(z-d),y,z+lift);
          };
          const a=pt(left,y0),b=pt(right,y0),c=pt(right,y1),d=pt(left,y1);
          const front=[a,b,c,d],rear=[pt(left,y0,-.134),pt(right,y0,-.134),pt(right,y1,-.134),pt(left,y1,-.134)];
          if(sign>0){ front.reverse();rear.reverse(); }
          m.face(front,col,'casing');
          m.face([...rear].reverse(),tone(col,.76),'casing');
          for(let j=0;j<4;j++){
            const next=(j+1)%4;
            m.face([front[j],rear[j],rear[next],front[next]],tone(col,.80+j*.039),'casing');
          }
        }
      }
    }

    // Project a small doorway onto the slope. Two rows of chevrons above it
    // bridge the passage, casting distinct shadows as the light travels.
    const front=(x,y,lift)=>[x+.416,y,slope(y)+lift];
    const panel=(shape,lift,depth,color)=>{
      const outer=shape.map(([x,y])=>front(x,y,lift)), inner=shape.map(([x,y])=>front(x,y,lift-depth));
      m.face(outer,color,'entrance',[0,half/height,1]);
      m.face([...inner].reverse(),tone(color,.68),'entrance',[0,-half/height,-1]);
      for(let i=0;i<outer.length;i++){
        const n=(i+1)%outer.length;
        m.face([outer[i],inner[i],inner[n],outer[n]],tone(color,.78),'entrance');
      }
    };
    panel([[-.348,.424],[.348,.424],[.341,.729],[0,.956],[-.341,.729]],.144,.141,0x815036);
    panel(rect(0,.426,.386,.268),.156,.041,0x472825);
    panel(rect(0,.436,.293,.202),.168,.034,0x211823);
    for(const s of [-1,1]){
      for(let i=0;i<3;i++){
        panel(rect(s*.241,.428+i*.082,.146,.078),.201+.021*noise(i+s),.079,tone(limestone,.936+.105*noise(i+2*s)));
      }
      for(const j of [0,1]){
        const y=.648+.11*j;
        const shape=[[0,y+.212],[s*.353,y],[s*.405,y+.067],[0,y+.313]];
        panel(s>0?shape:shape.reverse(),.256-j*.018,.14,j?0xebc48b:0xf4ce95);
      }
    }
    panel(rect(0,.392,.471,.037),.206,.113,0xe9be83);
    for(let n=0;n<27;n++){
      const a=(n%4)*TAU/4;
      const x=(noise(n*7.48)-.50)*5.64;
      const b=place([x,0,3.01+.162*noise(n*4.07)],0,0,0,a);
      const s=.055+.084*noise(n+7);
      m.stone(b[0],-.022,b[2],s*1.71,s,s*1.32,tone(limestone,.81+.284*noise(n*6+4)),null,n*.79,.782);
    }
    m.part('blocks','Limestone blocks','Khufu’s builders laid limestone in narrowing rows called courses. Zoom in to see the joints. This small model uses fewer rows than the real pyramid.',[-.56,2.006,1.402],{yaw:-.51,pitch:.284});
    m.part('casing','Outer casing','Fine limestone once formed a smooth outer skin. Compare this pale patch at the corner with the stepped blocks beneath it.',[1.99,.527,2.627],{yaw:.402,pitch:.16});
    m.part('entrance','Entrance','Look for the paired sloping stones above the dark opening. The entrance is on the north face of the Great Pyramid.',[.416,.732,2.562],{yaw:.014,pitch:.155});
    return m;
  }

  window.monumentArtists = {taj,petra,pyramid};
})();
