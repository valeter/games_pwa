import {breachLimit, continueRun, edge, finish, newRun, step, timeToContact} from './game.js';
import {boosts, bosses, cards, heroes, outfits, weapons} from './content.js';
import {activateSkill, rate, skillCharge, skillReady} from './combat.js';
import {createView} from './view.js';
import {createAudio} from './sound.js';
import {loadAssets} from './assets.js';

const $ = id => document.getElementById(id);
let canvas = $('world');
const recovery = $('recovery');
const keys = new Set();
const touch = matchMedia('(pointer:coarse)');
let selected = 0, skin = 0, endless = false;
const sound = {id:'sound',label:'эффекты',level:25,off:false};
const music = {id:'music',label:'музыку',level:40,off:false};
const records = [0,0];
try {
  const saved = JSON.parse(localStorage.deadMile);
  selected = Math.max(0, heroes.findIndex(hero => hero.id === saved.hero));
  records[0] = Number(saved.best) || 0;
  records[1] = Number(saved.survival) || 0;
  endless = !!saved.endless;
  if (Number.isInteger(saved.skin) && outfits[saved.skin]) skin = saved.skin;
  sound.off = !!saved.muted;
  music.off = !!(saved.musicOff ?? saved.muted);
  for (const channel of [sound,music]) {
    const level = saved[`${channel.id}Level`];
    if (Number.isInteger(level) && level>0 && level<=100) channel.level = level;
  }
} catch {}

function save() {
  try {
    localStorage.deadMile = JSON.stringify({hero:heroes[selected].id,skin,endless,
      muted:sound.off,soundLevel:sound.level,musicOff:music.off,musicLevel:music.level,
      best:records[0],survival:records[1]});
  } catch {}
}

let audio;
function enableAudio() {
  if ((!sound.off || !music.off) && window.AudioContext) audio ??= createAudio();
  audio?.enable(sound.off ? 0 : sound.level,music.off ? 0 : music.level);
  audio?.ambient(active() ? game.place.id : null);
}

function play(...args) {
  audio?.play(...args);
}

for (const channel of [sound,music]) {
  const button = $(channel.id);
  const slider = $(`${channel.id}Level`);
  const percent = $(`${channel.id}Percent`);
  function show() {
    const {off,label,level} = channel;
    button.title = `${off ? 'Включить' : 'Отключить'} ${label}`;
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-pressed',String(!off));
    const volume = off ? 0 : level;
    slider.value = volume;
    percent.value = `${volume}%`;
  }
  function change(level) {
    channel.off = level===0;
    if (level) channel.level = level;
    show();
    enableAudio();
    save();
  }
  button.onclick = () => {
    change(channel.off ? channel.level : 0);
    if (channel===sound) play('select');
  };
  slider.oninput = () => change(slider.valueAsNumber);
  show();
}
$('soundLevel').onchange = () => play('select');

const buttons = heroes.map((hero,index) => {
  const button = document.createElement('button');
  const label = document.createElement('span');
  label.textContent = hero.name;
  button.append(label);
  button.style.setProperty('--accent',hero.color);
  button.onclick = () => {
    if (!view) return;
    choose(index);
    enableAudio();
    play('select',.75,0,1+index*.13);
    save();
  };
  $('roster').append(button);
  return button;
});

let view, game, pointer, paused, hideMessageAt, previous, remainder, nextBlast, nextVoice;
function choose(index) {
  selected = index;
  buttons.forEach((b,i) => b.setAttribute('aria-pressed',String(index === i)));
  const hero = heroes[index];
  $('hud').style.setProperty('--hero',hero.color);
  $('skill').querySelector('use').setAttribute('href',`#${hero.id}`);
  text('skillName',hero.skill);
  text('traits',`${hero.passive} · ${hero.skill}`);
  text('outfit',`Костюм: ${outfits[skin].name}`);
  view.select(index,skin);
}

$('outfit').onclick = () => {
  if (!view) return;
  skin = (skin+1)%outfits.length;
  choose(selected);
  play('select');
  save();
};

function mode(value) {
  endless = value;
  $('road').setAttribute('aria-pressed',String(!value));
  $('endless').setAttribute('aria-pressed',String(value));
  text('best',records[+endless]);
}
$('road').onclick = () => { mode(false); save(); };
$('endless').onclick = () => { mode(true); save(); };

function clearInput() {
  pointer = null;
  keys.clear();
}

function screen(run) {
  game = run;
  clearInput();
  paused = false;
  hideMessageAt = 0;
  nextBlast = 0;
  nextVoice = 0;
  previous = 0;
  remainder = 0;
  for (const id of ['lobby','home','record','shade']) $(id).hidden = !!game;
  $('hud').hidden = $('pause').hidden = !game;
  $('overlay').hidden = true;
  mode(endless);
  if (!game) {
    audio?.ambient(null);
    choose(selected);
  } else {
    enableAudio();
    play('reload');
  }
  frame(0);
  if (game) notify(game.place.name,'#ffe297');
}

function inventory() {
  return [game.place.name,...game.cards.map(key => cards[key].name)].join(' · ');
}

function overlay() {
  clearInput();
  paused = game.status === 'playing';
  const won = game.status === 'won';
  const draft = won || game.status==='draft';
  audio?.ambient(null);
  $('pause').hidden = true;
  $('skill').disabled = true;
  $('overlay').hidden = false;
  $('volume').hidden = !paused;
  $('title').textContent = paused ? 'Пауза' : draft ? 'Прорыв!' : 'Поражение';
  let reason = '';
  if (game.loss==='overrun') {
    const {kind} = game.boss;
    const verb = kind==='twins' ? 'настигли' : kind==='queen' ? 'настигла' : 'настиг';
    reason = `${bosses[kind].name} ${verb} отряд. `;
  }
  const stage = endless ? `${Math.floor(game.distance)} м` : `Этап ${game.level}`;
  text('result',`${reason}${stage} · Убито: ${game.kills} · Очки: ${game.score}`);
  text('inventory',paused ? inventory() : endless && !draft ? `Рекорд: ${records[1]}` : '');
  const offer = draft && game.offers.length>0;
  $('draft').hidden = !offer;
  $('choices').replaceChildren();
  if (offer) for (const key of game.offers) {
    const button = document.createElement('button');
    const name = document.createElement('strong');
    name.textContent = cards[key].name;
    button.append(name,cards[key].text);
    button.onclick = () => advance(key);
    $('choices').append(button);
  }
  text('continue',paused ? 'Продолжить' : offer ? 'Без карты' : won ? 'Следующий этап' : 'Ещё раз');
  text('change',paused || draft ? 'Завершить забег' : 'Сменить бойца');
  ($('choices').firstChild ?? $('continue')).focus({preventScroll:true});
  if (!paused) play(draft ? 'won' : 'lost');
  save();
}

function resume() {
  if (recovery.open) return;
  paused = false;
  enableAudio();
  $('pause').hidden = false;
  $('overlay').hidden = true;
  hud();
  previous = 0;
}

function active() {
  return game?.status === 'playing' && !paused;
}

function start() {
  screen(newRun(1,0,Math.random,{hero:heroes[selected].id,endless}));
}
function advance(card) {
  const run = continueRun(game,card);
  if (run) screen(run);
}
$('start').onclick = start;
$('pause').onclick = overlay;
$('continue').onclick = () => {
  if (paused) resume();
  else if (game.status==='lost') start();
  else advance();
};
$('change').onclick = () => screen(null);

function cast() {
  if (!active()) return;
  activateSkill(game,event);
  hud();
}
$('skill').onpointerdown = e => {
  if (e.button===0) cast();
};
$('skill').onclick = e => {
  if (!e.detail) cast();
};

function bindCanvas() {
  canvas.onpointerdown = event => {
    if (!active() || pointer) return;
    canvas.setPointerCapture(event.pointerId);
    pointer = {id:event.pointerId, x:event.clientX};
    game.target = game.x;
  };
  canvas.onpointermove = event => {
    if (pointer?.id !== event.pointerId) return;
    const sensitivity = 2*edge / Math.min(canvas.clientWidth*.68,canvas.clientHeight*.69);
    const x = game.target + (event.clientX - pointer.x)*sensitivity;
    game.target = Math.max(-edge,Math.min(edge,x));
    pointer.x = event.clientX;
  };
  canvas.onlostpointercapture = event => {
    if (pointer?.id === event.pointerId) pointer = null;
  };
  canvas.addEventListener('webglcontextlost',event => {
    event.preventDefault();
    if (event.target!==canvas) return;
    if (active()) overlay();
    text('recoveryStatus',paused ? 'Игра на паузе. Если изображение не вернётся, перезапусти 3D. Забег сохранится.' :
      'Браузер восстанавливает изображение. Если оно не вернётся, перезапусти графику.');
    if (!recovery.open) recovery.showModal();
    view.release();
  });
  canvas.addEventListener('webglcontextrestored',event => {
    if (event.target===canvas) restore(false);
  });
}

function restore(replace) {
  if (!recovery.open) return;
  try {
    if (replace) {
      canvas = view.replaceCanvas();
      bindCanvas();
    }
    if (view.restore(game)) {
      if (paused) text('inventory',`Графика восстановлена · ${inventory()}`);
      recovery.close();
      return;
    }
  } catch (error) {
    console.warn(error);
  }
  text('recoveryStatus','Изображение не вернулось. Закрой лишние вкладки и попробуй ещё раз.');
}
recovery.oncancel = event => event.preventDefault();
$('retry').onclick = () => restore(true);

window.addEventListener('keydown', event => {
  if (recovery.open || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.target.type==='range' && event.code!=='Escape') return;
  if (active() && event.code==='Space') {
    event.preventDefault();
    if (!event.repeat) cast();
    return;
  }
  if (!game && event.code === 'Enter' && event.target === document.body) $('start').click();
  if (event.code === 'Escape' && !event.repeat) {
    if (paused) resume();
    else if (active()) overlay();
  }
  if (!['ArrowLeft','ArrowRight','KeyA','KeyD'].includes(event.code)) return;
  event.preventDefault();
  if (active()) keys.add(event.code);
  else if (view && !game && !event.repeat) {
    const delta = event.code === 'ArrowLeft' || event.code === 'KeyA' ? -1 : 1;
    buttons[(selected+heroes.length+delta)%heroes.length].click();
  }
});
window.addEventListener('keyup',event => keys.delete(event.code));
window.addEventListener('blur',() => {
  clearInput();
  // На телефоне панели браузера забирают фокус и при видимой игре.
  if (!touch.matches && active()) overlay();
});
document.addEventListener('visibilitychange',() => {
  if (document.hidden && active()) overlay();
});

function notify(text,color) {
  $('toast').textContent = text;
  $('toast').style.color = color;
  hideMessageAt = game.time+1.05;
}

function event(type, data, delay = 0) {
  view.event(type,data);
  switch (type) {
    case 'shot': {
      play(data,weapons[data].volume,game.x*.075,1,delay);
      if (data === 'shotgun') play('pump',.46,game.x*.075,1,delay+.112/rate(game));
      break;
    }
    case 'kill':
      if (!data.kind && data.z<8 && game.time>=nextVoice) {
        nextVoice = game.time+4+Math.random()*3;
        play('kill',.25-.014*data.z,data.x*.15,Math.max(.77,1/data.size),delay);
      }
      break;
    case 'boost': {
      const {choice} = data;
      const prize = boosts[choice];
      if (weapons[choice]) {
        play('reload',.77,data.x*.12);
        play('select',.73,data.x*.12,1.3,.24);
        $('weapon').animate([{color:prize.color,scale:1.2},{scale:1}],650);
        break;
      }
      if (prize.bad) play('hurt',.6,0,.78);
      else {
        const pitch = choice==='charge' ? 1.26 : choice==='heal' || choice==='armor' ? .85 : 1;
        play('boost',.44,data.x*.12,pitch);
        play('boost',.29,data.x*.12,pitch*1.5,.14);
      }
      notify(`${prize.amount} ${prize.label}`,prize.color);
      break;
    }
    case 'breach':
      play('breach',.52,data.x*.13,.68);
      $('breaches').animate([{color:'#ff433e',scale:1.16},{scale:1}],330);
      break;
    case 'poison':
    case 'hurt': {
      if (data.reason==='acid') break;
      play('hurt');
      const losses = data.losses ?? (data.ally ? 1 : 0);
      const cause = type==='poison' ? 'ЯД' : data.reason==='breach' ? 'ПРОРЫВ' : '';
      const life = type==='poison' ? data.wounded : !data.ally;
      notify([cause,life && '−1 ЖИЗНЬ',losses && `−${losses} ${losses===1 ? 'БОЕЦ' : 'БОЙЦА'}`]
        .filter(Boolean).join(' · '),'#ff8972');
      $('damage').animate([{opacity:1},{opacity:0}],490);
      break;
    }
    case 'boss':
      notify('Уклонение отрядом: +50% урона',bosses[data].color);
      play('boss',.95,data==='twins' ? -.38 : 0,bosses[data].pitch);
      if (data==='butcher') play('pump',.8,.22,.71,.24);
      if (data==='queen') play('growl',.67,-.23,1.79,.16);
      if (data==='colossus') play('slam',.66,0,.62,.27);
      if (data==='twins') play('boss',.72,.38,.76,.35);
      break;
    case 'blast':
      if (data.car || data.artillery || data.barrel) {
        nextBlast = game.time+.25;
        play('barrel',data.artillery ? .77 : .92,data.x*.14,data.car ? .76 : data.artillery ? .9+data.x*.05 : 1,delay);
        if (data.losses===2) notify('−2 БОЙЦА','#ff8972');
      } else if (game.time>=nextBlast) {
        nextBlast = game.time+.12;
        play('slam',.29,data.x*.12,1.52,delay);
      }
      break;
    case 'break': play('hurt',.49, data.x*.12,1.24); break;
    case 'call':
      if (game.time>=nextVoice) {
        nextVoice = game.time+4;
        play('growl',.21,data.x*.1,1.45);
      }
      break;
    case 'spit': play('hurt',.28,0,1.48); break;
    case 'charged': play('boost',.45,0,1.48); break;
    case 'skill': play(data); break;
    case 'evade': notify(data,'#9afae2'); play('select'); break;
    case 'warning': play('warning',.43); break;
    case 'slam': play('slam',1,data.x*.15,bosses[game.boss.kind].pitch); break;
  }
}

function text(id, value) {
  const node = $(id);
  if (node.textContent !== String(value)) node.textContent = value;
}

function hud() {
  records[+endless] = Math.max(records[+endless],game.score);
  text('health', '♥'.repeat(game.hp) + '♡'.repeat(3-game.hp));
  text('members',`Отряд: ${game.count}`);
  $('members').classList.toggle('protected',game.protected);
  const gun = weapons[game.weapon];
  const mods = [game.power>1 && gun.power,game.rate>1 && gun.rapid].filter(Boolean);
  if (game.furyUntil>game.time) mods.push(`Урон +50% · ${Math.ceil(game.furyUntil-game.time)} с`);
  if (game.shellsUntil>game.time) mods.push(`Фугасы · ${Math.ceil(game.shellsUntil-game.time)} с`);
  text('weapon',[gun.name,...mods].join('\n'));
  const ready = skillReady(game);
  const skill = $('skill');
  skill.disabled = !ready || paused;
  $('hud').classList.toggle('slowed',game.slowTime>0);
  const age = game.time-game.skillTime;
  const duration = game.skillDamage ? 2.2 : 1.38;
  $('special').hidden = age>=duration;
  if (age<duration) {
    const damage = game.skillDamage ? ` · −${Math.max(1,Math.round(game.skillDamage))}` : '';
    text('special',heroes[selected].skill+damage);
    $('special').style.opacity = Math.min(1,(duration-age)*3);
  }
  const prompt = touch.matches ? 'Нажми' : 'Пробел';
  text('skillState',game.slowTime>0 ? `${Math.ceil(game.slowTime)} с` : ready ? `Готово · ${prompt}` :
    game.charge>=skillCharge ? 'Нет цели' : `${Math.floor(game.charge)} / ${skillCharge}`);
  skill.style.setProperty('--charge',`${100*game.charge/skillCharge}%`);
  text('breaches',`Прорывы: ${game.breaches}/${breachLimit}`);
  $('breaches').classList.toggle('danger',game.breaches === breachLimit-1);
  text('level',endless ? `${Math.floor(game.distance)} м` : `Этап ${game.level}`);
  text('score', game.score);
  $('progress').style.width = `${100*(endless ? game.distance%finish : game.distance)/finish}%`;
  $('boss').hidden = !game.boss;
  if (game.boss) {
    const hp = game.bosses.reduce((sum,b) => sum+b.hp+b.armor,0);
    $('boss').style.setProperty('--hp',`${hp/game.bossMax*100}%`);
    text('bossName',bosses[game.boss.kind].name);
    const seconds = Math.max(0,Math.ceil(timeToContact(game.boss,game.slowTime)));
    text('bossHp',`${hp ? Math.max(1,Math.round(hp)) : 0} · ${seconds} с`);
    $('boss').classList.toggle('danger',seconds<=5);
  }
  $('tip').hidden = game.time>6.8 || game.level>1 || ready || age<1.38;
  text('hint',game.time < 3 ? 'Стрельба автоматическая' : `${breachLimit} прорывов = 1 удар`);
  text('moveHint',game.time < 3 ? 'Сначала держись центра' : 'Веди пальцем или жми ← →');
  if (game.time >= hideMessageAt) text('toast','');
  audio?.ambient(active() ? game.place.id : null);
}

const tick = 1/60;
function frame(now) {
  if (recovery.open) return;
  const elapsed = previous && now ? Math.min((now-previous)/1000,.133) : 0;
  previous = now;
  if (active()) {
    remainder += elapsed;
    // Сохраняем интервалы выстрелов, даже когда несколько шагов попали в один кадр.
    let delay = 0;
    const emit = (type,data) => event(type,data,delay);
    while (remainder >= tick) {
      const direction = Number(keys.has('ArrowRight') || keys.has('KeyD')) - Number(keys.has('ArrowLeft') || keys.has('KeyA'));
      if (direction) game.target = game.x + direction * tick * 8.5;
      const footstep = Math.floor(game.distance/1.25);
      step(game,tick,emit);
      if (Math.floor(game.distance/1.25)!==footstep) {
        play('step',.23,footstep%2 ? -.15 : .15,game.slowTime>0 ? .8 : 1,delay);
      }
      remainder -= tick;
      delay += tick;
    }
    hud();
    if (game.status !== 'playing') overlay();
  }
  view.draw(game,game?.time ?? now/1000,elapsed);
}

function animate(now) {
  requestAnimationFrame(animate);
  if (active() || (!game && now-previous >= 1000/32)) frame(now);
}

if (!canvas.getContext('webgl2',{antialias:true,alpha:true})) {
  for (const id of ['lobby','sound','music','record']) $(id).hidden = true;
  $('error').hidden = false;
} else {
  $('start').textContent = 'Загрузка…';
  const assets = await loadAssets().catch(error => {
    $('error').textContent = 'Не удалось загрузить модели. Проверь соединение и обнови страницу.';
    $('error').hidden = false;
    throw error;
  });
  view = createView(canvas, buttons, assets);
  bindCanvas();
  function resize() {
    if (recovery.open || !canvas.clientWidth || !canvas.clientHeight) return;
    view.resize(game);
    frame(0);
  }
  screen(null);
  $('start').innerHTML = 'В бой <i></i>';
  $('start').disabled = false;
  window.addEventListener('resize',resize);
  requestAnimationFrame(animate);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js');
  }
}
