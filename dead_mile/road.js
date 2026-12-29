import * as T from './vendor/three/three.module.min.js';
import {Parts} from './mesh.js';

export function paint(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'),width,height);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function landscapeRandom() {
  let seed = 2679;
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

export function sunset(aspect,horizon,mobile,sky,place) {
  return paint(Math.min(3072,Math.round(1024*aspect)),1024,(ctx,w,h) => {
    const random = landscapeRandom();
    const y = horizon*h;
    const width = Math.max(w*(mobile ? 1.48 : 1.2),y*2.7);
    ctx.drawImage(sky.image,(mobile ? .72 : .584)*w-width*.49,0,width,y*1.46);
    const grad = ctx.createLinearGradient(0,0,0,y);
    grad.addColorStop(0,'#1f263391');
    grad.addColorStop(.55,place.sky);
    grad.addColorStop(1,place.fog);
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = grad;
    ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation = 'source-over';
    const haze = ctx.createLinearGradient(0,y*.84,0,y*1.43);
    haze.addColorStop(0,place.fog+'00');
    haze.addColorStop(1,place.fog);
    ctx.fillStyle = haze;
    ctx.fillRect(0,0,w,h);
    const moon = ['rain','forest','snow'].includes(place.id);
    const sx = w*(moon ? .215 : .757), sy = y*(mobile ? 1.07 : .69);
    const color = moon ? '#cbfaff' : '#ffe89c';
    const glow = ctx.createRadialGradient(sx,sy,0,sx,sy,y*.86);
    glow.addColorStop(0,color);
    glow.addColorStop(.21,color+'90');
    glow.addColorStop(1,color+'00');
    ctx.fillStyle = glow;
    ctx.fillRect(0,0,w,h);
    ctx.fillStyle = '#fff9e2';
    ctx.beginPath();
    ctx.arc(sx,sy,y*.115,0,Math.PI*2);
    ctx.fill();
    for (let j=0;j<3;j++) {
      ctx.beginPath();
      ctx.moveTo(0,h);
      for (let x=0;x<=w+6;x+=6) {
        const ridge = .14*Math.sin(x*.019+j*2)+.066*Math.cos(x*.054+j)+random()*.05;
        ctx.lineTo(x,y*(1.15+j*.19+ridge));
      }
      ctx.lineTo(w,h);
      ctx.fillStyle = moon ? '#14274742' : '#56233845';
      ctx.fill();
    }
    const mist = ctx.createLinearGradient(0,y*.62,0,y*1.79);
    mist.addColorStop(0,place.fog+'00');
    mist.addColorStop(1,place.fog);
    ctx.fillStyle = mist;
    ctx.fillRect(0,0,w,h);
  });
}

function asphalt(source,id) {
  const random = landscapeRandom();
  const texture = paint(1024,2048,(ctx,w,h) => {
    ctx.drawImage(source.image,0,0,w,w);
    ctx.drawImage(source.image,0,w,w,w);
    ctx.fillStyle = '#e9d8b7';
    for (const x of [w/3,2*w/3]) {
      for (let i=0;i<4;i++) ctx.fillRect(x-6,i*h/4,12,h/9);
    }
    for (const x of [16,w-24]) ctx.fillRect(x,0,8,h);
    ctx.fillStyle = '#e4a344';
    for (const x of [38,w-46]) ctx.fillRect(x,0,8,h);
    for (let i=0; i<13000; i++) {
      ctx.fillStyle = '#2822224c';
      ctx.fillRect(random()*w,random()*h,random()*5,random()*13);
    }
    for (const x of [88,271,402,615,749,912]) {
      for (let i=0;i<36;i++) {
        ctx.fillStyle = '#100a060b';
        ctx.fillRect(x+random()*32,random()*h-330,random()*8+1,random()*760+30);
      }
    }
    for (let i=0;i<42;i++) {
      const x = random()*w, y = random()*h, angle = random()*Math.PI;
      ctx.beginPath();
      ctx.moveTo(x,y);
      for (let j=1;j<16;j++) {
        ctx.lineTo(x+Math.sin(angle)*j*12+random()*14,y+Math.cos(angle)*j*12+random()*16);
      }
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#bea0803d';
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#241a16ba';
      ctx.stroke();
    }
    const shoulder = ctx.createLinearGradient(0,0,w,0);
    shoulder.addColorStop(0,'#9b7955bb');
    shoulder.addColorStop(.104,'#211d1a00');
    shoulder.addColorStop(.9,'#211d1a00');
    shoulder.addColorStop(1,'#9b7955bb');
    ctx.fillStyle = shoulder;
    ctx.fillRect(0,0,w,h);
    const tint = {desert:'#c6894f',city:'#998d83',snow:'#dcf1fc',mill:'#432720',forest:'#5c7139'}[id];
    if (tint) {
      ctx.fillStyle = tint+(id==='snow' ? 'a8' : '68');
      const spread = id==='snow' ? 184 : 121;
      for (const side of [-1,1]) for (let i=0;i<4600;i++) {
        const edge = random()**3*spread;
        const x = side<0 ? edge : w-edge;
        ctx.fillRect(x,random()*h,random()*19*side,random()*29);
      }
    }
  });
  texture.wrapT = T.RepeatWrapping;
  texture.repeat.y = 5;
  texture.anisotropy = 8;
  return texture;
}

// Блики на мокром асфальте затухают вместе с дорогой в тумане.
function neon() {
  const random = landscapeRandom();
  const map = paint(512,1024,(ctx,w,h) => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0,0,w,h);
    ctx.globalCompositeOperation = 'lighter';
    for (const side of [-1,1]) for (let i=0;i<8;i++) {
      const x = w/2+side*(135+random()*89), y = i*h/8;
      const color = i%2 ? '#0fb5ff' : '#e72b8c';
      const grad = ctx.createRadialGradient(x,0,0,x,0,128);
      grad.addColorStop(0,color+'9c');
      grad.addColorStop(1,color+'00');
      ctx.fillStyle = grad;
      ctx.setTransform(1,0,0,1,0,y);
      ctx.fillRect(0,-128,w,256);
      if (!i) {
        ctx.setTransform(1,0,0,1,0,h);
        ctx.fillRect(0,-128,w,128);
      }
      ctx.resetTransform();
      ctx.fillStyle = color+'58';
      for (let j=0;j<120;j++) {
        const dx = (random()-.5)*random()*84;
        ctx.fillRect(x+dx,(h+y+random()*126-63)%h,2+random()*8,.6+random()*4);
      }
    }
  });
  map.wrapT = T.RepeatWrapping;
  map.repeat.y = 5;
  return map;
}

export function wreck(p, x, z, color) {
  const dark = '#251f1b', metal = '#aea699', glass = '#252f32';
  p.box(dark,x,.35,z,1.94,.39,4.27);
  p.oval(color,x,.687,z,2.38,.685,4.35);
  p.box(color,x,.674,z,2.06,.407,4.386);
  p.box(color,x,.946,z+1.493,1.995,.129,1.425,.087);
  p.box(glass,x,1.255,z+.956,1.849,.757,.064,-.797);
  p.box(glass,x,1.221,z-1.11,1.804,.816,.066,.757);
  p.oval(color,x,1.542,z-.159,2.056,.171,2.135);
  p.box(metal,x,.459,z+2.215,2.111,.165,.173,0,0,-.039);
  for (let j=0;j<4;j++) p.box(dark,x,.623+j*.066,z+2.23,1.1,.048,.048);
  p.box(metal,x,.484,z+2.312,.49,.136,.021,0,0,.097);
  p.box(dark,x,.47,z-2.21,2.104,.157,.157);
  p.box(color,x,.89,z-1.727,2.053,.14,.921,-.044);
  for (let j=0;j<4;j++) p.box(dark,x,.999-j*.005,z+1.585+j*.061,.782,.033,.026);
  for (const dir of [-1,1]) {
    p.rod(dark,[x+dir*.729,1.01,z+1.273],[x+dir*.145,1.128,z+1.151],.031);
    p.box('#ae3128',x+dir*.753,.76,z-2.193,.453,.139,.054);
    p.box('#ffa13a',x+dir*.945,.66,z+2.213,.162,.065,.037);
  }
  for (const s of [-1,1]) {
    p.oval('#cdc3a1',x+s*.79,.79,z+2.199,.415,.212,.12);
    p.box(glass,x+s*.923,1.203,z-.109,.066,.576,1.936,0,0,s*.175);
    p.rod(color,[x+s*1.003,.914,z],[x+s*.885,1.549,z],.085);
    p.oval(color,x+s*1.142,1.086,z+.67,.286,.147,.147);
    p.box(metal,x+s*1.06,.887,z,.033,.049,.248);
    for (const t of [-1,1]) {
      p.rod(color,[x+s*.959,.927,z+t*1.312-.085],[x+s*.88,1.535,z+t*.784-.11],.088);
      p.ring(dark,x+s*1.012,.351,z+t*1.426,.88,.88,.924,0,Math.PI/2);
      p.drum(metal,x+s*1.074,.351,z+t*1.426,.456,.15,.456,0,0,Math.PI/2);
      p.drum(dark,x+s*1.158,.351,z+t*1.426,.314,.026,.314,0,0,Math.PI/2);
    }
  }
}

function boulder(random, detail) {
  const g = new T.DodecahedronGeometry(.5,detail);
  const a = g.attributes.position;
  const seed = random()*10;
  for (let i=0;i<a.count;i++) {
    const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
    const f = 1+.195*Math.sin(x*11+seed)*Math.cos(14*z-y*4)+.158*Math.sin(20*y+z*4);
    a.setXYZ(i,x*f+y*.13,y*f,z*f);
  }
  g.computeVertexNormals();
  // Проекция по основной оси грани убирает растяжение текстуры у полюсов.
  const {normal,uv} = g.attributes;
  for (let i=0;i<a.count;i++) {
    const x = Math.abs(normal.getX(i)), y = Math.abs(normal.getY(i)), z = Math.abs(normal.getZ(i));
    uv.setXY(i, x>z ? a.getZ(i) : a.getX(i), y>Math.max(x,z) ? (x>z ? a.getX(i) : a.getZ(i)) : a.getY(i));
  }
  return g;
}

function roadside(scene, index, random, materials) {
  const p = new Parts(), stones = new Parts(), brush = new Parts();
  const rock = boulder(random,1), stone = boulder(random,0);
  const blade = new T.ConeGeometry(.5,1,3,1,true);
  for (const s of [-1,1]) {
    const x = 6.29*s;
    for (const angle of [-.49,.49]) {
      for (const y of [.465,.655]) p.box('#bcb7ad',x,y+angle*.089,0,.048,.136,24,0,0,angle*s);
    }
    for (let j=-12;j<12;j+=3) {
      p.box('#756c5b',x+.14*s,.331,j,.157,.96,.175);
      p.box('#ffb15e',x+.128*s,.745,j+.096,.128,.081,.017);
    }
    if (index%2===0) {
      p.rod('#6d5943',[s*6.92,0,1.3],[s*6.79,3.8,1.3],.1);
      p.box('#291d22',s*6.8,3.08,1.3,.96,1.1,.084,0,-s*.35,.114);
      for (const dy of [-.24,.15]) for (const a of [-1,1]) {
        p.box('#ffbd48',s*6.8+a*.17,3.05+dy,1.448,.485,.14,.08,0,0,-a*.45);
      }
    }
    const px = s*9.52;
    if (s===(index%2 ? -1 : 1)) {
      if (index===1 || index===4) {
        // Заправка с выцветшей полосой на козырьке.
        const x = s*12.7;
        p.box('#735045',x,4.25,-3,9,.48,10);
        p.box('#d6b989',x,4.31,-3,9.12,.16,10.12);
        for (const dz of [-6.6,.6]) {
          p.box('#c3bca9',x,2,dz,.38,4,.38);
          p.box('#644432',x,.13,dz,5,.31,1.54);
          for (const d of [-1,1]) {
            const bx=x+d*1.67;
            p.box('#aa3726',bx,.83,dz,.79,1.39,.81);
            p.box('#ece3be',bx,1.57,dz,.87,.61,.86);
            p.box('#28272c',bx,1.584,dz+.437,.57,.316,.028);
            p.tube('#2c2322',[[bx+.43,1.54,dz],[bx+.74,.46,dz],[bx+.345,.97,dz]],.045);
          }
        }
      } else {
        const x=s*8.46;
        for (const side of [-1,1]) p.box('#543c34',x+side*1.09,2.7,-5,.133,5.4,.182);
        p.box('#baa77e',x,4.51,-5,3.54,2.36,.162,0,0,s*.081);
        p.box('#225457',x,4.51,-4.91,3.39,2.189,.033,0,0,s*.081);
        for (const d of [-1,1]) p.box('#efd295',x-s*.8+d*.31,4.61,-4.864,.875,.194,.038,0,0,-d*.71);
        p.box('#efd295',x-s*.8,4.31,-4.86,.19,1.27,.048);
        for (let j=0;j<3;j++) p.box('#e2c696',x+s*.74,4.16+j*.32,-4.861,1.18-j*.12,.147,.041);
      }
    }
    p.rod('#614637',[px,-.3,0],[px+.28,7.535,0],.255,.165);
    for (const y of [6.43,7.092]) {
      p.box('#694d37',px+.23,y,0,2.83,.148,.154);
      for (const dir of [-1,1]) {
        const wx = px+.23+dir*1.149;
        p.drum('#534a42',wx,y+.157,0,.127,.258,.127);
        p.tube('#332921',[[wx,y+.27,0],[wx,y-.384,-6],[wx,y-.636,-12],[wx,y-.384,-18],[wx,y+.27,-24]],.016);
      }
    }
    for (let i=0;i<10;i++) {
      const w = 3+random()*14;
      stones.add(rock,'#e1a674',s*(18+random()*28),-.84,random()*24-12,w,w*(.45+random()),w*.944,.08,random()*6,.22);
    }
    for (let i=0;i<29;i++) {
      const width = .18+random()**3*3;
      stones.add(stone,'#c6a579',s*(7+random()*10),-.098,random()*24-12,width,width*.715,width*.854,0,random()*6);
    }
    for (let i=0;i<34;i++) {
      const bx = s*(7+random()*9), z = random()*24-12, h = .2+random()*.83;
      for (let j=0;j<11;j++) {
        const a = random()*Math.PI*2;
        const tilt = .25+random()*.97;
        const d = h*.5*Math.sin(tilt);
        brush.add(blade,j%2 ? '#a48647' : '#796b42',
          bx+Math.cos(a)*d,h*.5*Math.cos(tilt)-.135,z+Math.sin(a)*d,
          .077*h,h,.055*h,new T.Quaternion().setFromEuler(new T.Euler(0,-a,-tilt,'YXZ')));
      }
    }
    if (s === (index%2 ? 1 : -1)) wreck(p,8.52*s,6,index%2 ? '#983423' : '#4e7075');
  }
  const group = new T.Group(), metal = p.mesh(materials.metal), rocks = stones.mesh(materials.rock);
  const grass = brush.mesh(materials.grass);
  grass.castShadow = false;
  group.add(metal,rocks,grass);
  scene.add(group);
  return distance => {
    if (distance===null) {
      group.visible = false;
      for (const mesh of group.children) mesh.geometry.dispose();
      return;
    }
    group.position.z = (distance+120-index*24)%120-96;
    metal.castShadow = rocks.castShadow = Math.abs(group.position.z+10) < 30;
    group.visible = group.position.z > -84;
    grass.visible = group.position.z > -45;
  };
}

function pine() {
  const g = new T.ConeGeometry(.5,1,18,3,false,Math.PI/18);
  const p = g.attributes.position;
  for (let i=0;i<p.count;i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z,x);
    const branch = (.5+.5*Math.cos(a*9))*(.5-y);
    const size = .62+.63*branch+.12*Math.sin(a*5+y*8);
    p.setXYZ(i,x*size,y-.22*branch,z*size);
  }
  g.computeVertexNormals();
  return g;
}

// Один атлас: белая ячейка для краски, пять фактур для фасадов и деревьев.
class District extends Parts {
  add(shape,color,...args) {
    const start = this.uv.length;
    const tile = color.tile ?? 0;
    super.add(shape,color.tint ?? color,...args);
    for (let i=start;i<this.uv.length;i+=2) {
      this.uv[i] = (tile%3+.024+.952*this.uv[i])/3;
      this.uv[i+1] = (1-Math.floor(tile/3)+.024+.952*this.uv[i+1])/2;
    }
  }
}

function district(id,random,material) {
  const p = new District(), snow = id==='snow';
  const branches = snow || id==='forest' ? pine() : null;
  const cracked = {tile:2,tint:'#9e9186'}, concrete = {tile:3,tint:'#928d99'};
  const brick = {tile:1,tint:'#d9b7a9'}, shutter = {tile:4,tint:'#6e7789'}, bark = {tile:5,tint:'#947157'};
  for (const s of [-1,1]) {
    p.box(snow ? '#dff4ff' : concrete,s*6.3,.15,0,.42,.42,48);
    for (let i=0;i<8;i++) {
      const z = i*6-21, x = s*(10+random()*3);
      if (id==='city' || id==='rain') {
        const floors = 2+Math.floor(random()*6);
        const wall = id==='rain' ? concrete : i%2 ? brick : cracked;
        const front = x-s*3;
        for (let f=0;f<floors;f++) p.box(wall,x,f*2.7+1.35,z,6,2.71,5.9);
        p.box('#353449',x-s*2.93,1.35*floors,z-2.85,.35,2.7*floors,.42);
        for (let f=1;f<=floors;f++) {
          p.box('#343549',x-s*2.985,f*2.7,z,.42,.2,6);
          p.box('#80798a',x,f*2.7,z+2.95,6.11,.14,.27);
        }
        p.box(shutter,front-s*.04,1.14,z,.164,2.28,4.04);
        p.box('#252434',front-s*.38,2.33,z,.91,.204,4.35,0,0,s*.145);
        for (let j=0;j<3;j++) p.box('#191c2f',x+s*(j-1)*1.59,1.09,z+2.97,1.27,2.17,.09);
        for (let f=0;f<floors;f++) for (let j=-1;j<=1;j++) {
          const lit = random()>.65;
          if (!f) continue;
          const y = 1.56+f*2.7, pane = lit ? (i%2 ? '#ffd990' : '#8eeaff') : '#292837';
          p.box(pane,front,y,z+j*1.61,.14,1.56,1.1);
          p.box('#292837',front-s*.092,y+.24,z+j*1.61,.069,.077,1.14);
          p.box(pane,x+s*j*1.62,y,z+2.96,1.03,1.47,.085);
          if (!j && f%2) {
            p.box(concrete,front-s*.47,y-.81,z,1.11,.162,4.68);
            for (const dz of [-2,-1,0,1,2]) p.box('#2c2d38',front-s*.946,y-.34,z+dz,.052,.85,.052);
            p.box('#3e414a',front-s*.946,y+.06,z,.093,.092,4.53);
          }
        }
        if (id==='rain') {
          const neon = i%2 ? '#18eaff' : '#ff3581';
          p.box(neon,x-s*3.1,2.61,z,.25,.16,5.89);
          p.box(neon,x-s*3.1,2.1,z-2.7,.25,3.4,.15);
          const sign = front-s*.58;
          p.box('#1a1832',sign,4.44,z+2.5,1.25,3.59,.264);
          for (const d of [-1,1]) p.box(neon,sign+d*.55,4.44,z+2.66,.081,3.46,.061);
          for (let j=-1;j<=1;j++) {
            const y = 4.44+j*.941;
            if (i%3===0) p.ring(neon,sign,y,z+2.671,.672,.675,.25);
            else for (const d of [-1,1]) p.box(neon,sign+d*.171,y,z+2.67,.556,.142,.08,0,0,d*.752);
          }
        } else {
          const top = floors*2.7;
          p.box('#363540',x,top+.06,z,6.1,.22,6);
          for (let j=0;j<5;j++) {
            const dz = j-2, height = .25+random()*3;
            p.box('#696064',x-s*2.73,top+height/2,z+dz,.48,height,1.03);
            p.rod('#392f32',[x-s*2.73,top,z+dz],[x-s*2.8,top+height+1,z+dz+.2],.062);
            p.box(j%2 ? cracked : brick,s*(6.9+random()),.27,z+dz,.89,.86,1.23,.26,j,.32);
          }
          if (i%2) {
            p.box('#403c41',s*7.7,1.87,z+.75,.26,5,.24,0,.2,s*.4);
            p.box('#443a3c',s*7.35,1.63,z,1.26,.27,4.23,.48,.22,.35);
          }
        }
      } else if (id==='mill') {
        const h = 7+random()*11;
        p.drum({tile:4,tint:'#9b6354'},x,h*.5,z,3,h,3);
        for (let j=0;j<3;j++) p.drum('#db7936',x,h-j*.68,z,3.1,.26,3.1);
        p.rod('#a86633',[s*7.7,2.1,z-3],[s*7.7,2.1,z+3],.65);
        p.box('#312932',s*7.7,1.1,z,.41,2.2,.35);
        for (const y of [2.4,4.7,7]) {
          p.drum('#302731',x,y,z,3.32,.16,3.32);
          p.rod('#56384a',[s*7.7,y,z-3],[s*7.7,y,z+3],.15);
          p.box('#ff9f3c',s*7.61,y+.21,z,.128,.28,2.6);
        }
        for (const d of [-1,1]) p.rod('#40313b',[s*7.7,0,z+2.9*d],[s*7.7,7,z-2.9*d],.18);
        p.rod('#40313b',[s*7.7,0,z-3],[s*7.7,7,z-3],.28);
        for (let j=0;j<3;j++) {
          const y = j*2.32+.24;
          p.box('#765247',s*7.7,y+1,z,.16,6.34,.14,(j%2 ? 1 : -1)*1.215);
        }
        if (i%2) {
          p.rod('#643d34',[s*8.13,0,z],[s*8.13,5.6,z],.58);
          p.rod('#643d34',[s*8.13,5.41,z],[x,5.41,z],.56);
          for (const y of [.64,1.37,3.64,4.94]) p.drum('#b1845a',s*8.13,y,z,.701,.11,.701);
          p.ring('#c03729',s*8.13,1.65,z+.38,.889,.889,.496);
        }
      } else {
        if (snow && i%4===0) {
          p.box(concrete,x,2.1,z,6,4.2,7);
          p.box(shutter,x-s*3.06,1.21,z,.192,2.41,3.5);
          for (const dz of [-2,2]) p.box('#df5534',x-s*3.15,1.53,z+dz,.298,3,.24);
          p.box('#eafaff',x,4.25,z,6.42,.4,7.3);
          p.box('#33404e',x-s*3,3,z,.21,1,6.1);
          p.rod('#df5534',[x,4,z],[x,9,z],.085);
          p.box('#df5534',x+s*.91,8.48,z,1.8,.89,.08);
          p.drum('#687a84',x,5,z+1.6,.38,1.6,.38);
          p.oval('#b3c5cd',x,6,z+1.6,3,.44,3,-.87,0,s*.14);
          for (let j=-3;j<=3;j++) {
            p.box(j%2 ? '#eb624c' : '#dfe9f3',s*6.57,.47,z+j,.54,.88,.99);
          }
        } else for (let j=0;j<4;j++) {
          const tx = x+s*(j*3-1), tz=z+random()*4, h=5+random()*6;
          p.drum(bark,tx,2,tz,.49,4,.49);
          for (let b=0;b<4;b++) {
            const y = 1+b*h*.185, d = (5.4-b)*(.84+.16*Math.cos(j));
            const color = snow ? (b%2 ? '#cadbe2' : '#688896') : b%2 ? '#193f34' : '#275b3b';
            p.add(branches,color,tx,y+h*.21,tz,d,h*.42,d,.03,tz+b*1.6,.02);
          }
          if (!snow && !j) {
            const root = s*7.42;
            p.rod(bark,[root,.26,z-2.4],[tx,1.14,z+1.26],.568,.34);
            p.rod('#c3a16c',[root,.26,z-2.4],[root,.26,z-2.406],.43);
            p.tube('#38233b',[[tx,2.6,tz],[root,.83,z],[s*6.6,.21,z-1.6]],.21);
            for (let k=0;k<6;k++) {
              const y = .4+.17*k;
              const bx = root+.36*Math.sin(k), bz = z+Math.cos(k)*.46;
              p.rod('#795047',[bx,0,bz],[bx,y,bz],.101,.067);
              p.oval(k%3 ? '#9a3076' : '#fa728a',bx,y,bz,.53,.26,.56,.11,k,.23);
              p.oval('#ffc399',bx,y-.043,bz,.47,.207,.506,.11,k,.23);
            }
          }
        }
      }
      if (i%3===0) wreck(p,s*7.93,z,'#76544c');
    }
  }
  return p.mesh(material);
}

export function road(scene,maps) {
  const ground = new T.Mesh(new T.PlaneGeometry(12.65,120),new T.MeshStandardMaterial({
    color:0xada7a5,bumpMap:maps.asphalt,bumpScale:.027,roughness:.83
  }));
  ground.rotation.x = -Math.PI/2;
  ground.position.z = -45;
  ground.receiveShadow = true;
  maps.rock.wrapS = maps.rock.wrapT = T.RepeatWrapping;
  maps.sand.wrapS = maps.sand.wrapT = maps.asphalt.wrapT = T.RepeatWrapping;
  maps.sand.repeat.set(16,10);
  maps.asphalt.repeat.set(1,10);
  const dirt = new T.Mesh(new T.PlaneGeometry(192,120),new T.MeshLambertMaterial({map:maps.sand}));
  dirt.rotation.x = -Math.PI/2;
  dirt.position.set(0,-.099,-45);
  dirt.receiveShadow = true;
  const materials = {
    metal:new T.MeshStandardMaterial({vertexColors:true,map:maps.steel,metalness:.29,roughness:.69}),
    rock:new T.MeshLambertMaterial({vertexColors:true,map:maps.rock}),
    grass:new T.MeshLambertMaterial({vertexColors:true})
  };
  const random = landscapeRandom();
  const segments = Array.from({length:5},(_,i) => roadside(scene,i,random,materials));
  scene.add(ground,dirt);
  let current, blocks = [];
  const building = new T.MeshLambertMaterial({vertexColors:true,map:maps.district});
  const flakes = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({
    color:'#dbf2ff',transparent:true,opacity:.58,depthWrite:false}),360);
  flakes.frustumCulled = false;
  const drop = new T.Object3D();
  scene.add(flakes);
  return (distance,place,t) => {
    const {id} = place;
    if (id!==current) {
      if (current==='desert') {
        // Оставляем модели в памяти, освобождаем видеобуферы до загрузки города.
        for (const move of segments) move(null);
        maps.rock.dispose();
      }
      current = id;
      blocks[0]?.geometry.dispose();
      for (const mesh of blocks) scene.remove(mesh);
      blocks = [];
      if (id!=='desert') {
        const block = district(id,landscapeRandom(),building);
        blocks = [block,block.clone(),block.clone()];
        scene.add(...blocks);
      }
      const rain = id==='rain';
      ground.material.map?.dispose();
      ground.material.emissiveMap?.dispose();
      ground.material.map = asphalt(maps.asphalt,id);
      ground.material.emissiveMap = rain ? neon() : null;
      ground.material.emissive.set(rain ? '#ffffff' : '#000000');
      ground.material.color.set(id==='snow' ? '#e5f1ff' : rain ? '#7280a3' : '#ada7a5');
      ground.material.roughness = rain ? .28 : .83;
      ground.material.envMap = rain ? maps.reflections : null;
      ground.material.envMapIntensity = .62;
      ground.material.needsUpdate = true;
      dirt.material.color.set(place.ground);
      dirt.material.map = id==='snow' ? null : maps.sand;
      dirt.material.needsUpdate = true;
      building.emissive.set(id==='rain' ? '#27223e' : '#000000');
      const colors = {rain:'#bfefff',snow:'#e7f7ff',mill:'#ff881b',desert:'#ffd698',city:'#ae988b',forest:'#aafe78'};
      flakes.material.color.set(colors[id]);
      flakes.material.opacity = rain || id==='snow' ? .56 : id==='mill' || id==='forest' ? .83 : .32;
      flakes.count = rain || id==='snow' ? 360 : 126;
    }
    const rain = id==='rain', rising = id==='mill' || id==='forest';
    drop.scale.set(.026,rain ? .51 : id==='mill' ? .12 : .049,.039);
    drop.rotation.z = rain ? -.19 : .38;
    const height = rain || id==='snow' ? 14 : 6;
    for (let i=0;i<flakes.count;i++) {
      const y = (i*7.427+t*(rain ? 19 : id==='forest' ? .44 : 2))%height;
      drop.position.set((i*3.161)%24-12+Math.sin(t+i),rising ? y : height-y,(i*9.711+distance)%43-35);
      drop.updateMatrix();
      flakes.setMatrixAt(i,drop.matrix);
    }
    flakes.instanceMatrix.needsUpdate = true;
    for (const [i,block] of blocks.entries()) block.position.z = distance%48-48*i;
    ground.material.map.offset.y = distance/24;
    if (rain) ground.material.emissiveMap.offset.y = distance/24;
    maps.asphalt.offset.y = maps.sand.offset.y = distance/12;
    if (id==='desert') for (const move of segments) move(distance);
  };
}
