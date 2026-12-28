import * as T from './vendor/three/three.module.min.js';
import {Parts} from './mesh.js';

const paint = '#4d5a50', trim = '#293631', dark = '#151c21', metal = '#78837f';
const glass = '#254854', stripe = '#e56c27', yellow = '#fabc35';

// Поперечные сечения от носа к хвосту: z, полуширина, днище, крыша.
function cabin(p) {
  const sections = [
    [3.15,.42,-.57,-.29],[2.65,.89,-.88,.08],[2.28,1.03,-.98,.24],
    [1.32,1.12,-1,1.05],[.32,1.12,-1,1.06],[-1.76,1.12,-1,1.06],
    [-2.58,.85,-.54,.91],[-3.42,.45,.04,.74]
  ];
  const profile = [[0,0],[.74,.04],[1,.24],[1,.5],[.91,.88],[.67,1],[0,1]];
  for (const s of [-1,1]) {
    let prev;
    for (const [i,[z,w,bottom,top]] of sections.entries()) {
      const row = profile.map(([x,y]) => new T.Vector3(s*x*w,bottom+y*(top-bottom),z));
      if (prev) for (let j=0;j<row.length-1;j++) {
        const color = j<2 ? trim : i===3 && j>=4 ? glass : j===5 ? '#657162' : paint;
        if (s>0) p.panel(color,prev[j],row[j],row[j+1],prev[j+1]);
        else p.panel(color,prev[j],prev[j+1],row[j+1],row[j]);
      }
      if (i===3) {
        for (const j of [4,6]) p.rod(trim,prev[j].toArray(),row[j].toArray(),.084);
        for (const edge of [prev,row]) p.rod(trim,edge[4].toArray(),edge[6].toArray(),.075);
      }
      prev = row;
    }
  }
  p.oval(trim,0,-.45,3.04,1.13,.46,.39);
  p.oval(dark,0,-.81,2.38,.68,.54,.67);
  p.oval('#e4faff',0,-.84,2.67,.25,.23,.09);
  for (const s of [-1,1]) {
    // Остекление кабины, сдвижная дверь и направляющие.
    for (const z of [-1.17,-.37,.91]) {
      const w = z>0 ? .98 : .64;
      p.box(dark,s*1.084,.422,z,.065,.745,w,0,0,s*.119);
      p.box(glass,s*1.1,.426,z,.069,.635,w-.09,0,0,s*.119);
      p.box('#6993a1',s*1.078,.666,z,.067,.081,w-.11,0,0,s*.119);
    }
    for (const z of [.208,-1.674]) p.rod(trim,[s*1.12,-.54,z],[s*1.12,.051,z],.05);
    p.box(metal,s*1.13,-.147,.018,.062,.048,.29);
    p.box(trim,s*1.04,.838,-.98,.084,.085,2.47);
    p.box(stripe,s*1.129,-.345,-.15,.031,.113,3.24);
    p.box(trim,s*1.024,-.548,-.47,.37,.229,3.47);
    p.rod(paint,[s*.47,1.092,-1.89],[s*.47,1.092,.77],.84,.72);
    p.rod(dark,[s*.47,1.092,.765],[s*.47,1.092,.8],.59);
    p.rod(metal,[s*.47,1.12,-1.61],[s*.73,1.16,-2.36],.64,.52);
    p.rod(dark,[s*.732,1.16,-2.35],[s*.757,1.17,-2.42],.434);
    for (let i=0;i<5;i++) p.box(trim,s*.875,1.161,-1.31+i*.155,.04,.255,.079,-.26);
    p.oval(s>0 ? '#ff3922' : '#52ffaa',s*1.22,-.48,.76,.14,.12,.143);
    for (const z of [-1.26,1.31]) {
      p.rod(trim,[s*.67,-.51,z],[s*1.19,-1.29,z],.137);
      p.rod(metal,[s*.81,-.6,z-.41],[s*1.19,-1.29,z],.081);
    }
    p.tube(dark,[[s*1.19,-1.29,-2.21],[s*1.19,-1.29,1.44],[s*1.19,-1.23,2.19],[s*1.19,-.99,2.59]],.094);
  }
}

function rotor(material,radius,n) {
  const p = new Parts(), blur = new Parts();
  const arc = new T.RingGeometry(.8,radius,10,1,-Math.PI/2-.54,.54);
  p.drum(metal,0,0,0,.68,.21,.68);
  for (let i=0;i<n;i++) {
    const a = i*Math.PI*2/n;
    const blade = (color,d,length,width) =>
      p.box(color,Math.sin(a)*d,0,Math.cos(a)*d,width,.059,length,0,a);
    blade(metal,.47,.69,.132);
    blade(dark,radius/2+.34,radius-.68,.291);
    blade(yellow,radius-.15,.27,.3);
    blur.add(arc,dark,0,0,0,1,1,1,new T.Quaternion().setFromEuler(new T.Euler(-Math.PI/2,a,0,'YXZ')));
  }
  const rotor = p.mesh(material);
  const trail = blur.mesh(new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.115,
    depthWrite:false,side:T.DoubleSide}));
  trail.castShadow = false;
  rotor.add(trail);
  return rotor;
}

export function helicopter(material) {
  const p = new Parts();
  cabin(p);
  p.rod(paint,[0,.36,-3.02],[0,.96,-7.65],.89,.26);
  for (const z of [-5.7,-6.14]) p.rod(stripe,[0,.69,z],[0,.719,z-.228],.556,.528);
  p.box(paint,0,1.48,-7.42,.176,2.32,.754,-.42);
  p.box(stripe,0,2.43,-7.84,.19,.354,.77,-.42);
  p.box(trim,0,.82,-6.721,3.14,.096,.52);
  for (const s of [-1,1]) p.box(yellow,s*1.49,.829,-6.721,.157,.109,.53);
  p.rod(metal,[-.295,1.92,-7.64],[.295,1.92,-7.64],.158);
  p.drum(trim,0,1.39,0,.74,.455,.74);
  p.drum(metal,0,1.696,0,.24,.584,.24);
  const hull = p.mesh(material);
  const main = rotor(material,6.52,4), tail = rotor(material,5.45,3);
  main.position.y = 1.99;
  tail.scale.setScalar(.23);
  tail.position.set(.298,1.92,-7.64);
  tail.rotation.set(0,0,-Math.PI/2,'ZYX');
  hull.add(main,tail);
  const sling = new Parts();
  for (const s of [-1,1]) for (const d of [-1,1]) {
    sling.rod(dark,[s*.21,-.89,d*.21],[s*.51,-2.26,d*.5],.034);
  }
  const cables = sling.mesh(material);
  hull.add(cables);
  // Расстояние до точки сброса задаёт и полёт, и падение груза при замедлении времени.
  hull.userData.fly = (crate,x,z,t,aspect) => {
    const d = 15.5-z, side = Math.sign(x);
    const wide = T.MathUtils.smoothstep(aspect,.9,1.9);
    const scale = 1-.17*wide;
    const height = 6.36-1.55*wide;
    hull.scale.setScalar(scale);
    const approach = d<0 ? .47+.25*wide : .36;
    hull.position.set(x+side*d*Math.abs(d)*approach,height+Math.max(0,d)*.15,-z);
    hull.rotation.set(.04,side*1.23,side*.025*d,'YXZ');
    main.rotation.y = t*34;
    tail.position.x = -side*.298;
    tail.rotation.y = t*52;
    cables.visible = d<=0;
    const lift = Math.max(0,height-2.26*scale-.93-.172*Math.max(0,d)**2);
    crate.position.set(d<0 ? hull.position.x : x,lift,-z);
  };
  return hull;
}
