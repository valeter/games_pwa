import * as T from './vendor/three/three.module.min.js';

export async function loadAssets() {
  const maps = {};
  const loader = new T.TextureLoader();
  const names = ['woman','man','infected','boots','hair','top','jacket','tee','work',
    'fabric','steel','rock','sky','sand','asphalt','surfaces','finish','glow','district'];
  const [rigs] = await Promise.all([
    fetch('./assets/rigs.json').then(response => response.json()),
    ...names.map(async name => {
      const map = await loader.loadAsync(`./assets/${name}.webp`);
      if (name!=='finish') map.colorSpace = T.SRGBColorSpace;
      map.anisotropy = 4;
      maps[name] = map;
    })
  ]);
  maps.reflections = reflections();
  return {rigs,maps};
}

// Карта отражений: холодное небо, тёплый горизонт и узкие источники бликов.
function reflections() {
  const w = 256, h = 128, data = new Float32Array(w*h*4);
  for (let i=0;i<w*h;i++) {
    const u = (i%w+.5)/w, v = (Math.floor(i/w)+.5)/h;
    const sky = Math.max(0,(v-.45)*2)**.8;
    let r = .048+sky*.29, g = .038+sky*.43, b = .058+sky*.68;
    if (v>.41 && v<.73 && Math.abs(u-.19)<.04) { r+=2.5; g+=6.8; b+=12; }
    if (v>.4 && v<.69 && (Math.abs(u-.64)<.035 || Math.abs(u-.7)<.008)) { r+=7.8; g+=8.7; b+=9.4; }
    if (v>.34 && v<.81 && Math.abs(u-.94)<.03) { r+=14; g+=6; b+=1; }
    if (v>.705 && v<.745) { r+=5; g+=5; b+=5; }
    data.set([r,g,b,1],i*4);
  }
  const map = new T.DataTexture(data,w,h,T.RGBAFormat,T.FloatType);
  map.mapping = T.EquirectangularReflectionMapping;
  map.needsUpdate = true;
  return map;
}
