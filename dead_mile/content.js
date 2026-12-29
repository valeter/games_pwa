export const pickupRadius = 1.1;
export const acidAspect = .81;

export const heroes = [
  {id:'ranger', name:'Гром', color:'#ffa52f', passive:'+20% урона', skill:'Артобстрел'},
  {id:'scout', name:'Искра', color:'#35ddd0', passive:'+25% темпа', skill:'Электробуря'},
  {id:'ghost', name:'Фантом', color:'#be96ff', passive:'15% уклонения', skill:'Замедление'}
];

export const outfits = [
  {name:'Базовый'},
  {name:'Полярник', coat:'#eff6ff', plate:'#76badd', trim:'#113d7f'},
  {name:'Штурм', coat:'#92271f', plate:'#38283c', trim:'#ff5533'}
];

const rareWeapons = {
  tesla:   {name:'Тесла-пушка', interval:.145, damage:2, volume:.64, color:'#60e3ff', power:'Длинная цепь'},
  grenade: {name:'Гранатомёт', interval:.34, damage:4, volume:.51, color:'#ff8a28', power:'Кассеты'},
  sniper:  {name:'Снайперская винтовка', interval:.29, damage:4.5, volume:.92, color:'#ffcc59', power:'Пробитие ×6'}
};
export const supplies = Object.keys(rareWeapons);
export const weapons = {
  rifle:   {name:'Автомат', interval:.12, damage:1, volume:.51, power:'Пробитие', rapid:'Рикошет'},
  shotgun: {name:'Дробовик', interval:.28, damage:1, volume:.85, power:'Поджог', rapid:'Дуплет'},
  minigun: {name:'Миниган', interval:.065, damage:1, volume:.38, power:'Разрывные', rapid:'Разгон'},
  ...rareWeapons
};

export const chargeBonus = 20;
export const boostSeconds = 8;
export const boosts = {
  recruit: {amount:'+1', label:'БОЕЦ', color:'#27cdff'},
  double:  {amount:'×2', label:'ОТРЯД', color:'#ac72ff'},
  power:   {amount:'+1', label:'УРОН', color:'#ff9250'},
  rapid:   {amount:'+35%', label:'ТЕМП', color:'#ffe14d'},
  heal:    {amount:'+1', label:'ЖИЗНЬ', color:'#56efa2'},
  slow:    {amount:'−20%', label:'ТЕМП', color:'#ff2641', bad:true},
  weaken:  {amount:'−1', label:'УРОН', color:'#ff2641', bad:true},
  charge:  {amount:`+${chargeBonus}`, label:'ЗАРЯД', color:'#95e0ff'},
  armor:   {amount:'+1', label:'БРОНЯ', color:'#bfa2ff'},
  fury:    {amount:'+50%', label:`УРОН · ${boostSeconds} С`, color:'#ff6437'},
  shells:  {amount:`${boostSeconds} С`, label:'ФУГАСЫ', color:'#fe55af'},
  shotgun: {color:'#ef9346'}, minigun: {color:'#21d3c5'},
  ...rareWeapons
};

export const bosses = {
  titan:   {name:'Титан', color:'#eb5540', health:1, speed:1.5, pitch:.83},
  butcher: {name:'Мясник', color:'#ff8a45', health:.93, speed:1.53, pitch:.68},
  queen:   {name:'Прародительница', color:'#da70ff', health:.99, speed:1.41, pitch:1.41},
  colossus:{name:'Колосс', color:'#81bafa', health:.75, speed:1.36, pitch:.54},
  twins:   {name:'Близнецы', color:'#ffca5f', health:.47, speed:1.33, pitch:1.12}
};

export const places = [
  {name:'Пыльная трасса', id:'desert', fog:'#dfae85', sky:'#bc633a6e', light:'#ff9c4a', ground:'#ffffff'},
  {name:'Мёртвый город', id:'city', fog:'#a49a94', sky:'#786887cc', light:'#ffcca1', ground:'#777477'},
  {name:'Полярная база', id:'snow', fog:'#d7e7f2', sky:'#849fd8aa', light:'#bcdcff', ground:'#ffffff'},
  {name:'Литейный цех', id:'mill', fog:'#b87758', sky:'#912f2cbb', light:'#ff9c54', ground:'#64443d'},
  {name:'Ночной ливень', id:'rain', fog:'#293459', sky:'#182358f5', light:'#74aeff', ground:'#353955'},
  {name:'Чёрный лес', id:'forest', fog:'#718a75', sky:'#28584dcc', light:'#d4f4aa', ground:'#436941'}
];

export const cards = {
  salvo: {name:'Фугас', text:'Каждый десятый залп бьёт по площади.'},
  drone: {name:'Ведомый', text:'Дрон стреляет по ближайшему врагу.'},
  medic: {name:'Аптечка', text:'За каждые 100 убийств +1 жизнь.'},
  armor: {name:'Броня', text:'Блок первого обычного удара на этапе.'},
  chain: {name:'Реакция', text:'Каждый седьмой убитый зомби взрывается.'},
  magnet:{name:'Магнит', text:'Ящики и выжившие подбираются вдвое дальше.'},
  rescue:{name:'Резерв', text:'Переживи смертельный удар раз за этап. Босс у линии всё равно побеждает.'},
  sight: {name:'Прицел', text:'Сектор автоприцеливания шире на 15%.'},
  cold:  {name:'Криопатроны', text:'Раненые зомби замедляются на 35%.'}
};
