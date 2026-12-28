import {weapons} from './content.js';

export const runSpeed = 5.4;
export const bulletSpeed = 36;
export const skillCharge = 80;
export const slowScale = .4;
export const timeScale = g => g.slowTime>0 ? slowScale : 1;

export function addCharge(g,amount,emit) {
  if (g.charge>=skillCharge) return;
  g.charge = Math.min(skillCharge,g.charge+amount);
  if (g.charge===skillCharge) emit('charged');
}

export function position(g, index) {
  const slot = g.slots[index];
  if (!slot) return {x:g.x, z:0};
  const side = slot % 2 ? -1 : 1;
  const row = Math.ceil(slot/2);
  return {x:g.x + side*row*(g.boss ? .74 : 1), z:-row*.67};
}

export function spawnMinions(g, parent, count) {
  for (let i=0;i<count;i++) {
    g.enemies.push({type:'punk',size:.63,hp:1,speed:3.4+g.pressure,phase:parent.phase+i,
      x:Math.max(-5,Math.min(5,parent.x+(i-(count-1)/2)*1.12)),z:Math.max(4,parent.z+1),hit:0});
  }
}

function blast(g, emit, at, radius, power, except) {
  const artillery = at.prop==='shell';
  emit('blast',{x:at.x,z:at.z,radius,barrel:at.prop==='barrel' && !except,artillery,
    height:artillery && at.target ? at.target.size*1.35 : 0});
  for (const e of [...g.enemies,...g.props]) {
    if (!(e.hp>0) || e.passed || e===except || (e.x-at.x)**2+(e.z-at.z)**2>radius**2) continue;
    if (artillery && at.target && e.kind) {
      if (e===at.target) hitBoss(g,emit,e,3);
    } else damage(g,emit,e,power);
  }
}

function damage(g,emit,e,power,tracer=false) {
  if (e.hp<=0 || g.status!=='playing') return;
  if (e.armor>0) {
    const absorbed = Math.min(e.armor,power);
    e.armor -= absorbed;
    power -= absorbed;
    if (e.armor<1e-6) {
      e.armor = 0;
      emit('break',e);
    }
  }
  e.hp = Math.max(0,e.hp-power);
  if (e.hp<1e-6) e.hp = 0;
  e.hit = .1;
  if (e.hp>0) {
    if (tracer) emit('impact',e);
    if (g.cards.includes('cold')) e.chill = 1.2;
    return;
  }
  if (e.prop) {
    if (e.prop==='barrel') blast(g,emit,e,4.7,9);
    else emit('break',e);
    return;
  }
  g.kills++;
  g.score += e.kind ? 1000/g.bossCount : 50;
  emit('kill',e);
  if (e.kind) {
    g.bosses = g.bosses.filter(b => b!==e);
    if (g.bosses.length) g.boss = g.bosses[0];
    else {
      g.attack = null;
      g.status = 'won';
      g.enemies = [];
    }
    return;
  }
  if (g.cards.includes('medic') && g.kills%100===0) g.hp = Math.min(3,g.hp+1);
  addCharge(g,.5,emit);
  if (e.special==='mutant') spawnMinions(g,e,3);
  if (e.special==='bomb' || (g.cards.includes('chain') && g.kills%7===0)) blast(g,emit,e,3.8,5);
}

const inRange = e => e.hp>0 && e.z>0 && e.z<=32;

// Один заряд снимает 12% общей шкалы. Броня поглощает урон первой.
function hitBoss(g,emit,boss,hits) {
  const power = g.bossMax*.12/hits;
  g.skillDamage += Math.min(boss.hp+boss.armor,power);
  damage(g,emit,boss,power);
}

export function skillReady(g) {
  return g.status==='playing' && g.charge>=skillCharge && !g.strikes.length && !g.slowTime &&
    (g.hero==='ghost' || g.enemies.some(inRange));
}

export function activateSkill(g,emit=()=>{}) {
  if (!skillReady(g)) return;
  g.charge = 0;
  g.skillDamage = 0;
  g.skillTime = g.time;
  emit('skill',g.hero);
  if (g.hero==='ghost') {
    g.slowTime = 5;
    return;
  }
  const bosses = g.bosses.filter(inRange);
  const targets = bosses.concat(g.enemies.filter(e => !e.kind && inRange(e)).sort((a,b) => a.z-b.z));
  if (g.hero==='ranger') {
    const first = targets[0];
    for (const [i,x] of [-3.6,0,3.6].entries()) {
      const time = .4+i*.22;
      const target = bosses.length ? bosses[i%bosses.length] : null;
      g.strikes.push({prop:'shell',target,x:target?.x ?? x,z:target?.z ?? first.z+2-first.speed*time,time});
    }
  } else {
    for (const [i,target] of targets.slice(0,10).entries()) {
      g.strikes.push({target,time:Math.floor(i/2)*.09,bossCount:bosses.length});
    }
  }
}

function strike(g,dt,travel,emit) {
  for (const s of g.strikes) {
    if (s.prop==='shell' && s.target) {
      if (s.target.hp<=0) s.target = g.boss;
      s.x = s.target.x;
      s.z = s.target.z;
    } else if (!s.target) s.z = Math.max(1,s.z-travel);
    s.time -= dt;
  }
  while (g.strikes.length && g.strikes[0].time<=0 && g.status==='playing') {
    const s = g.strikes.shift(), e = s.target;
    if (s.prop==='shell') blast(g,emit,s,3.65,7);
    else if (e.hp>0 && e.z>0) {
      emit('arc',{from:{x:e.x*.6,z:e.z+2,height:16},to:e,storm:true});
      if (e.kind) hitBoss(g,emit,e,s.bossCount);
      else damage(g,emit,e,5);
    }
  }
}

export function rate(g) {
  const boost = g.weapon==='minigun' && g.rate>1 ? 1+.13*Math.min(1,g.streak/25) : 1;
  return g.rate*(g.hero==='scout' ? 1.25 : 1)*boost;
}

function shoot(g,emit) {
  const gun = weapons[g.weapon];
  const spread = g.weapon==='shotgun' ? 2 : 0;
  const aim = (.099-.024*Math.min(1,Math.max(0,g.distance-16)/85))*(g.cards.includes('sight') ? 1.15 : 1);
  const tempo = rate(g);
  const multiplier = g.weapon==='sniper' ? 4.5 : g.weapon==='grenade' ? 4 : g.weapon==='tesla' ? 2 : 1;
  const power = g.power*multiplier*(g.hero==='ranger' ? 1.2 : 1);
  const salvo = g.cards.includes('salvo') && (g.round+1)%10===0;
  const explosive = g.weapon==='minigun' && g.power>1 && (g.round+1)%8===0;
  const tracerEvery = g.weapon==='minigun' ? Math.ceil(3*tempo) : spread || gun.color ? 1 : Math.ceil(tempo);
  const targets = g.enemies.concat(g.props.filter(p => p.hp>0 && !p.passed));
  g.volley = [];
  for (const e of targets) e.incoming = 0;
  for (const b of g.bullets) {
    if (b.target && b.z<=b.target.z) b.target.incoming += b.power;
  }
  for (let i=0;i<g.count;i++) {
    const {x,z} = position(g,i);
    let target, best = Infinity;
    for (const e of targets) {
      const dx = Math.abs(e.x-x);
      if (e.hp<=0 || e.z<=z || e.z>28 || (!e.kind && dx>1.31+e.z*aim)) continue;
      const cost = e.z+dx*1.35+(e.incoming>=e.hp+(e.armor ?? 0) ? 50 : 0);
      if (cost<best) {
        target = e;
        best = cost;
      }
    }
    if (target) target.incoming += power*(spread ? 3 : 1);
    const closing = target ? 1+((target.speed ?? 0)+(g.boss ? 0 : runSpeed))*timeScale(g)/bulletSpeed : 1;
    const range = target ? Math.max(1,target.z-z)/closing : 35-z;
    const slope = target ? (target.x-x)/range : 0;
    const slot = g.slots[i];
    const shot = {x,z,range,slope,time:g.time,height:target ? target.size*1.43 : 1.65,
      tracer:(g.round+slot)%tracerEvery===0};
    g.volley[slot] = shot;
    for (let j=-spread;j<=spread;j++) {
      const direction = slope+j*.039;
      g.bullets.push({x:x+direction*.45,z:z+.45,slope:direction,shot,power,target,weapon:g.weapon,
        enhanced:g.power>1,rapid:g.rate>1,explosive:!j && (salvo || explosive)});
    }
  }
  const double = spread && g.rate>1 && g.streak%5===3;
  g.cooldown += (double ? .085 : gun.interval)/tempo;
  g.round++;
  g.streak++;
  emit('shot',g.weapon);
}

function bounce(g,emit,b,e) {
  const seen = new Set([e]);
  const hops = b.weapon==='rifle' ? 1 : b.enhanced ? 4 : 2;
  for (let i=0;i<hops;i++) {
    let next, best = 4**2;
    for (const enemy of g.enemies) {
      if (enemy.hp<=0 || seen.has(enemy)) continue;
      const d = (enemy.x-e.x)**2+(enemy.z-e.z)**2;
      if (d<best) { next = enemy; best = d; }
    }
    if (!next) break;
    emit('arc',{from:e,to:next,ricochet:b.weapon==='rifle'});
    damage(g,emit,next,b.power*.65);
    seen.add(next);
    e = next;
  }
}

function impact(g,emit,b,e) {
  const gun = b.weapon;
  damage(g,emit,e,b.power,b.shot.tracer);
  if (gun==='grenade' || b.explosive) {
    const radius = gun==='grenade' ? (b.explosive ? 4.5 : 3.1) : 1.85;
    blast(g,emit,e,radius,b.power*.72,e);
  }
  if (gun==='grenade' && b.enhanced) {
    for (const x of [e.x-2.6,e.x+2.6]) blast(g,emit,{x,z:e.z+2},1.6,b.power*.35);
  }
  if (gun==='shotgun' && b.enhanced) e.burn = .65;
  if (gun==='tesla' || (gun==='rifle' && b.rapid)) bounce(g,emit,b,e);
  if (gun==='sniper' || (gun==='rifle' && b.enhanced)) {
    b.hits ??= [];
    b.hits.push(e);
    const limit = gun==='sniper' ? (b.enhanced ? 6 : 3) : 2;
    if (b.hits.length<limit && !e.kind) return;
  }
  b.used = true;
}

export function combat(g,dt,emit,travel) {
  if (g.strikes.length) {
    strike(g,dt,travel,emit);
    if (g.status==='won') return;
  }
  g.cooldown -= dt;
  if (g.cooldown<=0) shoot(g,emit);
  for (const e of g.enemies) {
    if (e.burn>0) {
      damage(g,emit,e,dt*2);
      e.burn -= dt;
    }
  }
  const targets = g.enemies.concat(g.props.filter(p => p.hp>0 && !p.passed));
  const shields = targets.filter(e => e.special==='shield' && e.armor>0);
  for (const b of g.bullets) {
    b.z += dt*bulletSpeed;
    b.x += dt*bulletSpeed*b.slope;
    for (const e of targets) {
      if (e.hp<=0 || Math.abs(b.z-e.z)>.65*e.size || Math.abs(b.x-e.x)>.62*e.size || b.hits?.includes(e)) continue;
      const shield = shields.find(s => s.armor>0 && s.z<e.z && s.z>e.z-5 && Math.abs(e.x-s.x)<1.45);
      if (shield && b.hits?.includes(shield)) {
        b.used = true;
        break;
      }
      impact(g,emit,b,shield ?? e);
      break;
    }
    if (g.status==='won') return;
  }
  g.bullets = g.bullets.filter(b => !b.used && b.z<35);
  if (g.cards.includes('drone') && (g.droneTime-=dt)<=0) {
    const nearest = g.enemies.filter(e => e.hp>0 && e.z>0 && e.z<24).sort((a,b) => a.z-b.z)[0];
    if (nearest) {
      g.droneTime = .75;
      emit('arc',{from:{x:g.x+.8,z:0,height:3.4},to:nearest});
      damage(g,emit,nearest,2);
    }
  }
}
