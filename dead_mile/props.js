import * as T from './vendor/three/three.module.min.js';
import {acidAspect,boosts,pickupRadius} from './content.js';
import {Parts} from './mesh.js';
import {survivor,waveToPlayer,weaponModel} from './models.js';
import {helicopter} from './helicopter.js';
import {paint,wreck} from './road.js';

export function prize(kind,width) {
  const pivot = new T.Group();
  const gun = weaponModel(kind);
  const metal = gun.material.clone();
  metal.fog = false;
  metal.transparent = true;
  gun.traverse(mesh => {
    mesh.material = metal;
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.renderOrder = 1;
  });
  const box = new T.Box3().setFromObject(gun);
  box.getCenter(gun.position).negate();
  pivot.scale.setScalar(width/(box.max.z-box.min.z));
  pivot.add(gun);
  return pivot;
}

function scoutDrone(material) {
  const body = new Parts(), rotor = new Parts();
  body.oval('#364545',0,0,0,.49,.28,.66);
  body.oval('#6cabb9',0,-.04,.21,.33,.23,.27);
  body.rod('#1c242c',[0,0,0],[0,.21,0],.063);
  body.rod('#425143',[0,0,-.26],[0,.13,-.83],.16,.06);
  body.box('#ed9136',0,.159,-.81,.06,.237,.139,-.34);
  for (const s of [-1,1]) {
    body.oval('#ff631e',s*.228,.014,.052,.086,.071,.092);
  }
  for (let i=0;i<2;i++) rotor.box('#1c242c',0,0,0,1.44,.015,.057,0,i*Math.PI/2);
  const mesh = body.mesh(material), blades = rotor.mesh(material);
  blades.position.y = .21;
  mesh.add(blades);
  return mesh;
}

function acid(material) {
  const map = paint(256,256,ctx => {
    ctx.translate(128,128);
    ctx.shadowColor = '#86f522ac';
    ctx.shadowBlur = 12;
    const fill = ctx.createRadialGradient(-15,-13,4,0,0,114);
    fill.addColorStop(0,'#d6ff3ddc');
    fill.addColorStop(.64,'#85db0ae3');
    fill.addColorStop(1,'#45910bb8');
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i=0;i<128;i++) {
      const a = i*Math.PI/64;
      const r = 95+9*Math.sin(5*a)+6*Math.cos(8*a)+3*Math.sin(15*a);
      ctx.lineTo(r*Math.cos(a),r*acidAspect*Math.sin(a));
    }
    ctx.fill();
    for (let i=0;i<48;i++) {
      const a = i*2.4, r = i<16 ? 110+i%5*2 : 20+i*1.35;
      ctx.fillStyle = i<16 ? '#a6ee2ae0' : i%2 ? '#f5ff9ebe' : '#498f1459';
      ctx.beginPath();
      ctx.ellipse(r*Math.cos(a),.83*r*Math.sin(a),3+i%6,2+i%4,a,0,2*Math.PI);
      ctx.fill();
    }
  });
  const pool = new T.Group();
  const spill = new T.Mesh(new T.PlaneGeometry(3.35,3.35),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  spill.rotation.x = -Math.PI/2;
  spill.position.y = .036;
  const bubbles = new Parts();
  for (let i=0;i<16;i++) {
    const r = .22+.05*i, d = .096+.047*(i%4);
    const x = r*Math.sin(i*2.4), z = r*.86*Math.cos(i*2.4);
    bubbles.oval('#c0ff35',x,.04,z,d,d*.83,d);
    bubbles.oval('#faffc4',x-d*.21,.04+d*.315,z,d*.24,d*.21,d*.25);
  }
  pool.add(spill,bubbles.mesh(material));
  return pool;
}

function build(prop,material,hero,outfit,bonus) {
  const p = new Parts(), ink = '#232330', gold = '#ffcb35';
  switch (prop) {
    case 'barrel':
      p.drum('#df2616',0,.72,0,1,1.44,1);
      for (const y of [.08,.44,1,1.4]) p.drum(ink,0,y,0,1.06,.079,1.06);
      p.box(gold,0,.73,.507,.35,.35,.022,0,0,.785);
      p.rod(ink,[0,.64,.532],[0,.875,.532],.056);
      break;
    case 'car': wreck(p,0,0,'#933520'); break;
    case 'wall':
      for (const x of [-.92,.92]) p.box(ink,x,.74,0,.15,1.49,.22);
      for (const y of [.5,1.22]) {
        p.box(gold,0,y,0,2.48,.55,.18);
        for (let i=-2;i<=2;i++) p.box(ink,i*.476,y,.1,.22,.589,.044,0,0,-.4);
      }
      break;
    case 'acid': return acid(material);
    case 'survivor': return survivor(hero,outfit);
    default: {
      const accent = boosts[bonus]?.color ?? gold;
      p.box('#37515d',0,.46,0,1.37,.91,1.14);
      p.box('#192434',0,.57,0,1.43,.095,1.17);
      p.box('#58636b',0,.901,0,1.43,.129,1.19);
      for (const s of [-1,1]) {
        p.box(accent,s*.455,.49,0,.092,1.011,1.214);
        p.box(ink,s*.455,.55,.609,.18,.216,.054);
        p.box('#bbc4c9',s*.455,.543,.641,.089,.133,.029);
        for (const d of [-1,1]) p.box('#192434',s*.663,.454,d*.525,.116,.901,.154);
      }
      if (bonus==='armor') {
        p.box(accent,0,.57,.6,.38,.29,.06);
        p.box(accent,0,.425,.6,.265,.265,.06,0,0,Math.PI/4);
      } else if (bonus==='heal') {
        p.box(accent,0,.51,.6,.149,.49,.063);
        p.box(accent,0,.51,.6,.49,.149,.063);
      } else if (bonus==='charge') {
        for (const s of [-1,1]) p.box(accent,-s*.064,.5+s*.128,.6,.123,.375,.047,0,0,-.52);
        p.box(accent,0,.51,.6,.347,.092,.047);
      } else {
        for (let j=-1;j<=1;j++) p.box(accent,j*.149,.383,.601,.068,.243,.047,0,0,-.38);
      }
    }
  }
  return p.mesh(material);
}

export function roadObjects(scene) {
  const material = new T.MeshStandardMaterial({vertexColors:true});
  const plane = helicopter(material), drone = scoutDrone(material);
  const models = new Map();
  const ring = new T.RingGeometry(pickupRadius-.12,pickupRadius,56);
  const white = new T.Color(0xffffff);
  scene.add(plane,drone);
  // Однотипные объекты могут одновременно находиться перед отрядом и позади него.
  function take(key,create) {
    if (!models.has(key)) models.set(key,[]);
    const pool = models.get(key);
    let mesh = pool.find(m => !m.visible);
    if (!mesh) {
      mesh = create(pool[0]);
      pool.push(mesh);
      scene.add(mesh);
    }
    mesh.visible = true;
    return mesh;
  }
  return (g,t,aspect,outfit) => {
    plane.visible = false;
    drone.visible = !!g?.cards.includes('drone');
    if (drone.visible) {
      drone.position.set(g.x+.8,3.4+.091*Math.sin(t*5),0);
      drone.rotation.y = Math.PI;
      drone.children[0].rotation.y = t*35;
    }
    for (const pool of models.values()) for (const mesh of pool) mesh.visible = false;
    for (const p of g?.props ?? []) {
      const {prop,x,z,weapon} = p;
      const key = prop==='survivor' ? `${prop}:${g.hero}:${outfit}` : p.bonus ?? prop;
      const m = take(key,first => first && prop!=='survivor' ? first.clone() : build(prop,material,g.hero,outfit,p.bonus));
      m.position.set(x,0,-z);
      if (prop==='air' && z>5) {
        plane.visible = true;
        plane.userData.fly(m,x,z,t,aspect);
      }
      if (prop==='acid') {
        m.children[1].scale.y = 1+.43*Math.sin(t*9+x);
      }
      if (prop==='survivor') waveToPlayer(m,t,Math.atan2(g.x-x,z+4));
      if (weapon && !m.position.y) {
        const gun = take(weapon,first => first ? first.clone() : prize(weapon,2.4));
        gun.position.set(x,1.76+.12*Math.sin(4*t),-z);
        gun.rotation.set(.16,t*2,.24,'ZXY');
      }
      if (!weapon && prop!=='survivor' && prop!=='crate') continue;
      const color = boosts[weapon ?? p.bonus]?.color ?? '#3dff9d';
      const halo = take('halo',() => new T.Mesh(ring,new T.MeshBasicMaterial({toneMapped:false})));
      halo.rotation.x = -Math.PI/2;
      halo.material.color.set(color).lerp(white,.15+.15*Math.sin(t*7));
      halo.position.set(x,.055,-z);
    }
  };
}
