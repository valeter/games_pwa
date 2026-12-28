import * as T from './vendor/three/three.module.min.js';
import {Parts} from './mesh.js';
import {outfits} from './content.js';

const ink = '#171a20', gunmetal = '#40454a', steel = '#8a908e', leather = '#423326';
// Ячейки общих атласов 3×3. Материалы разных деталей остаются в одном меше.
const surfaces = new Map();
for (const [tile,colors] of [
  [1,[ink,gunmetal,steel,'#293643','#da9c52','#525a47','#d8d1a1','#b97739','#392317','#ba8c53']],
  [2,['#92271f','#d33d22','#b52f20','#f06838','#86221c','#853026','#38283c','#555d50','#2e4747','#98a8af',
    '#76badd','#415877','#334863','#395473','#384756','#65798d','#684538','#254b70','#c3371c','#3471ad']],
  [3,['#97522e','#995229']],
  [4,['#793e12','#ffc45d']],
  [5,['#57cddc','#49abcd','#469d9b','#3e6964','#6da5a2']],
  [6,['#65f4ff','#68efff','#36ffff','#aaffff']],
  [7,['#552660','#551e53','#80328b','#652372','#8e3286','#963997','#3e2356','#a640a6','#883976']],
  [8,['#d34aa8','#ff8cde','#ec65cc','#ff3d15','#fc6425']]
]) for (const color of colors) surfaces.set(color,tile);

class Gear extends Parts {
  // Профиль в плоскости XY, симметричная фаска по глубине.
  plate(color,points,depth,bevel,angle=0,z=0) {
    const shape = new T.Shape(points.map(([x,y]) => new T.Vector2(x,y)));
    const g = new T.ExtrudeGeometry(shape,{depth,bevelSegments:1,bevelSize:bevel,bevelThickness:bevel});
    g.translate(0,0,-depth/2);
    g.computeBoundingBox();
    const {min,max} = g.boundingBox;
    const {position,normal,uv} = g.attributes;
    for (let i=0;i<position.count;i++) {
      const axis = Math.abs(normal.getX(i))>.55 ? 'x' : Math.abs(normal.getY(i))>.55 ? 'y' : 'z';
      const u = (position.getX(i)-min.x)/(max.x-min.x);
      const v = (position.getY(i)-min.y)/(max.y-min.y);
      const w = (position.getZ(i)-min.z)/(max.z-min.z);
      uv.setXY(i,axis==='x' ? w : u,axis==='y' ? w : v);
    }
    this.add(g,color,0,0,z,1,1,1,0,angle);
  }

  add(shape,color,...args) {
    const offset = this.uv.length;
    super.add(shape,color,...args);
    const tile = surfaces.get(color) ?? 0;
    const u = tile%3, v = Math.floor(tile/3);
    for (let i=offset;i<this.uv.length;i+=2) {
      this.uv[i] = (u+.03+.94*this.uv[i])/3;
      this.uv[i+1] = (v+.03+.94*this.uv[i+1])/3;
    }
  }
}
const fighters = {
  ranger: {suit:'jacket', coat:'#bcc3a7', trim:'#e36221', plate:'#555d50'},
  scout: {suit:'top', coat:'#48adb3', trim:'#21b8b2', plate:'#2e4747'},
  ghost: {suit:'jacket', coat:'#ffffff', trim:'#956dd1', plate:'#98a8af'}
};
const infected = {
  punk:    {suit:'jacket', coat:'#9a5751', size:.9, lean:.36, limp:.04, reach:.26},
  worker:  {suit:'work', coat:'#dbac56', size:1.04, lean:.24, limp:.14, reach:-.45},
  patient: {suit:'tee', coat:'#86b7b9', size:.94, lean:.41, limp:.23, reach:.55},
  guard:   {suit:'jacket', coat:'#849bb8', size:1.08, lean:.19, limp:.08, reach:-.21},
  hazmat:  {suit:'work', coat:'#c2bb66', size:1.12, lean:.32, limp:.17, reach:.35},
  brute:   {suit:'tee', coat:'#ad5144', size:1.36, lean:.46, limp:.11, reach:-.31},
  boss:    {suit:'tee', coat:'#6a322f', size:1.57}
};

const cache = new Map();
const accessories = new Map();
const distantMaterial = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
let rigs, maps, detail;

export function prepareModels(assets) {
  cache.clear();
  accessories.clear();
  maps = assets.maps;
  rigs = assets.rigs;
  const loader = new T.BufferGeometryLoader();
  for (const rig of Object.values(rigs)) {
    for (const name of Object.keys(rig)) {
      if (name === 'joints') continue;
      const geometry = loader.parse(rig[name]);
      geometry.computeVertexNormals();
      rig[name] = geometry;
    }
  }
  detail = new T.MeshStandardMaterial({
    vertexColors:true,map:maps.surfaces ?? null,metalness:1,roughness:1,
    metalnessMap:maps.finish ?? null,roughnessMap:maps.finish ?? null,
    emissiveMap:maps.glow ?? null,emissive:maps.glow ? '#ffffff' : '#000000',
    envMap:maps.reflections ?? null,envMapIntensity:.28
  });
}

function material(name,color = '#ffffff') {
  return new T.MeshStandardMaterial({color,map:maps[name] ?? null,roughness:.86,side:T.DoubleSide});
}

function headgear(id, eye, variant) {
  const p = new Gear();
  const hero = fighters[id];
  const scout = id === 'scout', boss = id === 'boss';
  const helmet = id === 'ranger' || id === 'worker' || id === 'guard';
  const hood = id === 'hazmat' || id === 'ghost';
  if (!hood) for (const s of [-1,1]) {
    const [x,y,z] = eye.map(v => v*1.12);
    if (!hero && !boss) {
      p.oval('#432a2c',s*x,y,.14,.088,.061,.045,0,s*.27,s*.21);
      p.oval('#ff3d15',s*x,y-.004,.158,.052,.025,.02,0,s*.25,s*.18);
      p.oval('#fff3ac',s*x,y-.004,.167,.019,.016,.009);
      p.rod('#5e5843',[s*.016,y+.015,.153],[s*.093,y+.049,.124],.029,.017);
      continue;
    }
    p.oval(hero ? '#ded3c1' : '#f1b668',s*x,y,z,.044,.042,.044);
    p.oval(hero ? '#433122' : '#fc6425',s*x,y,z+.020,.019,.019,.005);
    p.oval(ink,s*x,y,z+.023,.009,.009,.003);
    p.oval('#fffde4',s*x-.003,y+.004,z+.025,.003,.003,.002);
    if (hero) p.rod('#49251a',[s*.016,y+.035,z+.031],[s*.071,y+.036,z+.015],.012,.003);
  }
  if (!hero && !boss && !hood) {
    p.oval('#39181a',0,-.093,.155,.132,.069,.037,-.22,0,-.12);
    for (let j=-2;j<=2;j++) {
      const y = -.067-j*.003;
      p.rod('#d4bb91',[j*.019,y,.17],[j*.02,y-.019-.009*(j%2),.174],.017,.012);
    }
  }
  if (helmet) {
    const color = id === 'worker' ? '#f5ae32' : id === 'guard' ? '#34405a' : '#525a47';
    p.oval(color,0,.097,-.012,.322,.269,.382,-.09);
    p.drum(color,0,.062,.025,.33,.019,.435,.047);
    p.drum(ink,0,.081,-.009,.316,.025,.382,.03);
    if (id==='worker') {
      p.box('#dd6021',0,.19,-.015,.057,.091,.268,-.1);
      p.rod(ink,[0,.111,.145],[0,.111,.213],.093);
      p.rod('#ffc45d',[0,.111,.212],[0,.111,.224],.068);
      for (const s of [-1,1]) p.oval('#c3371c',s*.157,.027,-.004,.074,.14,.131);
    } else if (id==='guard') {
      p.box('#293643',0,.12,.166,.208,.072,.062,-.27);
      p.box('#49abcd',0,.126,.196,.16,.042,.018,-.27);
      for (const s of [-1,1]) {
        p.box('#293643',s*.137,-.014,.018,.062,.157,.146,-.15);
        p.rod(ink,[s*.14,.06,.076],[s*.062,-.147,.111],.023);
      }
    } else {
      p.box(ink,0,.132,.179,.077,.085,.023,-.24);
      p.box(steel,0,.132,.195,.052,.045,.009,-.24);
      p.oval('#ffae58',0,.134,.201,.026,.026,.009);
      for (const s of [-1,1]) {
        p.tube(ink,[[s*.108,.07,.159],[s*.105,.177,.084],[s*.101,.202,-.012],[s*.09,.158,-.123]],.008);
        p.oval(gunmetal,s*.092,.087,-.161,.094,.069,.042);
        p.oval('#ff5533',s*.092,.096,-.18,.067,.017,.007);
        p.oval(ink,s*.143,.004,-.007,.071,.165,.13);
        p.oval(gunmetal,s*.163,.004,-.007,.051,.131,.1);
        p.tube(ink,[[s*.14,-.024,.016],[s*.102,-.092,.075],[s*.04,-.131,.12]],.009);
        p.oval(ink,s*.06,.019,.14,.151,.078,.073,.15,s*.32,s*.04);
        p.oval('#793e12',s*.06,.022,.15,.13,.062,.065,.15,s*.32,s*.04);
        p.oval('#ffc45d',s*.053,.034,.177,.09,.009,.009,0,s*.32);
      }
      p.tube(ink,[[.17,0,.022],[.164,-.055,.128],[.067,-.062,.172]],.005);
      p.oval(ink,.06,-.061,.171,.037,.023,.022);
      p.rod(ink,[-.14,.04,-.074],[-.16,.27,-.093],.01,.006);
    }
  } else if (hood) {
    const color = hero ? '#c1c6bf' : '#a59943';
    p.oval(color,0,.01,-.048,.377,.449,.41);
    p.oval(color,0,.118,.007,.358,.207,.389,-.13);
    p.oval(ink,0,-.043,.089,.293,.336,.227);
    if (hero) {
      p.tube('#8e989c',[[0,-.144,-.169],[0,.007,-.254],[0,.164,-.201],[0,.219,-.063],[0,.217,.092]],.007);
      p.tube('#899198',[[-.118,-.085,-.196],[0,-.12,-.228],[.118,-.085,-.196]],.015);
    }
    for (const s of [-1,1]) {
      p.oval(color,s*.138,-.046,.072,.077,.347,.19,.1,0,s*.138);
      p.rod(gunmetal,[s*.05,.009,.159],[s*.066,.009,.216],.121);
      p.oval(hero ? '#469d9b' : '#ffc45d',s*.066,.009,.214,.102,.091,.044,0,s*.25);
      p.rod('#abdcda',[s*.045,.026,.238],[s*.086,.026,.227],.008);
      p.rod(ink,[s*.06,-.095,.148],[s*.106,-.119,.229],.083);
      p.rod(steel,[s*.106,-.119,.229],[s*.111,-.122,.238],.07);
      p.rod(gunmetal,[s*.111,-.122,.238],[s*.114,-.124,.244],.052);
    }
    p.rod(gunmetal,[0,-.086,.16],[0,-.086,.242],.12,.107);
    for (let i=-2;i<=2;i++) p.box(ink,i*.016,-.086,.247,.008,.063-.007*Math.abs(i),.01);
  } else if (scout) {
    p.drum('#47332a',0,.106,.005,.285,.041,.354,.08);
    for (const s of [-1,1]) {
      p.oval('#442419',s*.057,.118,.129,.125,.089,.067,-.46,s*.28);
      p.oval('#3e6964',s*.057,.12,.143,.111,.072,.056,-.46,s*.28);
      p.oval('#a4dedd',s*.058,.135,.172,.074,.009,.006,0,s*.28);
      p.tube('#8e3219',[[s*.08,.14,.094],[s*.121,.068,.087],[s*.106,-.053,.104]],.009);
    }
  } else if (id === 'punk') {
    for (let i=-3;i<=4;i++) p.rod(i%2 ? '#c3371c' : '#86221c',[0,.127,-i*.033],
      [.046*Math.sin(i),.33-.006*i*i,-i*.059-.04],.078,.003);
    for (const s of [-1,1]) p.ring(steel,s*.133,-.047,.015,.069,.079,.047,0,s*.4);
  } else if (id==='patient') {
    for (let j=0;j<3;j++) p.drum(j===1 ? '#937863' : '#bdb394',0,.06+j*.031,0,.303,.039,.356,.053,0,.12-j*.082);
    p.box('#71352b',.085,.087,.148,.061,.067,.017,0,.48,.21);
  } else if (id==='brute') {
    for (let j=0;j<5;j++) {
      p.oval(j%2 ? '#872e25' : '#ad5741',-.093+.043*j,.142+.034*Math.sin(j),-.016,.129,.124,.161);
    }
    p.drum(ink,0,-.138,.01,.33,.06,.315);
  } else if (variant==='butcher') {
    p.oval('#aa9982',0,-.021,.127,.285,.34,.126);
    for (const s of [-1,1]) {
      p.oval(ink,s*.059,.027,.175,.095,.052,.038,0,0,s*.27);
      p.oval('#ff3d15',s*.059,.027,.191,.047,.016,.021,0,0,s*.27);
      p.tube(leather,[[s*.104,.048,.152],[s*.145,.047,.011],[s*.111,.026,-.114],[0,.02,-.166]],.018);
      p.oval(steel,s*.106,.048,.168,.018,.018,.011);
      for (let i=0;i<3;i++) p.oval(ink,s*.04,-.045-i*.032,.182-i*.007,.017,.022,.017);
    }
  } else if (variant==='queen') {
    p.oval('#3e2356',0,.089,-.04,.326,.286,.381);
    for (let i=-3;i<=3;i++) {
      p.rod('#a640a6',[i*.038,.103,.071],[i*.075,.42-.055*Math.abs(i),-.138],.084,.008);
      p.oval('#ec65cc',i*.039,.129,.114,.046,.048,.052);
    }
    for (const s of [-1,1]) {
      p.tube('#552660',[[s*.026,.109,.168],[s*.104,.074,.142],[s*.138,0,.089],[s*.083,-.124,.126]],.026);
      p.oval('#ff8cde',s*.049,.022,.143,.044,.014,.017,0,s*.18,s*.24);
    }
  } else if (variant==='colossus') {
    p.oval('#415877',0,.068,.017,.411,.391,.416);
    p.box(ink,0,.03,.184,.333,.113,.108);
    p.box('#65f4ff',0,.031,.244,.269,.032,.016);
    p.oval(gunmetal,0,-.077,.113,.312,.206,.224);
    for (let i=-2;i<=2;i++) p.box(ink,.031*i,-.083,.223,.015,.089,.03);
  } else if (variant==='twins') {
    for (const s of [-1,1]) p.rod('#e8b866',[s*.132,.071,0],[s*.263,.357,-.105],.1,.003);
    p.oval('#472e28',0,-.08,.12,.27,.15,.13);
  } else if (boss) {
    p.drum(gunmetal,0,.096,0,.312,.043,.375);
    for (let i=-2;i<=2;i++) p.rod('#ba8c53',[i*.058,.096,.117],[i*.075,.288-.018*Math.abs(i),.103],.042,.002);
  }
  return p.mesh(detail);
}

function shoulderPlate(p,s) {
  const shell = (color,points,depth) => p.plate(color,points.map(([x,y])=>[x*s,y]),depth,.012,0,.031);
  shell(ink,[[.202,2.067],[.306,2.074],[.389,2.012],[.429,1.908],[.371,1.876],[.219,1.959]],.277);
  shell('#b52f20',[[.19,2.089],[.299,2.095],[.391,2.038],[.413,1.966],[.339,1.967],[.207,2.017]],.305);
  shell('#86221c',[[.352,1.939],[.416,1.943],[.441,1.879],[.39,1.853]],.253);
  for (const d of [-1,1]) {
    p.box('#f06838',s*.303,2.034,.031+d*.168,.122,.021,.011,0,0,-s*.39);
    p.rod(steel,[s*.226,2.062,.031+d*.157],[s*.226,2.062,.031+d*.174],.019);
    p.rod(steel,[s*.382,1.991,.031+d*.157],[s*.382,1.991,.031+d*.174],.019);
  }
}

function equipment(id,hero,outfit,variant) {
  const p = new Gear();
  const boss = id === 'boss';
  const assault = hero && outfit===2;
  if (!hero) p.rod(variant==='queen' ? '#b676aa' : boss ? '#6d392a' : '#84775f',[0,1.976,.037],[0,2.246,.063],.28,.173);
  if (hero || (boss && (!variant || variant==='titan')) || id === 'guard') {
    const plate = hero?.plate ?? (boss ? '#62372a' : '#293445');
    const accent = hero?.trim ?? '#b97739';
    p.oval(plate,0,1.799,.033,.646,.598,.545);
    if (assault) {
      p.plate(ink,[[-.227,1.918],[-.164,2.01],[.164,2.01],[.227,1.918],[.18,1.61],[-.18,1.61]],.114,.017,0,.264);
      p.plate('#92271f',[[-.161,1.962],[.161,1.962],[.208,1.881],[.16,1.735],[0,1.691],[-.16,1.735],[-.208,1.881]],.039,.014,0,.317);
      p.box(gunmetal,0,1.911,.358,.191,.047,.021);
    } else {
      p.oval(ink,0,1.815,.227,.469,.472,.21,-.104);
      p.oval(plate,0,1.849,.256,.429,.397,.183,-.104);
    }
    p.oval(ink,0,1.8,-.211,.506,.604,.289);
    p.oval(plate,0,1.799,-.247,.473,.571,.27);
    if (boss) {
      for (let j=0;j<4;j++) {
        const y = 1.65+j*.083;
        p.oval(j%2 ? '#684538' : gunmetal,0,y,.31,.52-j*.041,.12,.143);
        p.oval('#ff3d15',0,y+.024,.377,.168,.026,.029);
      }
    } else if (!assault) {
      for (let j=0;j<4;j++) p.box(gunmetal,0,1.75+j*.048,.347,.324,.024,.016);
      p.box(accent,0,1.923,.36,.15,.023,.012);
      for (let j=0;j<5;j++) p.box(ink,0,1.708+j*.047,-.374,.327,.019,.016);
      p.box(accent,0,1.912,-.386,.217,.042,.012);
    }
    p.drum(leather,0,1.421,.032,.548,.101,.43);
    for (const s of [-1,1]) {
      p.tube(ink,[[s*.174,1.77,-.272],[s*.183,2.053,-.129],[s*.165,2.125,.023],[s*.169,2.065,.194],[s*.17,1.855,.29]],.046);
      if (assault) {
        shoulderPlate(p,s);
        p.box('#f06838',s*.099,1.824,.354,.205,.025,.013,0,0,s*.369);
        p.box('#293643',s*.418,1.946,.026,.018,.041,.197,0,0,s*.28);
        p.oval(ink,s*.197,1.455,.168,.143,.186,.126,0,s*.5);
        p.oval(leather,s*.163,1.57,-.265,.163,.214,.153);
        p.oval('#86221c',s*.163,1.61,-.304,.159,.124,.114);
        p.oval(steel,s*.163,1.593,-.359,.03,.03,.012);
        continue;
      }
      p.oval(plate,s*.255,1.978,.036,.265,.206,.333,0,0,-s*.364);
      p.oval(ink,s*.258,1.956,.035,.272,.128,.339,0,0,-s*.364);
      p.oval(plate,s*.268,1.977,.037,.269,.128,.343,0,0,-s*.364);
      p.box(gunmetal,s*.206,1.455,.168,.132,.153,.102,0,s*.5);
      p.box(ink,s*.206,1.494,.178,.139,.054,.11,0,s*.5);
      p.box(steel,s*.17,1.983,.262,.074,.054,.032);
      p.oval(leather,s*.163,1.593,-.29,.17,.158,.155);
      if (boss) {
        p.oval('#684538',s*.29,2.005,.014,.436,.317,.437,0,0,-s*.31);
        p.oval(gunmetal,s*.36,2.014,.133,.275,.228,.201,0,0,-s*.31);
        for (let i=0;i<4;i++) p.rod('#debe8c',[s*.31,2,.119-i*.064],[s*(.45+i*.036),2.27-i*.042,.144-i*.092],.066,.001);
      }
    }
    for (let j=-1;j<=1;j++) {
      if (assault) {
        p.box(ink,j*.131,1.612,.26,.12,.204,.144);
        p.box('#853026',j*.131,1.658,.277,.123,.085,.136);
        p.box(steel,j*.131,1.639,.348,.03,.046,.017);
        continue;
      }
      p.box(plate,j*.131,1.615,.265,.117,.192,.117);
      p.box(ink,j*.131,1.677,.268,.123,.064,.125);
      p.box(steel,j*.131,1.662,.336,.03,.046,.017);
    }
    if (hero) {
      if (assault) {
        for (let i=0;i<2;i++) {
          const y = 1.94-i*.097;
          p.tube(i ? accent : '#ffae58',[[-.191,y,-.277],[-.145,y-.054,-.36],
            [0,y-.125,-.391+i*.011],[.145,y-.054,-.36],[.191,y,-.277]],.016);
        }
        p.drum(ink,0,1.442,.034,.615,.101,.515);
      }
      if (outfit===1) {
        p.oval('#e5f5ff',0,2.035,-.106,.84,.21,.56);
        for (const s of [-1,1]) p.drum('#9cccec',s*.165,1.763,-.363,.144,.49,.144);
      }
      for (const s of [-1,1]) {
        p.tube(ink,[[s*.116,2.03,-.273],[s*.198,1.9,-.319],[s*.194,1.744,-.333],[s*.104,1.552,-.289]],.026);
        p.oval(gunmetal,s*.193,1.805,-.342,.057,.086,.049);
      }
      if (id==='ranger') {
        p.oval(ink,.211,1.845,-.292,.135,.263,.129);
        p.rod(ink,[.214,1.913,-.292],[.244,2.278,-.298],.02,.007);
        for (let j=0;j<3;j++) p.box(steel,.212,1.834+j*.027,-.357,.071,.011,.012);
      } else if (id==='scout') {
        for (const s of [-1,1]) {
          p.rod(gunmetal,[s*.172,1.691,-.339],[s*.202,1.985,-.287],.089);
          for (let j=0;j<4;j++) p.drum('#36ffff',s*(.177+j*.005),1.746+j*.045,-.333+j*.009,.091,.022,.091,.16);
        }
      } else {
        p.oval('#e5f5ff',0,2.001,-.237,.49,.191,.176,.24);
        p.tube('#956dd1',[[-.18,1.978,-.292],[0,1.972,-.337],[.18,1.978,-.292]],.012);
      }
      for (let i=0;i<3;i++) p.ring(accent,0,2.074+i*.038,.044,.45-i*.023,.52-i*.018,.234,1.46,0,.16-i*.12);
      p.oval(accent,-.07,2.039,.212,.211,.167,.076,.25,0,-.55);
      p.oval(accent,-.141,1.99,-.249,.097,.343,.066,.38,0,-.31);
    }
  } else if (variant==='queen') {
    for (const s of [-1,1]) {
      p.oval('#552660',s*.247,1.982,.045,.228,.177,.302,0,0,-s*.55);
      p.rod('#80328b',[s*.248,2.015,.057],[s*.385,2.204,-.01],.121,.003);
      p.tube('#552660',[[s*.07,2.148,.154],[s*.134,2.077,.118],[s*.12,2.003,.198],[0,1.914,.254]],.028);
      for (let j=0;j<4;j++) {
        const y = 1.77-j*.111;
        p.oval('#551e53',s*.078,y,.132,.253,.139,.186,0,s*.29,s*.44);
        p.oval('#963997',s*.158,1.461-j*.102,.036,.219,.181,.346,.12,0,s*.6);
      }
    }
  } else if (variant==='twins') {
    p.oval('#352e35',0,1.812,.033,.576,.574,.495);
    for (const s of [-1,1]) {
      p.oval('#684538',s*.239,1.994,.055,.27,.198,.294);
      p.rod('#e8b866',[s*.278,2.031,.055],[s*.399,2.224,-.06],.147,.01);
    }
  } else if (id === 'worker' || id === 'hazmat') {
    const color = id === 'worker' ? '#dd6021' : '#90802f';
    p.drum(color,0,1.759,.028,.581,.52,.444);
    for (const s of [-1,1]) {
      p.tube('#efe5a2',[[s*.139,1.512,.227],[s*.153,1.874,.24],[s*.153,2.025,.23],[s*.154,2.088,.083],[s*.154,2,-.141]],.021);
    }
    p.drum('#d8d1a1',0,1.67,.03,.6,.068,.454);
    p.drum(leather,0,1.444,.021,.63,.084,.488);
    if (id==='hazmat') {
      for (const s of [-1,1]) {
        p.drum('#3471ad',s*.102,1.821,-.218,.191,.594,.191);
        for (const y of [1.617,1.97]) p.drum(ink,s*.102,y,-.218,.196,.051,.196);
        p.tube(ink,[[s*.113,2.1,-.221],[s*.271,2.098,.041],[s*.25,1.83,.206],[s*.114,1.784,.274]],.034);
      }
      p.box('#293643',0,1.785,.273,.223,.201,.105);
      p.box('#ffc45d',0,1.827,.331,.164,.035,.01);
    } else {
      p.box(leather,.17,1.39,.222,.183,.212,.12,0,.47);
      p.box('#995229',.18,1.439,.244,.191,.087,.134,0,.47);
      p.box(steel,.21,1.421,.307,.041,.046,.017,0,.47);
      p.box(ink,-.124,1.456,.248,.199,.122,.058);
      p.box(steel,-.124,1.456,.286,.091,.063,.029);
    }
  } else if (id==='punk') {
    for (const s of [-1,1]) {
      p.oval(ink,s*.254,2,.012,.279,.152,.291);
      for (let i=-1;i<=1;i++) p.rod(steel,[s*.289,2.036,i*.071],[s*.365,2.18,i*.121],.052,.003);
    }
    p.drum(ink,0,2.126,.052,.321,.061,.34);
    p.tube(steel,[[-.183,2.024,.193],[-.04,1.845,.263],[.154,2.037,.182]],.012);
  } else if (id === 'patient') {
    p.tube('#c9c4b1',[[-.16,2,.17],[-.087,1.867,.244],[0,1.75,.259],[.087,1.867,.244],[.16,2,.17]],.014);
    p.oval('#f5e5bb',0,1.75,.251,.105,.15,.043);
    p.box('#9b3b2b',0,1.752,.277,.072,.02,.01);
    p.box('#9b3b2b',0,1.752,.277,.02,.081,.01);
  } else if (id === 'brute') {
    p.oval('#723629',0,1.61,.083,.62,.65,.482);
    p.drum(leather,0,1.381,.039,.615,.101,.484);
    for (let j=0;j<6;j++) {
      const x = -.19-.092*Math.sin(j*2.4), y = 1.917+.19*Math.cos(j*2.4);
      p.oval(j%2 ? '#872e25' : '#ad5741',x,y,.126,.25,.251,.26);
      if (j%2) p.rod('#e8b866',[x,y,.14],[x-.16,y+.23,.295],.099,.003);
    }
  }
  return p.mesh(detail);
}

const barrels = {
  rifle: [0,.02,1.024],
  shotgun: [0,.04,1.17],
  minigun: [.076,0,1.29],
  tesla: [0,.02,1.19],
  grenade: [0,.02,1.02], sniper: [0,.02,1.52]
};

function sniper(p) {
  const wood = '#97522e', brass = '#da9c52', blue = '#293643';
  // Тела вращения вдоль ствола. Отдельные профили ложи, оптики и глушителя.
  function profile(color,y,points,aspect=1) {
    const shape = new T.LatheGeometry(points.map(([z,r]) => new T.Vector2(r,z)),16);
    p.add(shape,color,0,y,0,1,1,aspect,Math.PI/2);
  }
  profile(wood,-.047,[[-.38,.05],[-.355,.058],[-.27,.055],[-.146,.041],[-.084,.034],
    [0,.045],[.1,.059],[.25,.061],[.54,.054],[.68,.045],[.75,.033],[.754,0]],1.54);
  p.oval(ink,0,-.045,-.382,.124,.208,.056);
  p.oval(leather,0,.026,-.252,.122,.089,.256,.077);
  p.oval(wood,0,-.116,-.051,.093,.239,.102,.41);
  p.tube(ink,[[0,-.091,-.04],[0,-.153,.016],[0,-.148,.082],[0,-.1,.103]],.009);
  p.rod(blue,[0,-.09,.035],[0,-.13,.052],.017,.009);
  p.oval(blue,0,-.114,.176,.101,.164,.15,.09);
  p.rod(blue,[0,.02,-.096],[0,.02,.47],.099);
  p.rod(steel,[.032,.037,.116],[.099,-.033,.013],.023);
  p.oval(ink,.104,-.041,.006,.052,.052,.052);
  p.rod(ink,[0,.02,.36],[0,.02,1.29],.072,.048);
  profile(blue,.02,[[1.21,.023],[1.245,.046],[1.27,.05],[1.507,.05],[1.52,.04],[1.52,.015]]);
  p.rod(ink,[0,.02,1.512],barrels.sniper,.034);
  for (const z of [1.27,1.455,1.48]) p.rod(z===1.27 ? brass : ink,[0,.02,z],[0,.02,z+.014],.104);
  for (const z of [.05,.287]) {
    p.drum(blue,0,.1,z,.078,.115,.061);
    p.rod(ink,[0,.166,z-.023],[0,.166,z+.023],.122);
    p.rod(brass,[0,.166,z-.006],[0,.166,z+.006],.124);
  }
  profile(blue,.166,[[-.123,.042],[-.114,.059],[-.021,.059],[.027,.041],
    [.337,.041],[.438,.077],[.52,.077],[.529,.061]]);
  p.rod('#57cddc',[0,.166,.514],[0,.166,.528],.134);
  p.rod('#49abcd',[0,.166,-.124],[0,.166,-.115],.091);
  profile(brass,.166,[[.486,.076],[.489,.08],[.506,.08],[.509,.076]]);
  p.drum(ink,0,.216,.172,.087,.07,.087);
  p.drum(steel,0,.246,.172,.088,.012,.088);
  for (const s of [-1,1]) {
    p.tube(brass,[[s*.056,-.06,.31],[s*.055,-.05,.5],[s*.044,-.035,.668]],.006);
    for (let j=0;j<4;j++) p.box(blue,s*.054,-.082,.368+j*.065,.012,.029,.041,-.26);
    p.rod(blue,[0,-.055,.622],[s*.127,-.215,.878],.035,.023);
    p.oval(ink,s*.127,-.219,.878,.056,.031,.061);
  }
}

export function weaponModel(kind, id) {
  const p = new Gear(), trim = fighters[id]?.trim ?? '#ffc75c';
  const brass = '#da9c52', blue = '#293643';
  const profile = (color,points,depth) => p.plate(color,points,depth,.006,-Math.PI/2);
  if (kind!=='sniper') {
    p.rod(gunmetal,[0,.019,-.346],[0,.019,.012],.068);
    p.box(ink,0,-.018,-.368,.103,.207,.04,.094);
    if (kind!=='shotgun') {
      profile(blue,[[-.35,.067],[-.194,.067],[-.144,.016],[-.172,-.012],[-.344,-.108]],.087);
      p.box(gunmetal,0,.072,-.263,.113,.025,.18);
      for (let j=0;j<3;j++) p.box(ink,0,.005,-.313+j*.038,.106,.064-j*.014,.021,.41);
    }
    profile(gunmetal,[[-.101,.043],[-.061,.079],[.239,.079],[.297,.036],[.262,-.082],
      [.115,-.082],[.088,-.046],[-.05,-.042],[-.101,-.016]],.106);
    profile(ink,[[-.043,-.021],[.033,-.027],[-.024,-.219],[-.109,-.194]],.073);
    p.tube(ink,[[0,-.092,-.002],[0,-.118,.017],[0,-.117,.091],[0,-.057,.128]],.009);
    p.rod(steel,[0,-.044,.045],[0,-.091,.066],.018,.008);
    for (let i=0;i<3;i++) p.box(trim,0,.017,-.052+i*.024,.123,.039,.013,.26);
    p.box(ink,0,.018,.163,.124,.047,.142);
    p.box(steel,0,.023,.174,.126,.024,.094);
    p.rod(steel,[-.079,.024,.086],[.079,.024,.086],.019);
  }
  const action = new Gear();
  if (kind === 'shotgun') {
    p.rod(ink,[0,.04,.22],[0,.04,1.16],.088);
    p.rod(steel,[0,-.04,.24],[0,-.04,.95],.068);
    p.rod(gunmetal,[0,.04,1.08],barrels.shotgun,.103);
    profile('#995229',[[-.357,.066],[-.243,.066],[-.137,.034],[-.08,.031],[-.047,-.034],
      [-.122,-.056],[-.35,-.11]],.098);
    p.box(leather,0,.06,-.272,.112,.053,.169,.04);
    p.box(gunmetal,0,.096,.678,.041,.018,.829);
    for (let j=0;j<7;j++) p.box(ink,0,.085,.38+j*.111,.039,.027,.039);
    p.rod(ink,[0,.04,1.161],[0,.04,1.172],.072);
    p.rod(brass,[0,-.04,.936],[0,-.04,.976],.082);
    p.box('#f9ad55',0,.097,1.088,.018,.036,.03);
    action.rod('#995229',[0,-.04,.305],[0,-.04,.655],.136);
    for (let i=0;i<7;i++) action.rod(leather,[0,-.04,.34+i*.044],[0,-.04,.352+i*.044],.142);
    for (const x of [-.072,.072]) for (let i=0;i<4;i++) {
      p.rod('#c3371c',[x,-.04,.041*i],[x,.081,.041*i],.039);
      p.rod(brass,[x,.081,.041*i],[x,.108,.041*i],.042);
    }
  } else if (kind === 'minigun') {
    p.rod(gunmetal,[0,.02,.12],[0,.02,.54],.255);
    p.rod(ink,[-.14,-.121,.173],[.14,-.121,.173],.297);
    p.rod(steel,[-.15,-.121,.173],[.15,-.121,.173],.215);
    p.rod(gunmetal,[-.16,-.121,.173],[.16,-.121,.173],.162);
    p.box(ink,0,.202,.332,.071,.058,.32);
    for (const z of [.2,.46]) p.box(steel,0,.143,z,.059,.104,.05);
    for (const s of [-1,1]) {
      p.rod(blue,[s*.105,-.121,.173],[s*.163,-.121,.173],.241);
      p.rod(brass,[s*.163,-.121,.173],[s*.168,-.121,.173],.13);
      for (let j=0;j<5;j++) {
        const x=s*(.129+.011*j);
        p.rod(brass,[x,.047-.038*j,.253],[x,.047-.038*j,.345+.015*j],.032);
      }
    }
    for (const z of [.154,.442,.492]) p.rod(blue,[0,.02,z],[0,.02,z+.03],.282);
    const [radius,,end] = barrels.minigun;
    for (let i=0;i<6;i++) {
      const x = radius*Math.cos(i*Math.PI/3), y = radius*Math.sin(i*Math.PI/3);
      action.rod(i%2 ? steel : gunmetal,[x,y,.51],[x,y,1.28],.059);
      action.rod(ink,[x,y,1.276],[x,y,end],.042);
    }
    for (const z of [.62,.86,1.13]) {
      action.rod(ink,[0,0,z],[0,0,z+.061],.24);
      action.rod(z===.86 ? steel : brass,[0,0,z+.011],[0,0,z+.022],.244);
    }
  } else if (kind==='grenade') {
    p.rod(gunmetal,[0,.02,.22],barrels.grenade,.199);
    p.rod(blue,[0,-.112,.139],[0,-.112,.419],.336);
    for (let i=0;i<6;i++) {
      const x = .141*Math.sin(i*Math.PI/3), y = -.112+.141*Math.cos(i*Math.PI/3);
      p.rod(gunmetal,[x,y,.153],[x,y,.408],.127);
      p.rod(brass,[x,y,.41],[x,y,.416],.091);
    }
    for (const z of [.142,.383]) p.rod(ink,[0,-.112,z],[0,-.112,z+.023],.398);
    for (const z of [.57,.76,.95]) p.rod(brass,[0,.02,z],[0,.02,z+.026],.22);
    p.rod(ink,[0,.02,1.014],[0,.02,1.022],.164);
    p.box(ink,0,.132,.426,.081,.037,.443);
    p.box(ink,0,.21,.537,.041,.146,.039);
    p.ring(gunmetal,0,.288,.537,.161,.161,.088);
    for (const s of [-1,1]) p.box(blue,s*.094,.051,.656,.034,.088,.413);
  } else if (kind==='tesla') {
    p.rod('#65f4ff',[0,.02,.21],barrels.tesla,.118);
    p.rod(blue,[0,.02,.172],[0,.02,.34],.271);
    for (let i=0;i<8;i++) {
      const z = .32+i*.09, width = .247-i*.012;
      p.rod(i%3 ? '#3471ad' : blue,[0,.02,z],[0,.02,z+.052],width);
      p.rod('#36ffff',[0,.02,z+.025],[0,.02,z+.038],width+.007);
    }
    for (const s of [-1,1]) {
      p.tube(brass,[[s*.066,.048,.042],[s*.159,.093,.194],[s*.141,.126,.565],[s*.059,.082,.94]],.019);
      p.rod(blue,[s*.051,.02,.863],[s*.147,.02,1.173],.072,.045);
      p.rod('#36ffff',[s*.147,.02,1.173],[s*.109,.02,1.223],.041,.012);
    }
    p.box(blue,0,-.132,.107,.166,.212,.158);
    for (let j=0;j<3;j++) p.box('#68efff',0,-.107-.04*j,.107,.171,.02,.097);
    p.oval('#aaffff',0,.02,1.14,.135,.135,.135);
  } else if (kind==='sniper') {
    sniper(p);
  } else {
    p.box(ink,0,.075,.306,.077,.046,.776);
    profile(blue,[[.13,-.064],[.247,-.064],[.267,-.171],[.319,-.286],[.193,-.326],[.145,-.191]],.087);
    p.box(ink,0,-.306,.256,.106,.031,.147,-.32);
    for (const s of [-1,1]) {
      for (let i=0;i<3;i++) p.box(gunmetal,s*.051,-.19,.184+i*.034,.012,.192,.014,-.27);
      p.box(blue,s*.057,.022,.495,.026,.117,.417);
      for (let j=0;j<5;j++) p.box(ink,s*.071,.036,.381+j*.061,.01,.031,.042,.3);
    }
    p.rod(ink,[0,.02,.264],[0,.02,.944],.055);
    p.rod(gunmetal,[0,.02,.29],[0,.02,.686],.124);
    p.rod(ink,[0,.02,.898],barrels.rifle,.077);
    p.rod(steel,[0,.02,.897],[0,.02,.913],.081);
    p.rod(blue,[0,.02,.724],[0,.02,.78],.092);
    p.rod(ink,[0,.033,.739],[0,.137,.74],.029);
    p.rod(ink,[0,.093,.67],[0,.123,.741],.023);
    p.rod('#49abcd',[0,.156,-.08],[0,.156,-.076],.071);
    p.drum(gunmetal,0,.2,.08,.063,.054,.063);
    p.box(ink,0,.104,.056,.084,.085,.141);
    p.rod(ink,[0,.156,-.077],[0,.156,.224],.083);
    p.rod(gunmetal,[0,.156,.173],[0,.156,.238],.121);
    p.rod('#6da5a2',[0,.156,.236],[0,.156,.241],.085);
    for (let i=0;i<9;i++) {
      p.box(ink,0,.111,.264+i*.043,.092,.017,.024);
      p.box(ink,0,-.041,.32+i*.038,.129,.023,.019);
    }
  }
  if (id) for (const z of [0,.326]) {
    const glove = z && kind === 'shotgun' ? action : p;
    glove.oval(ink,0,-.074,z,.155,.132,.158);
    for (let j=0;j<4;j++) glove.oval(gunmetal,.059,-.075,z-.048+j*.033,.059,.091,.033);
  }
  const model = p.mesh(detail);
  if (action.indices.length) model.add(action.mesh(detail));
  return model;
}

// Меняем объём мышц вокруг костей, оставляя локоть и запястье на месте.
function upperArms(rig,variant) {
  const mesh = rig.sleeve.clone();
  const pos = mesh.attributes.position;
  const shoulder = new T.Vector3(...rig.joints[0]), elbow = new T.Vector3(...rig.joints[1]);
  const axis = elbow.clone().sub(shoulder), center = new T.Vector3(), point = new T.Vector3();
  const bulk = {titan:.95,butcher:.72,colossus:.87,twins:.47,queen:.21}[variant] ?? .25;
  for (let i=0;i<pos.count;i++) {
    point.fromBufferAttribute(pos,i);
    const side = Math.sign(point.x);
    point.x = Math.abs(point.x);
    const t = center.subVectors(point,shoulder).dot(axis)/axis.lengthSq();
    if (t<=0 || t>=1) continue;
    center.lerpVectors(shoulder,elbow,t);
    point.lerp(center,-bulk*Math.sin(Math.PI*t));
    pos.setXYZ(i,point.x*side,point.y,point.z);
  }
  mesh.computeVertexNormals();
  return mesh;
}

// Размеры по сечениям брюк на мужском и женском скелетах. Начало координат — колено.
function legArmor(hero,slim) {
  const upper = new Gear(), lower = new Gear(), pad = new Gear();
  const x = slim ? -.031 : -.021;
  upper.drum(ink,x,.126,.021,slim ? .253 : .28,.05,slim ? .296 : .318,0,0,.14);
  lower.drum(ink,.026,-.129,-.03,slim ? .238 : .257,.051,slim ? .253 : .298,0,0,.12);

  const z = slim ? -.04 : -.021;
  const width = slim ? .216 : .241, depth = slim ? .226 : .281;
  lower.drum(leather,.054,-.405,z,width,.211,depth,0,0,.114);
  for (const y of [-.31,-.49]) {
    lower.drum(ink,-.114*y+.008,y,z,width+.015,.036,depth+.015,0,0,.114);
  }
  lower.box(gunmetal,.054+width/2,-.4,z,.026,.076,.085,0,0,.114);
  lower.box(steel,.068+width/2,-.4,z,.014,.025,.06,0,0,.114);

  pad.oval(ink,0,0,.083,.231,.331,.156);
  pad.plate(hero.plate,[[-.093,.079],[-.068,.119],[.068,.119],[.093,.079],
    [.084,-.057],[.047,-.111],[-.047,-.111],[-.084,-.057]],.043,.014,0,.144);
  pad.plate(gunmetal,[[-.068,.048],[0,.077],[.068,.048],[.049,-.045],[0,-.071],[-.049,-.045]],.018,.009,0,.182);
  pad.box(hero.trim,0,.012,.201,.078,.016,.006);
  return {upper:upper.mesh(detail),lower:lower.mesh(detail),pad:pad.mesh(detail)};
}

function build(id,outfit,variant) {
  const hero = fighters[id] && {...fighters[id],...outfits[outfit]};
  const queen = variant==='queen';
  const boss = id==='boss';
  const {suit,coat} = hero ?? (queen ? {suit:'top',coat:'#84387b'} : infected[id]);
  const rig = id==='scout' || queen ? rigs.female : rigs.male;
  const face = hero || queen ? rig.head : rig.infected;
  const tint = queen ? '#c590e8' : id === 'boss' ? '#bf6352' : hero ? '#fff1df' : '#b5c599';
  const masked = id === 'ghost' || id === 'hazmat';
  const head = masked ? new T.Group() :
    new T.Mesh(face,material(rig===rigs.female ? 'woman' : hero ? 'man' : 'infected',tint));
  head.add(headgear(id,rig.joints[5],variant));
  if (id === 'scout') {
    const hair = new T.Mesh(rig.hair,material('hair','#ffad73'));
    hair.scale.set(1.09,1.05,1.1);
    hair.material.alphaTest = .16;
    head.add(hair);
  }
  const clothing = material(suit);
  const geometry = rig[suit].clone();
  const colors = [], color = new T.Color();
  const pos = geometry.attributes.position;
  const buildUp = {titan:.36,butcher:.26,twins:.07,colossus:.34,queen:.04}[variant] ?? 0;
  const trousers = {titan:'#623f32',butcher:'#542d22',queen:'#512458',twins:'#604033',colossus:'#384862'};
  for (let i=0;i<pos.count;i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const pants = y < 1.405;
    if ((hero || boss) && pants) {
      const joint = Math.sign(x)*(.155+.125*(1.35-y)/1.35);
      const bulk = hero ? .18*T.MathUtils.smoothstep(y,.28,.49) : buildUp*T.MathUtils.smoothstep(y,.16,.75);
      pos.setX(i,x+(x-joint)*bulk);
      pos.setZ(i,z*(1+bulk));
    } else if (boss) {
      const bulk = buildUp*Math.sin(Math.PI*(y-1.405)/.8);
      pos.setX(i,x*(1+bulk));
      pos.setZ(i,z*(1+bulk*.8)-bulk*.11);
    }
    color.set(pants ? hero ? outfit===2 ? '#565460' : '#9a9b91' : trousers[variant] ?? '#787e85' : coat);
    if (!hero && !queen && !pants && z>.07 && Math.sin(17*x+12*y)+Math.sin(31*y-13*x)>1.03) color.set('#71352b');
    if (pants && y<.5) color.multiplyScalar(.57+.86*y);
    colors.push(color.r,color.g,color.b);
  }
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  if (hero || boss) geometry.computeVertexNormals();
  clothing.vertexColors = true;
  const arms = boss ? upperArms(rig,variant) : hero ? rig.sleeve : rig.arms.clone();
  const skin = hero ? id === 'scout' ? '#b58269' : '#323532' : queen ? '#b676aa' : boss ? '#874d39' : '#ada78c';
  const skinMaterial = material(hero && id!=='scout' ? 'fabric' : null,skin);
  if (!hero && !boss) {
    const points = arms.attributes.position;
    const stains = [];
    for (let i=0;i<points.count;i++) {
      const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
      const patch = Math.sin(19*x-28*z)+Math.sin(39*z+11*y)+Math.cos(22*x-34*y);
      color.set(z>.33 && id==='guard' ? ink : patch>1.59 ? '#8e4438' : patch<-.63 ? '#8b906b' : '#e1d6b3');
      stains.push(color.r,color.g,color.b);
    }
    arms.setAttribute('color',new T.Float32BufferAttribute(stains,3));
    skinMaterial.vertexColors = true;
  }
  return {rig,head,gear:equipment(id,hero,outfit,variant),guns:{},armor:hero && legArmor(hero,rig===rigs.female), meshes:[
    [geometry,clothing], [rig.boots,material('boots','#cebfaa')],
    [arms,skinMaterial]
  ]};
}

function bone(parent, point) {
  const b = new T.Bone();
  parent.add(b);
  b.position.copy(point);
  return b;
}

// Сгибаем руку в плоскости плеча и рукоятки, сохраняя длины костей.
function aim(arm, target, side) {
  const {upper,lower,origin,forearm} = arm;
  const dir = target.clone().sub(origin);
  const a = lower.position.length(), b = forearm.length();
  const d = Math.min(dir.length(),a+b);
  const along = (a*a-b*b+d*d)/(2*d);
  dir.normalize();
  const out = new T.Vector3(side*.74,-1,-.28);
  out.addScaledVector(dir,-out.dot(dir)).normalize();
  const elbow = origin.clone().addScaledVector(dir,along).addScaledVector(out,Math.sqrt(Math.max(0,a*a-along*along)));
  upper.quaternion.setFromUnitVectors(lower.position.clone().normalize(),elbow.clone().sub(origin).normalize());
  lower.quaternion.setFromUnitVectors(forearm.clone().normalize(),target.sub(elbow).normalize());
  lower.quaternion.premultiply(upper.quaternion.clone().invert());
}

function grip(parts, pump = 0) {
  for (const s of [-1,1]) {
    const hand = new T.Vector3(0,-.08,s>0 ? .326+pump : -.029);
    aim(parts[s].arm,hand.applyQuaternion(parts.gun.quaternion).add(parts.gun.position),s);
  }
}

// Без оружия кисти крепятся к предплечьям. Локти и ладони остаются перед корпусом.
export function survivor(hero,outfit) {
  const model = character(hero,false,outfit);
  const {parts} = model.userData;
  parts.gun.visible = false;
  for (const side of [-1,1]) {
    const {lower,forearm} = parts[side].arm;
    const p = new Gear();
    p.oval(leather,0,.048,0,.131,.163,.095);
    for (let i=0;i<4;i++) p.rod(ink,[(i-1.5)*.026,.08,0],[(i-1.5)*.039,.176-Math.abs(i-1)*.012,0],.029);
    p.rod(leather,[-.04,.044,0],[-.098,.097,.012],.044);
    const hand = p.mesh(detail);
    hand.position.copy(forearm);
    hand.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),forearm.clone().normalize());
    lower.add(hand);
  }
  aim(parts[-1].arm,new T.Vector3(-.413,-.07,.289),-1);
  model.scale.setScalar(.91);
  return model;
}

export function waveToPlayer(model,t,angle) {
  const {parts} = model.userData;
  model.rotation.y = angle;
  const wave = Math.sin(t*7);
  parts.chest.rotation.z = .045*wave;
  parts.head.rotation.set(-.13+.037*Math.sin(t*4),0,-.045*wave);
  aim(parts[1].arm,new T.Vector3(.49+.17*wave,1.055-.044*wave*wave,.274),1);
}

export function equip(model,kind) {
  const {id,parts,guns} = model.userData;
  if (parts.weapon === kind) return;
  guns[kind] ??= weaponModel(kind,id);
  if (parts.frame) parts.gun.remove(parts.frame);
  parts.weapon = kind;
  parts.frame = guns[kind].clone();
  parts.frame.traverse(mesh => { mesh.userData.base = mesh.material; });
  parts.gun.add(parts.frame);
  parts.muzzle.position.fromArray(barrels[kind]);
  const barrel = kind === 'minigun' ? parts.frame.children[0] : parts.frame;
  barrel.add(parts.muzzle);
}

function mantle() {
  const back = new Gear();
  back.oval('#552660',0,.347,-.063,.526,.641,.403,-.15);
  for (const s of [-1,1]) {
    back.oval('#80328b',s*.155,.446,-.034,.291,.416,.332,0,0,-s*.4);
    back.oval('#551e53',s*.242,.52,.034,.226,.194,.257,0,0,-s*.23);
    back.tube('#8e3286',[[s*.14,.38,-.1],[s*.17,.597,.035],[s*.15,.533,.183],[0,.354,.246]],.039);
  }
  back.oval('#ff8cde',0,.388,.253,.092,.146,.069);
  const shell = back.mesh(detail);
  for (const s of [-1,1]) for (let i=0;i<3;i++) {
    const p = new Gear();
    const end = [s*(.468+i*.213),.276-i*.248,.239];
    p.oval('#652372',0,0,0,.24,.21,.206);
    const curve = new T.CatmullRomCurve3([[0,0,0],[s*.215,.19-i*.085,-.055],
      [s*(.45+i*.152),.612-i*.213,-.127],[s*(.535+i*.191),.5-i*.226,.087],end].map(v => new T.Vector3(...v)));
    const tube = new T.TubeGeometry(curve,32,.061,12);
    const vertices = tube.attributes.position;
    for (let j=0;j<=32;j++) {
      const center = curve.getPointAt(j/32);
      const scale = 1.48-.83*j/32+.055*Math.sin(j*2.7);
      for (let k=0;k<=12;k++) {
        const index = j*13+k;
        const point = new T.Vector3().fromBufferAttribute(vertices,index).lerp(center,1-scale);
        vertices.setXYZ(index,point.x,point.y,point.z);
      }
    }
    p.add(tube,'#963997',0,0,0,1,1,1);
    p.oval('#d34aa8',...end,.114,.163,.125,-.42,0,-s*.36);
    const [x,y,z] = end;
    p.rod('#ffc7ed',end,[x-s*.073,y-.164,z+.077],.094,.005);
    p.rod('#80328b',[x+s*.018,y+.022,z-.028],[x+s*.039,y-.103,z+.027],.076,.002);
    const arm = p.mesh(detail);
    arm.position.set(s*.139,.508-i*.129,-.115);
    shell.add(arm);
  }
  return shell;
}

function accessory(kind) {
  if (!accessories.has(kind)) {
    if (kind==='queen') {
      accessories.set(kind,mantle());
      return accessories.get(kind).clone();
    }
    const p = new Gear();
    switch (kind) {
      case 'shield':
        p.box('#254b70',0,.19,.49,1.05,1.54,.114);
        p.box(steel,0,.55,.556,.84,.25,.034);
        p.box(ink,0,.55,.58,.75,.149,.023);
        for (const y of [-.38,.83]) p.box('#ffe075',0,y,.567,1,.084,.043);
        break;
      case 'bomb':
        for (let i=-2;i<=2;i++) p.drum('#f43116',i*.118,.22,.295,.116,.55,.116);
        p.box(ink,0,.22,.36,.62,.107,.04);
        p.oval('#ffeb69',0,.25,.398,.09,.09,.09);
        break;
      case 'jumper':
        for (const s of [-1,1]) p.rod('#ffad22',[s*.12,.37,.1],[s*.37,.95,-.35],.24,.014);
        break;
      case 'spitter':
        for (const s of [-1,1]) p.oval('#9ae725',s*.2,.55,.156,.32,.28,.37);
        break;
      case 'caller':
        for (const s of [-1,1]) p.rod('#a944eb',[s*.2,.42,.12],[s*.39,1.11,.03],.06,.22);
        break;
      case 'mutant':
        for (let i=0;i<5;i++) p.oval('#d93882',Math.sin(i*3)*.65,.32+Math.cos(i)*.27,.214,.34,.36,.375);
        break;
      case 'butcher':
        p.box('#6d291d',0,.03,.248,.497,.83,.068,-.134);
        p.box(leather,0,.014,.303,.63,.079,.081,-.134);
        p.box(steel,0,.014,.351,.127,.104,.018);
        for (const s of [-1,1]) {
          p.tube(leather,[[s*.21,.19,.276],[s*.16,.61,.144],[s*.158,.64,-.068],[s*.25,.03,-.21]],.032);
          p.oval('#a84833',s*.24,.535,0,.27,.22,.33);
          p.oval(steel,s*.207,.237,.283,.042,.043,.018);
          p.rod(gunmetal,[s*.167,.145,.287],[s*.131,.089,.294],.02);
        }
        for (let j=-2;j<=2;j++) p.box('#422122',j*.085,-.25,.331,.074,.21,.03,.11);
        break;
      case 'colossus':
        p.oval('#334863',0,.33,.017,.707,.76,.615);
        for (const s of [-1,1]) {
          p.oval('#395473',s*.32,.52,.02,.363,.36,.504);
          p.oval('#384756',s*.334,.446,.013,.374,.283,.487);
          p.oval('#68efff',s*.327,.515,.269,.148,.024,.021);
          for (let i=0;i<3;i++) p.box(steel,s*.365,.42+i*.07,.203,.18,.025,.056,.06,0,s*.14);
          p.box('#466481',s*.141,.443,.286,.28,.234,.14,-.2,s*.32,s*.11);
          p.box('#68efff',s*.142,.459,.364,.194,.035,.023,0,s*.32,s*.11);
        }
        for (let i=0;i<4;i++) p.box(i%2 ? '#65798d' : '#384756',0,.03+i*.076,.23,.439,.069,.156);
        break;
      case 'twins':
        for (const s of [-1,1]) {
          p.tube('#eeb834',[[s*.185,.135,.173],[s*.137,.244,.248],[0,.397,.287],[-s*.145,.546,.216],[-s*.206,.602,.055]],.036);
        }
        p.oval(gunmetal,0,.397,.298,.137,.137,.091);
        p.oval('#ff3d15',0,.397,.34,.086,.086,.023);
        break;
    }
    accessories.set(kind,p.mesh(detail));
  }
  return accessories.get(kind).clone();
}

export function character(id, preview=false, outfit=0, variant) {
  const key = `${id}:${outfit}:${id==='boss' ? variant : ''}`;
  if (!cache.has(key)) cache.set(key,build(id,outfit,variant));
  const template = cache.get(key);
  const {rig,head,gear,armor,meshes,guns} = template;
  const human = !!fighters[id];
  const root = new T.Group(), body = new T.Group(), close = new T.Group();
  root.add(body);
  body.add(close);
  const [shoulder,elbow,wrist,hip,knee,,center,ankle] = rig.joints.map(point => new T.Vector3(...point));
  const base = bone(close,new T.Vector3()), chest = bone(base,new T.Vector3(0,1.44,0));
  const bones = [base,chest];
  const parts = {body,chest,head:head.clone()};
  const upperLeg = knee.clone().sub(hip), lowerLeg = ankle.clone().sub(knee);
  parts.leg = {
    a:Math.hypot(upperLeg.y,upperLeg.z), b:Math.hypot(lowerLeg.y,lowerLeg.z),
    upper:Math.atan2(upperLeg.z,-upperLeg.y), lower:Math.atan2(lowerLeg.z,-lowerLeg.y),
    height:hip.y-ankle.y, forward:ankle.z-hip.z, offset:ankle.x-hip.x
  };
  parts.head.position.copy(center).sub(chest.position);
  chest.add(parts.head);
  const vest = gear.clone();
  vest.position.y = -chest.position.y;
  chest.add(vest);
  if (variant && variant!=='titan') {
    parts.accessory = accessory(variant);
    chest.add(parts.accessory);
  }
  if (human) {
    const gun = parts.gun = new T.Group();
    parts.muzzle = new T.Object3D();
    gun.rotation.set(preview ? .37 : -.01,preview ? 1.09 : .076,0,'YXZ');
    gun.position.set(preview ? -.161 : -.128,(preview ? 1.84 : 1.968)-chest.position.y,preview ? .339 : .296);
    chest.add(gun);
    parts.restZ = gun.position.z;
  }
  for (const s of [-1,1]) {
    const mirror = new T.Vector3(s,1,1);
    const origin = shoulder.clone().multiply(mirror).sub(chest.position);
    const upper = bone(chest,origin);
    const lower = bone(upper,elbow.clone().sub(shoulder).multiply(mirror));
    const thigh = bone(base,hip.clone().multiply(mirror));
    const shin = bone(thigh,upperLeg.clone().multiply(mirror));
    const foot = bone(shin,lowerLeg.clone().multiply(mirror));
    const pad = armor && armor.pad.clone();
    if (armor) {
      const top = armor.upper.clone(), bottom = armor.lower.clone();
      top.scale.x = bottom.scale.x = s;
      top.position.copy(shin.position);
      thigh.add(top);
      shin.add(bottom,pad);
    }
    const arm = {upper,lower,origin,forearm:wrist.clone().sub(elbow).multiply(mirror)};
    if (human && !template.gauntlet) {
      const guard = new Gear();
      const end = arm.forearm.length()-.048;
      guard.rod(leather,[0,end-.158,0],[0,end,0],.166,.118);
      guard.drum(ink,0,end-.159,0,.178,.032,.178);
      guard.drum(ink,0,end-.036,0,.148,.032,.148);
      guard.drum(outfits[outfit].trim ?? fighters[id].trim,0,end-.133,0,.171,.016,.171);
      template.gauntlet = guard.mesh(detail);
    }
    if (variant==='queen' && !template.gauntlet) {
      const claw = new Gear();
      const length = arm.forearm.length();
      claw.oval('#883976',0,length,0,.135,.205,.117);
      for (let j=-1;j<=1;j++) {
        claw.rod('#ffc7ed',[j*.036,length+.045,0],[j*.07,length+.206-.04*Math.abs(j),.046],.045,.002);
      }
      template.gauntlet = claw.mesh(detail);
    }
    if (id==='boss' && !template.gauntlet) {
      const fist = new Gear();
      const length = arm.forearm.length();
      const heavy = variant==='colossus', claws = variant==='twins';
      const width = heavy ? .29 : claws ? .165 : .231;
      const metal = heavy ? '#395473' : '#684538';
      fist.rod(metal,[0,.02,0],[0,length,0],width,width*.85);
      for (let j=0;j<3;j++) {
        const d = width*(1.13-j*.045);
        fist.drum(heavy && j===1 ? '#68efff' : gunmetal,0,.087+j*.09,0,d,.046,d);
      }
      fist.oval(metal,0,length+.061,0,width*1.22,.297,width*1.18);
      for (let i=-1;i<=1;i++) {
        fist.oval(gunmetal,i*width*.335,length+.136,.016,width*.47,.157,width*.85);
        if (variant!=='butcher') fist.rod(claws ? '#e8b866' : steel,[i*width*.33,length+.151,0],
          [i*width*.421,length+(claws ? .426 : .278),.037],.076,.008);
      }
      template.gauntlet = fist.mesh(detail);
      if (variant==='butcher') {
        const blade = new Gear();
        blade.box(steel,0,length+.427,0,.314,.56,.052);
        blade.box('#cdc8b6',.146,length+.427,0,.066,.562,.056);
        blade.box('#852d21',0,length+.686,0,.31,.048,.053);
        for (const y of [.246,.593]) blade.rod(ink,[-.095,length+y,-.03],[-.095,length+y,.03],.035);
        template.gauntlet.add(blade.mesh(detail));
      }
    }
    if (template.gauntlet) {
      const gauntlet = template.gauntlet.clone();
      gauntlet.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),arm.forearm.clone().normalize());
      lower.add(gauntlet);
    }
    bones.push(upper,lower,thigh,shin);
    parts[s] = {arm,thigh,shin,foot,pad};
  }
  bones.push(parts[-1].foot,parts[1].foot);
  base.updateMatrixWorld(true);
  const skeleton = new T.Skeleton(bones);
  for (const [geometry,material] of meshes) {
    const mesh = new T.SkinnedMesh(geometry,material);
    mesh.bind(skeleton,new T.Matrix4());
    mesh.frustumCulled = false;
    close.add(mesh);
  }
  body.traverse(child => {
    if (!child.isMesh) return;
    child.castShadow = true;
    child.receiveShadow = true;
    child.userData.base = child.material;
  });
  if (id === 'ghost' || id === 'hazmat') parts.head.children[0].receiveShadow = false;
  if (human) {
    grip(parts);
    if (preview) {
      for (const s of [-1,1]) {
        parts[s].thigh.rotation.x = s*.163-.071;
        parts[s].shin.rotation.x = .112;
        parts[s].pad.rotation.x = -parts[s].shin.rotation.x/2;
      }
      root.rotation.y = -.43;
      parts.head.rotation.y = .32;
    }
  } else {
    body.scale.set(variant==='queen' ? 1.16 : infected[id].size,1,id === 'boss' ? 1.18 : infected[id].size);
  }
  // Вдали один меш с запечёнными цветами. Скелет и фаза шага общие.
  let distant;
  if (!variant && rigs.distant?.[id]) {
    distant = new T.SkinnedMesh(rigs.distant[id],distantMaterial);
    distant.bind(skeleton,new T.Matrix4());
    distant.frustumCulled = false;
    distant.visible = false;
    body.add(distant);
  }
  root.userData = {id,parts,human,skeleton,close,distant,guns};
  if (human) equip(root,'rifle');
  return root;
}

// Фаза шага, вынос стопы, подъём пятки, наклон носка. Крайние ключи замыкают цикл.
function gait(keys) {
  const loop = [keys.at(-1),...keys,keys[0],keys[1]];
  const times = loop.map(([time],i) => time + (i === 0 ? -1 : i > keys.length ? 1 : 0));
  return new T.CubicInterpolant(times,loop.flatMap(key => key.slice(1)),3);
}

const run = gait([
  [0,.46,.018,-.13], [.08,.26,0,0], [.24,-.14,0,0], [.36,-.44,.089,.37],
  [.48,-.64,.32,1.08], [.59,-.49,.51,1.24], [.7,-.09,.44,.84],
  [.81,.37,.279,.14], [.925,.565,.118,-.27]
]);
const walk = gait([
  [0,.37,.024,-.17], [.11,.222,0,0], [.36,-.115,0,0], [.49,-.29,.032,.13],
  [.585,-.39,.123,.41], [.69,-.32,.247,.68], [.795,.016,.203,.32],
  [.89,.289,.099,-.078], [.96,.391,.052,-.2]
]);

// Двухзвенная инверсная кинематика: колено следует за стопой, подошва опирается на дорогу.
function plant(parts, side, cycle, running, motion, crouch, strafe, drag) {
  const {thigh,shin,foot,pad} = parts[side];
  const {a,b,upper,lower,height,forward,offset} = parts.leg;
  const [step,lift,pitch] = (running ? run : walk).evaluate(cycle);
  const lateral = Math.abs(strafe);
  const z = forward + motion*step*(1-.08*lateral) + (1-motion)*side*.16;
  const y = height + parts.body.position.y - .024 - Math.max(lift,.25*Math.sin(pitch))*motion*(1-drag);
  // Перенос веса с бедра на бедро не должен сдвигать опорную стопу.
  const x = side*(offset+.18*crouch-.085*motion+.07*lateral)-strafe*step*.3-parts.body.position.x;
  // В исходной позе лодыжка смещена наружу относительно бедра.
  const down = Math.sqrt(x*x+y*y-offset*offset);
  const d = Math.min(a+b-.003,Math.hypot(z,down));
  const bend = Math.acos((d*d-a*a-b*b)/(2*a*b));
  const angle = Math.atan2(z,down)+Math.atan2(b*Math.sin(bend),a+b*Math.cos(bend));
  thigh.rotation.set(upper-angle,0,Math.atan2(x,y)-Math.atan2(side*offset,down),'ZXY');
  shin.rotation.x = lower-upper+bend;
  // Жёсткая чашка остаётся на биссектрисе сгиба, ремни следуют за своими костями.
  if (pad) pad.rotation.x = -shin.rotation.x/2;
  foot.rotation.set(-thigh.rotation.x-shin.rotation.x,0,-thigh.rotation.z);
  foot.rotateX(pitch*motion*(1-drag));
}

function fire(parts,age,spin,elevation) {
  const shotgun = parts.weapon === 'shotgun', rotary = parts.weapon === 'minigun';
  const recoil = Math.max(0,1-age/(shotgun ? .18 : rotary ? .055 : .089))**2;
  parts.gun.position.z = parts.restZ - recoil*(shotgun ? .126 : rotary ? .021 : .052);
  parts.gun.rotation.x = -parts.chest.rotation.x-elevation-recoil*(shotgun ? .16 : rotary ? .024 : .053);
  const pump = shotgun ? -.139*Math.sin(Math.PI*T.MathUtils.smoothstep(age,.063,.251)) : 0;
  if (shotgun) parts.frame.children[0].position.z = pump;
  if (rotary) parts.frame.children[0].rotation.z = spin;
  grip(parts,pump);
}

export function pose(model, phase, {
  hit = false, shotAge = Infinity, motion = 1, crouch = 0, strafe = 0, running = model.userData.human,
  spin = phase, aim = 0, elevation = 0, lunge = 0
} = {}) {
  const {parts,human,close,distant,id} = model.userData;
  if (distant) {
    distant.visible = model.position.z < -14;
    close.visible = !distant.visible;
  }
  const boss = id === 'boss';
  const zombie = !boss && !human;
  const profile = infected[id];
  const limp = zombie ? profile.limp*(running ? .58 : 1) : 0;
  phase += limp*Math.sin(phase);
  const cycle = phase/(Math.PI*2)%1;
  const stride = Math.cos(phase)*motion;
  const sway = Math.sin(phase)*motion;
  const bob = Math.sin(phase*2+(running ? -.27 : .78));
  parts.body.position.y = running ? -.066-motion*(.059+.058*bob) : -.069-.032*bob-crouch*.555;
  parts.body.position.y -= limp*(.19+.17*stride);
  parts.body.position.x = human ? .047*motion*Math.sin(phase+.58) : sway*(boss ? .067 : .075+limp*.15);
  parts.body.rotation.y = -.55*strafe+(human ? .057*stride : 0);
  const twist = human ? -.079*motion*Math.cos(phase-.22) : -stride*.166;
  const roll = human ? motion*.046*Math.sin(phase-.37)+strafe*.133 : sway*.067;
  parts.chest.rotation.set(human ? .083+motion*(.069+.024*bob) : .286+.043*bob,
    aim+twist-parts.body.rotation.y,roll,'YXZ');
  parts.head.rotation.set(human ? -.081-motion*(.047+.017*bob) : -.16-.032*bob,-twist*.72,-roll*.77);
  if (zombie) {
    const flinch = Number(hit);
    parts.chest.rotation.x = profile.lean+.064*bob+.19*lunge-.26*flinch;
    parts.chest.rotation.z += limp*(.46+.33*Math.cos(phase))+.13*flinch;
    parts.chest.rotation.y -= .17*profile.reach+.15*flinch;
    parts.head.rotation.x = -.72*profile.lean-.086*Math.sin(phase*2-.42)-.39*flinch;
    parts.head.rotation.z = profile.reach*.39+.093*Math.sin(phase-.81);
    parts.head.rotation.y += .15*Math.sin(phase+.48);
  }
  for (const s of [-1,1]) {
    plant(parts,s,s>0 ? cycle : (cycle+.5)%1,running,motion,crouch,strafe,s<0 ? limp*2.7 : 0);
    if (zombie) {
      const {arm} = parts[s];
      const swing = s*Math.cos(phase-.24), grab = lunge*(.78+.22*swing);
      const hang = s*profile.reach*(1-grab);
      arm.upper.rotation.set((running ? -.92 : -1.23)+swing*(running ? .74 : .39)*(1-grab)+hang*.79-.62*grab,
        s*(.08+.14*grab),-s*(.47+.12*Math.sin(phase+.36))+.18*hang);
      arm.lower.rotation.set((running ? -.42 : .12)+.29*s*Math.sin(phase-.69)+.42*grab,
        s*.146,-s*(.07+.16*grab));
    }
  }
  if (human) {
    parts.gun.rotation.y = .015-twist;
    parts.gun.rotation.z = -.7*roll;
    parts.gun.position.y = .528+.026*bob*motion;
    fire(parts,shotAge,spin,elevation);
  }
}

export function poseBoss(model,boss,attack) {
  const phase = boss.phase*boss.speed*1.5;
  const smooth = T.MathUtils.smoothstep;
  const age = boss.phase-(boss.slam ?? -1);
  const windup = attack ? smooth(boss.phase-attack.start,0,.4) : 0;
  const strike = 1-Math.min(smooth(attack?.time ?? 1,0,.24),smooth(age,.09,.55));
  const raised = windup*(1-strike);
  const stagger = Math.max(0,boss.hit)*.6;
  pose(model,phase,{crouch:strike});
  const {parts} = model.userData;
  if (boss.kind==='colossus') parts.accessory.visible = boss.armor>0;
  if (boss.kind==='queen') {
    for (const [i,arm] of parts.accessory.children.entries()) {
      const side = Math.sign(arm.position.x);
      arm.rotation.z = side*(.109*Math.sin(phase*2+i*1.6)+.28*raised-.24*strike);
      arm.rotation.y = side*(.17*Math.cos(phase+i)-.39*strike);
    }
  }
  const walking = 1-raised-strike;
  parts.chest.rotation.x += -.54*raised+.79*strike-stagger;
  parts.chest.rotation.y = parts.chest.rotation.y*walking+.18*raised-.1*strike;
  parts.head.rotation.x += .19*raised-.44*strike-stagger;
  parts.head.rotation.y -= .27*raised;
  for (const s of [-1,1]) {
    const {upper,lower} = parts[s].arm;
    const swing = s*Math.cos(phase)*.52*walking;
    upper.rotation.set(-.59+swing-(1.82+s*.12)*raised-.48*strike,
      s*(.08-.02*raised+.08*strike),-s*(.395+.095*raised+.255*strike));
    lower.rotation.set(.12+s*.18*Math.sin(phase)*walking+.29*raised+.75*strike,
      s*(.07+.185*raised-.24*strike),-s*.169);
    if (boss.kind==='butcher') upper.rotation.x += (s>0 ? -.67*raised : .72*raised)+strike*.56;
    if (boss.kind==='queen') upper.rotation.z += s*(.68+.26*raised);
    if (boss.kind==='twins') upper.rotation.x += s*boss.lane*(.42+.68*raised);
    if (boss.kind==='colossus') upper.rotation.z -= s*.35*raised;
  }
}
