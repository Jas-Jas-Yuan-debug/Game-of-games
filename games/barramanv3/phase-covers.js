'use strict';

const PhaseCovers = (() => {
  const portraits = new Map();
  function prepare(design) {
    if (design.ultimate || portraits.has(design.id)) return;
    const image = new Image();
    image.src = WinterArt.imagePath('phase-'+design.id);
    portraits.set(design.id,image);
  }
  const titles = {
    scalar:['MAXIMUM','MAGNITUDE'],vector:['ARROW','STORM'],
    inertia:['UNSTOPPABLE','PLOW'],plot:['CHART','OVERLOAD'],
    friction:['GRINDING','CLAWS'],force:['PISTON','KING'],
    gravity:['DEEP FREEZE','ORBIT'],momentum:['RUNAWAY','EXPRESS'],
    apeman:['NUCLEUS','UNLEASHED'],roygbiv:['FULL','SPECTRUM']
  };
  function draw(c,design) {
    const p=clamp(1-boss.transform/boss.transformDuration,0,1);
    const ease=x=>1-(1-clamp(x,0,1))**3;
    const open=reduced?1:Math.min(ease(p/.21),ease((1-p)/.17));
    if (open<=0) return;
    const accent=design.color;
    const h=183*open;
    const xShift=reduced?0:1-ease(p/.29);
    const edge=s=>[[-6,305+s*h],[966,230+s*h]];
    c.save();
    c.fillStyle='rgba(2,7,21,'+.8*open+')';c.fillRect(0,0,960,540);
    c.save();c.beginPath();c.moveTo(...edge(-1)[0]);c.lineTo(...edge(-1)[1]);
    c.lineTo(...edge(1)[1]);c.lineTo(...edge(1)[0]);c.closePath();c.clip();
    const g=c.createLinearGradient(420,80,920,400);
    g.addColorStop(0,'#060c23');g.addColorStop(.64,'#0d1b39');g.addColorStop(1,'#030817');
    c.fillStyle=g;c.fillRect(0,0,960,540);
    Art.glow(c,735,210,375,accent);
    c.fillStyle='#05092194';c.fillRect(0,0,960,540);
    for(let i=0;i<48;i++) {
      const y=51+i*9,x=355+((reduced?0:p*1330)+i*273)%820;
      Art.line(c,[[x,y],[x+190,y-15]],accent+(i%3?'36':'73'),1+i%4);
    }
    const image=portraits.get(design.id);
    const wide=design.secret;
    const end=wide?590:545;
    c.save();c.beginPath();c.moveTo(0,0);c.lineTo(end+72,0);c.lineTo(end-72,540);c.lineTo(0,540);c.closePath();c.clip();
    if (image?.naturalWidth) {
      const zoom=reduced?1:1+(p-.3)*.058;
      const w=(wide?638:625)*zoom;
      const height=w*image.naturalHeight/image.naturalWidth;
      const left=(end-w)/2-280*xShift;
      c.translate(left,284-height/2-(wide?0:7));
      if(wide)c.transform(1,-.077,0,1.22,0,-9);
      c.drawImage(image,0,0,w,height);
    } else WinterArt.boss(c,selected,{x:265,y:276,dir:1},0,true);
    c.restore();
    const blade=[[end+72,0],[end-72,540]];
    Art.line(c,blade,'#051328',14);Art.line(c,blade,accent,5);
    const center=wide?769:744;
    c.translate(center+460*xShift,258);c.rotate(-.077);
    c.textAlign='center';c.textBaseline='alphabetic';c.lineJoin='round';
    const limit=wide?302:345;
    Art.poly(c,[[-137,-124],[154,-124],[143,-91],[-148,-91]],accent,null);
    c.font='900 19px system-ui';c.fillStyle='#071426';
    c.fillText(design.name.toUpperCase()+'   /   PHASE  02',3,-101,270);
    let y=-8;
    for (const word of titles[design.id]) {
      c.font='italic 1000 '+(word.length>8?68:word.length>6?77:92)+'px Arial, sans-serif';
      c.lineWidth=10;c.strokeStyle='#060d22';
      c.strokeText(word,0,y,limit);
      c.fillStyle=y<0?'#fff9ec':accent;c.fillText(word,0,y,limit);
      y+=86;
    }
    if (boss.pilots) {
      c.fillStyle='#ffffff';c.font='900 15px system-ui';
      c.fillText('HIT ANY PILOT  /  SHARED HEALTH',0,117,limit);
    }
    c.restore();
    for(const side of [-1,1]) {
      Art.line(c,edge(side),accent,9);
      Art.line(c,edge(side),'#fff7d7',2);
    }
    c.restore();
  }
  return {prepare,draw};
})();
