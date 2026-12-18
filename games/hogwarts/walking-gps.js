// Bearings increase clockwise from screen north. World +Z points down the map.
const bearing=(a,b)=>Math.atan2(b[0]-a[0],a[2]-b[2]);
const wrap=radians=>Math.atan2(Math.sin(radians),Math.cos(radians));

export function turnsAlong({pts,lengths}) {
  const turns=[];
  for(let i=1;i<pts.length-1;i++){
    let before=i-1,after=i+1;
    while(before>0&&lengths[i]-lengths[before]<4)before--;
    while(after<pts.length-1&&lengths[after]-lengths[i]<4)after++;
    const angle=wrap(bearing(pts[i],pts[after])-bearing(pts[before],pts[i]));
    if(Math.abs(angle)<Math.PI/5)continue;
    const action=Math.abs(angle)>2.65?'Double back':angle>0?'Turn right':'Turn left';
    const turn={at:lengths[i],action,angle},last=turns.at(-1);
    if(last&&last.action===action&&turn.at-last.at<5){
      if(Math.abs(angle)>Math.abs(last.angle))turns[turns.length-1]=turn;
    }else turns.push(turn);
  }
  return turns;
}

export function nextInstruction(active,progress,gap,angle) {
  if(gap>6)return 'Rejoin the path in '+Math.ceil(gap)+' m';
  if(Math.cos(angle)<-0.65)return 'Turn around to face the path';
  const turn=active.turns.find(cue=>cue.at>=progress-.5);
  if(turn){
    const metres=Math.ceil(turn.at-progress);
    return turn.action+(metres<=3?' here':' in '+metres+' m');
  }
  return 'Continue to '+active.label;
}

export class WalkingGPS {
  constructor(canvas,bounds,image){
    this.canvas=canvas;this.ctx=canvas.getContext('2d');this.bounds=bounds;this.image=image;
  }
  draw(player,heading,route,point,index){
    const c=this.canvas,ctx=this.ctx,w=c.clientWidth,h=c.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(devicePixelRatio||1,2);
    if(c.width!==Math.round(w*ratio)||c.height!==Math.round(h*ratio)){
      c.width=Math.round(w*ratio);c.height=Math.round(h*ratio);
    }
    ctx.setTransform(c.width/w,0,0,c.height/h,0,0);
    const scale=w/105,cx=w/2,cy=h/2,b=this.bounds;
    const x=wx=>cx+(wx-player[0])*scale,y=wz=>cy+(wz-player[2])*scale;
    ctx.fillStyle='#e4ede3';ctx.fillRect(0,0,w,h);
    if(this.image.complete&&this.image.naturalWidth){
      ctx.drawImage(this.image,x(b.minX),y(b.minZ),(b.maxX-b.minX)*scale,(b.maxZ-b.minZ)*scale);
    }
    const paintRoute=()=>{
      ctx.beginPath();ctx.moveTo(x(point[0]),y(point[2]));
      for(let i=index;i<route.pts.length;i++){const p=route.pts[i];ctx.lineTo(x(p[0]),y(p[2]));}
    };
    ctx.lineJoin=ctx.lineCap='round';
    paintRoute();ctx.strokeStyle='#ffffff';ctx.lineWidth=8;ctx.stroke();
    ctx.strokeStyle='#096960';ctx.lineWidth=5;ctx.stroke();
    if(Math.hypot(point[0]-player[0],point[2]-player[2])>3){
      ctx.save();ctx.setLineDash([3,4]);ctx.strokeStyle='#452f1e';ctx.lineWidth=2;
      ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(x(point[0]),y(point[2]));ctx.stroke();ctx.restore();
    }
    const end=route.pts.at(-1),ex=x(end[0]),ey=y(end[2]);
    ctx.fillStyle='#fff5ce';ctx.strokeStyle='#27372a';ctx.lineWidth=2;
    ctx.beginPath();ctx.rect(ex-4,ey-4,8,8);ctx.fill();ctx.stroke();
    ctx.beginPath();ctx.arc(cx,cy,15,0,Math.PI*2);ctx.fillStyle='#285fb333';ctx.fill();
    ctx.save();ctx.translate(cx,cy);ctx.rotate(heading);
    ctx.beginPath();ctx.moveTo(0,-10);ctx.lineTo(7,7);ctx.lineTo(0,4);ctx.lineTo(-7,7);ctx.closePath();
    ctx.strokeStyle='#fff';ctx.lineWidth=4;ctx.stroke();ctx.fillStyle='#153d71';ctx.fill();ctx.restore();
    ctx.font='bold 10px sans-serif';ctx.fillStyle='white';ctx.beginPath();ctx.arc(14,14,10,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#203a3b';ctx.fillText('N',10,18);
  }
}
