const centers={
  castle:[-25,10],hall:[-124,6],tower:[-79,7],viaduct:[-34,65],bridge:[-53,-211],boathouse:[-69,168],
  greenhouses:[125,-207],pitch:[293,-276],hut:[-259,-230],owlery:[-405,-404],
  willow:[37,-312],forest:[-249,-398],lake:[-238,165]
};
const $=id=>document.getElementById(id);
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));

export class GroundsMap {
  constructor(bounds,locations,railway,onTravel,footpaths,campus,onPlatform) {
    this.campus=campus;this.footpaths=footpaths;this.bounds=bounds;this.locations=locations;this.railway=railway;this.selected='castle';
    this.markers=new Map();this.dialog=$('map-dialog');this.stage=$('map-stage');
    const canvas=$('rail-line'),ctx=canvas.getContext('2d');
    canvas.width=bounds.width;canvas.height=bounds.height;
    ctx.lineJoin='round';ctx.lineCap='round';
    const path=new Path2D();
    railway.data.points.forEach(([x,,z],i)=>{
      const [u,v]=this.uv(x,z);path[i?'lineTo':'moveTo'](u*canvas.width,v*canvas.height);
    });
    ctx.strokeStyle='#fcf1d2';ctx.lineWidth=12;ctx.stroke(path);
    ctx.strokeStyle='#8d4d3d';ctx.lineWidth=6;ctx.stroke(path);
    ctx.setLineDash([2,8]);ctx.strokeStyle='#e7c79b';ctx.lineWidth=3;ctx.stroke(path);
    const stations=new Set(railway.stations.map(s=>s.id));
    this.walkStopPin=document.createElement('button');this.walkStopPin.type='button';
    this.walkStopPin.className='map-pin station-pin';this.walkStopPin.hidden=true;
    this.stage.append(this.walkStopPin);
    const walkingStops=document.createElement('optgroup');walkingStops.label='Path stations';
    for(const [key,record] of Object.entries(locations)) {
      if(record.railWaypoint){
        const option=document.createElement('option');option.value=key;option.textContent=record.label;walkingStops.append(option);
        continue;
      }
      const button=document.createElement('button');button.className='map-pin'+(stations.has(key)?' station-pin':'');
      button.type='button';button.title=record.label;button.setAttribute('aria-label',record.label);
      button.dataset.mapPlace=key;
      const point=footpaths.data.nodes[footpaths.data.destinations[key]];
      const [x,z]=point?[point[0],point[2]]:centers[key]||[record.ground[0],record.ground[2]];
      this.position(button,x,z);button.onclick=()=>this.select(key);
      this.stage.append(button);this.markers.set(key,button);
      const option=document.createElement('option');option.value=key;option.textContent=record.label;$('map-select').append(option);
    }
    $('map-select').append(walkingStops);
    $('map-select').onchange=e=>this.select(e.target.value);
    $('map-go').onclick=()=>{this.dialog.close();onTravel(this.selected);};
    $('map-close').onclick=()=>this.dialog.close();
    $('map-train').onclick=()=>{
      const s=railway.state,station=railway.stations[s.stopped?s.from:s.to];
      this.select(station.id);
    };
    $('map-platform').onclick=()=>{this.dialog.close();onPlatform(this.selected,Number($('map-rail-line').value));};
    $('map-rail-line').onchange=()=>this.drawLine();
    this.select('castle');
  }
  uv(x,z) {const b=this.bounds;return [(x-b.minX)/(b.maxX-b.minX),(z-b.minZ)/(b.maxZ-b.minZ)];}
  position(el,x,z) {
    const [u,v]=this.uv(x,z);
    el.style.left=(100*clamp(u,.011,.989))+'%';el.style.top=(100*clamp(v,.014,.986))+'%';
    return u>=0&&u<=1&&v>=0&&v<=1;
  }
  select(key) {
    const stationInfo=this.campus.stations.get(key);
    this.footpaths.select(key);this.selected=key;
    $('map-platform').hidden=!stationInfo;
    $('map-station-lines').textContent=stationInfo?'Direct departures from '+stationInfo.label:'';
    for(const option of $('map-rail-line').options){
      const line=this.campus.lines[Number(option.value)-1];
      option.textContent=stationInfo?this.campus.departureLabel(key,line.id):line.id+' · '+line.name;
    }
    if(stationInfo && !stationInfo.lines.includes(Number($('map-rail-line').value)))$('map-rail-line').value=stationInfo.lines[0];
    this.drawLine();$('map-select').value=key;
    const station=this.railway.stations.find(s=>s.id===key);
    const location=this.locations[key];
    $('map-go').textContent=location.classroom?'Enter classroom':station?'Go to platform':location.walkOnVisit?'Visit on foot':'Visit viewpoint';
    for(const [id,el] of this.markers)el.setAttribute('aria-pressed',String(id===key));
    const pin=this.markers.get(key)||this.walkStopPin,tag=$('map-tag');
    this.walkStopPin.hidden=pin!==this.walkStopPin;
    if(pin===this.walkStopPin){
      this.position(pin,location.ground[0],location.ground[2]);pin.title=location.label;
      pin.setAttribute('aria-label',location.label);pin.setAttribute('aria-pressed','true');
    }
    tag.textContent=this.locations[key].label;
    const x=parseFloat(pin.style.left);tag.style.left=pin.style.left;tag.style.top=pin.style.top;
    tag.style.setProperty('--label-shift',x>80?'-87%':x<17?'-15%':'-50%');
  }
  drawLine(){
    const line=this.campus.lines[Number($('map-rail-line').value)-1],list=$('map-line-stations');list.replaceChildren();
    const start=line.indices.get(this.selected)??0;
    for(let i=0;i<line.stops.length;i++){
      const s=line.stops[(start+i)%line.stops.length];
      const b=document.createElement('button');b.type='button';b.textContent=this.locations[s.id].label;
      b.setAttribute('aria-pressed',String(this.selected===s.id));b.onclick=()=>this.select(s.id);list.append(b);
    }
  }
  open(key) {this.select(this.locations[key]?key:'castle');this.dialog.showModal();}
  update(player,heading,mode) {
    if(!this.dialog.open)return;
    const inside=this.position($('map-you'),player.x,player.z);
    $('map-you').style.setProperty('--course',heading+'rad');
    $('map-you-key').textContent=mode==='metro'?'You · underground':mode==='classroom'?'You · classroom':mode==='orbit'?'View centre':inside?'You':'You · off map';
    const loco=this.railway.cars[0].root.position;this.position($('map-train'),loco.x,loco.z);
    const state=this.railway.state,stops=this.railway.stations;
    $('map-train-status').textContent=state.stopped
      ?stops[state.from].label+' · departs in '+Math.ceil(state.departsIn)+' s'
      :'To '+stops[state.to].label+' · '+Math.round(Math.abs(state.velocity)*3.6)+' km/h · '+Math.ceil(state.arrivesIn)+' s';
  }
}
