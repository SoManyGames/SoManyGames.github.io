import * as T from '../face-racing/vendor/three.module.min.js';

const paint = new T.MeshPhongMaterial({vertexColors:true, specular:0x1b1411, shininess:28});
const axis = new T.Vector3(0,1,0);
const unit = new T.SphereGeometry(1,16,12);
const small = new T.SphereGeometry(1,8,6);
const cube = new T.BoxGeometry();

// Round the edges without changing the extents of the part.
function bevel(w,h,d,r) {
  const geo = new T.BoxGeometry(1,1,1,5,5,5);
  const pos = geo.attributes.position, nor = geo.attributes.normal;
  const p = new T.Vector3(), core = new T.Vector3();
  const inset = (x,k) => Math.sign(x)*(k/2 - Math.min(1,(.5-Math.abs(x))/.4)*r);
  for (let i=0; i<pos.count; i++) {
    p.fromBufferAttribute(pos,i);
    p.set(inset(p.x,w),inset(p.y,h),inset(p.z,d));
    core.set(Math.sign(p.x)*(w/2-r),Math.sign(p.y)*(h/2-r),Math.sign(p.z)*(d/2-r));
    p.sub(core).normalize();
    nor.setXYZ(i,p.x,p.y,p.z);
    p.multiplyScalar(r).add(core);
    pos.setXYZ(i,p.x,p.y,p.z);
  }
  return geo;
}

// Merge rigid components once. The joints, scenery blocks and collectibles
// remain independently movable, with no material changes between colours.
export function parts() {
  const points=[], normals=[], colours=[], indices=[];
  const point=new T.Vector3(), n=new T.Vector3(), colour=new T.Color();
  function add(geo,hex,x,y,z,w=1,h=1,d=1,q) {
    const start=points.length/3, a=geo.attributes;
    colour.set(hex);
    for(let i=0; i<a.position.count; i++) {
      point.fromBufferAttribute(a.position,i);
      n.fromBufferAttribute(a.normal,i);
      point.set(point.x*w,point.y*h,point.z*d);
      n.set(n.x/w,n.y/h,n.z/d).normalize();
      if(q){point.applyQuaternion(q); n.applyQuaternion(q)}
      points.push(point.x+x,point.y+y,point.z+z);
      normals.push(n.x,n.y,n.z);
      const bounce=.89+.11*n.y;
      colours.push(colour.r*bounce,colour.g*bounce,colour.b*(.94+.06*n.y));
    }
    if(geo.index) for(const i of geo.index.array)indices.push(start+i);
    else for(let i=0; i<a.position.count; i++)indices.push(start+i);
  }
  function box(hex,x,y,z,w,h,d,r=0,rx=0,ry=0,rz=0){
    const q=(rx||ry||rz)?new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)):null;
    if(r) add(bevel(w,h,d,Math.min(w/2,h/2,d/2,r)),hex,x,y,z,1,1,1,q);
    else add(cube,hex,x,y,z,w,h,d,q);
  }
  function ball(hex,x,y,z,w,h=w,d=w,low=false){
    add(low?small:unit,hex,x,y,z,w,h,d);
  }
  function rod(hex,from,to,r,end=r,sides=12){
    const a=new T.Vector3(...from), b=new T.Vector3(...to), dir=b.clone().sub(a);
    const mid=a.lerp(b,.5);
    add(new T.CylinderGeometry(end,r,dir.length(),sides),hex,mid.x,mid.y,mid.z,1,1,1,
      new T.Quaternion().setFromUnitVectors(axis,dir.normalize()));
  }
  function mesh(material=paint) {
    const geo=new T.BufferGeometry();
    for(const [key,data] of [['position',points],['normal',normals],['color',colours]]){
      geo.setAttribute(key,new T.Float32BufferAttribute(data,3));
    }
    geo.setIndex(indices);
    const m=new T.Mesh(geo,material);
    m.castShadow=true;
    return m;
  }
  return {add,box,ball,rod,mesh};
}

export function attach(parent,object,x=0,y=0,z=0){
  parent.add(object);
  object.position.set(x,y,z);
  return object;
}

export function map(path) {
  const tex=new T.TextureLoader().load(new URL(path,import.meta.url).href);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}

export function painted(w,h,draw) {
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const tex=new T.CanvasTexture(c);
  tex.colorSpace=T.SRGBColorSpace;
  tex.anisotropy=4;
  return tex;
}
