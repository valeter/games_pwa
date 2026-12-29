import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {boosts, breachLimit, continueRun, edge, finish, newRun, position, step, timeToContact} from '../dead_mile/game.js';
import {cards, heroes, outfits, places} from '../dead_mile/content.js';
import {activateSkill, rate, skillCharge, skillReady} from '../dead_mile/combat.js';
import {helicopter} from '../dead_mile/helicopter.js';
import {character, equip, pose, poseBoss, prepareModels, survivor, waveToPlayer} from '../dead_mile/models.js';
import {roadObjects} from '../dead_mile/props.js';
import {tracer} from '../dead_mile/view.js';
import {Object3D, Raycaster, Vector3} from '../dead_mile/vendor/three/three.module.min.js';

prepareModels({rigs:JSON.parse(readFileSync(new URL('../dead_mile/assets/rigs.json',import.meta.url))),maps:{}});

function seeded(seed = 1) {
  return () => (seed = seed * 16807 % 2147483647) / 2147483647;
}

function arena(options={}) {
  const run = newRun(1,0,seeded(),options);
  run.enemies = [];
  run.gate = null;
  return run;
}

function enemy(x=0,z=1.1,hp=1) {
  return {x,z,type:'punk',size:1,hp,speed:2,hit:0,phase:0};
}

function tick(run,n=1) {
  const events = [];
  for (let i=0;i<n;i++) step(run,1/60,type => events.push(type));
  return events;
}

for (const {id} of heroes) {
  test(`Герой ${id}: полный заряд сохраняется до нажатия, повторное нажатие не удваивает эффект`, () => {
    const run = newRun(1,0,seeded(),{hero:id});
    tick(run,180);
    assert.equal(run.kills,8);
    assert.equal(run.hp,3);
    run.enemies = [enemy(0,12,10)];
    run.bullets = [];
    run.cooldown = 3;
    run.charge = skillCharge-1;
    activateSkill(run);
    assert.equal(run.charge,skillCharge-1);
    run.charge = skillCharge;
    assert.ok(!tick(run,24).includes('skill'));
    assert.equal(run.charge,skillCharge);
    assert.ok(skillReady(run));
    const calls = [];
    for (let i=0;i<2;i++) activateSkill(run,(type,hero) => calls.push([type,hero]));
    assert.deepEqual(calls,[['skill',id]]);
    assert.equal(run.charge,0);
    assert.ok(!skillReady(run));
  });
}

test('Без бонусов способность готова после 160 убийств', () => {
  const run = arena({hero:'ghost'});
  for (let i=1;i<=160;i++) {
    run.enemies = [enemy()];
    run.cooldown = 0;
    const events = tick(run);
    assert.equal(run.kills,i);
    assert.equal(run.charge,i/2);
    assert.equal(events.includes('charged'),i===160);
    assert.equal(skillReady(run),i===160);
  }
});

test('Заряд от ящиков и убийств ограничен одной готовой способностью', () => {
  const run = arena();
  run.charge = skillCharge-1;
  run.props.push({prop:'crate',x:0,z:.01,bonus:'charge'});
  run.enemies = [enemy()];
  const events = tick(run);
  assert.equal(events.filter(type => type==='charged').length,1);
  assert.equal(run.kills,1);
  assert.equal(run.charge,skillCharge);
});

for (const hero of ['ranger','scout']) {
  test(`${hero}: без цели и между этапами заряд не тратится`, () => {
    const run = arena({hero});
    run.charge = skillCharge;
    run.enemies = [enemy(0,40),enemy(0,-1),enemy(0,3,0)];
    activateSkill(run);
    assert.equal(run.charge,skillCharge);
    run.enemies = [enemy(0,14)];
    for (const status of ['lost','draft','won']) {
      run.status = status;
      activateSkill(run);
      assert.equal(run.charge,skillCharge);
      assert.equal(run.strikes.length,0);
    }
  });
}

test('Гром: снаряды падают по очереди, каждый наносит урон в момент взрыва', () => {
  const run = arena();
  run.cooldown = 2;
  run.charge = skillCharge;
  run.enemies = [-3.6,0,3.6].map(x => enemy(x,17,15));
  activateSkill(run);
  assert.equal(run.strikes.length,3);
  tick(run,21);
  assert.deepEqual(run.enemies.map(e => e.hp),[15,15,15]);
  const bursts = [];
  for (let i=0;i<45;i++) step(run,1/60,(type,data) => {
    if (type==='blast' && data.artillery) bursts.push([data.x,run.time]);
  });
  assert.deepEqual(bursts.map(([x]) => x),[-3.6,0,3.6]);
  assert.ok(bursts[0][1]<bursts[1][1] && bursts[1][1]<bursts[2][1]);
  assert.deepEqual(run.enemies.map(e => e.hp),[8,8,8]);
  assert.equal(run.strikes.length,0);
});

test('Искра: молнии бьют по десяти ближайшим целям, за каждую гибель одна награда', () => {
  const run = arena({hero:'scout'});
  run.charge = skillCharge;
  run.cooldown = 2;
  run.enemies = Array.from({length:11},(_,i) => enemy(0,20-i));
  const far = run.enemies[0];
  activateSkill(run);
  const arcs = [];
  for (let i=0;i<40;i++) step(run,1/60,(type,data) => {
    if (type==='arc' && data.storm) arcs.push(data.to);
  });
  assert.equal(new Set(arcs).size,10);
  assert.deepEqual(run.enemies,[far]);
  assert.equal(run.score,500);
  assert.equal(run.charge,5);
});

test('Фантом может включить замедление на пустой дороге, повтор доступен после окончания', () => {
  const run = arena({hero:'ghost'});
  run.charge = skillCharge;
  activateSkill(run);
  assert.equal(run.slowTime,5);
  tick(run,60);
  run.charge = skillCharge;
  activateSkill(run);
  assert.equal(run.charge,skillCharge);
  assert.ok(Math.abs(run.slowTime-4)<1e-6);
  tick(run,241);
  assert.ok(skillReady(run));
});

test('Пассивные способности: +20% к каждой пуле, +25% к темпу и уклонение', () => {
  const ranger = arena(), scout = arena({hero:'scout'}), ghost = arena({hero:'ghost'});
  tick(ranger,40);
  tick(scout,40);
  assert.equal(rate(scout),rate(ranger)*1.25);
  assert.ok(scout.round>ranger.round);
  assert.deepEqual(ranger.bullets.map(b => b.power),Array(6).fill(1.2));
  ghost.random = () => .14;
  ghost.cooldown = 1;
  ghost.enemies = [enemy(0,.6)];
  assert.ok(tick(ghost).includes('evade'));
  assert.equal(ghost.hp,3);
});

test('Бочка подрывает камикадзе, цепочка не удваивает награду', () => {
  const run = arena();
  run.props.push({prop:'barrel',x:0,z:1.2,size:1.1,hp:1});
  run.enemies = [{...enemy(0,4.7),special:'bomb'},enemy(0,7)];
  const blasts = [];
  step(run,1/60,(type,data) => {
    if (type==='blast') blasts.push(data);
  });
  assert.deepEqual(blasts.map(b => b.barrel),[true,false]);
  assert.equal(run.kills,2);
  assert.equal(run.score,100);
  assert.equal(run.enemies.length,0);
});

test('Прямое попадание гранаты в бочку даёт только один усиленный взрыв', () => {
  const run = arena();
  run.weapon = 'grenade';
  run.props.push({prop:'barrel',x:0,z:1.2,size:1.1,hp:1});
  const blasts = [];
  step(run,1/60,(type,data) => {
    if (type==='blast') blasts.push(data);
  });
  assert.deepEqual(blasts.map(b => b.barrel),[true,false]);
});

test('Первый щитоносец выдерживает девять попаданий автомата Грома и теряет щит на десятом', () => {
  const run = newRun(1,0,() => 0);
  run.distance = 16;
  run.enemies = [];
  tick(run);
  const shield = run.enemies.find(e => e.special==='shield');
  const hp = shield.hp;
  run.enemies = [shield];
  run.bullets = [];
  run.props = [];
  shield.x = 0;
  shield.z = 16;
  run.cooldown = 0;
  const impacts = [];
  for (let i=0;i<100 && shield.armor>0;i++) {
    step(run,1/60,type => {
      if (type==='impact') impacts.push(shield.hp);
    });
  }
  assert.deepEqual(impacts.slice(0,9),Array(9).fill(hp));
  assert.equal(impacts.length,10);
  assert.equal(shield.armor,0);
  assert.ok(shield.hp<hp);
});

test('Щит принимает пулю вместо зомби позади, после разрушения открывает линию', () => {
  const run = arena();
  const shield = {...enemy(1.05,.94,4),special:'shield',armor:1};
  const target = enemy(0,1.3,3);
  run.enemies = [shield,target];
  assert.ok(tick(run).includes('break'));
  assert.equal(shield.armor,0);
  assert.equal(target.hp,3);
  run.cooldown = 0;
  tick(run);
  assert.equal(target.hp,1.8);
});

test('Мутант оставляет трёх мелких зомби, призыватель вызывает подкрепление', () => {
  const run = arena();
  run.enemies = [{...enemy(),special:'mutant'},{...enemy(2,15),special:'caller',timer:0}];
  assert.ok(tick(run).includes('call'));
  assert.equal(run.enemies.filter(e => e.size<.7).length,5);
  assert.equal(run.kills,1);
});

test('Прыгун сокращает дистанцию, плевун оставляет одну лужу на прежней полосе', () => {
  const run = arena();
  run.cooldown = 1;
  const jumper = {...enemy(0,9),special:'jumper'};
  run.enemies = [jumper,enemy(2,9),{...enemy(1,18),special:'spitter'}];
  tick(run,12);
  assert.ok(jumper.z<run.enemies[1].z-1);
  assert.equal(run.props.length,1);
  run.target = 3;
  tick(run,10);
  assert.equal(run.props[0].x,0);
});

for (const kind of ['wall','acid']) {
  test(`Препятствие ${kind}: объезд безопасен, столкновение наносит один удар`, () => {
    for (const x of [0,3]) {
      const run = arena();
      run.cooldown = 1;
      run.props.push({prop:kind,x,z:.06});
      tick(run,2);
      assert.equal(run.hp,x ? 3 : 2);
      assert.ok(run.props[0].z<0);
      run.immune = 0;
      assert.ok(!tick(run,157).includes('hurt'));
      assert.equal(run.props.length,0);
    }
  });
}

test('Лужа задевает героя один раз и обоих наступивших напарников даже при неуязвимости', () => {
  const run = arena({hero:'ghost',perks:['armor','magnet']});
  run.random = () => 0;
  run.immune = 1;
  run.count = 5;
  run.props.push({prop:'acid',x:0,z:1.75});
  const hits = [];
  let summary;
  for (let i=0;i<60;i++) step(run,1/60,(type,data) => {
    if (type==='hurt') hits.push(data.x);
    if (type==='poison') summary = data;
  });
  assert.deepEqual(hits.sort(),[-1,0,1]);
  assert.deepEqual(summary,{losses:2,wounded:true});
  assert.equal(run.hp,2);
  assert.ok(run.protected);
  assert.deepEqual(run.slots.slice(0,run.count).sort(),[0,3,4]);
});

test('Резерв спасает героя на последней жизни один раз, следующая лужа смертельна', () => {
  const run = arena({perks:['rescue']});
  run.hp = 1;
  run.props.push({prop:'acid',x:0,z:1},{prop:'acid',x:0,z:5});
  assert.ok(tick(run,35).includes('evade'));
  assert.equal(run.hp,1);
  assert.ok(!run.rescue);
  tick(run,25);
  assert.equal(run.loss,'acid');
});

test('После прохода героя в лужу можно войти сбоку вторым рядом', () => {
  const run = arena();
  run.count = 3;
  run.slots = [0,4,1,3,2];
  run.props.push({prop:'acid',x:3.6,z:.02});
  tick(run,13);
  assert.equal(run.count,3);
  run.target = 1;
  assert.equal(tick(run,30).filter(type => type==='hurt').length,1);
  assert.equal(run.hp,3);
  assert.deepEqual(run.slots.slice(0,run.count),[0,1]);
});

test('Лужу по центру можно обойти всем отрядом', () => {
  const run = arena();
  run.count = 5;
  run.props.push({prop:'acid',x:0,z:9});
  run.target = edge;
  assert.ok(!tick(run,145).includes('hurt'));
  assert.ok(run.props[0].passed);
});

for (const side of [-1,1]) {
  test(`Лужа ${side}: погибают бойцы обеих шеренг на одной стороне, герой цел`, () => {
    const run = arena();
    run.count = 5;
    run.props.push({prop:'acid',x:side*1.6,z:2});
    tick(run,60);
    assert.equal(run.count,3);
    assert.equal(run.hp,3);
    const xs = Array.from({length:run.count},(_,i) => position(run,i).x);
    assert.deepEqual(new Set(xs),new Set([0,-side,-2*side]));
  });

  test(`Автомобиль ${side}: у бампера один взрыв, две ближайшие потери, отряд продолжает бежать прямо`, () => {
    const run = arena();
    const car = {prop:'car',x:side*3.25,z:3.05};
    run.props.push(car);
    run.count = 5;
    run.x = run.target = side*3;
    const hits = [], blasts = [];
    const victims = [position(run,1),position(run,2)];
    for (let i=0;i<90;i++) {
      step(run,1/60,(type,data) => {
        if (type==='blast' && data.car) blasts.push(data);
        if (type==='hurt') hits.push({x:data.x,z:data.z});
      });
    }
    assert.equal(blasts.length,1);
    assert.equal(blasts[0].losses,2);
    assert.deepEqual(new Set(hits),new Set(victims));
    assert.deepEqual(run.slots.slice(0,run.count).sort(),[0,3,4]);
    assert.equal(run.hp,3);
    assert.equal(run.props.length,0);
    assert.ok(run.distance>8);
    assert.equal(run.target,side*3);
    assert.equal(run.x,side*3);
  });
}

test('Если весь отряд обошёл автомобиль, взрыва нет', () => {
  const run = arena();
  run.props.push({prop:'car',x:3.25,z:3.05});
  run.x = run.target = -1;
  run.count = 5;
  assert.ok(!tick(run,110).includes('blast'));
  assert.ok(run.props[0].z<-6);
  tick(run,80);
  assert.ok(!run.props.some(p => p.prop==='car'));
  assert.equal(run.count,5);
  assert.equal(run.hp,3);
});

test('Столкновение с бортом после прохода бампера: далёкий напарник остаётся в строю', () => {
  const run = arena();
  run.count = 2;
  run.x = 1.4;
  run.target = edge;
  run.props.push({prop:'car',x:3.25,z:0});
  assert.ok(tick(run).includes('blast'));
  assert.equal(run.count,2);
  assert.equal(run.hp,2);
  assert.equal(run.target,edge);
});

test('После первой потери под второй удар попадает ближайший напарник с новым индексом', () => {
  const run = arena();
  run.count = 5;
  run.slots = [0,2,1,3,4];
  run.x = run.target = 2.4;
  run.props.push({prop:'car',x:3.25,z:-.4});
  tick(run);
  assert.deepEqual(run.slots.slice(0,run.count).sort(),[0,1,3]);
});

test('Броня поглощает один удар взрыва, второго бойца отряд теряет', () => {
  const run = arena({perks:['armor']});
  run.count = 3;
  run.x = run.target = 3.25;
  run.props.push({prop:'car',x:3.25,z:3.05});
  const events = tick(run);
  assert.ok(events.includes('evade'));
  assert.equal(run.protected,false);
  assert.equal(run.count,2);
  assert.equal(run.hp,3);
  assert.equal(run.props.length,0);
});

test('Бампер задевает крайнего бойца именно при подходе его ряда', () => {
  const run = arena();
  run.count = 5;
  const car = {prop:'car',x:3.25,z:3.05};
  run.props.push(car);
  const ally = position(run,4);
  tick(run,14);
  assert.equal(run.count,5);
  const hits = [];
  for (let i=0;i<100;i++) step(run,1/60,(type,data) => {
    if (type==='hurt') hits.push(data);
  });
  assert.deepEqual(hits,[{reason:'car',ally:true,...ally}]);
  assert.equal(run.count,4);
});

test('Разрушенная баррикада пропускает отряд', () => {
  const run = arena();
  run.props.push({prop:'wall',x:0,z:1.4,hp:1,size:1.85});
  assert.ok(tick(run,20).includes('break'));
  assert.equal(run.hp,3);
  assert.equal(run.score,0);
});

for (const kind of ['tesla','grenade','sniper']) {
  test(`Снабжение ${kind}: новое оружие у всех, есть модель и особый эффект`, () => {
    const run = arena();
    run.count = 2;
    run.power = 2;
    run.props.push({prop:'air',x:0,z:.01,weapon:kind});
    const a = enemy(0,1.1,10), b = enemy(0,3,10);
    run.enemies = [a,b];
    const events = tick(run);
    assert.equal(run.weapon,kind);
    assert.equal(run.volley.length,2);
    const model = character('ghost');
    equip(model,kind);
    assert.ok(model.userData.parts.muzzle.position.z>=1);
    if (kind==='tesla') assert.ok(events.includes('arc') && b.hp<10);
    if (kind==='grenade') assert.ok(events.filter(t => t==='blast').length>=3);
    if (kind==='sniper') {
      tick(run,3);
      assert.ok(a.hp<10 && b.hp<10);
    }
  });
}

for (const [slot,prop,bonus,weapon] of [
  [1,'survivor'], [2,'crate','charge'], [3,'supply',null,'sniper'], [4,'air',null,'tesla']
]) {
  test(`Бонус ${prop} подбирает напарник на месте ${slot}, вспышка возникает у него`, () => {
    const run = arena();
    run.count = slot+1;
    const at = position(run,slot);
    const item = {prop,x:at.x+Math.sign(at.x)*.6,z:1.55,bonus,weapon};
    run.props.push(item);
    const received = [];
    for (let i=0;i<35;i++) {
      step(run,1/60,(type,data) => {
        if (type==='boost') received.push(data);
      });
    }
    assert.ok(item.z>at.z+1);
    assert.deepEqual(received,[{choice:weapon ?? bonus ?? 'recruit',...at,slot,from:{x:item.x,z:item.z}}]);
    assert.equal(run.props.length,0);
    if (weapon) assert.equal(run.weapon,weapon);
    if (prop==='survivor') assert.equal(run.count,3);
    if (bonus==='charge') assert.equal(run.charge,20);
  });
}

test('После потерь бонусы подбирают только оставшиеся бойцы на своих местах', () => {
  const run = arena();
  run.slots = [0,4,2,3,1];
  run.count = 2;
  run.props.push({prop:'crate',x:-1.6,z:.01,bonus:'charge'}, {prop:'supply',x:2,z:.01,weapon:'grenade'});
  tick(run,20);
  assert.deepEqual(run.props.map(p => p.prop),['crate']);
  assert.equal(run.charge,0);
  assert.equal(run.weapon,'grenade');
});

test('Боец подбирает ящик, войдя сбоку после прохода центра кольца', () => {
  const run = arena();
  run.props.push({prop:'crate',x:1.7,z:.01,bonus:'charge'});
  tick(run);
  assert.equal(run.charge,0);
  assert.ok(run.props[0].z<0);
  run.target = 1;
  tick(run,10);
  assert.equal(run.x,1);
  assert.equal(run.charge,20);
  assert.equal(run.props.length,0);
});

test('Касание внешнего края видимого кольца до центра бонуса', () => {
  const scene = new Object3D();
  const run = arena();
  const item = {prop:'crate',x:0,z:1.8,bonus:'heal'};
  run.hp = 2;
  run.props.push(item);
  roadObjects(scene)(run,1,.5,0);
  const ring = scene.children.find(m => m.geometry?.type==='RingGeometry');
  const radius = ring.geometry.parameters.outerRadius*ring.scale.x;
  tick(run,2);
  assert.equal(run.hp,2);
  for (let i=0;i<15 && item.z>radius && run.props.length;i++) tick(run);
  assert.ok(item.z>=radius-.09);
  assert.equal(run.hp,3);
});

test('Второй ряд после потерь входит в круг сбоку и получает бонус один раз', () => {
  const run = arena();
  run.slots = [0,4,2,3,1];
  run.count = 2;
  run.props.push({prop:'crate',x:3.64,z:-1.44,bonus:'charge'});
  const slots = [];
  tick(run);
  assert.equal(run.charge,0);
  run.target = 3;
  for (let i=0;i<25;i++) step(run,1/60,(type,data) => {
    if (type==='boost') slots.push(data.slot);
  });
  assert.deepEqual(slots,[4]);
  assert.equal(run.charge,20);
});

test('Диагональное касание между двумя шагами симуляции', () => {
  const run = arena();
  run.target = 1;
  // Обе конечные точки снаружи, ближайшая точка траектории внутри.
  run.props.push({prop:'crate',x:.61,z:-1.163,bonus:'charge'});
  tick(run);
  assert.equal(run.charge,20);
});

test('Мимо угла описанного квадрата: за пределами круга бонус остаётся', () => {
  const run = arena();
  run.props.push({prop:'crate',x:1.06,z:-.95,bonus:'charge'});
  tick(run,25);
  assert.equal(run.charge,0);
  assert.ok(run.props[0].passed);
});

for (const prop of ['survivor','supply','air','crate','barrel','wall','acid']) {
  test(`${prop}: пропущенный объект движется за отрядом до выхода из кадра`, () => {
    const run = arena();
    const item = {prop,x:3,z:.02};
    if (prop==='supply' || prop==='air') item.weapon = 'sniper';
    if (prop==='crate') item.bonus = 'charge';
    if (prop==='barrel' || prop==='wall') Object.assign(item,{hp:1,size:1.2});
    run.props.push(item);
    run.cooldown = 1;
    tick(run,16);
    run.x = run.target = 3;
    run.count = 5;
    run.cooldown = 0;
    const events = tick(run,55);
    assert.ok(run.props.includes(item) && item.z<-4.8);
    assert.ok(!events.some(e => ['hurt','break','boost','blast'].includes(e)));
    tick(run,105);
    assert.ok(!run.props.includes(item));
  });
}

test('Пройденная лужа продолжает уходить за край кадра при выходе босса', () => {
  const run = arena();
  run.wave = 11;
  run.distance = finish-.1;
  run.props.push({prop:'acid',x:3,z:.01});
  tick(run,2);
  assert.ok(run.boss);
  run.target = 3;
  assert.ok(!tick(run,50).includes('hurt'));
  assert.ok(run.props[0].z<-4);
  tick(run,110);
  assert.equal(run.props.length,0);
});

test('Каждый из двух одинаковых грузов виден вместе со своим оружием и кольцом', () => {
  const scene = new Object3D();
  const draw = roadObjects(scene);
  const run = arena();
  const cargo = z => ({prop:'supply',weapon:'sniper',x:3,z});
  run.props = [cargo(.01),cargo(8)];
  tick(run,6);
  const visible = () => scene.children.filter(m => m.visible);
  draw(run,1,.5,0);
  assert.equal(visible().length,6);
  for (const {z} of run.props) assert.equal(visible().filter(m => m.position.z===-z).length,3);
  run.props.shift();
  draw(run,2,.5,0);
  assert.equal(visible().length,3);
  assert.ok(visible().every(m => m.position.z===-run.props[0].z));
});

test('Магнит расширяет радиус каждого бойца, один ящик даёт заряд один раз', () => {
  const run = arena({perks:['magnet']});
  run.count = 5;
  run.props.push({prop:'crate',x:3.5,z:.01,bonus:'charge'}, {prop:'crate',x:0,z:.01,bonus:'charge'});
  assert.equal(tick(run,20).filter(type => type==='boost').length,2);
  assert.equal(run.charge,40);
});

test('На пять ворот один оружейный груз и один выживший или ящик, между ними 86 м', () => {
  const kinds = new Set(), weapons = new Set();
  for (let seed=1;seed<=24;seed++) {
    const run = newRun(1,0,seeded(seed),{endless:true});
    const bonuses = new Map();
    run.cooldown = Infinity;
    for (let i=0;i<6000 && run.distance<finish*2;i++) {
      run.enemies = [];
      step(run,1/60);
      if (run.status==='draft') continueRun(run);
      for (const p of run.props) {
        if (p.weapon || p.prop==='crate' || p.prop==='survivor') {
          bonuses.set(p,run.distance+p.z);
          kinds.add(p.prop);
          if (p.weapon) weapons.add(p.weapon);
        }
      }
    }
    assert.ok(run.distance>=finish*2);
    assert.equal(bonuses.size,4);
    const pairs = [...bonuses.entries()];
    for (const i of [0,2]) {
      const [[a,x],[b,y]] = pairs.slice(i,i+2);
      assert.notEqual(!!a.weapon,!!b.weapon);
      assert.ok(Math.abs(y-x-86)<.1);
    }
  }
  assert.deepEqual(kinds,new Set(['supply','air','crate','survivor']));
  assert.deepEqual(weapons,new Set(['tesla','grenade','sniper']));
});

test('Вертолёт не появляется сразу после пополнения отряда в воротах', () => {
  const run = newRun(1,0,() => 0);
  takeGate(run,'recruit');
  takeGate(run,'double');
  assert.equal(run.count,4);
  assert.deepEqual(run.props.map(p => p.prop),['supply']);
});

test('Груз летит вместе с вертолётом, после сброса опускается на отмеченную полосу', () => {
  const aircraft = helicopter();
  const crate = new Object3D();
  for (const [x,aspect] of [[-2.7,.5],[2.7,2]]) {
    const fly = z => aircraft.userData.fly(crate,x,z,1,aspect);
    fly(18);
    assert.equal(crate.position.x,aircraft.position.x);
    assert.ok(Math.abs(crate.position.x-x)>1);
    const lift = crate.position.y;
    fly(13);
    assert.ok(crate.position.y>0 && crate.position.y<lift);
    assert.equal(crate.position.x,x);
    assert.ok(Math.abs(aircraft.position.x-x)>1);
    fly(10);
    assert.deepEqual(crate.position.toArray(),[x,0,-10]);
  }
});

test('После смены героя и костюма выживший на дороге выглядит как боец отряда', () => {
  const scene = new Object3D();
  const draw = roadObjects(scene);
  const clothing = model => model.userData.close.children.find(m => m.isSkinnedMesh && m.geometry.hasAttribute('color')).geometry;
  for (const {id} of heroes) {
    const run = arena({hero:id});
    run.props.push({prop:'survivor',x:2.7,z:5});
    for (const skin of outfits.keys()) {
      draw(run,1,.5,skin);
      const visible = scene.children.filter(m => m.visible && m.userData.human);
      assert.equal(visible.length,1);
      assert.equal(visible[0].userData.id,id);
      assert.equal(clothing(visible[0]).id,clothing(character(id,false,skin)).id);
    }
  }
});

test('Выживший поворачивается всем корпусом и машет рукой перед собой', () => {
  const model = survivor('scout',0);
  const {head,chest,gun} = model.userData.parts;
  const {lower,forearm} = model.userData.parts[1].arm;
  assert.equal(gun.visible,false);
  const xs = [];
  for (const t of [0,Math.PI/14,3*Math.PI/14]) {
    waveToPlayer(model,t,.32);
    const forward = chest.getWorldDirection(new Vector3());
    assert.ok(forward.x>.25 && forward.z>.9);
    assert.ok(forward.dot(head.getWorldDirection(new Vector3()))>.96);
    const hand = chest.worldToLocal(lower.localToWorld(forearm.clone()));
    assert.ok(hand.y>.92 && hand.z>.18);
    xs.push(hand.x);
  }
  assert.ok(Math.max(...xs)-Math.min(...xs)>.24);
});

test('В выживании карта не прерывает маршрут, сохраняет отряд и меняет локацию', () => {
  const run = arena({hero:'scout',endless:true});
  run.distance = finish-.01;
  run.wave = 13;
  run.weapon = 'tesla';
  run.count = 3;
  const place = run.place;
  tick(run);
  assert.equal(run.boss,null);
  assert.equal(run.status,'draft');
  assert.equal(new Set(run.offers).size,3);
  const {distance} = run;
  tick(run,12);
  assert.equal(run.distance,distance);
  const card = run.offers[0];
  assert.equal(continueRun(run,'invalid'),undefined);
  assert.equal(continueRun(run,card),run);
  assert.equal(continueRun(run,card),undefined);
  assert.deepEqual(run.cards,[card]);
  assert.notEqual(run.place,place);
  assert.equal(run.count,3);
  assert.equal(run.weapon,'tesla');
  tick(run);
  assert.ok(run.distance>distance);
});

test('Карты действуют до конца забега, не дублируются и не переходят в новую игру', () => {
  let run = arena({hero:'ghost'});
  for (let i=0;i<=Object.keys(cards).length;i++) {
    run.distance = finish;
    run.wave = 11;
    run.enemies = [];
    run.gate = null;
    tick(run);
    for (const boss of run.bosses) {
      boss.hp = 1;
      boss.armor = 0;
      boss.burn = 1;
    }
    tick(run,40);
    assert.equal(run.status,'won');
    assert.ok(run.offers.every(key => !run.cards.includes(key)));
    assert.equal(run.offers.length,Math.min(3,Object.keys(cards).length-i));
    const chosen = run.offers[0];
    const next = continueRun(run,chosen);
    assert.equal(next.score,run.score);
    assert.equal(next.hero,'ghost');
    assert.equal(next.weapon,'rifle');
    if (chosen) assert.ok(next.cards.includes(chosen));
    run = next;
  }
  assert.equal(run.cards.length,Object.keys(cards).length);
  run.distance = finish;
  run.wave = 11;
  tick(run);
  run.boss.z = 1.301;
  tick(run);
  assert.equal(run.status,'lost');
  assert.deepEqual(run.cards,[]);
  assert.equal(continueRun(run),undefined);
  assert.deepEqual(newRun().cards,[]);
});

test('Магнит расширяет подбор выживших, броня и резерв спасают по одному разу', () => {
  const run = arena({perks:['magnet','armor','rescue']});
  run.props = [{prop:'survivor',x:1.5,z:.01}];
  tick(run);
  assert.equal(run.count,2);
  run.hp = 1;
  for (const [count,hp] of [[2,1],[1,1],[1,1],[1,0]]) {
    run.immune = 0;
    run.props = [{prop:'car',x:0,z:.01}];
    tick(run);
    assert.deepEqual([run.count,run.hp],[count,hp]);
  }
});

test('Дрон, криопатроны и аптечка работают без выстрелов бойца', () => {
  const run = arena({perks:['drone','cold','medic']});
  run.cooldown = 3;
  run.enemies = [enemy(0,18,3)];
  run.kills = 99;
  run.hp = 2;
  tick(run);
  assert.ok(run.enemies[0].chill>0);
  tick(run,48);
  assert.equal(run.hp,3);
  assert.equal(run.kills,100);
});

test('Карта фугаса добавляет взрыв только на десятый залп', () => {
  const run = arena({perks:['salvo']});
  run.enemies = [enemy(0,1.3,12)];
  run.round = 8;
  assert.ok(!tick(run).includes('blast'));
  run.cooldown = 0;
  assert.ok(tick(run).includes('blast'));
});

test('Прицел захватывает врага за границей обычного сектора', () => {
  for (const enabled of [false,true]) {
    const run = arena({perks:enabled ? ['sight'] : []});
    run.enemies = [enemy(3.45,20)];
    tick(run);
    assert.equal(run.bullets[0].target,enabled ? run.enemies[0] : undefined);
  }
});

test('Реакция срабатывает на седьмом убийстве и задевает соседа', () => {
  const run = arena({perks:['chain']});
  run.kills = 5;
  run.enemies = [enemy(),enemy(0,1.5),enemy(2,2)];
  assert.ok(!tick(run).includes('blast'));
  run.cooldown = 0;
  assert.ok(tick(run).includes('blast'));
  assert.equal(run.kills,8);
});

test('В выживании можно пропустить выбор и пройти полный цикл локаций без боссов', () => {
  const run = arena({endless:true});
  const seen = new Set();
  for (let i=1;i<=places.length;i++) {
    seen.add(run.place.id);
    run.distance = i*finish-.01;
    run.wave = Math.ceil(i*finish/19)+1;
    tick(run);
    assert.equal(run.status,'draft');
    assert.equal(run.boss,null);
    continueRun(run);
    assert.equal(run.status,'playing');
    assert.deepEqual(run.cards,[]);
  }
  assert.equal(seen.size,6);
  assert.equal(run.place,places[0]);
});

test('Когда все карты собраны, выживание продолжается без остановки и возвращает защиту', () => {
  const run = arena({endless:true,perks:Object.keys(cards)});
  run.protected = run.rescue = false;
  run.distance = finish-.01;
  run.wave = 13;
  tick(run);
  assert.equal(run.status,'playing');
  assert.ok(run.protected && run.rescue);
  assert.equal(run.level,2);
  assert.equal(run.offers.length,0);
});

test('В выживании при одинаковом размере волн растут скорость, здоровье, броня и число особых зомби', () => {
  // В каждой двенадцатой волне одинаковый вид зомби и один щитоносец.
  const run = newRun(1,0,() => .4,{endless:true,perks:Object.keys(cards)});
  run.cooldown = Infinity;
  run.gate = null;
  const waves = [];
  for (let i=0;i<60*420 && waves.length<9;i++) {
    run.enemies = [];
    run.props = [];
    step(run,1/60);
    if (!run.enemies.length || run.wave%12) continue;
    const regular = run.enemies.find(e => !e.special);
    const shield = run.enemies.find(e => e.special==='shield');
    assert.ok(shield);
    waves.push({hp:regular.hp,speed:regular.speed,armor:shield.armor,
      count:run.enemies.length,specials:run.enemies.filter(e => e.special).length});
  }
  assert.equal(waves.length,9);
  assert.ok(waves.at(-1).specials>waves[0].specials);
  for (const [i,next] of waves.slice(1).entries()) {
    const prev = waves[i];
    assert.equal(next.count,prev.count);
    assert.ok(next.hp>prev.hp && next.speed>prev.speed);
    assert.ok(next.armor>prev.armor);
  }
});

test('В поздних волнах зомби прорываются даже через залпы пяти снайперов со всеми картами', () => {
  const run = arena({endless:true,perks:Object.keys(cards)});
  run.count = 5;
  run.power = 4;
  run.rate = 2.4;
  run.weapon = 'sniper';
  run.distance = 9*finish;
  run.level = 10;
  run.wave = Math.ceil((run.distance+3)/19);
  const hits = [];
  for (let i=0;i<60*20 && run.status==='playing';i++) {
    run.target = 2*Math.sin(run.time*1.9);
    step(run,1/60,(type,data) => {
      if (type==='hurt') hits.push(data.reason);
    });
  }
  assert.ok(run.kills>0);
  assert.ok(hits.includes('breach'));
  assert.equal(run.status,'lost');
});

test('Ящики восстанавливают здоровье, дают броню при полном здоровье или заряд', () => {
  const run = arena();
  run.hp = 2;
  for (const bonus of ['heal','heal','charge']) {
    run.props.push({prop:'crate',x:0,z:.01,bonus});
    tick(run);
  }
  assert.equal(run.hp,3);
  assert.ok(run.protected);
  assert.equal(run.charge,20);
});

test('Усиленный автомат пробивает первую цель и рикошетит в сторону', () => {
  const run = arena();
  run.power = 2;
  run.rate = 1.35;
  const first = enemy(0,1.2,12), side = enemy(1,1.2,12), back = enemy(0,3.8,12);
  run.enemies = [first,side,back];
  assert.ok(tick(run).includes('arc'));
  assert.ok(first.hp<12 && side.hp<12);
  assert.equal(back.hp,12);
  tick(run,4);
  assert.ok(back.hp<12);
});

test('Усиленный дробовик поджигает цель и делает второй выстрел дуплета раньше', () => {
  const run = arena();
  run.weapon = 'shotgun';
  run.power = 2;
  run.rate = 1.35;
  run.streak = 3;
  run.enemies = [enemy(0,2,70)];
  const events = tick(run,6);
  assert.ok(run.enemies[0].burn>0);
  assert.equal(events.filter(type => type==='shot').length,2);
});

test('Усиленный миниган разгоняется и выпускает разрывную пулю каждый восьмой залп', () => {
  const run = arena();
  run.weapon = 'minigun';
  run.power = 2;
  run.rate = 1.35;
  const start = rate(run);
  tick(run,24);
  assert.ok(rate(run)>start);
  assert.deepEqual(run.bullets.filter(b => b.explosive),[run.bullets[7]]);
});

test('Каждый зомби в волне получает случайную 3D-модель', () => {
  const run = newRun(1, 0, seeded());
  const types = new Set(run.enemies.map(enemy => enemy.type));
  assert.ok(types.size > 1);
  const models = Array.from({length:6}, (_, i) => {
    const {type} = newRun(1, 0, () => (i+.5)/6).enemies[0];
    const {head,body} = character(type).userData.parts;
    return [body.scale.x,head.children[0].geometry.attributes.position.count].join();
  });
  assert.equal(new Set(models).size, 6);
});

test('Отдача оружия не меняет положение головы Искры', () => {
  const model = character('scout');
  const {head,gun} = model.userData.parts;
  pose(model,1);
  const before = head.rotation.clone();
  const barrel = gun.position.z;
  pose(model,1,{shotAge:0});
  assert.ok(head.rotation.equals(before));
  assert.ok(gun.position.z < barrel);
});

for (const id of ['worker','punk','patient','brute','hazmat','guard']) {
  test(`При сближении ${id} тянется к отряду, после попадания отшатывается`, () => {
    const model = character(id);
    const {head} = model.userData.parts;
    function reach(lunge) {
      let total = 0;
      for (let i=0;i<12;i++) {
        pose(model,i*Math.PI/6,{lunge,running:id==='punk'});
        for (const side of [-1,1]) {
          const {lower,forearm} = model.userData.parts[side].arm;
          total += lower.localToWorld(forearm.clone()).z;
        }
      }
      return total/24;
    }
    assert.ok(reach(1)>reach(0)+.1);
    pose(model,1);
    const before = head.getWorldPosition(new Vector3());
    pose(model,1,{hit:1});
    assert.ok(head.getWorldPosition(new Vector3()).z<before.z-.1);
  });
}

test('Неровная походка пациента: одна стопа волочится ниже другой', () => {
  const model = character('patient');
  const heights = [];
  for (const side of [-1,1]) {
    const foot = model.userData.parts[side].foot;
    pose(model,(side<0 ? .21 : .71)*2*Math.PI);
    heights.push(foot.getWorldPosition(new Vector3()).y);
  }
  assert.ok(heights[0]+.08<heights[1]);
});

for (const id of ['ranger','scout','ghost','worker','boss']) {
  test(`Шаг ${id}: пятка поднимается, колено сгибается, носок меняет наклон`, () => {
    const model = character(id);
    const {shin,foot} = model.userData.parts[1];
    function leg(cycle) {
      pose(model,cycle*Math.PI*2);
      model.updateMatrixWorld(true);
      return {heel:foot.matrixWorld.elements[13],bend:shin.rotation.x,pitch:foot.rotation.x};
    }
    const support = leg(.12), swing = leg(.71);
    assert.ok(swing.heel > support.heel+.13);
    assert.ok(swing.bend > support.bend+.45);
    assert.notEqual(swing.pitch,support.pitch);
    const start = leg(0), end = leg(1);
    for (const key of Object.keys(start)) assert.ok(Math.abs(start[key]-end[key]) < 1e-8);
  });
}

for (const id of ['ranger','scout']) {
  test(`Защита ног ${id}: ремни и чашка видны поверх одежды при сгибании колена`, () => {
    const model = character(id);
    const {parts,close} = model.userData;
    for (const cycle of [.08,.45,.6,.81]) {
      pose(model,cycle*2*Math.PI,{strafe:.65});
      model.updateMatrixWorld(true);
      for (const side of [-1,1]) {
        const {thigh,shin,pad} = parts[side];
        const knee = shin.getWorldPosition(new Vector3());
        const outside = new Vector3(side,0,0).transformDirection(shin.matrixWorld);
        const front = thigh.getWorldDirection(new Vector3()).add(shin.getWorldDirection(new Vector3())).normalize();
        function surface(center,direction) {
          const origin = center.clone().addScaledVector(direction,.26);
          const ray = new Raycaster(origin,direction.clone().negate(),0,.25);
          return ray.intersectObject(close)[0]?.object;
        }
        assert.ok(pad.getWorldDirection(new Vector3()).dot(front)>.99);
        assert.ok(surface(knee,front)===pad);
        for (const [bone,y] of [[thigh,.14],[shin,-.125],[shin,-.31],[shin,-.49]]) {
          const up = new Vector3(0,1,0).transformDirection(bone.matrixWorld);
          assert.ok(surface(knee.clone().addScaledVector(up,y),outside)?.parent===bone);
        }
        const cuff = shin.localToWorld(new Vector3(side*.052,-.455,0));
        assert.ok(surface(cuff,shin.getWorldDirection(new Vector3()).negate())?.parent===shin);
        const inside = new Vector3(-side,0,1).transformDirection(shin.matrixWorld);
        assert.ok(surface(cuff,inside)?.parent===shin);
      }
    }
  });
}

for (const strafe of [-1,1]) {
  test(`Боковой шаг ${strafe}: опорная стопа остаётся на земле, оружие направлено вперёд`, () => {
    const model = character('scout');
    const {muzzle} = model.userData.parts;
    const foot = model.userData.parts[1].foot;
    function support(cycle) {
      pose(model,cycle*2*Math.PI,{strafe});
      assert.ok(muzzle.getWorldDirection(new Vector3()).z > .99);
      return foot.getWorldPosition(new Vector3());
    }
    const start = support(.09), end = support(.24);
    assert.ok(Math.abs(start.y-end.y) < .01);
    assert.ok((end.x-start.x)*strafe > .2);
  });
}

test('У дробовика подвижное цевьё и сильнее отдача, у минигана вращаются стволы', () => {
  const model = character('ranger');
  const parts = model.userData.parts;
  pose(model,0,{shotAge:0});
  const rifle = parts.gun.position.z;
  equip(model,'shotgun');
  pose(model,0,{shotAge:0});
  assert.ok(parts.gun.position.z < rifle);
  const pump = parts.frame.children[0];
  pose(model,1,{shotAge:.15});
  assert.ok(pump.position.z < -.1);
  equip(model,'minigun');
  pose(model,1,{shotAge:0});
  const rotor = parts.frame.children[0];
  const angle = rotor.rotation.z;
  pose(model,2,{shotAge:0});
  assert.notEqual(rotor.rotation.z,angle);
  assert.deepEqual(parts.gun.children,[parts.frame]);
});

for (const kind of ['rifle','shotgun','minigun']) {
  test(`Трассер ${kind} начинается на срезе ствола с учётом поворота, отдачи и масштаба`, () => {
    const run = newRun(1,0,seeded());
    run.weapon = kind;
    run.count = 2;
    run.round = kind === 'minigun' ? 2 : 0;
    step(run,1/60);
    const model = character('scout');
    equip(model,kind);
    const {x,z} = position(run,1);
    model.position.set(x,0,-z);
    model.rotation.y = Math.PI;
    model.scale.setScalar(.81);
    pose(model,1.4,{aim:.32,shotAge:0,spin:1.75});
    const {muzzle,frame} = model.userData.parts;
    const origin = muzzle.getWorldPosition(new Vector3());
    const barrel = kind === 'minigun' ? frame.children[0] : frame;
    const tip = kind === 'minigun' ? [.076,0,1.29] : kind === 'shotgun' ? [0,.04,1.17] : [0,.02,1.024];
    const end = barrel.localToWorld(new Vector3(...tip));
    const bullets = run.bullets.filter(b => b.shot === run.volley[1]);
    assert.equal(bullets.length,kind === 'shotgun' ? 5 : 1);
    for (const b of bullets) {
      const start = new Vector3(), head = new Vector3();
      assert.ok(tracer(b,run.time,origin,start,head));
      assert.ok(start.distanceTo(end) < 1e-6);
      assert.ok(head.z < start.z && head.distanceTo(start) < .7);
      assert.ok(tracer(b,run.time+.05,origin,start,head));
      assert.ok(start.distanceTo(end)>1);
    }
  });
}

test('Ускоренный миниган оставляет промежутки между трассерами и сохраняет боевые пули', () => {
  const run = newRun();
  run.weapon = 'minigun';
  run.rate = 2.05;
  run.enemies = [];
  for (let i=0;i<48;i++) step(run,1/60);
  const visible = run.bullets.filter(b => tracer(b,run.time,new Vector3(0,1.7,-1.5),new Vector3(),new Vector3()));
  assert.ok(run.bullets.length >= 25);
  assert.ok(visible.length >= 3 && visible.length <= 5);
  for (let i=1;i<visible.length;i++) assert.ok(visible[i-1].z-visible[i].z>4);
});

test('Даже первая группа из одних громил полностью уничтожается по центру', () => {
  const run = newRun(1,0,() => .99);
  const first = new Set(run.enemies);
  const deaths = [];
  for (let i=0;i<180;i++) step(run,1/60,(event,enemy) => {
    if (event === 'kill') deaths.push(enemy);
  });
  assert.equal(run.kills,first.size);
  assert.equal(deaths.length,first.size);
  assert.deepEqual(new Set(deaths),first);
  assert.equal(run.hp,3);
  assert.equal(run.breaches,0);
});

test('Контакт с зомби сначала отнимает бойца, затем жизнь', () => {
  const run = newRun();
  run.count = 2;
  run.cooldown = 1;
  const enemy = {...run.enemies[0],x:0,z:.6};
  run.enemies = [{...enemy}];
  step(run,1/60);
  assert.equal(run.count,1);
  assert.equal(run.hp,3);
  for (let i=0;i<49;i++) step(run,1/60);
  run.enemies = [enemy];
  step(run,1/60);
  assert.equal(run.hp,2);
});

test('После попадания в середину строя новобранец занимает освободившееся место', () => {
  const run = newRun();
  run.count = 5;
  run.cooldown = 1;
  const places = () => Array.from({length:run.count},(_,i) => position(run,i).x).sort((a,b) => a-b);
  run.enemies = [{...run.enemies[0],x:-1,z:-.53}];
  step(run,1/60);
  assert.deepEqual(places(),[-2,0,1,2]);
  run.gate = {z:.02,options:['power','recruit']};
  step(run,1/60);
  assert.deepEqual(places(),[-2,-1,0,1,2]);
});

test('Каждые пять пропущенных зомби наносят удар, каждый учитывается один раз', () => {
  const run = newRun();
  run.count = 2;
  const enemy = run.enemies[0];
  const missed = () => ({...enemy,x:4,z:-1.99});
  run.enemies = Array.from({length:breachLimit-1},missed);
  step(run,1/60);
  step(run,1/60);
  assert.equal(run.breaches,4);
  assert.equal(run.count,2);
  run.enemies = Array.from({length:breachLimit+1},missed);
  step(run,1/60);
  assert.equal(run.breaches,0);
  assert.equal(run.count,1);
  assert.equal(run.hp,2);
  assert.equal(run.score,0);
});

test('Без движения пропущенные зомби заканчивают забег до босса', () => {
  const run = newRun(1,0,seeded());
  for (let i=0;i<60*45 && run.status==='playing';i++) step(run,1/60);
  assert.equal(run.status,'lost');
  assert.equal(run.boss,null);
});

for (const side of [-1, 1]) {
  test(`Ворота ${side < 0 ? 'слева' : 'справа'} дают ровно одно усиление`, () => {
    const run = newRun(1, 0, seeded());
    run.gate.options = ['recruit', 'power'];
    run.target = side * 2;
    const received = [];
    for (let i=0; i<330; i++) {
      step(run, 1/60, (event, data) => {
        if (event === 'boost') received.push(data.choice);
      });
    }
    assert.deepEqual(received, [side < 0 ? 'recruit' : 'power']);
    assert.equal(run.count, side < 0 ? 2 : 1);
    assert.equal(run.power, side < 0 ? 1 : 2);
  });
}

function takeGate(run, choice) {
  run.gate.z = .01;
  run.gate.options = ['recruit',choice];
  step(run,1/60);
}

test('Ворота обещают и дают 20 единиц заряда', () => {
  const run = newRun(1,0,seeded());
  assert.equal(boosts.charge.amount,'+20');
  takeGate(run,'charge');
  assert.equal(run.charge,20);
});

for (const endless of [false,true]) {
  test(`${endless ? 'Выживание' : 'Этапы'}: первый выбор фиксирован, дальше при одинаковом отряде разные усиления`, () => {
    const alternatives = new Set();
    for (let seed=1;seed<=60;seed++) {
      const run = newRun(1,0,seeded(seed),{endless});
      assert.deepEqual(new Set(run.gate.options),new Set(['recruit','power']));
      takeGate(run,'recruit');
      alternatives.add(run.gate.options.find(option => !['shotgun','minigun'].includes(option)));
    }
    for (const key of ['double','power','rapid']) assert.ok(alternatives.has(key));
  });
}

test('В выживании на пределе усилений можно сохранить редкое оружие, заряд и броня не повторяются', () => {
  const offers = new Set();
  for (let seed=1;seed<=60;seed++) {
    const run = newRun(1,0,seeded(seed),{endless:true});
    Object.assign(run,{distance:1100,level:5,wave:60,passed:25,count:5,weapon:'sniper',
      power:5,rate:2.4,charge:skillCharge,protected:true});
    for (let i=0;i<5;i++) {
      takeGate(run,'fury');
      const {options} = run.gate;
      assert.notEqual(options[0],options[1]);
      assert.ok(options.some(key => key==='fury' || key==='shells'));
      assert.ok(!run.props.some(p => p.weapon && options.includes(p.weapon)));
      for (const key of options) offers.add(key);
    }
    for (const p of run.props) {
      if (p.weapon) assert.notEqual(p.weapon,'sniper');
      if (p.prop==='crate') assert.ok(['fury','shells'].includes(p.bonus));
    }
  }
  for (const key of ['power','rapid','charge','armor','recruit','heal','sniper']) assert.ok(!offers.has(key));
  for (const key of ['fury','shells','tesla','grenade']) assert.ok(offers.has(key));
});

test('Порог урона открывает новые улучшения на 690 и 1150 м только в выживании', () => {
  const run = newRun(1,0,seeded(),{endless:true});
  run.wave = 70;
  run.power = 4;
  for (const [distance,power] of [[680,4],[690,5],[1140,5],[1150,6]]) {
    run.distance = distance;
    run.level = Math.floor(distance/finish)+1;
    takeGate(run,'power');
    assert.equal(run.power,power);
  }
  const stage = newRun(12,0,seeded());
  stage.power = 4;
  takeGate(stage,'power');
  assert.equal(stage.power,4);
});

test('При полном заряде ящик даёт фугасы, на пределе урона ворота усиливают выстрелы на 8 секунд', () => {
  const run = newRun(1,0,seeded(),{endless:true});
  run.enemies = [];
  run.wave = 11;
  run.power = 4;
  run.charge = skillCharge;
  run.props.push({prop:'crate',bonus:'charge',x:0,z:0});
  takeGate(run,'power');
  const shot = round => {
    run.cooldown = 0;
    run.round = round-1;
    tick(run);
    return run.bullets.at(-1);
  };
  assert.ok(!shot(2).explosive);
  tick(run,450);
  const boosted = shot(3);
  assert.ok(boosted.explosive);
  tick(run,30);
  const normal = shot(6);
  assert.ok(!normal.explosive);
  assert.equal(boosted.power,normal.power*1.5);
  assert.equal(normal.power,4.8);
});

for (const roll of [.29,.3,.85]) {
  test(`Оружие во вторых и четвёртых воротах, вероятность штрафа 30%: ${roll}`, () => {
    const run = newRun(1,0,() => roll);
    const offers = [];
    for (let i=0;i<5;i++) {
      const {options} = run.gate;
      assert.equal(options.filter(key => boosts[key].bad).length,i && roll < .3 ? 1 : 0);
      if (i===1 || i===3) offers.push(options.find(key => ['shotgun','minigun'].includes(key)));
      takeGate(run,'power');
    }
    assert.deepEqual(offers.sort(),['minigun','shotgun']);
  });
}

test('Штрафы снижают урон и темп, положительные ворота их восстанавливают', () => {
  const run = newRun();
  takeGate(run,'power');
  takeGate(run,'weaken');
  assert.equal(run.power,1);
  takeGate(run,'slow');
  assert.equal(run.rate,.8);
  takeGate(run,'rapid');
  assert.ok(run.rate>1);
  takeGate(run,'power');
  assert.equal(run.power,2);
});

for (const kind of ['shotgun','minigun']) {
  test(`Ворота ${kind}: меняются залп, темп и звуковое событие всего отряда`, () => {
    const run = newRun();
    run.count = 2;
    run.cooldown = .1;
    run.gate.z = .01;
    run.gate.options = ['power',kind];
    const sounds = [];
    const emit = (event,data) => { if (event === 'shot') sounds.push(data); };
    step(run,1/60,emit);
    assert.equal(run.weapon,kind);
    assert.equal(run.bullets.length,kind === 'shotgun' ? 10 : 2);
    assert.ok(run.bullets.every(b => b.weapon === kind));
    if (kind === 'shotgun') assert.equal(new Set(run.bullets.slice(0,5).map(b => b.slope)).size,5);
    for (let i=0;i<6;i++) step(run,1/60,emit);
    assert.deepEqual(sounds,kind === 'shotgun' ? [kind] : [kind,kind]);
    assert.equal(newRun().weapon,'rifle');
  });
}

function bossFight(level = 1) {
  const run = newRun(level,0,seeded());
  run.distance = finish;
  run.wave = 11;
  run.gate = null;
  run.cooldown = 10;
  run.count = 5;
  while (!run.attack && run.time < 2) {
    run.enemies = [...run.bosses];
    step(run,1/60);
  }
  assert.ok(run.attack);
  return run;
}

function strike(run) {
  const hits = [];
  while (run.attack && run.time < 4) {
    step(run,1/60,(event,data) => {
      if (event === 'hurt') hits.push(data);
    });
  }
  assert.equal(run.attack,null);
  return hits;
}

test('Мясник делает рывок, время до контакта остаётся точным', () => {
  const run = bossFight(2);
  const boss = run.boss;
  assert.equal(boss.kind,'butcher');
  const start = boss.z;
  const time = run.time;
  const seconds = timeToContact(boss);
  tick(run,36);
  assert.ok(start-boss.z<boss.speed*.6);
  assert.ok(Math.abs(timeToContact(boss)-(seconds-.6))<1e-6);
  const z = boss.z;
  tick(run,10);
  assert.ok(z-boss.z>boss.speed/6+.2);
  run.cooldown = Infinity;
  run.target = edge;
  while (run.status==='playing' && run.time<26) {
    if (run.attack) run.target = run.attack.x<0 ? edge : -edge;
    tick(run);
  }
  assert.equal(run.loss,'overrun');
  assert.ok(Math.abs(run.time-time-seconds)<1/60);
});

for (const hero of ['ranger','scout']) {
  for (const level of [1,2,3,4,5]) {
    test(`${hero}, этап ${level}: босс за толпой теряет 12% шкалы, включая броню`, () => {
      const run = bossFight(level);
      run.hero = hero;
      run.charge = skillCharge;
      run.enemies.unshift(...Array.from({length:12},(_,i) => enemy(0,12+i*.45)));
      const hp = run.boss.hp;
      const hits = [];
      activateSkill(run);
      for (let i=0;i<52;i++) step(run,1/60,(event,data) => {
        if (event==='blast' && data.artillery) {
          assert.ok(run.bosses.some(b => b.x===data.x && b.z===data.z));
          hits.push(data);
        }
        if (event==='arc' && data.storm) hits.push(data.to);
      });
      assert.equal(hits.length,hero==='ranger' ? 3 : 10);
      const remaining = run.bosses.reduce((sum,b) => sum+b.hp+b.armor,0);
      assert.ok(Math.abs(remaining-run.bossMax*.88)<1e-6);
      assert.ok(Math.abs(run.skillDamage-(run.bossMax-remaining))<1e-6);
      if (level===4) assert.equal(run.boss.hp,hp);
      else assert.ok(run.bosses.every(b => b.hp<hp));
    });
  }

  test(`${hero}: после гибели одного Близнеца второй получает весь удар`, () => {
    const run = bossFight(5);
    const [left,right] = run.bosses;
    left.hp = 1;
    run.cooldown = 0;
    run.x = run.target = left.x;
    run.count = 1;
    tick(run);
    run.cooldown = 10;
    tick(run,48);
    assert.deepEqual(run.bosses,[right]);
    const hp = right.hp;
    run.hero = hero;
    run.charge = skillCharge;
    activateSkill(run);
    tick(run,54);
    assert.ok(Math.abs(hp-right.hp-run.bossMax*.12)<1e-6);
  });

  test(`${hero}: остаток урона проходит сквозь разбитую броню Колосса`, () => {
    const run = bossFight(4);
    run.hero = hero;
    run.charge = skillCharge;
    const hp = run.boss.hp;
    run.boss.armor = 25;
    activateSkill(run);
    assert.equal(tick(run,54).filter(e => e==='break').length,1);
    assert.equal(run.boss.armor,0);
    assert.ok(Math.abs(hp-run.boss.hp+25-run.bossMax*.12)<1e-6);
  });

  test(`${hero}: победа способностью останавливает атаку босса и открывает выбор карты`, () => {
    const run = bossFight();
    run.hero = hero;
    run.charge = skillCharge;
    run.boss.hp = 1;
    activateSkill(run);
    tick(run,60);
    assert.equal(run.status,'won');
    assert.equal(run.score,1000);
    assert.equal(run.skillDamage,1);
    assert.equal(run.attack,null);
    assert.equal(run.offers.length,3);
    const next = continueRun(run,run.offers[0]);
    assert.equal(next.strikes.length,0);
    assert.equal(next.charge,0);
  });
}

test('После гибели первого Близнеца оба оставшихся снаряда следуют за вторым', () => {
  const run = bossFight(5);
  const [left,right] = run.bosses;
  const hp = right.hp;
  left.hp = 1;
  run.charge = skillCharge;
  activateSkill(run);
  tick(run,54);
  assert.deepEqual(run.bosses,[right]);
  assert.ok(Math.abs(hp-right.hp-run.bossMax*.08)<1e-6);
  assert.ok(Math.abs(run.skillDamage-1-run.bossMax*.08)<1e-6);
});

test('Замедление Фантома меняет время до контакта и длительность замаха, но не темп огня', () => {
  const run = bossFight();
  run.hero = 'ghost';
  run.charge = skillCharge;
  activateSkill(run);
  run.cooldown = 0;
  const {boss} = run;
  const normal = timeToContact(boss);
  assert.equal(timeToContact(boss,run.slowTime),normal+3);
  const time = boss.attack.time;
  tick(run,60);
  assert.ok(Math.abs(boss.attack.time-(time-.4))<1e-6);
  assert.ok(Math.abs(timeToContact(boss,run.slowTime)-normal-2)<1e-6);
  assert.equal(run.round,9);
});

test('Прародительница призывает подкрепление даже при промахе', () => {
  const run = bossFight(3);
  run.target = edge;
  assert.equal(run.boss.kind,'queen');
  assert.deepEqual(strike(run),[]);
  assert.equal(run.enemies.filter(e => !e.kind).length,3);
});

test('Щупальца Прародительницы двигаются вокруг неподвижных оснований на спине', () => {
  const model = character('boss',false,0,'queen');
  const {chest,accessory} = model.userData.parts;
  const roots = () => accessory.children.map(arm => chest.worldToLocal(arm.getWorldPosition(new Vector3())));
  const start = roots();
  assert.equal(start.length,6);
  const rotations = accessory.children.map(arm => arm.quaternion.clone());
  for (const [phase,time] of [[.5,.9],[1.2,.2],[1.4,0]]) {
    poseBoss(model,{kind:'queen',phase,speed:1.41,hit:0,attack:{time,start:.5}});
    roots().forEach((root,i) => {
      assert.ok(root.distanceTo(start[i])<1e-6);
      assert.ok(Math.abs(root.x)<.2 && root.z>-.16 && root.z<0);
      assert.ok(root.y>.2 && root.y<.56);
    });
  }
  assert.ok(accessory.children.every((arm,i) => arm.quaternion.angleTo(rotations[i])>.05));
});

test('Пластины Колосса исчезают после пробития, остаток урона снимает здоровье', () => {
  const run = bossFight(4);
  const boss = run.boss;
  const model = character('boss',false,0,boss.kind);
  const {accessory} = model.userData.parts;
  const hp = boss.hp;
  assert.equal(boss.kind,'colossus');
  assert.ok(boss.armor>0);
  poseBoss(model,boss);
  assert.ok(accessory.visible);
  boss.armor = 1;
  boss.z = 2;
  run.count = 1;
  run.cooldown = 0;
  assert.ok(tick(run).includes('break'));
  poseBoss(model,boss);
  assert.equal(accessory.visible,false);
  assert.ok(Math.abs(boss.hp-(hp-.2))<1e-6);
});

test('У Близнецов разные замахи, победа и выбор карты только после второго', () => {
  const run = bossFight(5);
  const [left,right] = run.bosses;
  assert.ok(left.x<0 && right.x>0);
  assert.ok(left.attack && !right.attack);
  left.hp = .01;
  left.burn = 1;
  tick(run);
  assert.equal(run.boss,right);
  assert.equal(run.attack,null);
  assert.equal(run.status,'playing');
  assert.deepEqual(run.offers,[]);
  assert.equal(run.score,500);
  tick(run,60);
  assert.ok(right.attack);
  right.hp = .01;
  right.burn = 1;
  tick(run);
  assert.equal(run.status,'won');
  assert.equal(run.offers.length,3);
  assert.equal(run.score,1000);
});

for (const side of [-1,1]) {
  test(`Только крайний боец ${side < 0 ? 'слева' : 'справа'} остался на полосе босса`, () => {
    const run = bossFight();
    run.x = run.target = -side*3.25;
    const places = Array.from({length:5},(_,i) => position(run,i));
    const affected = places.filter(p => Math.abs(p.x) <= run.attack.width);
    assert.equal(affected.length,1);
    const [victim] = affected;
    assert.deepEqual(strike(run),[{reason:'boss',ally:true,...victim}]);
    assert.equal(run.hp,3);
    assert.equal(run.count,4);
    assert.deepEqual(new Set(places.filter(p => p !== victim)),
      new Set(Array.from({length:4},(_,i) => position(run,i))));
  });

  test(`Весь отряд может уйти от удара по центру ${side < 0 ? 'влево' : 'вправо'}`, () => {
    const run = bossFight();
    run.target = side*edge;
    assert.deepEqual(strike(run),[]);
    assert.equal(run.count,5);
    assert.equal(run.hp,3);
  });
}

test('Один удар по всему отряду отнимает только одного бойца', () => {
  const run = bossFight();
  assert.equal(strike(run).length,1);
  assert.equal(run.count,4);
  assert.equal(run.hp,3);
});

test('Титан без остановок доходит до линии отряда и завершает забег сквозь защиту', () => {
  const run = bossFight();
  run.cooldown = run.immune = 100;
  let finalWarning = false;
  for (let i=0;i<60*25 && run.status==='playing';i++) {
    const z = run.boss.z;
    if (run.attack) run.target = run.attack.x < 0 ? edge : -edge;
    step(run,1/60);
    assert.ok(run.boss.z < z);
    if (run.attack?.fatal) {
      finalWarning = true;
      assert.ok(run.attack.width >= edge+Math.abs(run.attack.x));
    }
    if (timeToContact(run.boss)>0) assert.equal(run.hp,3);
  }
  assert.ok(finalWarning);
  assert.equal(run.status,'lost');
  assert.equal(run.loss,'overrun');
  assert.equal(run.hp,0);
  assert.equal(run.count,5);
  assert.equal(run.attack,null);
  assert.ok(run.boss.z > 1 && run.boss.z < 1.5);
});

test('Титан замахивается до удара, затем приседает и восстанавливает стойку', () => {
  const run = bossFight();
  const boss = character('boss');
  const {body,chest} = boss.userData.parts;
  for (let i=0;i<31;i++) step(run,1/60);
  poseBoss(boss,run.boss);
  const raised = chest.rotation.x;
  strike(run);
  poseBoss(boss,run.boss);
  assert.ok(chest.rotation.x > raised+1);
  const low = body.position.y;
  for (let i=0;i<37;i++) step(run,1/60);
  poseBoss(boss,run.boss);
  assert.ok(body.position.y > low+.2);
});

test('На первом этапе волны становятся многочисленнее, быстрее и крепче', () => {
  const run = newRun(1,0,() => .5);
  run.cooldown = Infinity;
  run.gate = null;
  const waves = [];
  for (let i=0;i<60*45 && !run.boss;i++) {
    if (run.enemies.length) {
      const count = run.enemies.length;
      const hp = run.enemies.reduce((sum,e) => sum+e.hp,0);
      const speed = run.enemies[0].speed;
      const prev = waves.at(-1);
      if (prev) {
        assert.ok(count > prev.count);
        assert.ok(hp/count >= prev.hp/prev.count);
        assert.ok(speed > prev.speed);
      }
      waves.push({count,hp,speed});
      run.enemies = [];
    }
    step(run,1/60);
  }
  assert.equal(waves.reduce((sum,w) => sum+w.count,0),303);
  assert.ok(timeToContact(run.boss) > 17 && timeToContact(run.boss) < 18);
});

test('Волны ускоряются, замах сокращается, при следующей встрече тот же босс крепче', () => {
  let previous;
  const hp = new Map();
  for (let level=1;level<=30;level++) {
    const run = newRun(level,0,seeded());
    const first = run.enemies;
    run.enemies = [];
    while (!run.enemies.length && run.time < 4) step(run,1/60);
    const fight = bossFight(level);
    if (previous) {
      assert.deepEqual(first,previous.first);
      assert.ok(run.enemies[0].speed > previous.speed);
      assert.ok(fight.attack.time < previous.time);
    }
    assert.ok(fight.bossMax > (hp.get(fight.boss.kind) ?? 0));
    hp.set(fight.boss.kind,fight.bossMax);
    previous = {first,speed:run.enemies[0].speed,time:fight.attack.time};
  }
  assert.equal(hp.size,5);
});

test('Контратака длится секунду и требует вывести из полосы всех бойцов', () => {
  for (const target of [2.7,edge]) {
    const run = bossFight(12);
    run.target = target;
    run.protected = true;
    strike(run);
    run.cooldown = 0;
    tick(run);
    assert.equal(run.bullets[0].power,target===edge ? 1.2*1.5 : 1.2);
    tick(run,60);
    run.cooldown = 0;
    tick(run);
    assert.equal(run.bullets.at(-1).power,1.2);
  }
});

for (const dodge of [true, false]) {
  test(`Мясник на 12-м этапе: ${dodge ? 'победа с контратаками' : 'неподвижный отряд погибает'}`, () => {
    const run = newRun(12,0,seeded());
    Object.assign(run,{distance:finish,wave:11,gate:null,enemies:[],count:4,weapon:'tesla',power:2,rate:1.35});
    const hits = [];
    for (let i=0; i<60*20 && run.status === 'playing'; i++) {
      if (dodge && run.attack) run.target = run.attack.x < 0 ? edge : -edge;
      step(run, 1/60, (event,data) => {
        if (event === 'hurt' && data.reason === 'boss') hits.push([run.count,run.hp]);
      });
    }
    assert.ok(run.boss);
    assert.deepEqual(hits,dodge ? [] : [[3,3],[2,3],[1,3],[1,2],[1,1],[1,0]]);
    assert.equal(run.status, dodge ? 'won' : 'lost');
    assert.equal(dodge ? run.boss.hp : run.hp, 0);
  });
}

test('Полный первый этап: победа, остановка симуляции и переход дальше с очками', () => {
  const run = newRun(1,0,seeded(30));
  for (let i=0;i<60*65 && run.status==='playing';i++) {
    if (run.time>3 && !run.boss) run.target = 2.65*Math.sin(run.time*2.7);
    if (run.attack) run.target = run.attack.x<0 ? edge : -edge;
    step(run,1/60);
  }
  assert.equal(run.status,'won');
  assert.ok(run.kills>240);
  const {time,score} = run;
  step(run,1/60);
  assert.equal(run.time,time);
  assert.equal(run.score,score);
  const next = continueRun(run);
  assert.equal(next.level,2);
  assert.equal(next.score,score);
  assert.equal(next.hp,3);
  assert.equal(next.count,1);
  assert.equal(next.boss,null);
});
