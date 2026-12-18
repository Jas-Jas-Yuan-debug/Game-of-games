(() => {
  'use strict';

  const TAU = 2 * Math.PI;
  const { minerals } = window.rockLessons;
  const join = (a, b, f) => a.map((coordinate, index) => coordinate + (b[index] - coordinate) * f);

  function tone(color, factor) {
    const channel = (shift) => Math.min(255, Math.round(((color >> shift) & 255) * factor));
    return (channel(16) << 16) | (channel(8) << 8) | channel(0);
  }

  function place(point, x, y, z, angle) {
    const [u, v, w] = point;
    return [x + u * Math.cos(angle) + w * Math.sin(angle), y + v,
      z + w * Math.cos(angle) - u * Math.sin(angle)];
  }

  class StudyModel {
    constructor(yaw, pitch, finishes) {
      this.view = { yaw, pitch };
      this.faces = [];
      this.parts = [];
      this.finishes = finishes;
    }

    part(id, name, note, anchor, view = this.view) {
      this.parts.push({ id, name, note, anchor, view });
    }

    face(points, color, part = null, direction = null, finish = null) {
      const [a, b, c] = points;
      const [ux, uy, uz] = b.map((value, i) => value - a[i]);
      const [vx, vy, vz] = c.map((value, i) => value - a[i]);
      const normal = direction ?? [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const length = Math.hypot(...normal);
      if (length > 0.00001) {
        this.faces.push({ points, color, part, finish, normal: normal.map((value) => value / length) });
      }
    }

    box(x, y, z, width, height, depth, color, part, angle = 0) {
      const a = width / 2, b = height / 2, c = depth / 2;
      const points = [[-a,-b,-c],[a,-b,-c],[a,b,-c],[-a,b,-c],
        [-a,-b,c],[a,-b,c],[a,b,c],[-a,b,c]].map((point) => place(point, x, y, z, angle));
      const sides = [[0,3,2,1], [4,5,6,7], [0,1,5,4], [3,7,6,2], [1,2,6,5], [0,4,7,3]];
      sides.forEach((side) => this.face(side.map((i) => points[i]), color, part));
    }

    rings(rings, color, part, varied = false, finish = null) {
      const sides = rings[0].length;
      this.face(rings[0], color, part, [0,-1,0], finish);
      for (let level = 1; level < rings.length; level++) {
        const lower = rings[level - 1], upper = rings[level];
        for (let i = 0; i < sides; i++) {
          const next = (i + 1) % sides;
          const shade = varied ? tone(color, 0.91 + ((i * 7 + level * 11) % 9) * 0.019) : color;
          this.face([lower[i], upper[i], upper[next], lower[next]], shade, part, null, finish);
        }
      }
      this.face([...rings.at(-1)].reverse(), color, part, [0,1,0], finish);
    }

    column(x, z, profile, color, part, sides = 14, angle = 0) {
      const rings = profile.map(([y, width, depth = width]) =>
        Array.from({ length: sides }, (_, i) => {
          const angleAt = angle + i * TAU / sides;
          return [x + Math.cos(angleAt) * width, y, z + Math.sin(angleAt) * depth];
        }));
      this.rings(rings, color, part, sides <= 12);
    }

    stone(x, base, z, width, height, depth, color, part, angle = 0, taper = 0.93, roughness = 0, finish = null) {
      const outline = [[-.38,-.5],[.38,-.5],[.5,-.37],[.5,.35],[.37,.5],[-.36,.5],[-.5,.36],[-.5,-.37]];
      const levels = roughness ? [[0,.89],[.10,1],[.37,.98],[.66,taper],[.88,taper*.94],[1,taper*.83]] :
        [[0,.87],[.15,1],[.82,taper],[1,taper*.83]];
      const rings = levels.map(([level, scale], row) => outline.map(([u,v], i) => {
        const offset = Math.sin(i*4.9+row*2.4+x*7+z*3)*roughness;
        return place([(u * scale + offset) * width, height * level, (v * scale - offset * .64) * depth],
          x, base, z, angle);
      }));
      this.rings(rings, color, part, true, finish);
    }

    slab(profile, x, y, z, thickness, color, part, angle = 0) {
      const front = profile.map(([u,v]) => place([u,v,0], x,y,z,angle));
      const back = profile.map(([u,v]) => place([u,v,-thickness], x,y,z,angle));
      const normal = [Math.sin(angle),0,Math.cos(angle)];
      this.face(front, color, part, normal);
      this.face([...back].reverse(), tone(color, .85), part, normal.map((v) => -v));
      for (let i = 0; i < front.length; i++) {
        const next = (i + 1) % front.length;
        this.face([front[i], back[i], back[next], front[next]], tone(color, .89 + (i % 4) * .035), part);
      }
    }
  }

  function rectangle(width, height) {
    return [[-width / 2,0],[width / 2,0],[width / 2,height],[-width / 2,height]];
  }

  function arch(width, height, pointed = false) {
    const radius = width / 2;
    const shift = pointed ? radius * .86 : 0;
    const edge = radius + shift;
    const peak = Math.sqrt(edge * edge - shift * shift);
    const rise = pointed ? Math.min(height*.44,radius*.93) : radius;
    return [[-radius,0],[radius,0], ...Array.from({ length: 17 }, (_, index) => {
      const x = Math.cos(Math.PI * index / 16) * radius;
      const curve = Math.sqrt(Math.max(0,edge * edge - (Math.abs(x) + shift) ** 2));
      return [x,height - rise + rise * curve / peak];
    })];
  }

  function flatStroke(model, points, width, color, part, origin, angle = 0) {
    const [x,y,z] = origin;
    const normal = [Math.sin(angle),0,Math.cos(angle)];
    for (let i = 1; i < points.length; i++) {
      const [ax,ay] = points[i-1], [bx,by] = points[i];
      const length = Math.hypot(bx-ax,by-ay);
      const dx = (ay-by) * width / (length*2), dy = (bx-ax) * width / (length*2);
      model.face([[ax+dx,ay+dy],[ax-dx,ay-dy],[bx-dx,by-dy],[bx+dx,by+dy]]
        .map(([u,v]) => place([u,v,0],x,y,z,angle)),color,part,normal);
    }
  }

  function stand(model, width, depth, top = 0x514359) {
    model.stone(0,-.31,0,width,.17,depth,0x292438,null,0,1.02);
    model.stone(0,-.151,0,width*.987,.041,depth*.987,0x877063,null,0,1.04);
    model.stone(0,-.119,0,width*.976,.119,depth*.976,top,null,0,1.02);
  }

  function pyramid() {
    const m = new StudyModel(-.39,.29,{ blocks:'limestone', casing:'marble', entrance:'limestone' });
    stand(m, 6.4, 6.4, 0xa08458);
    const courses = 17;
    const height = 3.65;
    const square = (width, y) => {
      const a = width / 2;
      return [[-a,y,-a],[a,y,-a],[a,y,a],[-a,y,a]];
    };
    for (let course = 0; course < courses; course++) {
      const low = height * course / courses;
      const high = height * (course + 1) / courses;
      const bottom = square(5.75 * (1 - low / height) + .025, low);
      const top = square(5.75 * (1 - high / height) + .025, high);
      for (let side = 0; side < 4; side++) {
        const next = (side + 1) % 4;
        const stones = Math.max(1, 11 - Math.floor(course * .61));
        m.face([bottom[side],top[side],top[next],bottom[next]], 0x907952, 'blocks');
        const joints = [0, ...Array.from({length:stones-1}, (_, i) =>
          (i + 1 + (course % 2 ? .32 : -.13) + Math.sin(i*2.7+course)*.087) / stones), 1];
        for (let stone = 0; stone < stones; stone++) {
          const u = joints[stone] + .003, v = joints[stone+1] - .003;
          const casing = side === 2 && course < 4 && stone < 3;
          const part = casing ? 'casing' : 'blocks';
          const color = tone(casing ? 0xeadab1 : 0xcdb589, .90 + ((stone * 7 + course * 3 + side) % 12) / 90);
          // The outer points sit a little above the joints, following the slope of the pyramid.
          const edge = (a, b, f, dy) => {
            const [x,y,z] = join(a, b, f);
            return [x * 1.007, y + dy, z * 1.007];
          };
          const corners = [edge(bottom[side],bottom[next],u,.005), edge(top[side],top[next],u,-.005),
            edge(top[side],top[next],v,-.005), edge(bottom[side],bottom[next],v,.005)];
          const cut = casing ? .032 : .13;
          const face = corners.flatMap((a, i) => {
            const b = corners[(i+1)%4];
            return [join(a,b,cut),join(b,a,cut)];
          });
          m.face(face,color,part);
        }
      }
    }
    const entrance = (profile, color, lift) => m.face(profile.map(([x,y]) =>
      [x,y,(5.75 * (1 - y / height) + .025) / 2 + lift]),color,'entrance');
    entrance([[.16,.64],[.75,.64],[.75,.96],[.45,1.23],[.16,.96]],0xbb9d70,.029);
    entrance([[.24,.69],[.67,.69],[.67,.96],[.45,1.15],[.24,.96]],0x725741,.036);
    entrance([[.32,.70],[.59,.70],[.59,.99],[.32,.99]],0x35282d,.044);
    m.part('blocks', 'Limestone blocks', 'Khufu’s pyramid was built largely from limestone. The courses get narrower as they rise.', [-.28,1.98,1.31]);
    m.part('casing', 'Outer casing', 'A facing of fine limestone once gave the pyramid a smooth exterior. The pale patch shows where an outer casing would sit.', [1.74,.58,2.47]);
    m.part('entrance', 'Entrance', 'An opening on the north side leads into the pyramid’s passages. This model shows its position on a sloping face.', [.45,.87,2.20], { yaw: .01, pitch: .13 });
    return m;
  }

  function obsidian() {
    const m = new StudyModel(-.32,.20,{ glass:'glass', edge:'glass', stem:'glass' });
    stand(m, 3.55, 2.15, 0x574052);
    m.stone(0,0,-.14,2.45,.20,1.19,0x4a302c);
    m.box(0,.43,-.09,.52,.53,.23,0x574135);
    const outline = [[-.45,.51], [.43,.51], [.41,.95], [.71,1.03], [1.02,1.28], [.82,1.70],
      [.48,2.40], [.18,3.01], [.06,3.51], [-.23,2.99], [-.54,2.34], [-.91,1.59], [-1.07,1.21], [-.64,1.0], [-.42,.92]];
    const rim = (sign) => outline.map(([x,y], i) => [x,y,.17 + sign * (.034 + (i % 3) * .018)]);
    const front = rim(1), back = rim(-1);
    for (const sign of [1,-1]) {
      const outside = sign === 1 ? front : back;
      const inside = outline.map(([x,y], i) => [x * .43, 1.75 + (y - 1.75) * .59, .17 + sign * (.20 + (i * 7 % 8) * .016)]);
      const peak = [.04,1.72,.17 + sign * .34];
      function facet(points, color, part) {
        m.face(sign === 1 ? points : [...points].reverse(), color, part);
      }
      for (let i = 0; i < outline.length; i++) {
        const next = (i + 1) % outline.length;
        const part = outline[i][1] < 1.02 && outline[next][1] < 1.07 ? 'stem' : 'edge';
        const scoop = join(join(outside[i],outside[next],.45),join(inside[i],inside[next],.59),.46);
        scoop[2] -= .034 * sign;
        facet([outside[i],outside[next],scoop],tone(0x586077,.68+(i*3%13)*.05),part);
        facet([outside[next],inside[next],scoop],tone(0x364150,.76+(i*2%13)*.05),part);
        facet([inside[next],inside[i],scoop],tone(0x34394f,.78+(i*5%13)*.049),part);
        facet([inside[i],outside[i],scoop],tone(0x465064,.79+(i*5%11)*.057),part);
        const chip = join(peak,join(inside[i],inside[next],.5),.57);
        chip[2] += (i%3-1)*.037 * sign;
        facet([inside[i],inside[next],chip],tone(0x393f53,.79+(i*3%11)*.064),'glass');
        facet([inside[next],peak,chip],tone(0x444c64,.81+(i*5%14)*.042),'glass');
        facet([peak,inside[i],chip],tone(0x393f52,.91+(i*5%9)*.047),'glass');
      }
    }
    for (let i = 0; i < outline.length; i++) {
      const next = (i + 1) % outline.length;
      m.face([front[i], back[i], back[next], front[next]], 0x3d4756, 'edge');
    }
    m.part('glass','Volcanic glass','Obsidian hardens so quickly that crystals have little time to form. Its surface can catch light like dark glass.', [0,1.82,.52]);
    m.part('edge','Flaked edge','This study model shows the thin, sharp edge and curved fracture surfaces characteristic of chipped obsidian.', [.65,2.02,.25], { yaw: .42,pitch:.12 });
    m.part('stem','Stem','The narrower end shows where a point of this form could be attached to a handle or shaft.', [-.36,.74,.28]);
    return m;
  }

  function inscribedRows(model, part, x, z, firstY, rows, width, step, color, style) {
    for (let row = 0; row < rows; row++) {
      const spacing = style === 'pictures' ? .17 : .12;
      const count = Math.floor(width / spacing);
      for (let column = 0; column < count; column++) {
        const u = x - width / 2 + column * spacing + .04;
        const v = firstY - row * step;
        const variation = (row * 3 + column * 5) % 4;
        const h = step * (.24 + variation * .10);
        const w = spacing * .55;
        if (style === 'wedges') {
          model.face([[u,v,z],[u+w,v+h*.39,z],[u,v+h*.81,z]],tone(color,.87+variation*.047),part);
          if (variation % 3 !== 0) {
            model.face([[u+w*.15,v+h*.83,z],[u+w*.62,v+h*.15,z],[u+w*.47,v+h*.93,z]],
              tone(color,.76),part);
          }
        } else if (style === 'pictures') {
          const glyphs = [[[0,0],[.34,.7],[.70,.86],[1,.58],[.64,.33],[.46,-.06]],
            [[0,0],[0,.93],[.76,.93],[.76,0],[0,0]],
            [[0,.47],[.30,.86],[.64,.76],[1,.35],[.55,.26],[0,.47]],
            [[0,.16],[.20,.67],[.58,.16],[.83,.77]]];
          flatStroke(model,glyphs[variation].map(([a,b]) => [a*w,b*h]),.012,color,part,[u,v,z]);
        } else if (style === 'greek') {
          const glyphs = [[[0,0],[.42,.94],[.86,0]],[[.89,.9],[0,.9],[.46,.5],[0,0],[.95,0]],
            [[0,0],[0,.91],[.86,.91],[.86,0]],[[0,0],[0,.88],[.92,.88],[.92,0],[0,0]]];
          flatStroke(model,glyphs[variation].map(([a,b]) => [a*w,b*h]),.009,color,part,[u,v,z]);
        } else {
          flatStroke(model,[[0,0],[w*.41,h*.29],[w*.65,h],[w*.9,h*.30]],.009,color,part,[u,v,z]);
        }
      }
    }
  }

  function hammurabi() {
    const m = new StudyModel(-.26,.16,{ basalt:'basalt', relief:'basalt', writing:'basalt' });
    stand(m, 3.45, 2.08, 0x675443);
    m.stone(0,0,0,2.58,.19,1.3,0x79685b,null,0,1);
    const profile = [[-1.14,.17],[1.07,.17],[1.02,2.80],[.98,3.34],[.74,3.65],[.34,3.83],
      [-.23,3.87],[-.63,3.73],[-.97,3.49],[-1.08,3.13]];
    m.slab(profile,0,0,.38,.76,0x414045,'basalt');
    m.slab(arch(1.84,1.12),0,2.40,.391,.022,0x36333e,'relief');
    const seated = [[-.38,0],[.33,0],[.19,.22],[.20,.47],[.05,.67],[-.18,.68],[-.30,.43],[-.16,.28],[-.35,.15]];
    const standing = [[-.22,0],[.25,0],[.18,.43],[.20,.57],[.12,.69],[-.10,.68],[-.17,.55]];
    m.slab(seated,.42,2.42,.49,.09,0x727078,'relief');
    m.column(.42,.44,[[3.02,.073],[3.11,.095],[3.23,.075]],0x858088,'relief',10);
    m.stone(.57,2.42,.46,.39,.22,.21,0x605d66,'relief');
    m.slab(standing,-.45,2.42,.5,.1,0x77747c,'relief');
    m.column(-.46,.44,[[3.05,.07],[3.13,.095],[3.25,.068]],0x868189,'relief',10);
    m.slab([[-.12,0],[.33,.15],[.37,.24],[.12,.17],[-.14,.11]],-.28,2.83,.51,.07,0x828089,'relief');
    m.column(.43,.443,[[3.19,.095],[3.22,.115],[3.267,.083],[3.30,.092],[3.35,.04]],0x9a8b88,'relief',12);
    flatStroke(m,[[-.19,0],[.20,.03],[.27,.22],[.26,.46]],.034,0x99929a,'relief',[.40,2.46,.497]);
    flatStroke(m,[[-.15,0],[.05,.09],[.19,.27],[.13,.38]],.030,0x524b55,'relief',[-.46,2.48,.505]);
    m.slab(rectangle(1.71,.036),0,2.34,.410,.032,0x898084,'relief');
    inscribedRows(m,'writing',0,.400,2.23,20,1.74,.091,0xaba29a,'wedges');
    m.part('basalt','Basalt stele','This rounded pillar is carved from dark basalt, a rock formed from cooled lava. The original stands about 2.25 metres tall.', [-.98,1.78,.30]);
    m.part('relief','Relief at the top','The original relief shows Hammurabi standing before Shamash, the sun god. These raised figures mark that panel in the study model.', [.09,3.01,.57]);
    m.part('writing','Cuneiform','The collection of judgments is written with wedge-shaped signs. The marks in this model show their arrangement and texture.', [.14,1.27,.424]);
    return m;
  }

  function tajMahal() {
    const m = new StudyModel(-.30,.32,{ dome:'marble', arch:'marble', minarets:'marble',
      platform:'marble', pool:'water' });
    const marble = 0xe8e1d0;
    stand(m,7.5,8.1,0x60835e);
    m.box(0,.15,-.76,6.68,.31,5.77,0xd0c6b5,'platform');
    m.box(0,.34,-.76,6.53,.14,5.61,marble,'platform');
    m.box(0,1.39,-.76,3.44,2.01,3.44,marble,'arch');
    m.box(0,2.40,-.76,3.53,.075,3.53,0xe8dcca,'arch');
    m.box(0,2.48,-.76,3.62,.065,3.62,0xd9d1c2,'arch');
    m.box(0,2.52,-.76,3.57,.035,3.57,marble,'arch');
    for (let side = 0; side < 4; side++) {
      const angle = side * Math.PI / 2;
      const x = Math.sin(angle) * 1.743, z = -.76 + Math.cos(angle) * 1.743;
      const onWall = (shape, left, height, lift, color) => {
        const [u,y,v] = place([left,height,lift],x,.43,z,angle);
        m.slab(shape,u,y,v,.029,color,'arch',angle);
      };
      onWall(arch(1.83,1.84,true),0,0,0,0x8e776f);
      onWall(arch(1.75,1.79,true),0,0,.018,0xebe0c7);
      onWall(arch(1.57,1.67,true),0,0,.031,0xb2a59e);
      onWall(arch(1.28,1.51,true),0,0,.048,0x544f5d);
      const grille = place([0,.10,.059],x,.43,z,angle);
      for (let bar = -4; bar <= 4; bar++) {
        const u = bar * .113;
        flatStroke(m,[[u,0],[u,.52]],.013,0x968e90,'arch',grille,angle);
      }
      flatStroke(m,[[-.54,.22],[.54,.22]],.018,0x887d82,'arch',grille,angle);
      for (const a of [-1.18,1.18]) {
        onWall(arch(.56,.96,true),a,.11,.014,0xc5b7ab);
        onWall(arch(.43,.84,true),a,.11,.025,0x857d84);
        onWall(arch(.54,.63,true),a,1.17,.012,0xc7b9a9);
        onWall(arch(.37,.50,true),a,1.18,.024,0x8c8086);
        const trim = place([a,1.02,.044],x,.43,z,angle);
        flatStroke(m,[[-.25,.04],[-.16,.10],[0,.04],[.16,.10],[.25,.04]],.018,0x89706b,'arch',trim,angle);
      }
      for (const a of [-1.63,1.63]) onWall(rectangle(.082,1.94),a,0,.025,0xece0c9);
    }
    m.column(0,-.76,[[2.49,.90],[2.52,.99],[2.568,.99],[2.60,.91],[2.71,.91],[2.755,.97],
      [2.82,1.06],[2.93,1.16],[3.03,1.22],[3.15,1.245],[3.27,1.233],[3.39,1.186],
      [3.52,1.10],[3.64,.988],[3.73,.87],[3.81,.73],[3.90,.55],[4.01,.34],[4.12,.208],
      [4.21,.128],[4.30,.053]],marble,'dome',36);
    m.column(0,-.76,[[4.265,.065],[4.30,.106],[4.35,.062],[4.40,.053],[4.43,.073],[4.47,.057],
      [4.52,.032],[4.63,.013]],0xe2ba76,'dome',16);
    for (const x of [-1.25,1.25]) {
      for (const z of [-2.01,.49]) {
        m.column(x,z,[[2.52,.36],[2.57,.39],[2.62,.33]],marble,'dome',16);
        for (let i = 0; i < 6; i++) {
          const angle = i*TAU/6;
          m.box(x+Math.sin(angle)*.25,2.76,z+Math.cos(angle)*.25,.068,.29,.068,marble,'dome',angle);
        }
        m.column(x,z,[[2.89,.33],[2.92,.39],[2.95,.39],[2.98,.27],[3.04,.30],[3.13,.29],
          [3.21,.22],[3.30,.12],[3.39,.029]],marble,'dome',18);
      }
    }
    for (const x of [-2.86,2.86]) {
      for (const z of [-3.06,1.55]) {
        m.column(x,z,[[.38,.275],[.47,.275],[.50,.25],[.54,.25],[.58,.21],[1.25,.169],
          [1.29,.204],[1.32,.242],[1.39,.24],[1.43,.218],[1.48,.16],[2.32,.132],[2.35,.165],
          [2.38,.207],[2.45,.21],[2.51,.157],[2.55,.124],[2.90,.119],[2.94,.177],[2.98,.207],
          [3.03,.207],[3.10,.152],[3.18,.135],[3.29,.097],[3.36,.034]],marble,'minarets',18);
      }
    }
    for (let step = 0; step < 3; step++) {
      m.box(0,.055+step*.056,2.24-step*.13,1.27-step*.08,.11,.26,0xd6c3ad,'platform');
    }
    m.box(0,.07,3.06,1.07,.11,1.86,0xd3bca7,'platform');
    m.box(0,.132,3.09,.85,.022,1.64,0x428f9d,'pool');
    for (let i = 0; i < 9; i++) {
      m.box(.10*Math.sin(i*3),.143,2.42+i*.157,.17+i*.038,.007,.022,
        i%2 ? 0x84c3c9 : 0x67a9b2,'pool');
    }
    m.part('dome','Marble dome','The curved main dome rises above the mausoleum. The light stone used extensively at the Taj Mahal is polished marble.', [-.18,3.68,.12]);
    m.part('arch','Main arch','A tall recessed arch frames the entrance. Fine bands around the arch suggest the marble inlay framing the opening.', [.15,1.58,1.05], { yaw: -.03,pitch:.13 });
    m.part('minarets','Four minarets','A slender tower stands at each corner of the raised platform. Rotate the model to compare the four positions.', [2.86,2.55,1.67]);
    m.part('platform','Marble platform','The marble platform lifts the tomb and the four minarets above the garden.', [1.39,.39,1.92], { yaw: -.24,pitch:.42 });
    m.part('pool','Reflecting pool','The pool follows the central garden axis and mirrors the monument’s white marble façade.', [0,.18,3.50], { yaw: -.22,pitch:.49 });
    return m;
  }
  function carvedHead(model, x, bottom, z, width, height, figure, color) {
    const rows = 22, columns = 24;
    const profiles = [
      {jaw:.70,brow:.11,nose:.28,hair:.11}, {jaw:.65,brow:.087,nose:.26,hair:.14},
      {jaw:.80,brow:.083,nose:.34,hair:.064}, {jaw:.56,brow:.146,nose:.30,hair:.095},
    ];
    const profile = profiles[figure];
    const bump = (u,v,a,b,wide,tall) => Math.exp(-(((u-a)/wide) ** 2 + ((v-b)/tall) ** 2));
    const vertices = Array.from({ length: rows + 1 }, (_, row) => {
      const v = 2 * row / rows - 1;
      return Array.from({ length: columns + 1 }, (_, column) => {
        const u = 2 * column / columns - 1;
        const outline = Math.sqrt(1 - (.87 * v) ** 2) * (.86 + v*.12 + (v < -.22 ? profile.jaw*.15 : 0));
        const eye = bump(Math.abs(u),v,.37,.20,.23,.10);
        const brow = bump(Math.abs(u),v,.36,.38,.27,.12);
        const nose = bump(u,v,0,.08,.19,.42) * profile.nose + bump(u,v,0,-.15,.24,.14) * .16;
        const lips = bump(u,v,0,-.38,.46,.085) * .06;
        const jaw = bump(u,v,0,-.73,.61,.28) * (figure === 3 ? .22 : .087);
        const hair = bump(u,v,.08,.71,.81,.18)*profile.hair;
        const moustache = figure === 2 ? bump(Math.abs(u),v,.30,-.275,.23,.088)*.095 : 0;
        const glasses = figure === 2 ? bump(Math.abs(u),v,.35,.19,.31,.14)*.047 : 0;
        const raised = .32 * (1 - u*u) * Math.sqrt(1 - (.91 * v) ** 2) + nose + lips + jaw + hair +
          profile.brow*brow - .108*eye + moustache + glasses;
        return [x + u * width / 2 * outline, bottom + height * row / rows, z + raised];
      });
    });
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < columns; col++) {
        const shade = row >= rows - 3 ? .91 : figure === 3 && row < 6 ? .93 : .975 + ((row * 13 + col) % 7) * .007;
        const p = [vertices[row][col],vertices[row][col + 1],vertices[row + 1][col + 1],vertices[row + 1][col]];
        model.face(p,tone(color,shade),'faces');
      }
    }
  }

  function rushmore() {
    const m = new StudyModel(-.16,.20,{ faces:'granite', outcrop:'granite', debris:'granite' });
    stand(m,7.6,4.8,0x596750);
    m.stone(0,0,-.13,7.05,.64,3.8,0x83776c,'outcrop');
    m.stone(-.07,.40,-.61,6.54,1.53,3.08,0xb4a491,'outcrop',.035,.92,.04);
    const ridges = [
      [-2.46,-.65,1.5,3.25,.12],[-1.74,-.45,1.71,3.83,-.15],[-.71,-.49,1.57,3.77,.15],
      [.34,-.59,1.50,3.63,-.13],[1.39,-.53,1.62,3.43,.1],[2.49,-.61,1.45,3.13,-.24],
    ];
    for (const [i,[x,z,w,h,a]] of ridges.entries()) {
      m.stone(x,.36,z,w,h,2.72,tone(0xb4a797,.90+i*.021),'outcrop',a,.83,.054);
    }
    const figures = [[-1.96,1.49,.74,1.11,2.15],[-.78,1.68,.71,1.03,1.88],
      [.35,1.37,.69,.96,1.82],[1.46,1.34,.68,.99,1.96]];
    for (const [i,[x,y,z,w,h]] of figures.entries()) {
      m.stone(x,y-.40,z-.38,w * 1.36,.67,.86,0xbeb09e,'outcrop',i*.08-.12,.94,.045);
      carvedHead(m,x,y,z,w,h,i,tone(0xe0d0b8,1-i*.034));
    }
    for (let i = 0; i < 16; i++) {
      const x = -2.9 + 5.75 * i / 15, z = 1.42 + Math.sin(i * 2.3) * .23;
      m.stone(x,.0,z,.35 + (i % 3) * .18,.21 + (i % 5) * .085,.44,
        tone(0x9c8875,.9+(i%7)*.026),'debris',i*.41);
    }
    m.part('faces','Four carved faces','The relief shows Washington, Jefferson, Theodore Roosevelt, and Lincoln. The profiles in this study model are simplified.', [-.75,2.91,1.46], { yaw: .0,pitch:.10 });
    m.part('outcrop','Granite outcrop','The stone behind and between the portraits belongs to the same natural granite mountain. The faces were carved into it.', [2.55,2.45,.78]);
    m.part('debris','Rock at the base','Carving removed rock from the mountain. The smaller shapes at the base help show how much larger the solid outcrop is.', [-1.76,.44,1.62]);
    return m;
  }

  function petra() {
    const m = new StudyModel(-.22,.22,{ layers:'sandstone', facade:'sandstone', door:'sandstone', pavilion:'sandstone' });
    stand(m,7.15,4.35,0xba865f);
    const stone = 0xde9b72;
    for (let row = 0; row < 9; row++) {
      const y = row * .49;
      const color = tone(0xbd795d,.86 + (row * 5 % 8) * .037);
      m.stone(-2.55,y,-.42,2.06+(row%3)*.17,.58,2.74+(row%3)*.12,color,'layers',-.04,.93,.028);
      m.stone(2.53,y,-.44,2.00+(row%3)*.15,.58,2.59,color,'layers',.10,.93,.034);
      m.box(0,y+.25,-.93,4.70,.50,1.17,tone(color,.92),'layers');
    }
    m.box(0,1.87,.07,3.63,3.73,.47,stone,'facade');
    m.box(0,.10,.66,3.70,.19,1.03,0xd6a184,'facade');
    m.box(0,.29,.56,3.56,.14,.79,stone,'facade');
    m.slab(rectangle(.99,1.42),0,.35,.337,.035,0x784530,'door');
    m.slab(rectangle(.78,1.25),0,.36,.366,.07,0x342331,'door');
    m.box(0,1.64,.46,1.20,.15,.25,0xe6a885,'door');
    m.box(0,1.715,.48,1.36,.047,.28,0xf0bb95,'door');
    for (const x of [-1.56,-.97,-.56,.56,.97,1.56]) {
      m.column(x,.52,[[.34,.14],[.41,.14],[.45,.127],[.49,.105],[.53,.101],[1.84,.088],
        [1.91,.103],[1.95,.123],[1.99,.123],[2.02,.148],[2.08,.143],[2.12,.14]],
        tone(stone,1.13),'facade',16);
      for (const a of [-1,-.5,0,.5,1]) {
        const u = x+a*.072, v = .52+Math.sqrt(.101**2-(a*.072)**2);
        flatStroke(m,[[0,0],[0,1.24]],.009,0xa96853,'facade',[u,.56,v]);
      }
    }
    m.box(0,2.14,.43,3.83,.25,.55,0xe2a17b,'facade');
    m.box(0,2.205,.48,3.90,.042,.55,0xf6c099,'facade');
    m.box(0,2.104,.47,3.83,.029,.55,0x97604e,'facade');
    m.slab([[-1.38,0],[1.39,0],[0,.56]],0,2.26,.64,.17,0xd48d66,'facade');
    m.slab([[-1.56,0],[1.56,0],[1.5,.12],[0,.74],[-1.49,.12]],0,2.24,.68,.13,0xf0b592,'facade');
    for (const x of [-1.17,1.17]) {
      m.box(x,3.31,.31,1.29,1.18,.36,0xc38967,'pavilion');
      m.column(x,.59,[[2.79,.125],[3.61,.088],[3.70,.138],[3.82,.138]],0xe8ab86,'pavilion',10);
      m.slab([[-.60,0],[.59,0],[-.60,.42]],x,3.78,.59,.16,0xe6a984,'pavilion',x < 0 ? 0 : .04);
    }
    m.column(0,.53,[[2.77,.54],[3.42,.54],[3.55,.64],[3.66,.61],[3.99,.26],[4.05,.056]],0xe9a985,'pavilion',18);
    for (let i = 0; i < 8; i++) {
      const angle = i * TAU / 8;
      m.column(Math.sin(angle)*.554,.53+Math.cos(angle)*.554,[[2.80,.065],[2.91,.057],
        [3.34,.052],[3.43,.075],[3.49,.09]],0xf0bc95,'pavilion',10);
    }
    m.column(0,.53,[[4.01,.08],[4.10,.153],[4.21,.12],[4.28,.057]],0xe8a77e,'pavilion',12);
    m.part('layers','Sandstone layers','The bands in the cliff formed from layers of sediment. Rotate the model to follow them behind the carved front.', [-2.48,2.78,.79]);
    m.part('facade','Rock-cut façade','The Nabataeans carved the front into the sandstone cliff. Its columns and triangular pediment stand out from the cut face.', [-1.01,2.34,.75]);
    m.part('door','Carved doorway','The dark doorway opens into a chamber cut into the rock. Its edge makes the depth of the excavation visible.', [-.05,.99,.52], { yaw: -.01,pitch:.08 });
    m.part('pavilion','Upper pavilion','The round upper pavilion and carved urn give the Treasury a distinctive silhouette above the lower pediment.', [.15,3.67,1.05]);
    return m;
  }

  function machuPicchu() {
    const m = new StudyModel(-.42,.44,{ terraces:'granite', walls:'granite', steps:'granite' });
    stand(m,7.0,6.0,0x656548);
    const levels = [
      [0,.20,6.30,4.94], [-.14,.03,6.12,4.45], [-.25,-.14,5.83,3.91],
      [-.50,-.34,5.40,3.38], [-.71,-.57,4.74,2.89], [-.87,-.78,4.17,2.44],
    ];
    for (const [i, [center, z, width, depth]] of levels.entries()) {
      const y = .04 + i * .295;
      m.stone(center,y,z,width,.31,depth,tone(0xa49883,.89 + (i%4)*.027),'terraces',-.02);
      m.stone(center,y+.28,z,width * .97,.045,depth * .98,tone(0x809b57,.91+i*.025),'terraces',-.02,1,0,'turf');
      const stones = 12 - i;
      for (let row = 0; row < 2; row++) {
        for (let j = 0; j < stones - row; j++) {
          const x = center - width*.40 + (j + row*.51) * width*.80 / (stones-1);
          const shade = .91 + ((j*3+row*4+i)%9)*.024;
          const low = y+.054+row*.099, front = z+depth*.505, half = width*.39/stones;
          m.face([[x-half,low+.017,front],[x-half*.82,low,front],[x+half*.79,low,front],
            [x+half,low+.024,front],[x+half*.80,low+.088,front],[x-half*.74,low+.094,front]],
            tone(0xb0a495,shade),'terraces');
          m.face([[x-half*.74,low+.094,front],[x+half*.80,low+.088,front],
            [x+half*.83,low+.098,front-.038],[x-half*.76,low+.105,front-.038]],
            tone(0xb0a495,shade*1.10),'terraces');
        }
      }
      if (i < 5) {
        for (let stair = 0; stair < 3; stair++) {
          m.box(.62-i*.11,.115+y+stair*.082,z+depth*.51-stair*.15,.45,.16,.243,0xb5a28b,'steps');
          m.box(.62-i*.11,.194+y+stair*.082,z+depth*.51-stair*.15,.47,.020,.248,0xcab9a1,'steps');
        }
      }
    }
    const structures = [
      [-2.06,1.83,-1.12,.88,.49],[-1.00,1.83,-1.45,.98,.58],[.13,1.83,-1.28,.90,.50],
      [-1.84,1.83,-.24,.80,.46],[-.77,1.83,-.35,.86,.55],[.44,1.53,-.10,.89,.53],
      [-1.82,1.23,.81,.78,.48],[1.30,.94,.93,.98,.60],
    ];
    for (const [x,y,z,w,height] of structures) {
      const d = .72, c = .104;
      m.box(x,y+height/2,z-d/2,w,height,c,0xbeb5a1,'walls');
      m.box(x-w/2,y+height/2,z,c,height,d,0xc2b8a0,'walls');
      m.box(x+w/2,y+height/2,z,c,height,d,0xb3aa98,'walls');
      for (const sign of [-1,1]) {
        const jamb = [[w/2,0],[w*.24,0],[w*.155,height],[w/2,height]].map(([u,v]) => [u*sign,v]);
        m.slab(jamb,x,y,z+d/2,c,0xc8bda9,'walls');
        for (let row = 1; row < 5; row++) {
          const lineY = height*row/5;
          const edge = w*(.24-.085*row/5);
          flatStroke(m,[[sign*edge,lineY],[sign*w*.49,lineY]],.010,0x81776c,'walls',[x,y,z+d/2+.007]);
          flatStroke(m,[[-d*.45,lineY],[d*.45,lineY]],.009,0x84786d,'walls',
            [x+sign*(w/2+c/2+.003),y,z],sign*Math.PI/2);
        }
      }
      m.slab([[-w*.55,0],[w*.55,0],[0,height*.68]],x,y+height,z-d*.34,.10,0xbcb09a,'walls');
    }
    m.part('terraces','Terrace walls','The retaining walls hold level surfaces against a steep Andean ridge. Follow the repeated steps from bottom to top.', [-1.62,.91,1.55]);
    m.part('walls','Fitted granite walls','Inca stoneworkers shaped local granite blocks for buildings and walls. Look for rooms and the narrower tops of some doorways.', [-.78,2.22,.02]);
    m.part('steps','Stone stairs','Stairways connect different levels on the slope. Trace them from the lower terraces toward the rooms.', [.62,.55,2.04]);
    return m;
  }

  function stonehenge() {
    const m = new StudyModel(-.42,.48,{ sarsens:'sandstone', lintels:'limestone', bluestones:'granite',
      heel:'sandstone', joint:'limestone' });
    m.column(0,0,[[-.29,3.62,4.04],[-.16,3.80,4.27],[0,3.72,4.15]],0x778058,null,36);
    const ring = 2.44;
    const sarsen = 0xb2a48a;
    const ringPoints = Array.from({ length: 18 }, (_, i) => {
      const angle = i * TAU / 18;
      return [Math.sin(angle) * ring, Math.cos(angle) * ring, angle];
    });
    for (let i = 0; i < ringPoints.length; i++) {
      if ([0,1,6,13].includes(i)) continue;
      const [x,z,angle] = ringPoints[i];
      const h = [4,9,14].includes(i) ? .45 : 1.40;
      m.stone(x,0,z,.48+(i%3)*.046,h,.58,tone(sarsen,.88+(i%7)*.03),'sarsens',angle,.89,.073);
    }
    for (const i of [2,7,10,11,15,16]) {
      const [x1,z1] = ringPoints[i], [x2,z2] = ringPoints[(i+1)%18];
      m.stone((x1+x2)/2,1.39,(z1+z2)/2,1.08,.32,.56,0xb8ac92,'lintels',Math.atan2(z1-z2,x2-x1),1.03,.026);
    }
    for (const [x,z,angle,h] of [[-1.04,-.41,-.72,2.20],[.03,-1.18,.02,2.51],[1.04,-.38,.76,2.12]]) {
      for (const side of [-1,1]) {
        const [px,,pz] = place([side*.42,0,0],x,0,z,angle);
        m.stone(px,0,pz,.53,h,.67,0xbaad92,'sarsens',angle + side*.06,.86,.064);
      }
      m.stone(x,h-.045,z,1.45,.39,.66,0xcebea0,'lintels',angle,.97,.031);
    }
    for (let i = 0; i < 10; i++) {
      const angle = i*TAU/10+.16;
      m.stone(Math.sin(angle)*1.55,0,Math.cos(angle)*1.55,.26,.39+(i%4)*.12,.33,
        tone(0x81919a,.85+(i%5)*.06),'bluestones',angle,.92,.08);
    }
    m.stone(.65,0,3.35,.70,1.32,.64,0xab9c7e,'heel',.24,.68,.11);
    const [tenonX,tenonZ] = ringPoints[5];
    m.column(tenonX,tenonZ,[[1.37,.139],[1.46,.125],[1.54,.082],[1.55,.056]],0xd4c5a9,'joint',12);
    m.part('sarsens','Sarsen uprights','The largest stones are sarsen, a hard sandstone. Notice the uprights in the outer ring and the taller pairs inside it.', [-1.71,1.50,.67]);
    m.part('lintels','Lintels','A lintel lies horizontally across uprights. Two uprights and a lintel form a trilithon.', [.04,2.77,-.86]);
    m.part('bluestones','Bluestones','These smaller stones form settings within the larger sarsen ring. The name covers several types of rock.', [-.53,.54,1.47]);
    m.part('heel','Heel Stone','This large unshaped sarsen sits beyond the entrance. At midsummer, the Sun rises near it when seen from inside the monument.', [.69,1.14,3.7], { yaw: .14,pitch:.39 });
    m.part('joint','Stone joint','The raised knob, called a tenon, fits into a hole cut into the underside of a lintel. It helps keep the stones in place.',
      [tenonX,1.54,tenonZ], {yaw:.70,pitch:.45});
    return m;
  }

  function rosetta() {
    const m = new StudyModel(-.23,.17,{ stone:'granite', hieroglyphs:'granite', demotic:'basalt', greek:'basalt' });
    stand(m,3.68,2.50,0x534655);
    m.stone(0,0,.00,2.47,.25,1.36,0x615443,null,0,1);
    const outline = [[-.95,.22],[.91,.23],[1.07,.54],[1.04,1.18],[1.02,1.64],[.90,2.16],[.91,2.85],[.87,3.49],
      [.68,3.43],[.57,3.38],[.45,3.18],[.24,3.06],[-.05,2.92],[-.22,2.84],[-.43,2.59],
      [-.67,2.44],[-.82,2.12],[-1.06,1.86],[-1.07,1.53],[-1.11,.62]];
    m.slab(outline.map(([x,y]) => [x*1.048,(y-1.76)*1.007+1.76]),0,0,.338,.69,0x6a625b,'stone');
    m.slab(outline,0,0,.37,.053,0x575452,'stone');
    const regions = [
      ['greek',[[-.95,.31],[.88,.31],[.98,.57],[.98,1.12],[-1.05,1.12],[-1.05,.59]],1.04,8,1.80,.093,'greek'],
      ['demotic',[[-1.04,1.13],[.98,1.13],[.96,1.61],[.90,1.98],[-1.02,1.98]],1.90,8,1.83,.097,'demotic'],
      ['hieroglyphs',[[-.91,2.00],[.89,2.00],[.84,2.78],[.82,3.22],[.20,2.94],[-.51,2.55]],2.51,4,1.23,.147,'pictures'],
    ];
    for (const [i,[part,profile,top,rows,width,step,style]] of regions.entries()) {
      m.face(profile.map(([x,y]) => [x,y,.382]), tone(0x57524d,1+i*.044), part,[0,0,1]);
      inscribedRows(m,part,i===2?.09:0,.390,top,rows,width,step,i===1 ? 0xb4a994 : 0xbeb29f,style);
    }
    flatStroke(m,[[-.90,.29],[-.91,.62],[-.98,.86],[-.99,1.01]],.025,0x85786d,'stone',[0,0,.401]);
    flatStroke(m,[[.89,1.93],[.83,2.09],[.88,2.31]],.025,0x8b7c6e,'stone',[0,0,.401]);
    m.part('stone','Granodiorite slab','The surviving stone is a thick, broken piece of granodiorite. Turn the model to examine the uneven outline and depth.', [1.00,1.61,-.06], { yaw:.77,pitch:.21 });
    m.part('hieroglyphs','Upper band','Ancient Egyptian hieroglyphs use picture-shaped signs. Some of those signs stand for sounds. The marks in the model show where this script appears on the stone.', [.39,2.68,.418]);
    m.part('demotic','Middle band','Demotic was a widely used script for writing Egyptian. This band has a more flowing appearance.', [-.44,1.62,.417]);
    m.part('greek','Lower band','The lower section is in ancient Greek. Comparing the same decree across the scripts gave scholars clues to the hieroglyphs.', [.41,.76,.417]);
    return m;
  }

  function mineralTray() {
    const m = new StudyModel(-.16,.64,{ talc:'limestone', calcite:'crystal', fluorite:'crystal',
      corundum:'crystal', diamond:'crystal' });
    stand(m,7,4.4,0x755539);
    m.box(0,.14,0,6.33,.24,3.82,0x3d354d);
    const layout = {
      talc: [-1.92,.93,0xabc3a4], calcite: [0,.93,0xf0e9d4], fluorite: [1.92,.93,0x7ea98d],
      corundum: [-.96,-.96,0xbc526b], diamond: [.96,-.96,0xbbd8e9],
    };
    for (const [id,[x,z,color]] of Object.entries(layout)) {
      m.stone(x,.22,z,1.62,.12,1.54,0x554760,id,0,1);
      m.part(id,id[0].toUpperCase() + id.slice(1),
        'Mohs rank ' + minerals[id].hardness + '. ' + minerals[id].texture,[x,.80,z+.24]);
      switch (id) {
        case 'talc':
          for (let i = 0; i < 10; i++) {
            m.stone(x+Math.sin(i*1.9)*.13,.33+i*.054,z,1.15-i*.057,.067,.94-i*.047,
              tone(color,.82+i*.034),id,i*.09,.96,.032);
          }
          break;
        case 'calcite': {
          const low = [[-.41,.33,-.36],[.37,.33,-.27],[.45,.33,.3],[-.31,.33,.42]];
          const high = low.map(([u,y,v]) => [u+.22,y+.70,v-.16]);
          const edges = [low,.08,.23,.52,.68,.81,high].map((layer) => typeof layer === 'number' ?
            low.map((point,i) => join(point,high[i],layer).map((value,axis) =>
              axis === 1 ? value : value*(1+.013*Math.cos(layer*30)))) : layer);
          m.rings(edges.map((ring) => ring.map(([u,y,v]) => [u+x,y,v+z])),color,id,true);
          break;
        }
        case 'fluorite':
          m.box(x-.18,.69,z,.66,.72,.65,color,id,.2);
          m.box(x+.27,.55,z+.20,.53,.47,.51,0x988ebf,id,-.24);
          m.box(x+.24,.70,z-.23,.40,.62,.37,0x8eb8a1,id,.31);
          m.box(x-.28,.98,z+.19,.34,.25,.33,0x9aafab,id,.20);
          m.box(x+.43,.45,z+.42,.27,.22,.28,0x907ead,id,-.24);
          break;
        case 'corundum':
          m.column(x,z,[[.33,.30],[.42,.38],[.52,.40],[.73,.39],[.76,.40],[.97,.36],[1.04,.34],[1.20,.23]],color,id,6,.19);
          m.column(x+.37,z+.17,[[.33,.20],[.42,.23],[.80,.19],[.91,.1]],0xca6879,id,6,.23);
          break;
        case 'diamond':
          m.column(x,z,[[.33,.024],[.71,.555],[.74,.59],[.79,.553],[1.19,.061],[1.22,.024]],color,id,4,.20);
          break;
      }
    }
    return m;
  }

  const builders = {
    pyramid, point: obsidian, stele: hammurabi, taj: tajMahal, rushmore, petra,
    machu: machuPicchu, stonehenge, rosetta, tray: mineralTray,
  };
  window.artTools = {Model:StudyModel, tone, join, place, rectangle, arch, flatStroke, stand, inscribedRows, carvedHead};
  const models = new Map();
  window.exhibitModels = {
    get(id) {
      if (!models.has(id)) {
        const build = window.monumentArtists?.[id] ?? window.terrainArtists?.[id] ??
          window.artifactArtists?.[id] ?? builders[id];
        models.set(id, build());
      }
      return models.get(id);
    },
  };
})();
