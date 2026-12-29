import {acidAspect, boostSeconds, bosses, cards, chargeBonus, pickupRadius, places, supplies, weapons} from './content.js';
import {addCharge, combat, position, runSpeed, skillCharge, slowScale, spawnMinions, timeScale} from './combat.js';
export {boosts, heroes, weapons} from './content.js';
export {bulletSpeed, position, runSpeed} from './combat.js';

const infected = {
  punk:    {size:.91, speed:2.8, hp:2},
  worker:  {size:1.04, speed:1.6, hp:3},
  patient: {size:.96, speed:2.2, hp:2},
  guard:   {size:1.08, speed:1.4, hp:4},
  hazmat:  {size:1, speed:1.8, hp:3},
  brute:   {size:1.25, speed:1.2, hp:5}
};
const types = Object.keys(infected);
export const randomZombie = (random = Math.random) => types[Math.floor(random()*types.length)];
const maxRate = 2.4;
const pick = (g,items) => items[Math.floor(g.random()*items.length)];

export const edge = 4.65;
export const finish = 230;
export const breachLimit = 5;
// С 690 м каждые две локации открывается ещё одна ступень урона.
const maxPower = g => 4+(g.endless ? Math.max(0,Math.floor((g.distance/finish-1)/2)) : 0);
const specials = ['bomb','shield','jumper','spitter','caller','mutant'];
const clamp = (x,max) => Math.max(-max,Math.min(max,x));
// Мясник отстаёт при замахе, затем рывком догоняет расчётную позицию.
function windupOffset(boss) {
  const {attack} = boss;
  if (boss.kind!=='butcher' || !attack || attack.fatal) return 0;
  return Math.min((boss.phase-attack.start)*.86,Math.max(0,attack.time)*1.72);
}

export function timeToContact(boss,slowTime=0) {
  const time = (boss.z-1.3-windupOffset(boss))/boss.speed;
  return time+(1-slowScale)*Math.min(slowTime,time/slowScale);
}
const pressure = level => (level-1)/(level+14)+1.4*Math.max(0,level-5)/(level+4);

export function newRun(level=1,score=0,random=Math.random,{hero='ranger',endless=false,perks=[]}={}) {
  const g = {
    level,pressure:pressure(level),score,random,hero,endless,cards:[...perks],offers:[],
    place:places[(level-1)%places.length],charge:0,skillTime:-Infinity,skillDamage:0,strikes:[],slowTime:0,droneTime:0,
    protected:perks.includes('armor'),rescue:perks.includes('rescue'),
    distance:0,time:0,kills:0,breaches:0,status:'playing',
    x:0,target:0,hp:3,immune:0,count:1,power:1,rate:1,cooldown:0,
    weapon:'rifle',round:0,streak:0,volley:[],slots:[0,1,2,3,4],furyUntil:0,shellsUntil:0,
    enemies:[],bullets:[],props:[],wave:0,gate:null,passed:0,boss:null,bosses:[],
    get attack() {
      if (this.status!=='playing') return null;
      return this.bosses.find(b => b.attack)?.attack ?? null;
    }
  };
  wave(g);
  nextGate(g);
  g.specialOffset = Math.floor(random()*specials.length);
  return g;
}

function offerCards(g) {
  const pool = Object.keys(cards).filter(key => !g.cards.includes(key));
  g.offers = [];
  while (pool.length && g.offers.length<3) {
    g.offers.push(pool.splice(Math.floor(g.random()*pool.length),1)[0]);
  }
}

export function continueRun(g,card) {
  if (!['won','draft'].includes(g.status) || (card && !g.offers.includes(card))) return;
  if (card) g.cards.push(card);
  g.offers = [];
  if (!g.endless) return newRun(g.level+1,g.score,g.random,{hero:g.hero,perks:g.cards});
  g.protected ||= g.cards.includes('armor');
  g.rescue = g.cards.includes('rescue');
  g.status = 'playing';
  return g;
}

function scenery(g) {
  const turn = (g.wave-1)%10;
  if (turn===0 || turn===5 || turn===8) {
    const e = g.enemies.at(-Math.min(10,g.wave+4));
    g.props.push({prop:'barrel',x:e.x,z:e.z-1.5,hp:1,size:1.12});
  } else if (turn===2 || turn===9) {
    const side = g.random()<.5 ? -1 : 1;
    g.props.push({prop:'wall',x:side*(turn===2 ? 2.1 : 2.3),z:22,size:1.85,hp:(turn===2 ? 6 : 10)+g.level});
  }
}

const powerBonus = g => g.power<maxPower(g) ? 'power' : 'fury';
const rateBonus = g => g.rate<maxRate ? 'rapid' : 'shells';
const recruits = choice => choice==='recruit' || choice==='double';

function supplyWeapon(g) {
  const incoming = g.props.find(p => p.weapon && p.z>0)?.weapon;
  return pick(g,supplies.filter(key => key!==g.weapon && key!==incoming));
}

function support(g) {
  const options = [];
  if (g.hp<3) options.push('heal');
  else if (!g.protected) options.push('armor');
  if (g.charge<=skillCharge-chargeBonus) options.push('charge');
  return options;
}

// Два бонуса на пять ворот. Между ними 86 м и автомобиль.
function afterGate(g,choice) {
  const index = g.passed%5;
  if (index<2) return;
  const side = g.random()<.5 ? -1 : 1;
  if (index===3) {
    g.props.push({prop:'car',x:side*3.25,z:20});
    return;
  }
  const at = {x:side*2.7,z:22};
  const recruited = recruits(choice);
  if (index===2) g.weaponGate = g.random()<.5 ? 2 : 4;
  if (index===g.weaponGate) {
    const prop = !recruited && g.random()<.5 ? 'air' : 'supply';
    g.props.push({...at,prop,weapon:supplyWeapon(g)});
  } else if (!recruited && g.count<5 && g.random()<.5) {
    g.props.push({...at,prop:'survivor'});
  } else {
    const bonus = pick(g,[powerBonus(g),rateBonus(g),...support(g)]);
    g.props.push({...at,prop:'crate',bonus});
  }
}

function wave(g) {
  const first = !g.wave;
  const progress = Math.min(1,g.wave/10);
  // В выживании отряд сохраняет усиления. После первой локации усиливаем каждую волну.
  const sections = g.endless ? Math.max(0,g.distance/finish-1) : 0;
  if (g.endless) g.pressure = 3*sections/(sections+2);
  const endurance = sections*(9+2.6*sections);
  const spacing = Math.max(8,18-Math.floor(3*sections));
  const load = g.pressure*progress;
  const ramp = progress**1.5;
  const extra = Math.round(g.wave*(.8*progress+load*1.25));
  const n = first ? 8 : Math.min(48,10+g.wave*3+extra);
  const columns = first ? 4 : 6;
  const special = Math.floor(g.random()*6);
  for (let i=0;i<n;i++) {
    const type = randomZombie(g.random);
    const profile = infected[type];
    const row = Math.floor(i/columns);
    const column = (i+2*row)%columns-(columns-1)/2;
    const enemy = {
      type,size:profile.size*(.94+g.random()*.12),
      hp:first ? 2 : profile.hp+Math.floor((1.1+load*1.8)*ramp+endurance*profile.hp/3+(i*7%20)/20),
      speed:profile.speed+g.random()*.55+ramp*1.32+load*1.3,
      x:column*(first ? 1.48 : 1.8)+(g.random()-.5)*.48,
      z:(first ? 20 : 32)+row*2.75+g.random()*1.4,
      phase:g.random()*6.28,hit:0
    };
    if (!first && i%spacing===special) {
      enemy.special = specials[(g.wave+Math.floor(i/spacing)+g.specialOffset)%specials.length];
      enemy.size *= 1.1;
      enemy.hp += Math.round(endurance);
      if (enemy.special==='shield') {
        enemy.armor = 10+Math.round(8*progress+endurance);
        enemy.speed *= .72;
      }
      if (enemy.special==='caller') enemy.timer = .85;
    }
    g.enemies.push(enemy);
  }
  if (!first) scenery(g);
  g.wave++;
}

function gateOptions(g) {
  const index = g.passed%5;
  if (!index) g.firstWeapon = pick(g,['shotgun','minigun'].filter(key => key!==g.weapon));
  if (!g.passed) return ['recruit','power'];

  let gun;
  if (index===1) gun = g.firstWeapon;
  if (index===3) gun = g.firstWeapon==='shotgun' ? 'minigun' : 'shotgun';
  if (gun===g.weapon) gun = supplyWeapon(g);

  const team = g.count===2 ? 'double' : 'recruit';
  const pool = [powerBonus(g),rateBonus(g)];
  if (g.count<5) pool.push(team);
  // Слабому отряду даём пополнение, владельцу редкого оружия — выбор без штрафа.
  const penalty = (!gun || !supplies.includes(g.weapon)) && g.random()<.3;
  const first = gun ?? (g.count<=2 ? team : pick(g,pool));
  if (penalty) return [first,g.power>1 && g.random()<.5 ? 'weaken' : 'slow'];

  if (g.power>1 && g.count>=3) pool.push(...support(g));
  if (!gun && g.power>=maxPower(g) && g.rate>=maxRate) pool.push(supplyWeapon(g));
  return [first,pick(g,pool.filter(key => key!==first))];
}

function nextGate(g) {
  if (!g.endless && g.passed===5) return;
  const options = gateOptions(g);
  if (g.random()<.5) options.reverse();
  g.gate = {z:28+43*g.passed-g.distance,options};
}

function boost(g,choice,emit,at=position(g,0)) {
  // Пока видны ворота, ящик или убийства могут заполнить шкалу.
  if ((choice==='heal' && g.hp===3) || (recruits(choice) && g.count===5)) choice = 'armor';
  if (choice==='charge' && g.charge===skillCharge) choice = 'shells';
  if (choice==='armor' && g.protected) choice = 'fury';
  if (choice==='power') choice = powerBonus(g);
  if (choice==='rapid') choice = rateBonus(g);
  if (weapons[choice]) {
    g.weapon = choice;
    g.cooldown = g.streak = 0;
  } else switch (choice) {
    case 'recruit': g.count++; break;
    case 'double': g.count = Math.min(5,g.count*2); break;
    case 'power': g.power++; break;
    case 'rapid': g.rate = Math.min(maxRate,g.rate+.35); break;
    case 'fury': g.furyUntil = g.time+boostSeconds; break;
    case 'shells': g.shellsUntil = g.time+boostSeconds; break;
    case 'slow': g.rate *= .8; break;
    case 'weaken': g.power = Math.max(1,g.power-1); break;
    case 'heal': g.hp++; break;
    case 'armor': g.protected = true; break;
    case 'charge': addCharge(g,chargeBonus,emit); break;
  }
  emit('boost',{choice,...at});
}

function lose(g,reason) {
  g.hp = 0;
  g.status = 'lost';
  g.loss = reason;
  g.cards = [];
}

function hitPlayer(g,emit,reason,member=0) {
  if (reason!=='acid' && (g.protected || (reason!=='breach' && g.hero==='ghost' && g.random()<.15))) {
    emit('evade',g.protected ? 'Броня' : 'Уклонение');
    g.protected = false;
    g.immune = .8;
    return;
  }
  const victim = reason==='car' || reason==='acid' ? member : member || g.count-1;
  const ally = victim>0;
  const at = position(g,victim);
  if (ally) {
    g.count--;
    [g.slots[victim],g.slots[g.count]] = [g.slots[g.count],g.slots[victim]];
  } else if (g.hp===1 && g.rescue) {
    g.rescue = false;
    g.immune = 1.5;
    emit('evade','Резерв');
    return;
  } else g.hp--;
  g.immune = .8;
  emit('hurt',{reason,ally,...at});
  if (!g.hp) lose(g,reason);
}

function passCar(g,car,emit) {
  if (car.z>3) return;
  if (car.z<-4.4) {
    car.passed = true;
    return;
  }
  let contact = false;
  const nearby = [];
  for (let i=0;i<g.count;i++) {
    const {x,z} = position(g,i);
    const dx = Math.abs(x-car.x), dz = Math.abs(z-car.z);
    if (dx<=1.72 && dz<=3) contact = true;
    // Расстояние до ближайшей точки кузова, включая бампер.
    const distance = Math.hypot(Math.max(0,dx-1.15),Math.max(0,dz-2.3));
    if (i && dx<=2.1 && distance<=1.65) nearby.push({slot:g.slots[i],distance});
  }
  if (!contact) return;
  car.used = true;
  const before = g.count;
  nearby.sort((a,b) => a.distance-b.distance);
  if (!nearby.length) hitPlayer(g,emit,'car');
  // После потери бойца меняются индексы, но не места оставшихся в строю.
  for (const {slot} of nearby.slice(0,2)) hitPlayer(g,emit,'car',g.slots.indexOf(slot));
  emit('blast',{x:car.x,z:car.z,radius:4.7,car:true,losses:before-g.count});
}

// Ближайшая точка пути за тик, включая касание по касательной.
function distanceSq(dx,dz,shift,travel) {
  const lengthSq = shift*shift+travel*travel;
  const t = lengthSq ? Math.max(0,Math.min(1,(dx*shift+dz*travel)/lengthSq)) : 0;
  return (dx-t*shift)**2+(dz-t*travel)**2;
}

function passAcid(g,p,travel,shift,emit) {
  const radius = 1.28;
  if (p.z>radius*acidAspect) return;
  const {count,hp} = g;
  let passed = true;
  // Идём с конца: погибшего заменяет уже проверенный боец.
  for (let i=g.count-1;i>=0;i--) {
    const {x,z} = position(g,i);
    const dz = (z-p.z)/acidAspect;
    if (dz<=radius) passed = false;
    if (!i && p.heroHit) continue;
    if (distanceSq(x-p.x,dz,shift,travel/acidAspect)>radius**2) continue;
    if (!i) p.heroHit = true;
    hitPlayer(g,emit,'acid',i);
  }
  if (g.count<count || g.hp<hp) {
    p.losses = (p.losses ?? 0)+count-g.count;
    p.wounded ||= g.hp<hp;
    emit('poison',{losses:p.losses,wounded:p.wounded});
  }
  p.passed = passed;
}

function collect(g,p,travel,shift,emit) {
  // Край кольца плюс ширина шага от центра бойца до ботинка.
  const reach = (pickupRadius+.21)*(g.cards.includes('magnet') ? 2 : 1);
  if (p.z>reach) return;
  let closest = reach*reach, collector;
  let passed = true;
  for (let i=0;i<g.count;i++) {
    const at = position(g,i);
    const dx = at.x-p.x, dz = at.z-p.z;
    if (dz<=reach) passed = false;
    const distance = distanceSq(dx,dz,shift,travel);
    if (distance<=closest) {
      closest = distance;
      collector = {...at,slot:g.slots[i]};
    }
  }
  if (collector) {
    const bonus = p.prop==='survivor' ? 'recruit' : p.bonus;
    boost(g,p.weapon ?? bonus,emit,{...collector,from:{x:p.x,z:p.z}});
    p.used = true;
  }
  p.passed = passed;
}

function moveProps(g,travel,shift,emit) {
  for (const p of g.props) {
    p.z -= travel;
    if (p.passed || p.hp===0) continue;
    if (p.prop==='car') passCar(g,p,emit);
    else if (p.prop==='acid') passAcid(g,p,travel,shift,emit);
    else if (p.prop==='wall' || p.prop==='barrel') {
      if (p.z>0) continue;
      p.passed = true;
      if (p.prop!=='barrel' && Math.abs(g.x-p.x)<1.28 && g.immune<=0) hitPlayer(g,emit,p.prop);
    } else {
      collect(g,p,travel,shift,emit);
    }
    if (!g.hp) break;
  }
  // Запас за нижней кромкой кадра для длинного кузова и узких экранов.
  g.props = g.props.filter(p => p.hp!==0 && !p.used && p.z>-14);
}

function startBoss(g,emit) {
  const kinds = Object.keys(bosses);
  const kind = kinds[(g.level-1)%kinds.length];
  const profile = bosses[kind];
  const hp = Math.round((g.level===1 ? 1390 : 1600+1300*g.pressure)*profile.health);
  g.bossCount = kind==='twins' ? 2 : 1;
  for (let i=0;i<g.bossCount;i++) {
    const armor = kind==='colossus' ? Math.round(hp*.42) : 0;
    const lane = kind==='twins' ? (i ? 1 : -1) : 0;
    const boss = {type:'boss',kind,hp,armor,x:lane*2.5,lane,z:28,phase:0,speed:profile.speed+g.pressure*.24,
      size:lane ? 1.98 : kind==='colossus' ? 3.25 : 2.9,hit:0,delay:1.05+i*.88,attack:null};
    g.bosses.push(boss);
    g.enemies.push(boss);
  }
  g.boss = g.bosses[0];
  g.bossMax = g.bossCount*(g.boss.hp+g.boss.armor);
  emit('boss',kind);
}

function advanceBoss(g,boss,dt,emit) {
  const offset = windupOffset(boss);
  boss.phase += dt;
  const attack = boss.attack;
  if (attack) attack.time -= dt;
  const shift = windupOffset(boss)-offset;
  boss.z -= dt*boss.speed-shift;
  const target = boss.lane ? boss.lane*2.6 : (attack?.x ?? g.x);
  boss.x += clamp(target-boss.x,dt*(shift<0 ? 8 : 1.25));
  boss.hit -= dt;
  const remaining = timeToContact(boss);
  if (remaining<=0) {
    boss.slam = boss.phase;
    emit('slam',{x:boss.x,distance:boss.z});
    boss.attack = null;
    lose(g,'overrun');
  } else if (attack?.fatal) attack.time = remaining;
  else if (attack) {
    if (attack.time<=0) {
      let victim = g.count-1;
      while (victim>=0 && Math.abs(position(g,victim).x-attack.x)>attack.width) victim--;
      if (victim>=0) hitPlayer(g,emit,'boss',victim);
      else g.furyUntil = Math.max(g.furyUntil,g.time+1);
      boss.slam = boss.phase;
      emit('slam',{x:attack.x,distance:boss.z});
      if (boss.kind==='queen') spawnMinions(g,boss,3);
      boss.attack = null;
    }
  } else {
    boss.delay -= dt;
    const windup = .92-g.pressure*.21;
    const fatal = remaining<=.85;
    if (fatal || (boss.delay<=0 && remaining>windup+.85)) {
      const width = boss.lane ? 1.35 : boss.kind==='colossus' ? 2.35 : 2.1;
      boss.attack = {x:fatal ? 0 : clamp(g.x,3.1),width:fatal ? 5.7 : width,
        time:fatal ? remaining : windup,start:boss.phase,fatal};
      boss.delay = (boss.lane ? 1.2 : .72)-g.pressure*.19;
      emit('warning');
    }
  }
}

function moveEnemy(g,e,dt,travel,emit) {
  if (e.special==='spitter' && !e.spit && !g.boss && e.z<24+(g.endless ? 3*g.pressure : 0)) {
    e.spit = true;
    const pool = {prop:'acid',x:g.x,z:9};
    g.props.push(pool);
    emit('spit',{from:e,to:pool});
  }
  if (e.special==='caller' && e.z<26 && (e.timer-=dt)<=0) {
    spawnMinions(g,e,2);
    e.timer = 1.9;
    emit('call',e);
  }
  if (e.special==='jumper' && e.z<10) {
    e.leap = (e.leap ?? 0)+dt;
    if (e.leap<.46) e.z -= dt*8;
  }
  e.z -= travel+dt*e.speed*(e.chill>0 ? .65 : 1);
  if (e.chill>0) e.chill -= dt;
  e.hit -= dt;
  e.x += clamp(g.x-e.x,dt*(e.leap<.46 ? 3.8 : e.z<5 ? 1.35 : .2));
  if (e.z>.55) return;
  if (g.immune<=0) {
    for (let i=0;i<g.count;i++) {
      const {x,z} = position(g,i);
      if (Math.abs(e.z-z)<=.55 && Math.abs(e.x-x)<.5+.42*e.size) {
        e.hp = 0;
        if (e.special==='bomb') emit('blast',{x:e.x,z:e.z,radius:3.8});
        hitPlayer(g,emit,'zombie',i);
        break;
      }
    }
  }
  if (e.hp>0 && e.z<=-2) {
    if (++g.breaches===breachLimit) {
      g.breaches = 0;
      hitPlayer(g,emit,'breach');
    } else emit('breach',e);
  }
}

function moveLimit(g) {
  if (g.boss) return 3.95;
  // Крайний напарник должен иметь возможность обойти лужу по центру.
  for (let i=1;i<g.count;i++) if (g.slots[i]>=3) return edge-1;
  return g.count===3 ? edge-.5 : edge;
}

// z — расстояние вперёд от бойца. Шаг симуляции — 1/60 с.
export function step(g,dt,emit=()=>{}) {
  if (g.status!=='playing') return;
  g.time += dt;
  g.immune -= dt;
  g.slowTime = Math.max(0,g.slowTime-dt);
  const enemyDt = dt*timeScale(g);
  const travel = g.endless ? enemyDt*runSpeed : Math.min(finish-g.distance,enemyDt*runSpeed);
  const shift = clamp(clamp(g.target,moveLimit(g))-g.x,dt*13);
  g.x += shift;
  g.distance += travel;
  if (g.gate && (g.gate.z-=travel)<=0) {
    const choice = g.gate.options[g.x<0 ? 0 : 1];
    boost(g,choice,emit);
    g.gate = null;
    g.passed++;
    afterGate(g,choice);
    nextGate(g);
  }
  moveProps(g,g.boss ? enemyDt*runSpeed : travel,shift,emit);
  if (!g.hp) return;
  if ((g.endless || g.wave<11) && g.distance>=g.wave*19-3) wave(g);
  if (g.endless && g.distance>=g.level*finish) {
    g.place = places[g.level%places.length];
    g.level++;
    offerCards(g);
    if (g.offers.length) {
      g.status = 'draft';
      return;
    }
    g.protected = g.cards.includes('armor');
    g.rescue = g.cards.includes('rescue');
  }
  if (!g.endless && g.distance===finish && !g.boss) startBoss(g,emit);
  for (const boss of g.bosses) {
    advanceBoss(g,boss,enemyDt,emit);
    if (!g.hp) return;
  }
  combat(g,dt,emit,travel);
  if (g.status==='won') {
    offerCards(g);
    return;
  }
  for (const e of g.enemies) {
    if (!e.kind && e.hp>0) moveEnemy(g,e,enemyDt,travel,emit);
    if (!g.hp) return;
  }
  g.enemies = g.enemies.filter(e => e.hp>0 && e.z>-2);
}
