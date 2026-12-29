const cacheName = 'dead-mile-v13.2';
const assets = [
  'index.html', 'styles.css', 'main.js', 'game.js', 'view.js', 'models.js', 'mesh.js', 'road.js', 'sound.js', 'assets.js',
  'content.js', 'combat.js', 'props.js', 'helicopter.js', 'assets/rigs.json',
  ...['woman','man','infected','boots','hair','top','jacket','tee','work','fabric','steel','rock','sky','sand','asphalt',
    'surfaces','finish','glow','district'].map(name => `assets/${name}.webp`),
  ...['rifle','rifle2','rifle3','shotgun','shotgun2','shotgun3','rotor1','rotor2','rotor3','rotor4','rotor5',
    'grenade','grenade2','sniper','sniper2','tesla','tesla2','barrel',
    'pump1','pump2','reload','impact','boom','death1','death2','death3',
    'growl','roar','switch','bell','coin','warning','rain','night-run','step1','step2','step3','step4']
    .map(name => `assets/sounds/${name}.mp3`),
  'manifest.json', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'vendor/three/three.module.min.js', 'vendor/three/three.core.min.js',
  'vendor/russo-one/russo-one-cyrillic-400-normal.woff2',
  'vendor/russo-one/russo-one-latin-400-normal.woff2'
];
// При обновлении HTTP-кеш может ещё хранить файлы прошлой версии.
self.oninstall = event => event.waitUntil(caches.open(cacheName).then(cache =>
  cache.addAll(assets.map(path => new Request(path,{cache:'reload'})))
));
self.onactivate = event => event.waitUntil(caches.keys().then(keys => Promise.all(
  keys.filter(key => key.startsWith('dead-mile-') && key !== cacheName).map(key => caches.delete(key))
)));
self.onfetch = event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const key = request.mode === 'navigate' ? 'index.html' : request;
  event.respondWith(caches.match(key,{cacheName}).then(hit => hit || fetch(request)));
};
