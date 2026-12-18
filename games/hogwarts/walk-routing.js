// Project the player's feet onto the surveyed trail. Starting on an edge allows
// either end to win, including when the closest trails cross on different floors.
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
const length=pts=>pts.slice(1).reduce((s,p,i)=>s+distance(p,pts[i]),0);

export class WalkNetwork {
  constructor(data,approach){
    this.approach=approach;
    this.data=data;
    this.adjacent=new Map(Object.keys(data.nodes).map(id=>[id,[]]));
    for(const {from,to,points} of data.edges){
      const cost=length(points);
      this.adjacent.get(from).push({to,points,cost});
      this.adjacent.get(to).push({to:from,points:[...points].reverse(),cost});
    }
  }
  nearest(position){
    const candidates=[];
    for(const edge of this.data.edges){
      for(let i=1;i<edge.points.length;i++){
        const a=edge.points[i-1],b=edge.points[i];
        const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
        const fraction=((position[0]-a[0])*dx+(position[1]-a[1])*dy+(position[2]-a[2])*dz)/(dx*dx+dy*dy+dz*dz||1);
        const t=Math.max(0,Math.min(1,fraction)),p=[a[0]+dx*t,a[1]+dy*t,a[2]+dz*t];
        const gap=distance(position,p);
        candidates.push({edge,i,p,gap});
        if(t>0)candidates.push({edge,i,p:a,gap:distance(a,position)});
        if(t<1&&i===edge.points.length-1)candidates.push({edge,i,p:b,gap:distance(b,position)});
      }
    }
    const tried=new Set();
    for(const candidate of candidates.sort((a,b)=>a.gap-b.gap)){
      const cell=candidate.p.map(co=>Math.floor(co/3)).join(',');
      if(tried.has(cell))continue;
      tried.add(cell);
      const approach=this.approach?this.approach(position,candidate.p):[candidate.p];
      if(approach)return {...candidate,approach};
    }
    return null;
  }
  route(key,position){
    const end=this.data.destinations[key];
    if(!end)return null;
    const sources=[];
    if(position){
      const match=this.nearest(position);
      if(!match)return null;
      const {edge,i,approach}=match;
      sources.push([edge.from,[...approach,...edge.points.slice(0,i).reverse()]],[edge.to,[...approach,...edge.points.slice(i)]]);
    }else sources.push(['mainGate',[this.data.nodes.mainGate]]);
    const pending=new Set(this.adjacent.keys()),costs=new Map(),previous=new Map();
    for(const [id,points] of sources){
      const cost=length(points);
      if(cost<(costs.get(id)??Infinity)){costs.set(id,cost);previous.set(id,{points});}
    }
    while(pending.size){
      let current,min=Infinity;
      for(const id of pending)if((costs.get(id)??Infinity)<min){current=id;min=costs.get(id);}
      if(current===end||current===undefined)break;
      pending.delete(current);
      for(const edge of this.adjacent.get(current)){
        const cost=min+edge.cost;
        if(cost>=(costs.get(edge.to)??Infinity))continue;
        costs.set(edge.to,cost);previous.set(edge.to,{id:current,points:edge.points});
      }
    }
    if(!previous.has(end))return null;
    const segments=[];
    for(let id=end;id!==undefined;){const step=previous.get(id);segments.unshift(step.points);id=step.id;}
    const pts=[],lengths=[];
    for(const segment of segments)for(const p of segment){
      const d=pts.length?distance(pts.at(-1),p):0;
      if(!pts.length||d>.001){pts.push(p);lengths.push((lengths.at(-1)||0)+d);}
    }
    return {pts,lengths,length:lengths.at(-1)};
  }
}
