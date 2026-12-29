import * as T from './vendor/three/three.module.min.js';
import {boosts, bulletSpeed, heroes, position, randomZombie, runSpeed, weapons} from './game.js';
import {character, equip, pose, poseBoss, prepareModels} from './models.js';
import {pickupRadius, places} from './content.js';
import {rate, timeScale} from './combat.js';
import {prize as weaponPrize, roadObjects} from './props.js';
import {paint, road, sunset} from './road.js';

function light(scene, shadows) {
  const sun = new T.DirectionalLight('#ff9c4a',4.8);
  sun.position.set(10,6,-8);
  const key = new T.DirectionalLight('#ffebdb',1.94);
  key.position.set(-5,5,6);
  const rim = new T.DirectionalLight('#50bcff',3.65);
  rim.position.set(-7,1.8,-4);
  scene.add(new T.HemisphereLight('#d5e8ff','#deb79c',.48),sun,key,rim,sun.target);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024,1024);
    sun.shadow.normalBias = .025;
    sun.shadow.bias = -.00025;
  }
  return {sun,key,rim};
}

function badges(renderer, buttons) {
  const scene = new T.Scene();
  light(scene,false);
  const camera = new T.OrthographicCamera(-.345,.345,.345,-.345,.1,10);
  camera.position.set(0,2.34,4);
  camera.lookAt(0,2.235,0);
  renderer.setSize(192,192,false);
  for (const [i,button] of buttons.entries()) {
    const model = character(heroes[i].id,true);
    model.rotation.y = -.08;
    scene.add(model);
    renderer.render(scene,camera);
    const img = new Image();
    img.src = renderer.domElement.toDataURL();
    img.alt = '';
    button.append(img);
    scene.remove(model);
    model.userData.skeleton.dispose();
  }
}

function gateMaterial({amount, label, color, bad}) {
  const map = paint(512,256,(ctx,w,h) => {
    const gradient = ctx.createLinearGradient(0,0,0,h);
    gradient.addColorStop(0,color+'ed');
    gradient.addColorStop(.58,color+'99');
    gradient.addColorStop(1,color+'24');
    ctx.fillStyle = gradient;
    ctx.fillRect(0,0,w,h);
    ctx.shadowColor = color;
    ctx.shadowBlur = 22;
    ctx.lineWidth = 12;
    ctx.strokeStyle = bad ? '#ffb2a1' : '#fff';
    ctx.strokeRect(5,5,w-10,h-10);
    if (!amount) {
      const halo = ctx.createRadialGradient(w/2,h/2,4,w/2,h/2,w/2);
      halo.addColorStop(0,'#fffadaec');
      halo.addColorStop(1,'#ffffff00');
      ctx.fillStyle = halo;
      ctx.fillRect(12,12,w-24,h-24);
      return;
    }
    ctx.shadowColor = '#121127';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 6;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#191634';
    ctx.lineJoin = 'round';
    for (const [text, size, y] of [[amount,126,133],[label,53,206]]) {
      ctx.font = `${size}px Russo, sans-serif`;
      ctx.strokeText(text,w/2,y,w-40);
      ctx.fillText(text,w/2,y,w-40);
    }
  });
  return new T.MeshBasicMaterial({map, transparent:true, depthWrite:false, fog:false,toneMapped:false});
}

function gates(scene) {
  const materials = new Map();
  const prizes = new Map();
  const boards = [-1,1].map(s => {
    const board = new T.Mesh(new T.PlaneGeometry(5.43,2.72));
    board.position.x = s*2.83;
    const frame = new T.Mesh(new T.BoxGeometry(.089,2.77,.093),new T.MeshBasicMaterial());
    frame.position.set(s*2.696,0,0);
    board.add(frame);
    scene.add(board);
    return board;
  });
  return (game,t) => {
    const gate = game?.gate;
    // Сначала показываем груз или выжившего. Ворота проявляются к моменту подбора.
    const pickup = game?.props.some(p => !p.passed && (p.weapon || p.prop==='crate' || p.prop==='survivor'));
    const reveal = pickup ? 27 : 39;
    for (const prize of prizes.values()) prize.visible = false;
    for (const [i,board] of boards.entries()) {
      board.visible = !!gate && gate.z<reveal;
      if (!board.visible) continue;
      const option = gate.options[i];
      if (!materials.has(option)) materials.set(option,gateMaterial(boosts[option]));
      board.material = materials.get(option);
      board.position.set(board.position.x,1.42,-gate.z);
      board.rotation.x = -.24;
      board.material.opacity = Math.min(1,gate.z/2,(reveal-gate.z)/(pickup ? 6 : 10));
      if (!weapons[option]) continue;
      if (!prizes.has(option)) prizes.set(option,weaponPrize(option,4.28));
      const prize = prizes.get(option);
      if (prize.parent !== board) board.add(prize);
      prize.visible = true;
      prize.children[0].material.opacity = board.material.opacity;
      prize.position.set(0,.1*Math.sin(t*3),.12);
      const turn = Math.PI/2+t*1.95;
      prize.rotation.set(.22,turn+.32*Math.sin(2*turn),.16,'ZXY');
      if (option === 'minigun') prize.children[0].children[0].rotation.z = t*5;
    }
  };
}

function dangerZone(scene) {
  const map = paint(128,512,(ctx,w,h) => {
    ctx.fillStyle = '#fc13368c';
    ctx.fillRect(0,0,w,h);
    ctx.strokeStyle = '#ff453c';
    ctx.lineWidth = 12;
    ctx.strokeRect(0,0,w,h);
    for (let i=0;i<6;i++) {
      ctx.beginPath();
      ctx.moveTo(20,88*i);
      ctx.lineTo(64,88*i+32);
      ctx.lineTo(108,88*i);
      ctx.stroke();
    }
  });
  const zone = new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map,transparent:true}));
  zone.rotation.x = -Math.PI/2;
  scene.add(zone);
  return boss => {
    const attack = boss?.attack;
    zone.visible = !!attack;
    if (!attack) return;
    zone.position.set(attack.x,.035,(1.9-boss.z)/2);
    zone.scale.set(attack.width*2,boss.z+1.9,1);
    zone.material.opacity = .82 + .18*Math.sin(attack.time*23);
  };
}

function platform(scene) {
  const ring = new T.Group();
  const material = new T.MeshBasicMaterial({color:'#ffbb34'});
  const band = (inner,outer,start=0,length=Math.PI*2) => {
    const mesh = new T.Mesh(new T.RingGeometry(inner,outer,96,1,start,length),material);
    mesh.rotation.x = -Math.PI/2;
    ring.add(mesh);
  };
  band(.948,.966);
  for (let i=0;i<3;i++) band(1.015,1.072,i*Math.PI*2/3,1.84);
  ring.position.y = .016;
  scene.add(ring);
  return ring;
}

// Проекция пути к точке перехвата. Хвост трассера не заходит за срез ствола.
export function tracer(b, time, muzzle, tail, tip) {
  const {shot,weapon} = b;
  if (!shot.tracer || !muzzle) return false;
  const distance = shot.range+shot.z+muzzle.z;
  const travel = (time-shot.time)*bulletSpeed;
  if (travel >= distance) return false;
  const length = weapon==='shotgun' ? .19 : weapon==='minigun' ? .43 :
    weapon==='sniper' ? 1.36 : .65;
  const rise = weapon === 'shotgun' ? Math.sin((b.slope-shot.slope)*66)*.018*shot.range : 0;
  tip.set(shot.x+b.slope*shot.range,shot.height+rise,-shot.z-shot.range);
  tail.lerpVectors(muzzle,tip,travel/distance);
  if (weapon==='grenade') {
    const advance = Math.min(1,(travel+.48)/distance);
    tip.lerpVectors(muzzle,tip,advance);
    tail.y += 1.2*Math.sin(Math.PI*travel/distance);
    tip.y += 1.2*Math.sin(Math.PI*advance);
  }
  tip.sub(tail).clampLength(0,length).add(tail);
  return true;
}

function clockFace() {
  const map = paint(512,512,ctx => {
    ctx.translate(256,256);
    ctx.strokeStyle = '#ece0ff';
    ctx.shadowColor = '#9500ff';
    ctx.shadowBlur = 12;
    for (const r of [194,234]) {
      ctx.lineWidth = r===194 ? 2 : 5;
      ctx.beginPath();
      ctx.arc(0,0,r,0,Math.PI*2);
      ctx.stroke();
    }
    for (let i=0;i<60;i++) {
      ctx.lineWidth = i%5 ? 2 : 8;
      ctx.beginPath();
      ctx.moveTo(0,-224);
      ctx.lineTo(0,i%5 ? -214 : -184);
      ctx.stroke();
      ctx.rotate(Math.PI/30);
    }
    ctx.beginPath();
    ctx.moveTo(-92,-48);
    ctx.lineTo(0,0);
    ctx.lineTo(27,-163);
    ctx.strokeStyle = '#d1b3ff';
    ctx.lineWidth = 9;
    ctx.stroke();
  });
  const dial = new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  dial.rotation.x = -Math.PI/2;
  return dial;
}

function effects(scene) {
  const fire = paint(96,96,ctx => {
    const glow = ctx.createRadialGradient(48,48,0,48,48,48);
    glow.addColorStop(0,'#ffffdf');
    glow.addColorStop(.18,'#ffb631fa');
    glow.addColorStop(.48,'#ff710067');
    glow.addColorStop(1,'#ff6e0000');
    ctx.fillStyle = glow;
    ctx.fillRect(0,0,96,96);
  });
  const muzzleFlash = new T.SpriteMaterial({map:fire,depthWrite:false,blending:T.AdditiveBlending});
  const origins = new WeakMap();
  const axis = new T.Vector3(0,0,1), tail = new T.Vector3(), tip = new T.Vector3(), dir = new T.Vector3();
  const mist = paint(64,64,ctx => {
    const grad = ctx.createRadialGradient(32,32,1,32,32,32);
    grad.addColorStop(0,'#e3dbcd55');
    grad.addColorStop(.55,'#c6c2b832');
    grad.addColorStop(1,'#b7b3af00');
    ctx.fillStyle = grad;
    ctx.fillRect(0,0,64,64);
  });
  const smoke = new T.InstancedMesh(new T.PlaneGeometry(),
    new T.MeshBasicMaterial({map:mist,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),40);
  const glow = new T.InstancedMesh(new T.PlaneGeometry(),
    new T.MeshBasicMaterial({map:fire,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),128);
  const cloud = paint(128,128,ctx => {
    for (let i=0;i<38;i++) {
      const r = 32*Math.sqrt(Math.random());
      const x = 64+r*Math.cos(i*2.4), y = 64+r*Math.sin(i*2.4);
      const grad = ctx.createRadialGradient(x,y+5,0,x,y,18+Math.random()*14);
      grad.addColorStop(0,'#fffada');
      grad.addColorStop(.51,'#c7aa91cd');
      grad.addColorStop(1,'#85695500');
      ctx.fillStyle = grad;
      ctx.fillRect(0,0,128,128);
    }
  });
  const plume = new T.InstancedMesh(new T.PlaneGeometry(),
    new T.MeshBasicMaterial({map:cloud,transparent:true,depthWrite:false}),48);
  smoke.frustumCulled = glow.frustumCulled = plume.frustumCulled = false;
  glow.renderOrder = 1;
  scene.add(smoke,glow,plume);
  const explosions = [], waves = [], pickups = [];
  const symbols = new Map();
  const dial = clockFace(), light = new T.PointLight(0xffffff,0,16);
  scene.add(dial,light);
  const shock = new T.Mesh(new T.RingGeometry(.85,1,64),
    new T.MeshBasicMaterial({color:'#ffb360',transparent:true,depthWrite:false}));
  shock.rotation.x = -Math.PI/2;
  scene.add(shock);
  const mesh = new T.InstancedMesh(new T.IcosahedronGeometry(.55),new T.MeshBasicMaterial(),480);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const part = new T.Object3D(), tint = new T.Color();
  const particles = [];
  const arcs = [];
  function arc({from,to,ricochet,storm},spit) {
    arcs.push({a:new T.Vector3(from.x,from.height ?? from.size*1.52,-from.z),
      b:new T.Vector3(to.x,spit ? .12 : to.size*1.43,-to.z),
      color:spit ? '#aeff32' : ricochet ? '#ffbd47' : '#7bfbff',storm,life:storm ? .55 : .19});
    if (storm) burst(to.x,to.size*1.43,to.z,'#5affff',12);
  }
  function instance(color) {
    if (mesh.count === mesh.instanceMatrix.count) return;
    part.updateMatrix();
    mesh.setMatrixAt(mesh.count,part.matrix);
    mesh.setColorAt(mesh.count++,tint.set(color));
  }
  function streak(start,end,width,color,overlap=1) {
    dir.subVectors(end,start);
    part.position.lerpVectors(start,end,.5);
    part.scale.set(width,width,dir.length()*overlap);
    part.quaternion.setFromUnitVectors(axis,dir.normalize());
    instance(color);
  }
  function discharge(model, shot, age) {
    const {parts,fire} = model.userData;
    const shotgun = parts.weapon === 'shotgun', rotary = parts.weapon === 'minigun';
    const duration = shotgun ? .073 : rotary ? .025 : .036;
    fire.visible = age < duration;
    if (!shot) return;
    if (!origins.has(shot)) {
      const muzzle = parts.muzzle.getWorldPosition(new T.Vector3());
      origins.set(shot,muzzle);
      if (shot.tracer) {
        particles.push({smoke:true,x:muzzle.x,y:muzzle.y,z:-muzzle.z,
          vx:Math.random()-.5,vy:1.15,vz:1.9,life:.27,size:shotgun ? 1.1 : .65});
      }
      if (parts.weapon!=='tesla') {
        const port = parts.gun.localToWorld(new T.Vector3(rotary ? -.16 : -.085,.06,.21));
        particles.push({shell:true,x:port.x,y:port.y,z:-port.z,vx:1.8+Math.random()*1.7,
          vy:1+Math.random()*1.6,vz:-1.6-Math.random()*2,life:.42,size:shotgun ? .13 : .076,
          color:shotgun ? '#b54a29' : '#f4bb58'});
      }
    }
    if (!fire.visible) return;
    const strength = (1-age/duration)*(.86+.14*Math.sin(shot.time*123+shot.x*8));
    const size = (shotgun ? .96 : rotary ? .48 : .61)*strength;
    fire.scale.setScalar(size);
    parts.muzzle.getWorldPosition(tail);
    parts.muzzle.getWorldDirection(tip).multiplyScalar(size*.93).add(tail);
    streak(tail,tip,size*.14,'#ff9b24');
    tip.lerp(tail,.42);
    streak(tail,tip,size*.18,'#fffada');
  }
  function burst(x,y,z,color,n) {
    for (let i=0; i<n; i++) {
      particles.push({x,y,z, vx: (Math.random()-.5)*7, vy: Math.random()*6,
        vz: (Math.random()-.5)*7, color, size:.055+Math.random()*.15, life:.28+Math.random()*.38});
    }
  }
  function blast({x,z,radius,barrel,car,artillery,height=0}) {
    if (barrel || car || artillery) {
      explosions.push({x,z,height,age:0,car,artillery});
      for (let i=0;i<(artillery ? 36 : 55);i++) {
        const a = i*2.4, speed = 3+Math.random()*10;
        const panel = car && i%4===0;
        particles.push({x,y:height || .81,z,vx:speed*Math.sin(a),vy:2+Math.random()*9,
          vz:speed*Math.cos(a)-5,life:.36+Math.random()*.68,size:panel ? .54 : .064+Math.random()*.075,
          panel,spark:i%4!==0,color:panel && i%8 ? '#ae3b21' : ['#362927','#fff5a4','#ff7624','#ffbc39'][i%4]});
      }
    }
    const count = Math.ceil(3*radius);
    burst(x,1,z,'#ffbb28',count);
    burst(x,.6,z,'#fc5423',count);
    particles.push({x,y:height || .8,z,vx:0,vy:1.75,vz:0,life:.34,size:radius*1.6,glow:true});
  }
  function sprite(batch,size,intensity,camera,color='#ffffff') {
    if (batch.count===batch.instanceMatrix.count) return;
    part.quaternion.copy(camera.quaternion);
    part.scale.setScalar(size);
    part.updateMatrix();
    batch.setMatrixAt(batch.count,part.matrix);
    batch.setColorAt(batch.count++,tint.set(color).multiplyScalar(intensity));
  }
  function pickup(data) {
    let effect = pickups.find(e => !e.ring.visible);
    if (!effect) {
      const ring = shock.clone();
      ring.material = shock.material.clone();
      ring.material.toneMapped = false;
      const badge = new T.Sprite(new T.SpriteMaterial({depthWrite:false,depthTest:false,toneMapped:false}));
      badge.renderOrder = 3;
      scene.add(ring,badge);
      effect = {ring,badge};
      pickups.push(effect);
    }
    const prize = boosts[data.choice];
    const label = prize.amount ?? '◎';
    const key = label+prize.color;
    if (!symbols.has(key)) {
      symbols.set(key,paint(192,96,ctx => {
        ctx.textAlign = 'center';
        ctx.font = prize.amount ? '67px Russo, sans-serif' : 'bold 84px sans-serif';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 13;
        ctx.strokeStyle = '#131127';
        ctx.strokeText(label,96,72,172);
        ctx.fillStyle = prize.color;
        ctx.fillText(label,96,72,172);
      }));
    }
    effect.badge.material.map = symbols.get(key);
    effect.ring.visible = true;
    effect.ring.material.color.set(prize.color);
    Object.assign(effect,{data,age:0,color:prize.color,bad:prize.bad});
  }
  function collect(effect,game,dt,camera) {
    const {ring,badge,data,color,bad} = effect;
    const t = (effect.age+=dt)/.74;
    if (!game?.time || t>=1) {
      badge.visible = ring.visible = false;
      return;
    }
    const slot = game.slots.indexOf(data.slot ?? 0);
    const at = slot<game.count && slot>=0 ? position(game,slot) : data;
    const from = data.from ?? data;
    const travel = T.MathUtils.smoothstep(t,0,.54), fade = 1-t*t;
    const x = T.MathUtils.lerp(from.x,at.x,travel), z = T.MathUtils.lerp(from.z,at.z,travel);
    const height = slot>0 ? .81 : 1;
    const y = height*(.12+2.68*t);
    ring.position.set(x,.067+1.6*height*t*t,-z);
    ring.scale.setScalar(pickupRadius*(1+.29*Math.sin(t*6.28)-.41*travel));
    ring.material.opacity = fade;
    badge.visible = true;
    const pop = T.MathUtils.smoothstep(t,0,.24)*(1+.18*Math.sin(t*9));
    badge.position.set(x,2.38*height+t*1.52,-z);
    badge.scale.set(1.7*pop,.85*pop,1);
    badge.material.opacity = 1-T.MathUtils.smoothstep(t,.61,1);
    part.position.set(x,y+.27,-z);
    sprite(smoke,2.4,1.6*fade,camera,color);
    // Потоки сходятся от контура к бойцу, затем расходятся над плечами.
    for (let i=0;i<14;i++) {
      const a = i*2.4+(bad ? -1 : 1)*t*5.7;
      const r = 1.09-.61*Math.sin(t*Math.PI)+.14*Math.sin(i*1.7);
      const h = y+.57*t*Math.sin(i*3.1+1);
      tip.set(x+r*Math.sin(a),h,-z+r*Math.cos(a));
      tail.set(x+r*Math.sin(a-.31),h-.27,-z+r*Math.cos(a-.31));
      streak(tail,tip,.084*fade,i%3 ? color : '#fffad8');
      part.position.copy(tip);
      sprite(smoke,.59,1.7*fade,camera,color);
    }
  }
  function fireball(explosion,game,dt,camera,index) {
    explosion.age += dt;
    if (!game.boss) explosion.z -= dt*runSpeed*timeScale(game);
    const {x,z,height,age,car,artillery} = explosion;
    const spread = 1-Math.exp(-age*9);
    if (age<.4) {
      if (!waves[index]) {
        const ring = shock.clone();
        ring.material = shock.material.clone();
        waves[index] = ring;
        scene.add(ring);
      }
      const ring = waves[index];
      ring.visible = true;
      ring.position.set(x,.094,-z);
      ring.scale.setScalar(.6+spread*5.2);
      ring.material.opacity = 1-age/.4;
      light.position.set(x,height || 2,-z+2);
      light.color.set('#ff9026');
      light.intensity = 165*(1-age/.4);
    }
    const fade = car ? 1-T.MathUtils.smoothstep(age,.2,.77) : 1-T.MathUtils.smoothstep(age,.43,1.18);
    for (let i=0;i<12;i++) {
      const a = i*2.4, r = (i%3)*spread;
      const heat = age+.055*(i%4);
      part.position.set(x+r*Math.sin(a),(height || .75)+(3-r)*spread*(artillery && !height ? 1.16 : .69)+age*2.2,
        -z+r*Math.cos(a)*(car ? 1.45 : 1));
      sprite(plume,(1.3+2*spread+age)*fade,heat<.4 ? 1.9 : 1,camera,
        heat<.23 ? '#fff29f' : heat<.4 ? '#ff7b13' : heat<.53 ? '#c1390a' : '#514544');
      if (heat<.55) sprite(glow,3.8,1-heat/.55,camera);
    }
  }
  function barrage(game,camera) {
    for (const {x,z,time,target} of game.strikes) {
      const h = time*28;
      if (h>15) continue;
      const y = target ? target.size*1.35 : 0;
      tip.set(x+h*.26,h+y,-z-h*.18);
      tail.set(x+h*.26+1.6,h+y+6.2,-z-h*.18-1.11);
      streak(tail,tip,.31,'#ff6308');
      tail.lerp(tip,.33);
      streak(tail,tip,.155,'#fffada');
      part.position.copy(tip);
      sprite(glow,3,1.42,camera);
      for (let i=1;i<=5;i++) {
        part.position.set(tip.x+i*.32,tip.y+i*1.24,tip.z-i*.22);
        sprite(glow,1.85-i*.19,.97-i*.14,camera);
      }
      part.position.set(x,.12,-z);
      sprite(glow,3.5,1-time,camera);
    }
  }
  const fork = new T.Vector3();
  function lightning(arc,camera,t) {
    const flicker = Math.floor(t*16);
    const width = Math.min(1,arc.life*4);
    tail.copy(arc.a);
    for (let j=1;j<=16;j++) {
      tip.lerpVectors(arc.a,arc.b,j/16);
      const bend = Math.sin(Math.sin(j*19.7+flicker+arc.b.x)*457.72);
      if (j<16) tip.x += bend*.69;
      streak(tail,tip,.156*width,'#25bdff',1.38);
      tail.z += .061;
      tip.z += .061;
      streak(tail,tip,.077*width,'#f3ffff',1.42);
      tip.z -= .061;
      if (j%4===2) {
        fork.copy(tip);
        fork.x += bend*1.64;
        fork.y -= 1.31;
        streak(tip,fork,.076*width,'#9bfbff');
      }
      if (j%2===0) {
        part.position.copy(tip);
        sprite(smoke,j===16 ? 4.5 : 2.4,2.5*width,camera,'#30dcff');
      }
      tail.copy(tip);
    }
    light.position.copy(arc.b);
    light.color.set('#37edff');
    light.intensity = 95*width;
  }
  function timeField(game,camera) {
    const t = game.time-game.skillTime;
    const fade = Math.min(1,game.slowTime*3);
    dial.position.set(game.x,.09,0);
    dial.scale.setScalar(7.5-6*Math.exp(-t*7));
    dial.rotation.z = t*.77;
    dial.material.opacity = fade*(.69+.14*Math.cos(t*6));
    light.position.set(game.x,2,-.8);
    light.color.set('#9739ff');
    light.intensity = 48*fade;
    for (let i=0;i<36;i++) {
      const a = i*2.4+t*.55, h = (i*.631+t*.64)%2.9;
      const r = 2.95+.48*Math.sin(a*3);
      tail.set(game.x+r*Math.sin(a),h,r*Math.cos(a));
      tip.copy(tail);
      tip.y += .14+.16*Math.cos(i);
      streak(tail,tip,.061*fade,'#eccbff');
      sprite(smoke,.85,3*fade,camera,'#ae62ff');
    }
  }
  function draw(game,dt,camera,squad) {
    mesh.count = smoke.count = glow.count = plume.count = 0;
    if (!game?.time) {
      particles.length = arcs.length = 0;
      explosions.length = 0;
    }
    const boss = game?.boss;
    const age = boss?.slam ? boss.phase-boss.slam : Infinity;
    shock.visible = age < .46;
    if (shock.visible) {
      shock.position.set(boss.x,.06,-boss.z+1.9);
      shock.scale.setScalar(1+age*11);
      shock.material.opacity = .8*(1-age/.46);
    }
    light.intensity = 0;
    for (const effect of pickups) if (effect.ring.visible) collect(effect,game,dt,camera);
    dial.visible = game?.slowTime>0;
    if (dial.visible) timeField(game,camera);
    for (const wave of waves) if (wave) wave.visible = false;
    if (game?.hero==='ranger') barrage(game,camera);
    while (explosions.length && explosions[0].age>=1.24) explosions.shift();
    for (let i=0;i<explosions.length;i++) fireball(explosions[i],game,dt,camera,i);
    if (game) for (let i=0;i<game.count;i++) {
      const shot = game.volley[game.slots[i]];
      discharge(squad[i],shot,shot ? (game.time-shot.time)*rate(game) : Infinity);
    }
    for (const b of game?.bullets ?? []) {
      if (!tracer(b,game.time,origins.get(b.shot),tail,tip)) continue;
      const width = b.weapon==='grenade' ? .24 : b.weapon==='tesla' ? .12 : .052;
      streak(tail,tip,width,weapons[b.weapon].color ?? '#ffb050');
      if (b.weapon==='grenade') sprite(glow,.94,.87,camera);
      tail.lerp(tip,.63);
      streak(tail,tip,.074,'#fff3c2');
    }
    for (let i=arcs.length-1;i>=0;i--) {
      const a = arcs[i];
      if (a.storm) {
        lightning(a,camera,game.time);
        if ((a.life-=dt)<=0) arcs.splice(i,1);
        continue;
      }
      tail.copy(a.a);
      for (let j=1;j<=6;j++) {
        tip.lerpVectors(a.a,a.b,j/6);
        if (j<6) tip.x += (j%2 ? 1 : -1)*.19;
        streak(tail,tip,a.life*.54,a.color);
        tail.copy(tip);
      }
      if ((a.life-=dt)<=0) arcs.splice(i,1);
    }
    for (let i=particles.length-1;i>=0;i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life<=0) {
        particles.splice(i,1);
        continue;
      }
      p.x += p.vx*dt;
      p.y = Math.max(.045,p.y+p.vy*dt);
      p.z += p.vz*dt;
      part.position.set(p.x,p.y,-p.z);
      if (p.smoke || p.glow) {
        const opacity = p.life/(p.glow ? .34 : .27);
        sprite(p.glow ? glow : smoke,p.size*(1.9-opacity),opacity*opacity,camera);
        continue;
      }
      p.vy -= 17*dt;
      const size = Math.min(1,p.life*5)*p.size;
      if (p.spark) {
        tip.copy(part.position);
        tail.set(p.x-p.vx*.052,p.y-p.vy*.052,-p.z+p.vz*.052);
        streak(tail,tip,size*.6,p.color);
        continue;
      }
      part.rotation.set(p.life*22,p.life*7,p.life*16);
      if (p.shell) part.scale.set(size*.45,size*.45,size*1.6);
      else if (p.panel) part.scale.set(size*1.6,size*.19,size);
      else part.scale.setScalar(size);
      instance(p.color);
    }
    for (const batch of [mesh,smoke,glow,plume]) {
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
  }
  function impact() {
    const last = explosions.at(-1);
    return last && (last.car || last.artillery) ? Math.max(0,1-last.age*3.4) : 0;
  }
  return {draw,burst,pickup,muzzleFlash,arc,blast,impact};
}

function createRenderer(canvas, reduced) {
  const renderer = new T.WebGLRenderer({canvas,antialias:!reduced,alpha:true});
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .88;
  renderer.shadowMap.enabled = !reduced;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  return renderer;
}

export function createView(canvas, buttons, assets) {
  prepareModels(assets);
  let renderer = createRenderer(canvas,false);
  badges(renderer,buttons);
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(36,1,.1,110);
  const {sun,key,rim} = light(scene,true);
  scene.fog = new T.Fog('#dfae85',8,60);
  const drive = road(scene,assets.maps), signs = gates(scene), objects = roadObjects(scene);
  const zones = [dangerZone(scene),dangerZone(scene)];
  const fx = effects(scene);
  const flash = new T.MeshBasicMaterial({color:'#ff9973'});
  const ring = platform(scene);
  const crowd = new T.Group();
  scene.add(crowd);
  for (let i=0;i<10;i++) {
    const zombie = character(randomZombie());
    zombie.position.z = -5.7-i*1.72;
    crowd.add(zombie);
  }
  let preview, player, outfit, heroX, pan, pitch, yaw, previousX = 0, strafe = 0, stride = 0, place, playing;
  const squad = [], fallen = [], zombies = new Map();
  function remove(model) {
    scene.remove(model);
    model.userData.skeleton.dispose();
  }
  function select(index,skin=0) {
    if (preview) remove(preview);
    squad.forEach(remove);
    squad.length = 0;
    player = heroes[index].id;
    outfit = skin;
    preview = character(player,true,outfit);
    scene.add(preview);
  }

  function resize(game) {
    place = game?.place ?? places[0];
    playing = !!game;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const aspect = w/h;
    const mobile = aspect <= .94;
    const ratio = Math.min(window.devicePixelRatio,renderer.shadowMap.enabled ? 1.8 : 1.25,Math.sqrt(2300000/(w*h)));
    if (canvas.width!==Math.floor(w*ratio) || canvas.height!==Math.floor(h*ratio)) {
      renderer.setDrawingBufferSize(w,h,ratio);
    }
    camera.aspect = aspect;
    camera.zoom = 1;
    if (playing) {
      camera.fov = T.MathUtils.clamp(61-20*(aspect-.5),34,63);
      const f = Math.tan(camera.fov*Math.PI/360);
      pitch = Math.atan(f*.76);
      const angle = pitch+Math.atan(f*.67);
      const dist = Math.max(4.7/(f*aspect),5.58/f);
      camera.position.set(0,dist*Math.sin(angle),dist*Math.cos(angle));
      // На узком экране смотрим с края к центру дороги: обе награды видны заранее.
      pan = T.MathUtils.clamp(1.7-1.25*aspect,0,.86);
      yaw = T.MathUtils.clamp((.88-aspect)*.065,0,.018);
      camera.rotation.set(-pitch,0,0,'YXZ');
    } else {
      camera.fov = 34;
      let visible = 3.47, center = .505;
      if (mobile) {
        const top = document.querySelector('#lobby h1').getBoundingClientRect().bottom;
        const bottom = document.querySelector('#lobby .select').getBoundingClientRect().top;
        visible = 3.04*h / Math.max(bottom-top,h*.28);
        center = (top+bottom)/(2*h);
      }
      const pitch = mobile ? .086 : .067;
      const z = visible/(2*Math.tan(camera.fov*Math.PI/360));
      camera.position.set(0,1.23+z*Math.tan(pitch)+(center-.5)*visible,z);
      camera.rotation.set(-pitch,0,0);
      heroX = mobile ? 0 : Math.min(3.1,aspect*visible*.218);
      camera.position.x = -heroX*.15;
      for (const [i,zombie] of crowd.children.entries()) {
        zombie.position.x = (i%2 ? 1 : -1)*(mobile ? (aspect < .64 ? 1.77 : 2.54) : 2.82) * (1+i%3*.36);
        zombie.rotation.y = -.12*zombie.position.x;
      }
    }
    camera.updateProjectionMatrix();
    const horizon = .5+Math.tan(camera.rotation.x)/(2*Math.tan(camera.fov*Math.PI/360));
    scene.background?.dispose();
    scene.background = sunset(aspect,horizon,mobile,assets.maps.sky,place);
    scene.fog.color.set(place.fog);
    sun.color.set(place.light);
    const night = place.id==='rain';
    key.color.set(night ? '#aec3ff' : '#ffebdb');
    rim.color.set(night ? '#ff3286' : '#50bcff');
    sun.intensity = night ? 2.45 : 4.8;
    scene.fog.near = playing ? 14 : 4;
    scene.fog.far = playing ? (place.id==='forest' ? 49 : 75) : 40;
    const radius = playing ? 14 : 6;
    const z = playing ? -9 : -2;
    sun.target.position.z = z;
    sun.position.set(15,9,z-12);
    Object.assign(sun.shadow.camera,{left:-radius,right:radius,top:radius,bottom:-radius,near:.1,far:41});
    sun.shadow.camera.updateProjectionMatrix();
  }

  function event(type, data) {
    if (type === 'hurt' && data.ally) {
      const model = character(player,false,outfit);
      equip(model,squad[0].userData.parts.weapon);
      model.position.set(data.x,0,-data.z);
      model.rotation.y = Math.PI;
      model.scale.setScalar(.81);
      fallen.push({model,age:0,thrown:data.reason==='car'});
      scene.add(model);
      fx.burst(data.x,1,data.z,'#ff5538',24);
    }
    if (type === 'kill') {
      const model = zombies.get(data);
      if (model && data.type !== 'boss') {
        zombies.delete(data);
        fallen.push({model, age:0});
      }
      fx.burst(data.x,data.size*1.5,data.z,'#852d21',16);
      fx.burst(data.x,data.size*1.5,data.z,'#b0603f',5);
    }
    if (type === 'impact') {
      const armor = data.armor>0 || data.type === 'boss' || data.type === 'guard';
      fx.burst(data.x,1.43*data.size,data.z-data.size*.32,armor ? '#ffd486' : '#ab5536',3);
    }
    if (type === 'boost') fx.pickup(data);
    if (type === 'break') fx.burst(data.x,1.3,data.z,'#9bafbf',24);
    if (type === 'arc' || type === 'spit') fx.arc(data,type==='spit');
    if (type === 'blast') fx.blast(data);
    if (type === 'slam') {
      for (let i=0;i<=data.distance;i++) fx.burst(data.x,.1,i,'#d26032',6);
      fx.burst(data.x,.15,data.distance,'#e2af7b',43);
    }
  }

  function draw(game, t, dt) {
    if (playing!==!!game || place!==(game?.place ?? places[0])) resize(game);
    preview.visible = ring.visible = crowd.visible = !game;
    signs(game,t);
    for (const [i,zone] of zones.entries()) zone(game?.bosses[i]);
    drive(game?.distance ?? 16,place,t);
    objects(game,t,camera.aspect,outfit);
    for (let i=fallen.length-1;i>=0;i--) {
      const fall = fallen[i];
      fall.age += dt;
      if (!game || !game.time || fall.age >= .6) {
        remove(fall.model);
        fallen.splice(i,1);
        continue;
      }
      const {model,age} = fall;
      const ally = model.userData.human;
      model.rotation.x = (ally ? 1 : -1)*Math.min(1.54,age*3.4);
      model.position.y = -Math.max(0,age-.42)*5;
      model.position.z += dt*(ally ? 1.8 : 4.2);
      if (fall.thrown) {
        model.position.y += age*(5-10*age);
        model.position.z += dt*2.4;
        model.rotation.z = age*2;
      }
    }
    for (const [enemy,mesh] of zombies) {
      if (!game || !game.enemies.includes(enemy)) {
        remove(mesh);
        zombies.delete(enemy);
      }
    }
    if (!game) {
      preview.position.x = ring.position.x = heroX*.85;
      const {head,chest} = preview.userData.parts;
      head.rotation.y = .31+Math.sin(t*.91)*.092;
      chest.rotation.x = Math.sin(t*2.1)*.019;
      ring.rotation.y = t*.29;
      for (const [i,zombie] of crowd.children.entries()) pose(zombie,t*2.2+i*1.8);
    } else {
      const boss = game.boss;
      const approach = boss ? 1-T.MathUtils.smoothstep(boss.z,2,14) : 0;
      const impact = Math.max(fx.impact(),boss?.slam ? 1-(boss.phase-boss.slam)*3.2 : 0);
      const center = boss ? T.MathUtils.lerp(game.x,(game.x+boss.x)/2,approach) : game.x;
      camera.position.x = center*pan + impact*.122*Math.sin(t*90);
      camera.rotation.y = center*yaw;
      camera.rotation.x = -pitch+.073*approach + impact*.014*Math.cos(t*72);
      const zoom = 1-.22*approach;
      if (camera.zoom !== zoom) {
        camera.zoom = zoom;
        camera.updateProjectionMatrix();
      }
      if (!game.time) strafe = stride = 0;
      if (dt) {
        const lateral = T.MathUtils.clamp((game.x-previousX)/(dt*9),-1,1);
        strafe = T.MathUtils.damp(strafe,lateral,14,dt);
      }
      const motion = boss ? .85*Math.abs(strafe) : 1;
      const pace = boss ? 6*motion : runSpeed*(1+.38*Math.abs(strafe))*timeScale(game);
      stride += dt*pace*2*Math.PI/2.5;
      previousX = game.x;
      const spin = (game.round-game.cooldown*rate(game)/weapons[game.weapon].interval)*Math.PI/3;
      for (let i=0;i<game.count;i++) {
        if (!squad[i]) {
          squad[i] = character(player,false,outfit);
          const fire = new T.Sprite(fx.muzzleFlash);
          squad[i].userData.parts.muzzle.add(fire);
          squad[i].userData.fire = fire;
          scene.add(squad[i]);
        }
        const {x,z} = position(game,i);
        const model = squad[i];
        equip(model,game.weapon);
        const blink = game.immune > 0 && game.immune%0.21 < .055;
        model.traverse(part => {
          if (part.isMesh) part.material = blink ? flash : part.userData.base;
        });
        model.position.set(x,0,-z);
        model.rotation.y = Math.PI;
        model.scale.setScalar(i ? .81 : 1);
        const slot = game.slots[i], shot = game.volley[slot];
        const age = shot ? (game.time-shot.time)*rate(game) : Infinity;
        const angle = -Math.atan(shot?.slope ?? 0);
        const aim = shot ? T.MathUtils.damp(model.userData.aim ?? angle,angle,48,dt) : 0;
        model.userData.aim = aim;
        const elevation = shot ? Math.atan2(shot.height-1.82*model.scale.y,Math.max(5,shot.range)) : 0;
        pose(model,stride/model.scale.y+slot*1.35,{shotAge:age,spin,motion,strafe,aim,elevation});
      }
      while (squad.length>game.count) remove(squad.pop());
      for (const e of game.enemies) {
        if (!zombies.has(e)) {
          const mesh = character(e.type,false,0,e.kind ?? e.special);
          mesh.scale.setScalar(e.size);
          zombies.set(e,mesh);
          scene.add(mesh);
        }
        const mesh = zombies.get(e);
        mesh.position.set(e.x,0,-e.z);
        if (e.kind) {
          const angle = Math.atan2((e.attack?.x ?? game.x)-e.x,Math.max(5,e.z));
          mesh.rotation.y = T.MathUtils.damp(mesh.rotation.y,angle,6,dt);
          poseBoss(mesh,e);
        } else {
          if (e.special==='shield') mesh.userData.parts.accessory.visible = e.armor>0;
          mesh.position.y = e.leap<.46 ? Math.sin(e.leap*Math.PI/.46)*2.1 : 0;
          if (e.burn>0) fx.burst(e.x,1.3*e.size,e.z,'#ff6e19',1);
          const angle = Math.atan2(game.x-e.x,Math.max(e.z,4));
          mesh.rotation.y = T.MathUtils.damp(mesh.rotation.y,angle,4,dt);
          // Подбираем частоту шага по скорости и длине ног конкретной модели.
          const pace = e.speed/(e.size*mesh.userData.parts.body.scale.z);
          const running = pace>2.25;
          mesh.userData.phase ??= e.phase;
          mesh.userData.phase += dt*pace*2*Math.PI/(running ? 2.5 : 1.35)*timeScale(game)*(e.chill>0 ? .65 : 1);
          const lunge = 1-T.MathUtils.smoothstep(e.z,1.2,4.7);
          pose(mesh,mesh.userData.phase,{hit:T.MathUtils.smoothstep(e.hit,0,.1),running,lunge});
        }
      }
    }
    fx.draw(game,dt,camera,squad);
    renderer.render(scene,camera);
  }

  // Снимаем обработчики dispose старого контекста, пока Three.js не создал новый.
  function release() {
    scene.background?.dispose();
    sun.shadow.dispose();
    scene.traverse(node => {
      node.geometry?.dispose();
      node.skeleton?.dispose();
      if (node.isInstancedMesh) node.dispose();
      node.material?.map?.dispose();
      node.material?.emissiveMap?.dispose();
      node.material?.dispose();
    });
    for (const map of Object.values(assets.maps)) map.dispose();
  }

  function replaceCanvas() {
    const next = canvas.cloneNode(false);
    next.width = next.height = 1;
    const replacement = createRenderer(next,true);
    if (!renderer.getContext().isContextLost()) release();
    renderer.dispose();
    renderer = replacement;
    canvas.replaceWith(next);
    canvas = next;
    return canvas;
  }

  function restore(game) {
    const gl = renderer.getContext();
    if (gl.isContextLost() || !canvas.clientWidth || !canvas.clientHeight) return false;
    resize(game);
    draw(game,game?.time ?? 0,0);
    // У пустого кадра вся строка одного цвета. Читаем её только после сбоя.
    const row = new Uint32Array(gl.drawingBufferWidth);
    gl.readPixels(0,gl.drawingBufferHeight>>1,row.length,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(row.buffer));
    return !gl.isContextLost() && row.some(color => color!==row[0]);
  }
  return {resize,select,draw,event,release,replaceCanvas,restore};
}
