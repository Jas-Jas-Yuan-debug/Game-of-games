'use strict';

// The same original insignia appear in the HUD, practice room and loadout.
// Render each one once, at four times the HUD size, even on low-power devices.
const SkillArt = (() => {
  const cache = new Map();
  const ice = '#e9fcff', white = '#fffdf0', ink = '#0e0c25';
  const hues = ['#ffc440','#48ffcb','#79dfff','#ff79ca','#ff8f42','#ffb658',
    '#c192ff','#ff657b','#ffd04f','#94ceff','#58ffdb'];
  const shades = ['#d94412','#05799b','#2446b1','#a51680','#bd1835','#c7351f',
    '#6630cd','#b21247','#8e4d04','#4340c1','#046892'];
  function icon(index) {
    if (cache.has(index)) return cache.get(index);
    const canvas = document.createElement('canvas');
    canvas.width=canvas.height=192;
    const c=canvas.getContext('2d');
    c.scale(2,2);
    c.lineJoin='round';
    c.lineCap='round';
    const color=hues[index] || '#b7bfda', shade=shades[index] || '#57607d';
    function gradient(a,b,middle) {
      const g=c.createLinearGradient(30,15,65,78);
      g.addColorStop(0,a);
      if (middle) g.addColorStop(.54,middle);
      g.addColorStop(1,b);
      return g;
    }
    const metal=gradient(white,shade,color);
    function paint(path,fill,edge,width=3) {
      if(fill) {c.fillStyle=fill;c.fill(path)}
      if(edge) {c.strokeStyle=edge;c.lineWidth=width;c.stroke(path)}
    }
    const shape=(data,...style)=>paint(new Path2D(data),...style);
    const line=(data,col,width)=>shape(data,null,col,width);
    function orb(x,y,r,fill,edge,width) {
      const p=new Path2D();
      p.arc(x,y,r,0,Math.PI*2);
      paint(p,fill,edge,width);
    }
    function star(x,y,r,col) {
      c.save();c.translate(x,y);c.scale(r,r);
      shape('M0 -1 L.24 -.23 1 0 .24 .22 0 1 -.24 .22 -1 0 -.24 -.23Z',col);
      c.restore();
    }
    // Chamfered enamel bezel and anodised facets.
    const rim='M48 3 81 18 91 51 74 82 48 93 22 82 5 51 15 18Z';
    shape(rim,metal,ink,5);
    shape('M48 3 15 18 5 51 22 82 18 52 25 26Z',white);
    shape('M48 93 74 82 91 51 82 55 68 76Z',color);
    shape('M48 9 76 22 85 50 70 77 48 86 26 77 11 50 20 22Z',gradient(shade,ink,'#1c203b'),ink,2.8);
    line('M14 49 22 24 48 12 74 24',color+'a8',1.8);
    switch(index) {
      case 0: // Golden Burst
        orb(48,48,24,null,'#fb7e27',5);
        shape('M48 10 55 33 76 20 62 41 87 48 62 55 76 76 55 63 48 86 41 63 20 76 34 55 9 48 34 41 20 20 41 33Z',metal,'#ffcc43',2);
        star(48,48,28,white);
        orb(48,48,9,'#fff');
        break;
      case 1: // Vector Shift
        shape('M9 44 49 39 42 18 84 48 42 78 49 57 9 52 30 48Z',metal,ice,3);
        shape('M21 48 H81 L44 76 51 56Z','#1af0be');
        line('M21 32H39 M21 64H39',color,5);
        break;
      case 2: // Ice Guard
        shape('M48 15 75 26 72 51 Q69 66 48 81 Q27 66 24 51 L21 26Z',metal,ice,4);
        shape('M48 20 70 29 66 53 48 75Z','#1753bb');
        line('M48 29V64 M33 38 63 55 M33 55 63 38',ice,5);
        orb(48,46.5,7,'#fff');
        break;
      case 3: // Bar Quake
        line('M15 68H36L41 62 48 78 55 62 60 68H81',ice,3.5);
        for (let j=-2;j<=2;j++) {
          const x=48+j*13, y=18+Math.abs(j)*14;
          shape('M'+(x-5)+' '+y+'h10V61h-10Z',metal);
          line('M'+(x-4)+' '+y+'h8',white,3);
        }
        break;
      case 4: // Grip Line
        shape('M31 65 Q18 54 29 36 Q30 47 38 45 Q34 31 54 14 Q48 34 61 42 L69 31 Q79 55 65 65Z',metal,'#ffb060',3);
        shape('M40 65 Q34 55 49 39 Q50 52 57 55 L54 65Z','#fff8a6');
        line('M20 69H76',white,5);
        line('M38 76H58',color,3);
        break;
      case 5: // Piston Counter
        shape('M25 20 60 20 66 31 25 31Z',metal,white,2);
        shape('M34 32H54V43H34Z',white);
        shape('M22 42H66V54H22Z',metal,white,2);
        line('M72 43Q87 72 41 70H31',color,6);
        shape('M18 69 40 56 40 81Z',white);
        break;
      case 6: // Moon Drop
        shape('M20 57Q24 33 69 14L56 34 80 28 51 73Z',metal);
        orb(40,55,21,'#9550eb',ice,3);
        shape('M49 37A19 19 0 1 0 57 63Q30 67 49 37Z',ice);
        star(58,48,13,white);
        star(28,26,8,color);
        break;
      case 7: // Express Drive
        shape('M12 57 34 29H63L84 57Z',metal,white,3);
        shape('M39 34H59L69 45H30Z',ink);
        line('M46 34V45',white,3);
        orb(39,62,7,ice,ink,3);orb(68,62,7,ice,ink,3);
        line('M10 45H20 M18 34H26 M28 23H45',color,4);
        line('M31 74H65',color,3);
        break;
      case 8: // Electron Orbit
        for (let i=0;i<3;i++) {
          c.save();c.translate(48,48);c.rotate(Math.PI*i/3);
          const p=new Path2D();
          p.ellipse(0,0,34,13,0,0,Math.PI*2);
          paint(p,null,'#fff7c4',3);
          orb(i===1?-34:34,0,5.5,'#58ffe6',ink,1.5);c.restore();
        }
        orb(48,48,9,metal,white,3);
        break;
      case 9: // Prism Link
        shape('M42 17 69 68 15 68Z',metal,ice,4);
        shape('M42 25 41 52 21 64Z',white);
        line('M9 45 38 50 52 46',white,5);
        ['#ff5670','#ffb337','#fff56f','#50ff81','#4df5ff','#797bff','#d566ff'].forEach((col,j)=>{
          line('M52 '+(39+j*2)+'L80 '+(26+j*6),col,4);
        });
        star(49,45,12,white);
        break;
      case 10: // Crystal Vault
        shape('M34 59 34 29 48 10 62 29 62 59 48 78Z',metal,white,3);
        shape('M48 12V74L59 59V31Z','#19b4c2');
        shape('M19 38 34 44 47 74 26 64Z M77 38 62 44 49 74 70 64Z',metal,ice,3);
        line('M24 65 48 80 72 65','#ffbf3c',5);
        star(48,44,18,white);
        break;
      default:
        line('M35 47V37A13 13 0 1 1 61 37V47',color,7);
        shape('M28 42H68V68H28Z',color);
        orb(48,53,5,ink);line('M48 53V60',ink,4);
    }
    cache.set(index,canvas);
    return canvas;
  }

  function update(button,index) {
    const art=button.querySelector('.skill-icon');
    if (art.dataset.icon === String(index)) return;
    art.dataset.icon=index;
    const c=art.getContext('2d');
    c.clearRect(0,0,art.width,art.height);
    c.drawImage(icon(index),0,0,art.width,art.height);
    button.style.setProperty('--core',hues[index] || '#bec4d5');
  }
  function panel(c) {
    const skill=skills[skillIndex], accent=hues[skillIndex] || '#d9d8df';
    const charging=skillCooldown>0;
    const ready=skill && !charging;
    const age=time-skillSwapTime;
    const pop=!reduced && age>=0 && age<.24 ? Math.sin(Math.PI*age/.24) : 0;
    c.save();c.textAlign='left';c.textBaseline='alphabetic';
    c.fillStyle='#fff8e4';c.font='italic 1000 17px system-ui';
    c.fillText('BARRA-MAN',16,19,101);
    c.font='900 13px system-ui';
    c.fillStyle='#615967';c.fillRect(124,8,1,10);c.fillRect(221,8,1,10);
    c.fillStyle=player.dash>0?'#ffcb78':'#99ffd7';
    c.textAlign='center';
    c.fillText(player.dash>0?'DODGE '+player.dash.toFixed(1)+'s':'DODGE READY',173,18,84);
    c.fillStyle='#81fed7';c.textAlign='right';
    c.fillText(Math.ceil(player.hp)+' / 100',283,18,53);
    c.fillStyle='#383544';c.fillRect(16,24,267,10);
    c.fillStyle='#6bffd6';c.fillRect(16,24,267*clamp(player.hp/100,0,1),10);
    c.fillStyle='#131023';for(let i=1;i<10;i++)c.fillRect(16+Math.floor(i*26.7),24,2,10);
    c.fillStyle=accent+'20';c.fillRect(18,39,265,36);
    c.drawImage(icon(skillIndex),12-pop*2,35-pop*2,44+pop*4,44+pop*4);
    c.textAlign='left';c.fillStyle=pop>.5?white:accent;
    c.font='italic 1000 19px system-ui';
    c.fillText(skill ? skill.name.toUpperCase() : 'SKILL LOCKED',59,63,skill?145:122);
    c.font='1000 15px system-ui';c.textAlign='center';
    const x=skill?215:191;
    c.fillStyle=ready?'#87ffce':skill?'#ffca70':'#c8ccd8';
    c.fillRect(x,45,278-x,23);
    c.fillStyle='#141123';
    c.fillText(ready?'READY':skill?(Math.ceil(skillCooldown*10)/10).toFixed(1)+'s':'WIN A CORE',(x+278)/2,62,270-x);
    if(skill) {
      c.fillStyle=charging?'#ffca70':accent;
      c.fillRect(59,72,Math.round(219*clamp(1-skillCooldown/skillCooldownTotal,0,1)),3);
    }
    c.restore();
  }
  return {icon,update,panel};
})();
