import * as T from '../face-racing/vendor/three.module.min.js';
import {ground, random, TAU, sites} from './world.js?v=1';

const shapes=new Map(), tint=new T.Color(), mat=new T.Matrix4(), pos=new T.Vector3(), q=new T.Quaternion(), euler=new T.Euler();
const stone=0x9b9391, slate=0x364058, black=0x23212a, steel=0x96a7b3, gold=0xefad43, red=0xc22925, wood=0x73402b;
const colors=[red,0x23629d,0x348480,0x823860,0xdb651b,0x35384d,0x41733f];
const material=new T.MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:.8,side:T.DoubleSide});
const matte=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
function primitive(kind){
  if(!shapes.has(kind)){
    let g=kind==='box'?new T.BoxGeometry():kind==='rock'?new T.DodecahedronGeometry(.5):
      kind==='orb'?new T.IcosahedronGeometry(.5):kind==='spike'?new T.ConeGeometry(.5,1,7):
      kind==='roof'?new T.ConeGeometry(.705,1,4,1,false,Math.PI/4):
      new T.CylinderGeometry(.5,.5,1,9);
    if(g.index)g=g.toNonIndexed();
    shapes.set(kind,g.attributes.position);
  }
  return shapes.get(kind);
}
// Bake each rigid part into a single draw call. Static geometry is batched by terrain cell.
export class Batch {
  v=[]; c=[];
  tri(a,b,c,color){
    this.v.push(...a,...b,...c);
    tint.set(color);
    for(let i=0;i<3;i++)this.c.push(tint.r,tint.g,tint.b);
  }
  shape(kind,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    mat.compose(pos.set(x,y,z),q.setFromEuler(euler.set(rx,ry,rz)),new T.Vector3(w,h,d));
    tint.set(color);
    const points=primitive(kind);
    for(let i=0;i<points.count;i++){
      pos.fromBufferAttribute(points,i).applyMatrix4(mat);
      this.v.push(pos.x,pos.y,pos.z);this.c.push(tint.r,tint.g,tint.b);
    }
    return this;
  }
  box(...args){return this.shape('box',...args)}
  mesh(m=matte){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(this.v,3));
    g.setAttribute('color',new T.Float32BufferAttribute(this.c,3));
    g.computeVertexNormals();
    return new T.Mesh(g,m);
  }
}
function landscape(o,b){
  const {x,y,z,h,r,type,variant:i}=o;
  function put(shape,c,dx,dy,dz,w,H,d,rx,ry,rz){b.shape(shape,c,x+dx,y+dy,z+dz,w,H,d,rx,ry,rz)}
  const box=(...a)=>put('box',...a);
  if(type==='pine'||type==='oak'){
    box(wood,0,h*.22,0,.61,h*.57,.6);
    if(type==='pine'){
      for(let j=0;j<3;j++)
        put('spike',[[0x1e4842,0x315e4b,0x4e7452],[0x274946,0x34615b,0x558073],[0x273b3a,0x34524b,0x537051]][i][j],
          0,h*(.42+.18*j),0,h*(.56-j*.09),h*.51,h*(.53-j*.08),0,i+j);
    }else{
      const c=[0xb35822,0xc38926,0x898838][i];
      put('rock',c,0,h*.65,0,h*.85,h*.68,h*.8,.3,h);
      put('rock',[0xe9872b,0xe3aa38,0xacb337][i],1.2,h*.8,.6,h*.64,h*.47,h*.53);
    }
  }else if(type==='rock'){
    put('rock',0x77777b,0,h*.25,0,2.25*r,h*1.67,2.15*r,.27,x,.34);
    put('orb',0x98969a,r*.68,.12,r*.6,r,h*.8,r);
  }else if(type==='flag'){
    box(wood,0,h*.5,0,.2,h,.2);
    put('spike',gold,0,h+.3,0,.35,.76,.35);
    box(red,1.3,h-.94,0,2.6,1.9,.09);
    box(gold,1.15,h-.95,-.01,.71,.71,.15,0,0,.785);
  }else if(type==='crate'){
    box(wood,0,.64,0,1.4,1.45,1.4);
    for(const s of [-1,1]){
      box(0xc08d50,0,.68,s*.72,.16,1.83,.08,0,0,s*.77);
      box(black,0,.68+s*.54,0,1.46,.12,1.46);
    }
  }else if(type==='house'){
    box(0xddbc85,0,1.62,0,5,4.7,5);
    for(const s of [-1,1]){
      box(wood,0,3.54,s*2.52,5.2,.22,.21);
      box(wood,s*2.52,3.54,0,.21,.23,5.2);
      for(const j of [-1,1]){
        box(wood,s*2.4,1.65,j*2.4,.4,4.6,.4);
        box(black,s*1.58,2.31,j*2.512,.88,1.39,.06);
        box(0xffbf55,s*1.58,2.31,j*2.55,.61,1.08,.07);
        box(black,s*2.515,2.31,j*1.14,.08,1.39,.88);
      }
      box(wood,0,1,s*2.54,1.35,2.75,.15);
    }
    put('roof',[0xa44129,slate,0x784443][i],0,5.18,0,6.65,3.25,6.65);
    box(stone,1.36,5.45,.42,.8,3.3,.81);
  }else if(type==='wall'){
    box(0x958782,0,2,0,2.15,5.3,2.15);
    box(stone,0,4.37,0,2.25,.42,2.25);
    box(stone,0,5,0,1.07,1.03,1.1);
  }else{
    const mill=type==='mill';
    put('tube',mill?0xe7c896:stone,0,h*.46,0,r*2,h*1.15,r*2);
    for(const height of [.25,.89,1]) put('tube',0x756868,0,h*height,0,r*2.17,.54,r*2.17);
    for(let j=0;j<9;j++){
      const a=TAU*(j+.5)/9,dx=r*Math.sin(a),dz=r*Math.cos(a);
      box(black,dx*.95,h*.71,dz*.95,.51,1.62,.17,0,a);
      if(!i&&!mill)box(stone,dx,h*1.05,dz,1.58,1.6,1.1,0,a);
      if(j%3===0&&!mill){
        box(red,dx*.97,h*.46,dz*.97,1.64,h*.27,.15,0,a);
        box(gold,dx,h*.48,dz,.85,.85,.2,0,a,.785);
      }
    }
    if(i||mill){
      put('spike',mill?0x9a4433:slate,0,h+3.45,0,r*2.52,7,r*2.52);
      box(black,0,h+7,0,.18,4,.18);
      box(red,1.7,h+8.2,0,3.6,1.5,.1);
    }
  }
}

export function scenery(seed,world){
  const cells=new Map(), rand=random(seed+512);
  function cell(x,z){
    const key=Math.floor(x/36)+Math.floor(z/36)*32;
    if(!cells.has(key))cells.set(key,new Batch());
    return cells.get(key);
  }
  for(const o of world.objects)landscape(o,cell(o.x,o.z));
  const road=(x,z)=>sites.some(([X,Z])=>{
    const d=X*X+Z*Z, f=Math.min(1,Math.max(0,(x*X+z*Z)/(d||1)));
    return Math.hypot(x-X*f,z-Z*f)<2.9 || Math.hypot(x-X,z-Z)<7;
  });
  const vertices=new Map();
  function point(x,z){
    const key=x*1024+z;
    if(!vertices.has(key)){
      const patch=Math.sin(.14*x+.06*z)+Math.cos(.17*z-.027*x)+.7*rand();
      const track=road(x,z);
      const color=Math.hypot(x,z)>155?0xb89c6a:track?0xc99862:patch>1?0x9ca943:patch>-.2?0x809442:0x588044;
      const c=new T.Color(color).multiplyScalar(.87+rand()*.21);
      vertices.set(key,{xyz:[x,ground(x,z)-.06,z],rgb:[c.r,c.g,c.b],track,patch});
    }
    return vertices.get(key);
  }
  for(let x=-168;x<168;x+=2)for(let z=-168;z<168;z+=2){
    const d=Math.hypot(x,z);
    if(d>164)continue;
    const b=cell(x,z), a=point(x,z), c=point(x+2,z),e=point(x,z+2),f=point(x+2,z+2);
    for(const v of [a,e,c,e,f,c]){b.v.push(...v.xyz);b.c.push(...v.rgb)}
    const {track,patch}=a;
    if(track && rand()<.39){
      for(let j=0;j<3;j++){
        const X=x+rand()*1.7,Z=z+rand()*1.7;
        b.shape('orb',j?0xb68955:0xd9b477,X,ground(X,Z)-.025,Z,.13+rand()*.28,.103,.19);
      }
    }
    if(!track && rand()<.52){
      const size=.16+.36*rand();
      for(let j=-1;j<2;j++){
        const X=x+j*.14, Y=ground(X,z)-.09;
        b.tri([X-.11,Y,z],[X+.11,Y,z+.1],[X+j*.18,Y+size,z],patch>.8?0xcdaf48:0x989b33);
      }
    }
  }
  for(let i=0;i<83;i++){
    const a=TAU*rand(),d=212+80*rand(),x=d*Math.sin(a),z=d*Math.cos(a),h=43+rand()*90;
    const b=cell(x,z);
    b.shape('spike',0x514f68,x,h*.21-13,z,140,h,124,.04,i,.11);
    if(h>92)b.shape('spike',0xe8c6a6,x-h*.045,h*.58-13,z,31,h*.28,29,.04,i,.11);
  }
  return [...cells.values()].map(b=>{
    const mesh=b.mesh();
    mesh.castShadow=mesh.receiveShadow=true;
    return mesh;
  });
}

function weapon(b,k){
  if(k===1){
    for(const s of [-1,1]){
      b.box(wood,0,s*.4,-.14,.085,.87,.09,-s*.59);
      b.box(gold,0,s*.77,-.008,.105,.15,.13,-s*.59);
    }
    b.box(0xeeeecc,0,0,.075,.015,1.53,.014);
    b.box(wood,0,0,-.52,.045,.045,1.32);
    b.shape('spike',steel,0,0,-1.23,.12,.24,.12,-Math.PI/2);
  }else{
    b.box(wood,0,0,0,.095,k===4?2.45:.61,.105);
    if(k===4){
      for(const s of [-1,1])b.shape('rock',steel,s*.207,1,0,.53,.74,.15);
      b.box(gold,0,.89,0,.14,.53,.18);
    }else{
      b.box(gold,0,.22,0,.59,.096,.14);
      b.shape('orb',gold,0,-.29,0,.155,.19,.155);
      b.box(k===6?0xffce56:0xe9f1fb,0,.89,0,.151,1.27,.064);
      b.box(k===6?0xfff0ac:0x9cbbd6,0,.9,.025,.048,1.2,.03);
      b.shape('spike',k===6?gold:0xeeeef1,0,1.64,0,.16,.28,.08);
    }
  }
}
export function treasure(kind){
  const b=new Batch();
  if([1,4,6].includes(kind))weapon(b,kind);
  if(kind===3){
    b.shape('rock',0xff273b,0,0,0,.66,.72,.66);
    b.shape('tube',gold,0,.38,0,.28,.19,.28);
    b.box(0xffead3,0,.04,.32,.4,.1,.036).box(0xffead3,0,.04,.32,.1,.4,.038);
  }
  if(kind===2){
    b.shape('rock',steel,0,0,0,1,.97,.72);
    for(const s of [-1,1])b.shape('rock',gold,s*.44,.26,0,.48,.42,.52);
  }
  if(kind===5)for(let i=-1;i<=1;i++){
    b.box(wood,i*.14,0,0,.065,1.36,.07);
    b.shape('spike',steel,i*.14,.75,0,.16,.28,.16);
  }
  return b.mesh(material);
}
export function knight(id,friend){
  const cloth=friend?0x168e9b:colors[id%colors.length],root=new T.Group();
  function part(b,x=0,y=0,z=0){
    const m=b.mesh(material);
    root.add(m);m.position.set(x,y,z);return m;
  }
  const b=new Batch();
  b.shape('rock',slate,0,1.21,0,.85,.98,.59);
  b.shape('tube',wood,0,.94,0,.73,.147,.57);
  b.box(gold,0,.95,-.31,.16,.13,.06);
  b.shape('tube',steel,0,1.84,0,.508,.47,.525);
  b.shape('rock',steel,0,2.04,0,.505,.297,.52);
  b.shape('tube',gold,0,2,0,.55,.061,.55);
  b.box(black,0,1.877,-.242,.408,.09,.079);
  b.box(gold,0,1.84,-.281,.052,.334,.052);
  for(let i=-2;i<=2;i++)b.box(black,i*.054,1.748,-.258,.02,.067,.042);
  b.shape('rock',cloth,0,1.597,0,.79,.278,.697);
  b.shape('rock',cloth,0,2.252,.116,.16,.33,.41,-.5);
  b.shape('rock',cloth,0,2.205,.338,.15,.42,.18,-.54);
  for(const s of [-1,1]){
    b.shape('rock',steel,s*.407,1.493,0,.47,.39,.61);
    b.shape('tube',gold,s*.45,1.44,0,.44,.066,.54);
    b.shape('rock',slate,s*.2,.824,0,.48,.38,.53);
  }
  part(b);
  const plate=part(new Batch().shape('rock',steel,0,1.266,-.02,.92,.79,.72).box(gold,0,1.33,-.35,.17,.17,.07,0,0,.785));
  const cape=new Batch();
  cape.box(cloth,0,-.52,.025,.775,1.14,.071);
  cape.box(gold,0,-.985,.069,.78,.052,.012);
  for(const s of [-1,1])cape.box(0xf6be5f,s*.355,-.517,.062,.025,1.12,.025);
  cape.box(gold,0,-.44,.07,.241,.241,.02,0,0,.785);
  cape.box(cloth,0,-.44,.088,.14,.14,.02,0,0,.785);
  cape.box(gold,0,-.441,.086,.04,.565,.02);
  const cloak=part(cape,0,1.56,.31);
  const legs=[],arms=[];
  for(const s of [-1,1]){
    const leg=new Batch().box(black,0,-.34,0,.286,.73,.32).box(wood,0,-.708,-.042,.303,.28,.421);
    leg.shape('rock',steel,0,-.43,-.13,.296,.345,.21);
    legs.push(part(leg,s*.194,.85,0));
    const arm=new Batch().box(slate,0,-.259,0,.226,.585,.265).box(steel,0,-.475,-.06,.256,.322,.295)
      .box(wood,0,-.676,-.112,.24,.212,.242);
    arms.push(part(arm,s*.51,1.44,0));
  }
  const shield=new Batch();
  for(const [z,r,c] of [[0,1.13,gold],[-.035,1,cloth],[-.077,.434,gold],[-.12,.27,steel]])
    shield.shape('tube',c,0,0,z,r,.077,r,Math.PI/2);
  const guard=shield.mesh(material);
  arms[0].add(guard);guard.position.set(-.05,-.56,-.27);guard.rotation.set(-.67,.67,0);
  const weapons={};
  for(const k of [0,1,4,6]){
    const b=new Batch();weapon(b,k);
    const m=weapons[k]=b.mesh(material);
    arms[1].add(m);m.position.set(.03,-.641,-.18);m.rotation.set(-1.41,0,-.31);
  }
  const wing=new Batch();
  for(const s of [-1,1]){
    for(let j=0;j<6;j++){
      wing.tri([0,.25,-1.5],[s*j*.59,0,1.08-j*.08],[s*(j+1)*.59,0,1.08-(j+1)*.08],j%2?cloth:0xf0cd91);
    }
    wing.box(wood,s*1.74,.095,-.45,4.14,.094,.1,0,-s*.54);
    wing.box(wood,s*.9,-.47,0,2.3,.07,.07,0,0,s*.54);
  }
  const glider=part(wing,0,2.91,0);
  return {root,glider,cloak,legs,arms,guard,weapons,plate};
}
