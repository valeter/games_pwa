import * as T from './vendor/three/three.module.min.js';

const box = new T.BoxGeometry();
const ellipsoid = new T.SphereGeometry(.5,12,8);
const bead = new T.SphereGeometry(.5,8,5);
const wheel = new T.TorusGeometry(.36,.14,8,20);
const cylinder = new T.CylinderGeometry(.5,.5,1,12);
const pin = new T.CylinderGeometry(.5,.5,1,7);
const up = new T.Vector3(0,1,0);
const p = new T.Vector3(), n = new T.Vector3(), tint = new T.Color();
const normal = new T.Matrix3(), matrix = new T.Matrix4();

// Один меш на комплект неподвижных деталей.
export class Parts {
  positions = [];
  normals = [];
  colors = [];
  uv = [];
  indices = [];

  add(shape, color, x,y,z, w,h,d, rx=0,ry=0,rz=0) {
    const rotation = rx.isQuaternion ? rx : new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz));
    matrix.compose(new T.Vector3(x,y,z),rotation,new T.Vector3(w,h,d));
    normal.getNormalMatrix(matrix);
    tint.set(color);
    const a = shape.attributes;
    const offset = this.positions.length/3;
    for (let i=0;i<a.position.count;i++) {
      p.fromBufferAttribute(a.position,i).applyMatrix4(matrix);
      n.fromBufferAttribute(a.normal,i).applyMatrix3(normal).normalize();
      this.positions.push(p.x,p.y,p.z);
      this.normals.push(n.x,n.y,n.z);
      this.colors.push(tint.r,tint.g,tint.b);
      this.uv.push(a.uv.getX(i),a.uv.getY(i));
    }
    if (shape.index) {
      for (const index of shape.index.array) this.indices.push(offset+index);
    } else {
      for (let i=0;i<a.position.count;i++) this.indices.push(offset+i);
    }
  }

  box(...args) { this.add(box,...args); }
  oval(color,x,y,z,w,h,d,...angles) {
    this.add(Math.max(w,h,d)<.11 ? bead : ellipsoid,color,x,y,z,w,h,d,...angles);
  }
  drum(...args) { this.add(cylinder,...args); }
  ring(...args) { this.add(wheel,...args); }

  panel(color,a,b,c,d) {
    const offset = this.positions.length/3;
    T.Triangle.getNormal(a,b,c,n);
    tint.set(color);
    for (const point of [a,b,c,d]) {
      this.positions.push(point.x,point.y,point.z);
      this.normals.push(n.x,n.y,n.z);
      this.colors.push(tint.r,tint.g,tint.b);
    }
    this.uv.push(0,0,1,0,1,1,0,1);
    this.indices.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
  }

  rod(color, a, b, diameter, end = diameter) {
    const from = new T.Vector3(...a), to = new T.Vector3(...b);
    const middle = from.clone().lerp(to,.5);
    const rotation = new T.Quaternion().setFromUnitVectors(up,to.clone().sub(from).normalize());
    const shape = diameter === end ? (diameter<.057 ? pin : cylinder) :
      new T.CylinderGeometry(.5*end/diameter,.5,1,diameter<.057 ? 6 : 9);
    this.add(shape,color,middle.x,middle.y,middle.z,diameter,from.distanceTo(to),diameter,rotation);
  }

  tube(color, points, radius) {
    const curve = new T.CatmullRomCurve3(points.map(v => new T.Vector3(...v)));
    this.add(new T.TubeGeometry(curve,points.length*3,radius,7),color,0,0,0,1,1,1);
  }

  mesh(material) {
    const g = new T.BufferGeometry();
    g.setIndex(this.indices);
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2));
    const mesh = new T.Mesh(g,material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}
