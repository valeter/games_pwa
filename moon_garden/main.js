const $ = id => document.getElementById(id);
const board = $('board');
const size = 7;
const varieties = [
  ['Роза', '#ff466e', 5, 47, '50%'],
  ['Лилия', '#30dcff', 6, 32, '100% 0'],
  ['Клевер', '#51e79e', 4, 48, '50% 50% 10% 10%'],
  ['Подсолнух', '#ffab14', 10, 23, '50%'],
  ['Ирис', '#b579ff', 3, 54, '12% 60%']
];
const randomFlower = () => Math.floor(Math.random() * varieties.length);
const x = i => i % size;
const y = i => Math.floor(i / size);
const adjacent = (a,b) => b >= 0 && b < size ** 2 && Math.abs(x(a)-x(b)) + Math.abs(y(a)-y(b)) === 1;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let tiles, moves, score, selected, busy, gesture;
let best = 0;
try { best = Number(localStorage.moonBest) || 0; } catch {}

function swap(a,b) {
  [tiles[a], tiles[b]] = [tiles[b], tiles[a]];
}

function matches() {
  const found = new Set();
  tiles.forEach((value,i) => {
    for (const step of [1,size]) {
      if (step === 1 && x(i) < 2) continue;
      if (value === tiles[i-step] && value === tiles[i-2*step]) {
        found.add(i).add(i-step).add(i-2*step);
      }
    }
  });
  return found;
}

function possibleMove() {
  for (let a = 0; a < tiles.length; a++) {
    for (const b of [a+1,a+size]) {
      if (!adjacent(a,b) || tiles[a] === tiles[b]) continue;
      swap(a,b);
      const valid = matches().size > 0;
      swap(a,b);
      if (valid) return [a,b];
    }
  }
}

function animate(node, frames, duration, delay = 0) {
  if (reduced.matches) return Promise.resolve();
  return node.animate(frames, {duration, delay, fill:'backwards', easing:'ease-out'}).finished;
}

function draw(i) {
  const cell = cells[i];
  const [name,color,count,width,radius] = varieties[tiles[i]];
  cell.setAttribute('aria-label', `${name}, ${y(i)+1}:${x(i)+1}`);
  const flower = document.createElement('span');
  flower.className = 'flower';
  flower.style.setProperty('--color',color);
  for (let j = 0; j < count; j++) {
    const petal = document.createElement('i');
    Object.assign(petal.style, {
      width: `${width}%`, height:'49%', borderRadius:radius,
      transform:`translate(-50%,-100%) rotate(${360*j/count}deg)`
    });
    flower.append(petal);
  }
  cell.replaceChildren(flower);
  return flower;
}

async function seed() {
  do {
    tiles = [];
    for (let i = 0; i < cells.length; i++) {
      do { tiles[i] = randomFlower(); }
      while (matches().size);
    }
  } while (!possibleMove());
  await Promise.all(cells.map((_,i) => animate(draw(i), [
    {transform:'scale(0) rotate(-60deg)'}, {transform:'scale(1.12)'}, {transform:'none'}
  ], 320, (x(i)+y(i))*32)));
}

function refill(removed) {
  const falling = [];
  for (let col = 0; col < size; col++) {
    let gaps = 0;
    for (let row = size-1; row >= 0; row--) {
      const i = row*size+col;
      if (removed.has(i)) gaps++;
      else if (gaps) {
        tiles[i+gaps*size] = tiles[i];
        falling.push([i+gaps*size,gaps]);
      }
    }
    for (let row = 0; row < gaps; row++) {
      const i = row*size+col;
      tiles[i] = randomFlower();
      falling.push([i,gaps]);
    }
  }
  const pitch = cells[size].offsetTop - cells[0].offsetTop;
  return Promise.all(falling.map(([i,d]) => animate(draw(i), [
    {transform:`translateY(${-pitch*d}px)`, easing:'ease-in'},
    {transform:'translateY(3px) scale(1.08,.9)', offset:.76},
    {transform:'none'}
  ], 220+55*d)));
}

function stats() {
  if (score > best) {
    best = score;
    try { localStorage.moonBest = best; } catch {}
  }
  $('score').textContent = score;
  $('best').textContent = best;
  $('moves').textContent = moves;
}

function burst(i) {
  const flower = cells[i].firstChild;
  for (const petal of flower.children) {
    const start = petal.style.transform;
    animate(petal, [
      {transform:start}, {transform:start+' scale(1.24)', offset:.3},
      {transform:start+' translateY(-160%) rotate(110deg) scale(.25)', opacity:0}
    ], 360);
  }
  return animate(flower, [{filter:'brightness(1)'},{filter:'brightness(2)'},{opacity:0}],360);
}

function highlight(...indices) {
  cells.forEach((cell,i) => cell.classList.toggle('lit',indices.includes(i)));
}

async function play(a,b) {
  if (busy || !moves || !adjacent(a,b)) return;
  busy = true;
  selected = null;
  highlight();
  swap(a,b);
  let hits = matches();
  await Promise.all([a,b].map((i,k) => {
    const target = cells[k ? a : b];
    const dx = target.offsetLeft-cells[i].offsetLeft;
    const dy = target.offsetTop-cells[i].offsetTop;
    const path = ['none',`translate(${dx}px,${dy}px)`];
    if (!hits.size) path.push('none');
    return animate(cells[i].firstChild,{transform:path},hits.size ? 170 : 350);
  }));
  if (!hits.size) swap(a,b);
  else {
    draw(a);
    draw(b);
    moves--;
    for (let chain = 1; hits.size; chain++) {
      const points = 10*hits.size*chain;
      score += points;
      stats();
      const label = document.createElement('em');
      label.textContent = `+${points}` + (chain > 1 ? ` · ×${chain}` : '');
      const origin = cells[[...hits][Math.floor(hits.size/2)]];
      label.style.left = `${Math.max(18,Math.min(82,100*origin.offsetLeft/board.clientWidth+7))}%`;
      label.style.top = `${Math.max(14,100*origin.offsetTop/board.clientHeight)}%`;
      board.append(label);
      animate(label,[{transform:'translate(-50%,0)'},{transform:'translate(-50%,-42px)',opacity:0}],760).then(() => label.remove());
      await Promise.all([...hits].map(burst));
      await refill(hits);
      hits = matches();
    }
    if (!moves) {
      $('result').textContent = `Очки: ${score} · Рекорд: ${best}`;
      document.querySelector('dialog').showModal();
    } else if (!possibleMove()) await seed();
  }
  busy = false;
}

function tap(i) {
  if (busy || !moves) return;
  if (selected !== null && adjacent(selected,i)) return play(selected,i);
  selected = selected === i ? null : i;
  highlight(selected);
}

const cells = Array.from({length:size**2}, (_,i) => {
  const cell = document.createElement('button');
  cell.onclick = e => { if (!e.detail) tap(i); };
  cell.onpointerdown = e => {
    if (busy || !e.isPrimary || e.button !== 0) return;
    cell.setPointerCapture(e.pointerId);
    gesture = e;
  };
  cell.onpointercancel = () => { gesture = null; };
  cell.onpointerup = e => {
    if (gesture?.pointerId !== e.pointerId) return;
    const dx = e.clientX-gesture.clientX, dy = e.clientY-gesture.clientY;
    gesture = null;
    if (Math.max(Math.abs(dx),Math.abs(dy)) < cell.clientWidth*.3) tap(i);
    else play(i,i+(Math.abs(dx)>Math.abs(dy) ? Math.sign(dx) : Math.sign(dy)*size));
  };
  board.append(cell);
  return cell;
});

async function start() {
  busy = true;
  score = 0;
  moves = 25;
  selected = null;
  stats();
  await seed();
  busy = false;
}

$('hint').onclick = () => {
  if (busy || !moves) return;
  selected = null;
  highlight(...possibleMove());
};
document.querySelector('dialog').oncancel = e => e.preventDefault();
$('again').onclick = () => {
  document.querySelector('dialog').close();
  start();
};
start();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js');
