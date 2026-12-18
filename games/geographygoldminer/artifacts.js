(() => {
  'use strict';

  const { Model, tone, join, place, flatStroke } = window.artTools;
  const { minerals } = window.rockLessons;
  const tau = Math.PI * 2;
  const front = [0,0,1];
  const sum = (a,b) => a.map((v,i) => v + b[i]);
  const count = (n,fn) => Array.from({length:n},(_,i)=>fn(i));

  // Stable cuts and grain, including when the gallery is reopened.
  function random(seed) {
    return () => (seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296;
  }

  function octagon(w,d,cut) {
    const a=w/2,b=d/2;
    return [[-a+cut,-b],[a-cut,-b],[a,-b+cut],[a,b-cut],
      [a-cut,b],[-a+cut,b],[-a,b-cut],[-a,-b+cut]];
  }

  function plinth(m,w,d) {
    const step=(y,h,s,paint) => {
      const base=octagon(w*s,d*s,Math.min(w,d)*.113);
      m.rings([[y,.985],[y+h*.25,1],[y+h*.77,1],[y+h,.98]].map(([v,f])=>
        base.map(([x,z])=>[x*f,v,z*f])),paint,null);
    };
    step(-.32,.115,.97,0x192434);
    step(-.207,.047,1,0xd59a53);
    step(-.16,.128,.978,0x704430);
    step(-.034,.036,.982,0xffce77);
    step(0,.033,.939,0x184148);
    const shape=octagon(w*.87,d*.87,d*.095);
    const lo=shape.map(([x,z])=>[x,.035,z]);
    const hi=shape.map(([x,z])=>[x*.988,.035,z*.983]);
    for(let i=0;i<8;i++){
      const n=(i+1)%8;
      m.face([lo[i],lo[n],hi[n],hi[i]],0xdca55a,null,[0,1,0]);
    }
    for (let side of [-1,1]) {
      for (let i=0; i<3; i++) {
        const x=side*(w*.34-i*.084);
        const a=i===1?.036:.022;
        m.slab([[-a,0],[0,-a],[a,0],[0,a]],x,-.096,d*.489+.01,.024,0xffcf83);
      }
    }
  }

  // Sculpt a raised polygon with a dark undercut and a chamfer catching light at the lip.
  function carve(m,id,shape,z,depth,color,edge=.09) {
    const mid=shape.reduce((a,p)=>sum(a,p),[0,0]).map(v=>v/shape.length);
    const outside=shape.map(([x,y])=>[x,y,z-depth]);
    const inside=shape.map(p=>[...join(p,mid,edge),z]);
    m.face(inside,color,id,front);
    for(let i=0;i<shape.length;i++){
      const n=(i+1)%shape.length;
      const [x,y]=shape[i], [u,v]=shape[n];
      m.face([outside[i],outside[n],inside[n],inside[i]],tone(color,.82),id,[v-y,x-u,edge]);
    }
  }

  // Connect successive outlines along the depth axis with individual chipped facets.
  function rock(m,part,outline,z,color,rand) {
    const cy=Math.max(...outline.map(p=>p[1]))/2;
    const sections=[[1,1],[.86,1.055],[.50,1.11],[-.2,1.13],[-.8,1.08],[-1,.96]];
    const loops=sections.map(([v,k],i)=>outline.map(([x,y])=>{
      const width=i===0 ? k : k+(rand()-.5)*.072;
      const y1=y<.26 ? y : (y-cy)*(1+(k-1)*.55)+cy;
      return [x*width,y1+(i?(rand()-.5)*.056:0),z*(v+(i&&i!==sections.length-1?(rand()-.5)*.16:0))];
    }));
    m.face(loops[0],color,part,front);
    m.face(loops.at(-1).slice().reverse(),tone(color,.86),part,[0,0,-1]);
    for(let j=1;j<loops.length;j++) {
      const a=loops[j-1], b=loops[j];
      for(let i=0;i<a.length;i++){
        const n=(i+1)%a.length;
        const ink=()=>tone(color,.87+rand()*.54);
        m.face([a[i],b[i],b[n]],ink(),part);
        m.face([a[i],b[n],a[n]],ink(),part);
      }
    }
  }

  function pedestal(m,width) {
    plinth(m,width+.86,1.79);
    m.stone(0,.033,0,width+.47,.094,1.20,0x293c45,null,0,1);
    m.stone(0,.122,0,width+.40,.04,1.16,0xd19d5e,null,0,1);
    m.stone(0,.158,0,width+.36,.085,1.14,0x35404b,null,0,1);
  }

  // Script-shaped samples are illustrations of the writing systems, not a transcription.
  const capitals=[
    [[[0,0],[.48,1],[1,0]],[[.22,.38],[.76,.38]]],
    [[[0,0],[1,0],[.5,1],[0,0]]],
    [[[0,0],[0,1],[1,1],[1,0]]],
    [[[1,0],[0,0],[0,1],[1,1]],[[0,.52],[.79,.52]]],
    [[[0,0],[0,1]],[[1,1],[1,0]],[[0,.5],[1,.5]]],
    [[[.1,.16],[.1,.84],[.45,1],[.9,.84],[.9,.16],[.45,0],[.1,.16]]],
    [[[0,1],[1,1]],[[.5,1],[.5,0]]],
    [[[0,0],[0,1],[.5,.36],[1,1],[1,0]]],
    [[[1,0],[0,0],[.53,.52],[0,1],[1,1]]],
    [[[0,0],[0,1]],[[1,1],[0,.51],[1,0]]],
    [[[0,1],[.5,.58],[1,1]],[[.5,.58],[.5,0]]],
  ];
  const cursive=[
    [[[0,.38],[.3,.45],[.27,.93],[.57,.24],[.9,.46],[1,.82]]],
    [[[0,.33],[.56,.5],[.34,.68],[.65,.95],[.71,.33],[1,.13]]],
    [[[0,.54],[.53,.84],[.16,.12],[1,.55]],[[.75,.66],[.86,.98]]],
    [[[0,.17],[.1,.62],[.27,.31],[.85,.44],[.98,.92]],[[.4,.69],[.55,.84]]],
    [[[0,.29],[.65,.6],[.5,.93],[.39,.23],[1,.64]]],
    [[[0,.37],[.39,.58],[.17,.94],[.67,.39],[.93,.45],[.88,.8]]],
  ];
  const pictures=[
    [[[0,.66],[.3,.91],[.65,.88],[1,.69],[.67,.47],[.34,.47],[0,.66]],
     [[.52,.85],[.49,.51],[.77,.18],[.92,.28]],[[.32,.49],[.21,.03]]],
    [[[.02,.61],[.23,.75],[.28,.94],[.46,.89],[.56,.58],[.98,.20],[.36,.3],[.25,.63]],
     [[.46,.28],[.47,.05],[.29,.02]],[[.59,.24],[.67,.02],[.82,.04]]],
    [[[0,.48],[.17,.13],[.77,.13],[.99,.48],[0,.48]],[[.49,.48],[.49,.96],[.1,.62],[.49,.6]]],
    [[[.91,.04],[.25,.04],[.08,.49],[.2,.93],[.7,.92],[.86,.49],[.72,.04]],
     [[.31,.3],[.31,.7],[.6,.7],[.6,.29],[.31,.3]]],
    [[[0,.82],[.23,.97],[.52,.8],[.74,.95],[1,.84]],[[0,.53],[.23,.68],[.52,.51],[.74,.66],[1,.55]],
     [[0,.24],[.23,.39],[.52,.22],[.74,.37],[1,.26]]],
    [[[.48,0],[.48,.57],[.30,.81],[.48,1],[.68,.81],[.48,.57]],[[.1,.52],[.86,.52]]],
    [[[0,.74],[.13,.87],[.41,.85],[.74,.5],[.58,.0],[.33,.55],[.05,.54],[0,.74]],
     [[.26,.52],[.13,.20],[.44,.2]]],
  ];

  function signs(m,part,rand,y,l,r,z,set,w,h,line,ink) {
    let x=l+rand()*.028;
    while (x+w<r) {
      const glyph=set[Math.floor(rand()*set.length)];
      const color=tone(ink,.72+rand()*.34);
      const height=h*(.83+rand()*.15), width=w*(.78+rand()*.2);
      const u=x, v=y+rand()*.006;
      for (const path of glyph) {
        const strokes=path.map(([a,b])=>[a*width,b*height]);
        // A fine dark edge below each stroke keeps the incision readable at a glancing angle.
        flatStroke(m,strokes,line*1.35,0x191f27,part,[u-.003,v+.003,z-.005]);
        flatStroke(m,strokes,line,color,part,[u,v,z]);
      }
      x+=width+w*(set===cursive?.055:.31)+(rand()<.13?w*.42:0);
    }
  }

  function rosetta() {
    const m=new Model(-.21,.145,{stone:'granite',hieroglyphs:'granite',demotic:'basalt',greek:'basalt'});
    const rand=random(74);
    pedestal(m,2.34);
    const outline=[[-1.011,.22],[-.65,.218],[-.29,.22],[.12,.216],[.56,.22],[.72,.263],[.89,.316],
      [1.005,.47],[1.047,.72],[1.084,1.102],[1.061,1.23],[1.092,1.343],[1.037,1.68],[1.016,1.92],
      [.944,2.12],[.906,2.52],[.918,2.84],[.82,3.06],[.798,3.31],[.75,3.456],[.66,3.484],
      [.39,3.427],[.083,3.265],[-.24,3.06],[-.389,2.923],[-.508,2.89],[-.697,2.655],[-.88,2.437],
      [-.91,2.309],[-1.02,2.18],[-1.03,1.93],[-1.112,1.409],[-1.093,.95],[-1.112,.62],[-1.087,.386]];
    rock(m,'stone',outline,.358,0x5d5958,rand);
    // Broken edges around the face create shadows without obscuring the three scripts.
    for(let i=0;i<outline.length;i++) {
      const a=outline[i], b=outline[(i+1)%outline.length];
      const [x,y]=join(a,b,.2+rand()*.6);
      const c=join([x,y],[0,1.84],.016+rand()*.029);
      m.face([[...a,.36],[...b,.36],[...c,.376]],tone(0x84756b,.72+rand()*.59),'stone',front);
    }
    const panels=[
      ['greek',[[-.973,.282],[.666,.29],[.851,.377],[.951,.51],[1.01,1.116],[-1.024,1.116],[-1.034,.62]]],
      ['demotic',[[-1.027,1.132],[1.014,1.132],[.951,1.742],[.913,1.987],[-.958,1.987],[-1.023,1.437]]],
      ['hieroglyphs',[[-.953,2.007],[.907,2.007],[.842,2.813],[.761,3.062],[.708,3.379],[.447,3.355],[.082,3.178],[-.327,2.89],[-.476,2.817],[-.857,2.366]]],
    ];
    for(const [id,poly] of panels) {
      m.slab(poly,0,0,.366,.018,0x45474a,id);
      const [a,b]=poly;
      if(id!=='greek') {
        flatStroke(m,[a,b],.014,0xc8b692,id,[0,0,.369]);
        flatStroke(m,[a,b],.012,0x202731,id,[0,-.012,.369]);
      }
    }
    for(let n=0;n<9;n++) signs(m,'greek',rand,.318+n*.089,-.94-Math.min(n,3)*.018,
      Math.min(.979,.692+n*.104),.378,capitals,.065,.068,.011,0xe5d6ba);
    for(let n=0;n<9;n++) signs(m,'demotic',rand,1.158+n*.091,-.991+n*.009,
      .975-n*.01,.378,cursive,.088,.080,.013,0xe1c9a7);
    for(let n=0;n<7;n++) {
      const y=2.041+n*.175;
      signs(m,'hieroglyphs',rand,y,[-.87,-.818,-.66,-.529,-.343,-.13,.16][n],.85-.013*n,
        .38,pictures,.141,.146,.015,0xfad8ab);
      flatStroke(m,[[[-.86,-.79,-.64,-.50,-.31,-.08,.18][n],y+.151],[.844-.014*n,y+.151]],
        .010,0xb29673,'hieroglyphs',[0,0,.372]);
    }
    signs(m,'hieroglyphs',rand,3.241,.54,.716,.38,pictures,.125,.095,.011,0xd9c49c);
    // A few pale mineral inclusions and dark hairline fractures on the reverse.
    for(let i=0;i<141;i++){
      const a=rand()*1.62-.81,b=rand()*2.07+.38;
      m.face([[a,b,-.361],[a+.01,b+.019,-.361],[a+.025,b+.008,-.361]],rand()<.6?0xa99a83:0x393739,'stone',[0,0,-1]);
    }
    flatStroke(m,[[-.68,.03],[-.35,.32],[-.28,.55],[-.16,.61],[-.05,1.04],[.21,1.34]],.011,0x332e31,'stone',[0,.25,-.365],Math.PI);
    m.part('stone','Granodiorite slab','Turn the broken slab to see its thick edges. Granodiorite forms when magma cools slowly underground.',[-1.083,1.75,.22],{yaw:-.73,pitch:.25});
    m.part('hieroglyphs','Upper band','Picture signs form the upper script. Some signs stand for sounds. These sample marks illustrate the writing systems.',[.39,2.68,.393],{yaw:0,pitch:.04});
    m.part('demotic','Middle band','The flowing middle script is Demotic. People used it to write Egyptian for everyday purposes.',[-.63,1.62,.39],{yaw:0,pitch:.04});
    m.part('greek','Lower band','Scholars could read the ancient Greek letters in this band. Comparing names in the three scripts helped them understand hieroglyphs.',[.56,.76,.39],{yaw:0,pitch:.04});
    return m;
  }
  function wedges(m,part,z,rows,cols,rand,back=false) {
    const dy=2.05/rows, dx=1.28/cols;
    const pos=(x,y)=>[x,y,z];
    const normal=back?[0,0,-1]:front;
    for(let col=0;col<cols;col++){
      const x=dx*(col+.06)-.64;
      if(col%3===0) flatStroke(m,[[0,0],[0,2.05]],.009,0x9c8976,part,[back?-x:x,.33,z],back?Math.PI:0);
      for(let row=0;row<rows;row++){
        const y=.32+dy*row;
        const w=dx*.86,h=dy*.84;
        const ink=tone(back?0xad9477:0xf2d09c,.65+rand()*.43);
        const sign=(x1,y1,x2,y2,x3,y3,color=ink)=>{
          const a=pos(x+x1*w,y+y1*h), b=pos(x+x2*w,y+y2*h), c=pos(x+x3*w,y+y3*h);
          const center=join(join(a,b,.5),c,.27);
          center[2]+=back?-.013:.013;
          m.face([a,b,center],tone(color,1.07),part,normal);
          m.face([b,c,center],color,part,normal);
          m.face([c,a,center],tone(color,.71),part,normal);
        };
        if(rand()<.46){
          sign(.12,.99,.54,.99,.34,.04);
          sign(.15,.88,.15,.53,.84,.66);
          if(rand()>.28) sign(.78,.22,.82,.91,.56,.77);
        }else if(rand()<.52){
          sign(.03,.21,.31,.14,.83,.88);
          sign(.18,.9,.03,.66,.80,.25);
          sign(.62,.98,.99,.94,.79,.11);
        }else{
          sign(.12,.68,.79,.43,.9,.83);
          sign(.14,.99,.09,.62,.88,.91);
          sign(.12,.45,.89,.19,.21,.1);
        }
      }
    }
  }

  function audience(m) {
    const id='relief';
    const dark=0x554b48, skin=0xc9a478, stone=0x9c7e62, high=0xf5d8ac;
    const border=(path,w,c,z)=>flatStroke(m,path,w,c,id,[0,0,z]);
    const relief=(profile,col,z,depth=.05,edge=.11)=>carve(m,id,profile,z,depth,col,edge);
    const jewel=(x,y,z,rx,ry,c)=>relief(count(8,i=>[x+rx*Math.cos(i*tau/8),y+ry*Math.sin(i*tau/8)]),c,z,.023,.18);
    // Raised edge around the sun god's throne.
    const arc=count(21,i=>[.667*Math.cos(i*Math.PI/20),3.066+.685*Math.sin(i*Math.PI/20)]);
    m.slab([[-.674,2.42],[.674,2.42],...arc],0,0,.423,.025,0x393335,id);
    border([[-.667,2.413],...arc.slice().reverse(),[.667,2.413]],.022,0x9c886c,.434);
    m.box(0,2.414,.455,1.39,.05,.093,stone,id);
    m.box(.47,2.645,.471,.284,.387,.103,stone,id);
    m.box(.474,2.647,.531,.196,.308,.025,dark,id);
    m.box(.46,2.837,.484,.323,.043,.139,skin,id);
    for(let j=0;j<3;j++) border([[.397+j*.07,2.513],[.397+j*.07,2.785]],.016,skin,.548);
    // Shamash, facing left, with shoulder rays, a tiered crown, staff and ring.
    for(let side of [-1,1]) for(let j=0;j<3;j++) {
      const x=side<0 ? .258 : .469;
      const h=3.138+j*.045;
      const f=x+side*((side<0?.117:.081)-j*.023);
      border([[x,h],[f,h+.058],[f+side*.016,h+.115],[f+side*.044,h+.151]],.015,skin,.449);
    }
    relief([[.01,2.455],[.37,2.455],[.35,2.751],[.584,2.85],[.523,2.968],[.287,2.998],[.133,2.89]],stone,.536,.10);
    relief([[.26,2.904],[.566,2.894],[.559,3.17],[.474,3.267],[.32,3.277],[.23,3.18]],stone,.545,.11);
    for(let i=0;i<5;i++){
      const x=.045+.022*i,y=2.499+.068*i;
      border([[x,y],[.25,y+.014],[.324,y+.02]],.026,skin,.551);
    }
    relief([[.232,3.247],[.424,3.23],[.49,3.34],[.437,3.442],[.298,3.462],[.227,3.424],[.222,3.362],
      [.18,3.301],[.217,3.293]],skin,.575,.135);
    relief([[.19,3.153],[.347,3.154],[.403,3.283],[.324,3.323],[.293,3.285],[.201,3.282]],dark,.59,.066);
    for(let i=0;i<4;i++)border([[.216+i*.032,3.26],[.204+i*.031,3.169]],.012,stone,.6);
    border([[.231,3.395],[.301,3.401],[.324,3.384]],.017,dark,.58);
    jewel(.265,3.364,.586,.019,.014,0x362d29);
    jewel(.393,3.342,.593,.033,.037,stone);
    relief([[.186,3.417],[.482,3.374],[.41,3.531],[.331,3.623],[.251,3.575]],stone,.58,.135);
    for(let i=0;i<3;i++)border([[.206+i*.025,3.444+i*.046],[.458-i*.03,3.4+i*.051]],.022,high,.586);
    relief([[.463,3.145],[.453,3.024],[.267,3.024],[.246,2.958],[.525,2.958],[.559,3.137]],skin,.582,.069);
    relief([[.303,3.198],[.212,3.1],[.10,3.124],[.08,3.072],[.246,3.011],[.343,3.116]],skin,.59,.069);
    jewel(.071,3.104,.593,.05,.043,skin);
    border([[.068,3.168],[-.011,2.812]],.019,high,.60);
    border(count(15,j=>[.015+.054*Math.cos(tau*j/14),3.121+.064*Math.sin(tau*j/14)]),.015,high,.61);
    // Hammurabi, with an upright pose, pleated robe, cap and raised hand.
    relief([[-.574,2.455],[-.199,2.455],[-.23,2.991],[-.25,3.174],[-.452,3.178],[-.52,2.96]],stone,.532,.105);
    relief([[-.472,2.971],[-.233,2.982],[-.204,3.17],[-.277,3.274],[-.444,3.294],[-.545,3.166]],stone,.556,.122);
    for(let j=0;j<5;j++)border([[-.506+j*.064,2.505],[-.47+j*.059,2.848],[-.448+j*.042,2.989]],.019,skin,.54);
    border([[-.529,2.485],[-.206,2.485]],.019,high,.549);
    relief([[-.453,3.274],[-.265,3.239],[-.267,3.294],[-.216,3.325],[-.25,3.406],[-.27,3.49],[-.416,3.49],[-.492,3.398]],skin,.579,.136);
    relief([[-.347,3.33],[-.24,3.308],[-.197,3.179],[-.289,3.169],[-.373,3.252]],dark,.599,.055);
    border([[-.353,3.417],[-.306,3.421],[-.265,3.408]],.016,dark,.587);
    jewel(-.305,3.383,.59,.022,.012,0x302425);
    jewel(-.411,3.359,.591,.025,.034,stone);
    relief([[-.504,3.339],[-.218,3.449],[-.286,3.52],[-.383,3.547],[-.461,3.507],[-.499,3.452]],stone,.605,.15);
    border([[-.482,3.359],[-.221,3.464]],.024,high,.61);
    relief([[-.495,3.18],[-.442,3.066],[-.289,3.024],[-.133,3.124],[-.156,3.181],[-.285,3.122],[-.404,3.22]],skin,.608,.091);
    relief([[-.246,3.136],[-.152,3.126],[-.087,3.254],[-.132,3.297],[-.176,3.219],[-.274,3.199]],skin,.614,.085);
    relief([[-.151,3.225],[-.088,3.24],[-.063,3.282],[-.113,3.30],[-.145,3.274]],skin,.619,.028);
    for(let j=0;j<4;j++)border([[-.137+j*.014,3.254],[-.115+j*.017,3.343-j*.009]],.014,high,.622);
    border([[-.221,3.063],[-.243,3.136]],.016,high,.628);
    // Alternate scalloped borders and fine braids distinguish the fabric from the basalt.
    border([[-.461,3.249],[-.398,3.205],[-.29,3.184]],.015,high,.591);
    border([[-.453,3.108],[-.422,3.152],[-.377,3.185]],.029,dark,.619);
    border([[-.444,3.104],[-.414,3.147],[-.369,3.182]],.013,high,.623);
    border([[-.45,3.108],[-.298,3.043],[-.241,3.072]],.008,stone,.619);
    border([[-.434,3.175],[-.375,3.134],[-.296,3.095]],.008,high,.62);
    for(let j=0;j<2;j++) {
      border([[-.481,3.002+j*.031],[-.37,2.982+j*.033],[-.247,3.004+j*.03]],.016,high,.568);
      border([[-.509,2.507+j*.025],[-.244,2.507+j*.025]],.009,dark,.55);
      border([[.274,3.138+j*.043],[.369,3.092+j*.047],[.488,3.126+j*.044]],.016,skin,.559);
      border([[.489+j*.024,3.163],[.47+j*.024,3.071]],.013,high,.591);
    }
    border([[.292,3.013],[.395,3.004],[.465,3.019],[.492,3.121]],.01,high,.593);
    border([[.322,2.975],[.326,3.016]],.029,dark,.592);
    border([[.316,2.97],[.319,3.023]],.012,high,.596);
    border([[.13,3.055],[.159,3.115]],.024,high,.599);
    jewel(.265,2.993,.603,.048,.026,skin);
    for(let j=0;j<3;j++){
      border([[.261,2.98+.013*j],[.211,2.962+.016*j]],.011,skin,.61);
      border([[.039,3.086+.017*j],[.088,3.087+.015*j]],.009,high,.613);
      border([[-.173+j*.013,3.271],[-.156+j*.013,3.211]],.015,skin,.617);
    }
    relief([[-.367,3.338],[-.335,3.267],[-.279,3.214],[-.222,3.187],[-.205,3.216],[-.229,3.308],[-.293,3.3]],dark,.604,.049);
    for(let j=0;j<6;j++){
      const x=-.332+j*.019;
      border([[x,3.291],[x+.023,3.268-j*.009],[x+.027,3.242-j*.008]],.008,stone,.614);
      border([[.214+j*.022,3.26],[.203+j*.022,3.166]],.008,skin,.606);
    }
    border([[-.451,3.369],[-.444,3.45],[-.409,3.499],[-.362,3.525]],.013,skin,.61);
    border([[-.47,3.407],[-.286,3.486]],.011,skin,.615);
    border([[.285,3.561],[.334,3.576],[.374,3.545]],.011,high,.59);
    for (const [x,y] of [[-.411,3.359],[.393,3.342]]) {
      border([[x-.013,y-.007],[x-.015,y+.019],[x+.009,y+.024],[x+.014,y+.009],[x,y]],.007,dark,.608);
      jewel(x,y-.031,.616,.011,.011,high);
    }
    for (const [x,y] of [[-.305,3.383],[.265,3.364]]) {
      border([[x-.023,y+.004],[x,y+.019],[x+.02,y+.008]],.008,0xffe1b5,.597);
      jewel(x+.004,y+.002,.602,.005,.007,high);
    }
    for(let j=0;j<5;j++){
      const x=.055+.022*j,y=2.495+.068*j;
      for(let k=0;k<6-j*.5;k++){
        const u=x+k*.041;
        border([[u,y],[u+.02,y-.012],[u+.036,y+.004]],.008,dark,.541);
      }
    }
    for(let k=0;k<7;k++) jewel(-.487+k*.041,2.482,.565,.008,.008,stone);
    for(let k=0;k<5;k++) jewel(.356+k*.054,2.835,.571,.011,.011,high);
    border([[.436,2.541],[.399,2.631],[.44,2.725],[.5,2.725],[.543,2.635],[.495,2.541],[.436,2.541]],.014,high,.554);
    jewel(.47,2.636,.576,.047,.054,skin);
  }

  function stele() {
    const m=new Model(-.205,.115,{basalt:'basalt',relief:'basalt',writing:'basalt'});
    const rand=random(553);
    pedestal(m,1.86);
    const outline=[[-.796,.211],[.782,.211],[.773,.353],[.743,1.517],[.726,2.493],[.718,3.092],
      ...count(21,i=>[.704*Math.cos(i*Math.PI/20),3.178+.65*Math.sin(i*Math.PI/20)]),
      [-.717,3.072],[-.739,2.432],[-.744,1.516],[-.782,.532]];
    rock(m,'basalt',outline,.41,0x4b4646,rand);
    m.slab([[-.703,.282],[.699,.282],[.67,2.383],[-.664,2.383]],0,0,.419,.015,0x383539,'writing');
    wedges(m,'writing',.426,20,12,rand);
    wedges(m,'basalt',-.418,18,9,rand,true);
    audience(m);
    m.part('basalt','Basalt stele','The original stele stands about 2.25 metres tall. Turn this dark basalt pillar to find more writing on the back.',[-.79,1.85,.31],{yaw:-.6,pitch:.13});
    m.part('relief','Relief at the top','Hammurabi stands on the left. The seated figure on the right is Shamash, the sun god. Look for the rays near his shoulders.',[.09,3.36,.63],{yaw:.04,pitch:.025});
    m.part('writing','Cuneiform','Scribes used wedge-shaped marks to record the king’s decisions. The sample signs on this model show the shapes of the wedges.',[.42,1.34,.432],{yaw:.04,pitch:0});
    return m;
  }
  // Brass-inlaid pedestals carry the Mohs numbers so the comparison survives a rotation.
  function mount(m,x,z,id,rank){
    const first=m.faces.length;
    const rim=(y1,y2,r1,r2,ink)=>m.column(x,z,[[y1,r1],[y2,r2]],ink,id,20);
    rim(.044,.107,.835,.869,0x102332);
    rim(.107,.139,.87,.876,0xdca761);
    rim(.139,.237,.86,.814,0x2f3d50);
    rim(.237,.26,.819,.797,0xf1c577);
    rim(.26,.30,.766,.74,0x152537);
    rim(.30,.315,.56,.54,0x122132);
    m.box(x,.181,z+.832,.5,.255,.055,0xc88c48,id);
    m.box(x,.184,z+.865,.463,.215,.029,0x16313a,id);
    const digits={
      1:[[.18,.76],[.56,1],[.56,0]],
      3:[[.03,.934],[.78,.98],[.93,.77],[.53,.52],[.92,.39],[.83,.067],[.07,0]],
      4:[[.79,0],[.79,1],[.045,.341],[1,.341]],
      9:[[.87,.54],[.16,.54],[.05,.83],[.23,.966],[.79,.966],[.89,.71],[.87,.19],[.69,0],[.14,0]],
      0:[[.19,0],[.02,.25],[.02,.78],[.19,1],[.73,1],[.91,.78],[.91,.24],[.73,0],[.19,0]],
    };
    [...String(rank)].forEach((digit,i)=>{
      const dx=rank===10?i*.13-.065:0;
      flatStroke(m,digits[digit].map(([a,b])=>[(a-.5)*.111,b*.14]),.024,0xffda90,id,[x+dx,.118,z+.885]);
    });
    for(let i=first;i<m.faces.length;i++)m.faces[i].finish='display';
  }

  function talc(m,x,z) {
    const rand=random(586);
    for(let j=0;j<15;j++){
      const c=1.31-.036*j;
      const shape=octagon(c,.71*c,.19).map(([u,v])=>[u+(rand()-.5)*.124,v+(rand()-.5)*.083]);
      const rings=[[0,.978],[.029,1],[.054,.944]].map(([y,k])=>shape.map(([u,v],i)=>
        place([u*k,y+.08*u+.011*Math.sin(i*2.7+j),v*k],x+Math.sin(j*.81)*.076,.373+j*.042,z+Math.cos(j)*.047,.13+j*.04)));
      m.rings(rings,tone(j%4===0?0xe1f6c2:0x92c6a0,.89+rand()*.29),'talc',true,'marble');
    }
    for(let j=0;j<5;j++) {
      const o=.4+j*.67;
      m.stone(x+.53*Math.cos(o),.323,z+.49*Math.sin(o),.27,.063,.184,0xcde8ad,'talc',o,.94,.031);
    }
  }

  // Distinct angled faces, growth bands and white edge flashes for each specimen.
  function prism(m,id,xyz,sides,h,r,angle,levels,paints,lean) {
    const shape=sides===4?octagon(r,r,.032*r):count(sides,i=>[Math.cos(i*tau/sides)*r,Math.sin(i*tau/sides)*r]);
    const layers=levels.map(([k,w])=>shape.map(([x,z])=>
      place([x*w+lean[0]*k,k*h,z*w+lean[1]*k],...xyz,angle)));
    const corners=shape.length;
    const [dark,body,light,flash]=paints;
    m.face(layers[0],dark,id,[0,-1,0]);
    for(let j=1;j<layers.length;j++) {
      const a=layers[j-1],b=layers[j];
      for(let i=0;i<corners;i++){
        const n=(i+1)%corners;
        let ink=levels[j][2] ?? body;
        if(sides===4 && i%2===1) ink=light;
        const f=[a[i],b[i],b[n],a[n]];
        if(sides===4 && i%2===0 && j===2) {
          const core=join(a[i],b[n],.57);
          m.face([a[i],b[i],core],tone(ink,.9),id);
          m.face([b[i],b[n],core],ink,id);
          m.face([b[n],a[n],core],tone(ink,1.08),id);
          m.face([a[n],a[i],core],tone(ink,.81),id);
        }else m.face(f,tone(ink,.85+((i*13)%7)*.042),id);
      }
    }
    const top=layers.at(-1),center=place([lean[0],h+.015,lean[1]],...xyz,angle);
    for(let i=0;i<corners;i++)m.face([top[(i+1)%corners],top[i],center],tone(i%4===0?flash:light,.89+i*.016),id);
  }

  function calcite(m,x,z) {
    const amber=[0x653919,0xba7f3b,0xffdd9d,0xffeece];
    const cream=[0x6e6a5d,0xb8a97f,0xebd4ae,0xffefda];
    for(const [u,v,w,h,a,ink] of [[-.32,-.13,.53,.73,.25,amber],[.16,-.14,.59,.94,.1,cream],
      [-.18,.215,.45,.501,.29,cream],[.19,.27,.255,.30,.05,amber],[-.45,.2,.19,.227,.31,amber]]){
      prism(m,'calcite',[x+u,.315,z+v],4,h,w,a,[[0,.85,ink[0]],[.055,1],[.66,1],[.68,.99,ink[2]],
        [.71,1],[.85,1],[.87,.99,ink[2]],[.953,1],[1,.91,ink[3]]],ink,[h*.312,-h*.194]);
    }
  }

  function fluorite(m,x,z) {
    const jade=[0x0c3c35,0x12ae8e,0x56deb1,0xabf0cc];
    const violet=[0x271a56,0x6238b4,0xae74ff,0xdabadf];
    const blue=[0x16285f,0x3566bc,0x67c0eb,0xb7d5ff];
    for(const [u,v,w,a,ink,up] of [[-.18,-.1,.765,.26,violet,0],[.24,-.235,.508,-.25,jade,.091],
      [.245,.15,.565,-.19,blue,0],[-.268,.25,.454,.38,jade,0],[-.453,-.203,.303,.19,blue,.264],
      [.027,-.183,.38,.33,jade,.59],[.406,.29,.285,.16,violet,.231],[.063,.425,.204,.11,violet,0]]){
      prism(m,'fluorite',[x+u,.314+up,z+v],4,w,w,a,[[0,.9,ink[0]],[.034,1],[.749,1],
        [.785,1,ink[2]],[.881,1],[.958,1,ink[0]],[1,.907,ink[3]]],ink,[0,0]);
    }
  }

  function corundum(m,x,z) {
    const ruby=[0x530a17,0xb50023,0xe25160,0xffb591];
    const garnet=[0x570b22,0x9f1431,0xeb6237,0xffc785];
    for(const [u,v,w,h,a,ink] of [[-.11,-.111,.38,1.17,.24,ruby],[.299,.124,.235,.744,.17,garnet],
      [-.327,.233,.216,.53,.1,garnet],[.026,.39,.155,.447,.55,ruby],[.339,-.32,.20,.427,.47,ruby]]){
      prism(m,'corundum',[x+u,.314,z+v],6,h,w,a,[[0,.79],[.17,.98,ink[0]],[.37,1.05],
        [.39,1.044,ink[2]],[.54,1.05],[.567,1.04,ink[0]],[.699,1],[.733,.975,ink[2]],
        [.76,.963],[.874,.889],[.934,.74,ink[2]],[.968,.693],[1,.56,ink[3]]],ink,[0,0]);
    }
  }

  function diamond(m,x,z) {
    const id='diamond';
    const pale=[0x92d6f6,0x2e6bae,0xfafeff,0x66adcf,0x8ca1cc,0xb6bdeb,0xffefca];
    const corner=(i,y,w)=>[x+Math.cos(i*tau/4+.37)*w,y,z+Math.sin(i*tau/4+.37)*w];
    const a=count(4,i=>corner(i,.37,.065)),b=count(4,i=>corner(i,.893,.616));
    const c=count(4,i=>corner(i,.943,.616)),d=count(4,i=>corner(i,1.487,.052));
    m.face(d,0xffffff,id,[0,1,0]);
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      m.face([b[i],c[i],c[j],b[j]],0xf3ffff,id);
      // Mirror-like facets subdivide each of the eight broad faces of the rough crystal.
      for(const side of [-1,1]){
        const [lo,hi]=side<0?[b,a]:[c,d];
        const cycle=side>0?[lo[i],hi[i],hi[j],lo[j]]:[lo[j],hi[j],hi[i],lo[i]];
        const [l,t,u,r]=cycle;
        const centroid=join(join(t,u,.5),join(l,r,.5),.642);
        centroid[1]+=side*.035;
        const edges=[l,join(l,t,.5),t,u,join(u,r,.52),r,join(r,l,.52)];
        for(let k=0;k<edges.length;k++){
          const paint=side===1?pale[(k+2*i)%7]:tone(pale[(i+3*k)%7],k%3?.66:.9);
          const l=edges[k],r=edges[(k+1)%edges.length];
          const inner=join(join(l,r,.49),centroid,.43);
          inner[1]+=side*.009;
          m.face([l,r,inner],tone(paint,.97),id);
          m.face([r,centroid,inner],tone(paint,1.14),id);
          m.face([centroid,l,inner],tone(paint,k%2?.84:1.04),id);
        }
      }
    }
    m.column(x,z,[[.315,.18],[.338,.199],[.46,.147]],0xfac877,id,10);
  }

  function compassRose(m,x,z) {
    const top=.071;
    const loc=(a,r,y=top)=>[x+Math.cos(a)*r,y,z+Math.sin(a)*r];
    m.column(x,z,[[.034,.478],[.052,.46]],0xb58848,null,32);
    m.column(x,z,[[.052,.43],[.06,.43]],0x143747,null,32);
    for(let i=0;i<32;i++) {
      const a=tau*i/32;
      const r=i%4===0?.37:.406;
      m.face([loc(a-.023,.425),loc(a+.023,.425),loc(a,r)],0xecbe6e,null,[0,1,0]);
    }
    for(let i=0;i<8;i++) {
      const a=tau*i/8;
      const tip=loc(a,i%2?.245:.366), hub=loc(a,0,.134);
      for(let side of [-1,1]) {
        const corner=loc(a+side*Math.PI/8,.121);
        const points=[tip,hub,corner];
        m.face(side>0?points:points.reverse(),side<0?0xb37f3c:0xf1c97e);
      }
    }
    m.column(x,z,[[.112,.079],[.149,.064],[.168,.025]],0x69d8cf,null,8);
  }

  function tray() {
    const m=new Model(-.129,.611,{talc:'limestone',calcite:'crystal',fluorite:'crystal',corundum:'crystal',diamond:'crystal'});
    plinth(m,7.1,4.64);
    compassRose(m,-2.42,-.99);
    compassRose(m,2.42,-.99);
    for(const [id,x,z,shape,y] of [['talc',-1.94,.903,talc,.824],['calcite',0,.903,calcite,.91],
      ['fluorite',1.94,.903,fluorite,.98],['corundum',-1,-.99,corundum,1.28],['diamond',1,-.99,diamond,1.27]]){
      const mineral=minerals[id];
      mount(m,x,z,id,mineral.hardness);
      shape(m,x,z);
      m.part(id,id[0].toUpperCase()+id.slice(1),'Mohs rank '+mineral.hardness+'. '+ mineral.texture,[x,y,z+.23],{yaw:-.29,pitch:.385});
    }
    return m;
  }

  window.artifactArtists={tray,rosetta,stele};
})();
