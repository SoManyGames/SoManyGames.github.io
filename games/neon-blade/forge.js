import * as T from '../face-racing/vendor/three.module.min.js';

// Model space is in millimetres. +Y follows the cutting edge, +Z faces the player.
const steel = 0xb7c7d7, edge = 0xf1f6fc, blue = 0x455973, iron = 0x263244;
const gold = 0xf4b654, brass = 0xa06024, pale = 0xffdc83, ruby = 0xc42219;
const hide = 0x472722, seam = 0x1d1415, leather = 0x643a29;
const vec = xyz => new T.Vector3(...xyz);
const up = new T.Vector3(0,1,0);

// The reflected sky and the long bands of light on the steel depend on both
// the bevel normal and the eye vector. Grain stays fixed to the moving part.
function finish() {
  const size = 128, grain = new Uint8Array(size*size);
  for (let i=0;i<grain.length;i++) grain[i] = Math.random()*256;
  const noise = new T.DataTexture(grain,size,size,T.RedFormat);
  noise.magFilter = T.LinearFilter;
  noise.minFilter = T.LinearMipMapLinearFilter;
  noise.generateMipmaps = true;
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  noise.needsUpdate = true;

  return new T.ShaderMaterial({
    uniforms:{grain:{value:noise}}, side:T.DoubleSide,
    vertexShader:`
      attribute vec4 surface;
      varying vec4 paint;
      varying vec3 pos, eye, norm;
      void main(){
        paint=surface;
        pos=position;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        eye=-mv.xyz;
        norm=normalMatrix*normal;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`
      varying vec4 paint;
      varying vec3 pos, eye, norm;
      uniform sampler2D grain;
      void main(){
        vec3 V=normalize(eye), N=normalize(norm);
        if(dot(N,V)<0.) N=-N;
        vec2 uv=vec2(pos.x+pos.z*.73,pos.y+pos.z*.41);
        float speck=texture2D(grain,uv*.011).r-.5;
        float brush=texture2D(grain,uv*vec2(.015,.00036)).r-.5;
        float M=paint.a;
        vec3 R=reflect(-V,N);
        vec3 L=normalize(vec3(-.84,.62,.22));
        float fres=pow(1.-abs(dot(N,V)),3.);
        vec3 sun=vec3(1.,.79,.49);
        float light=max(0.,dot(N,L));
        float h=R.y+.28*R.x+brush*.036;
        vec3 sky=mix(vec3(.055,.067,.095),vec3(.46,.69,1.05),smoothstep(-.18,.25,h));
        sky+=sun*1.45*exp(-abs(h-.13)*12.) + vec3(.45,.58,.75)*exp(-abs(h+.54)*18.);
        float streak=abs(R.x+.46*R.y-.19*R.z+brush*.023);
        sky+=vec3(.95,1.,1.16)*(.11+1.15*exp(-streak*14.));
        sky+=sun*(3.3*pow(max(0.,dot(R,L)),20.)+1.7*pow(max(0.,dot(R,normalize(vec3(.36,.8,-.4)))),40.));
        vec3 base=paint.rgb*(1.+speck*mix(.55,.14,M)+brush*.24);
        vec3 diffuse=base*(vec3(.31,.38,.49)+sun*light*1.27);
        vec3 result=mix(diffuse,base*(sky+.21*light)+sky*.012,M);
        result+=fres*mix(vec3(.14,.11,.08),vec3(.41,.44,.47),M);
        result+=sun*(.14+.7*M)*pow(max(0.,dot(R,L)),64.);
        gl_FragColor=vec4(result/(.98+result*.24),1.);
        #include <colorspace_fragment>
      }`
  });
}

// Bake the rigid pieces of each moving part into a single draw call.
function assembly(material) {
  const position=[], normal=[], surface=[], index=[];
  function add(geo, color, metal=1) {
    const start = position.length/3, a=geo.attributes, tint=new T.Color(color);
    position.push(...a.position.array);
    normal.push(...a.normal.array);
    for(let i=0;i<a.position.count;i++) surface.push(tint.r,tint.g,tint.b,metal);
    if(geo.index) for(const n of geo.index.array) index.push(start+n);
    else for(let i=0;i<a.position.count;i++) index.push(start+i);
  }
  function ball(at,r,color,metal=1,angle=0) {
    add(new T.SphereGeometry(1,14,10).scale(...r).rotateZ(angle).translate(...at),color,metal);
  }
  function bar(from,to,r1,r2,color,metal=1,sides=12) {
    const a=vec(from), b=vec(to), dir=b.clone().sub(a);
    const geo=new T.CylinderGeometry(r2,r1,dir.length(),sides);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,dir.normalize()));
    add(geo.translate(...a.lerp(b,.5)),color,metal);
  }
  function cord(line,r,color,metal=1,closed=false) {
    const curve=new T.CatmullRomCurve3(line.map(vec),closed);
    add(new T.TubeGeometry(curve,line.length*3,r,6,closed),color,metal);
  }
  function plate(shape,z,d,color,bevel=1) {
    const path=new T.Shape(shape.map(([x,y])=>new T.Vector2(x,y)));
    const geo=new T.ExtrudeGeometry(path,{depth:d,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2});
    add(geo.translate(0,0,z-d*.5),color);
  }
  function facet(a,b,c,d,color) {
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...d],3));
    geo.setIndex([0,1,2,2,3,0]);
    geo.computeVertexNormals();
    add(geo,color);
  }
  function mesh(name) {
    const geo=new T.BufferGeometry();
    for(const [key,data,n] of [['position',position,3],['normal',normal,3],['surface',surface,4]]) {
      geo.setAttribute(key,new T.Float32BufferAttribute(data,n));
    }
    geo.setIndex(index);
    const item=new T.Mesh(geo,material);
    item.name=name;
    item.scale.setScalar(.001);
    return item;
  }
  return {add,ball,bar,cord,plate,facet,mesh};
}

function sword(material) {
  const {add,ball,bar,cord,plate,facet,mesh}=assembly(material);
  // Tapered cross sections with two cutting bevels and a recessed, blued fuller.
  const sections=[[86,33,1],[147,33,1],[176,29,.97],[545,21,.78],[658,16,.5],[750,.06,.02]];
  const profile=[[0,4.2,blue],[.16,4.3,iron],[.237,6.6,steel],[.295,6.15,steel],[.83,2,edge],[1,.06]];
  for(const face of [-1,1]) for(const side of [-1,1]) {
    const point=(i,j)=>{
      const [y,w,t]=sections[i], [u,v]=profile[j];
      return [side*u*w,y,face*v*t];
    };
    for(let i=0;i<sections.length-1;i++) for(let j=0;j<profile.length-1;j++){
      facet(point(i,j),point(i,j+1),point(i+1,j+1),point(i+1,j),profile[j][2]);
    }
    cord([[side*5,132,face*4.55],[side*4.4,177,face*4.52],[side*2.7,465,face*3.7],[0,545,face*3.42]],.5,gold);
    cord([[side*28,102,face*2.9],[side*24,137,face*3.53],[side*11,160,face*6.2]],1,gold);
  }
  // Leather grip with a spiral wrap and collars.
  bar([0,-109,0],[0,79,0],14,16,hide,.05,20);
  const thread=Array.from({length:193},(_,i)=>{
    const a=i*Math.PI/6, r=14+i/96;
    return [r*Math.cos(a),-104+i*.91,r*Math.sin(a)];
  });
  cord(thread,1.4,seam,.1);
  cord(thread.map(([x,y,z])=>[x,y+2,z]),.68,brass);
  for(const y of [-111,-99,52,61,72]) bar([0,y,0],[0,y+6,0],18,19,gold,1,20);

  // Swept quillons, flared tips and gold inlay on both sides of the guard.
  for(const sign of [-1,1]) {
    const mirror=path=>path.map(([x,y])=>[x*sign,y]);
    plate(mirror([[0,99],[48,94],[93,83],[131,85],[160,103],[156,77],
      [127,62],[78,64],[43,73],[0,72]]),0,17,blue,2.4);
    plate(mirror([[138,84],[161,106],[159,79],[148,72]]),0,20,gold,1.7);
    for(const f of [-1,1]){
      const line=(path,r,color)=>cord(mirror(path).map(([x,y])=>[x,y,11.3*f]),r,color);
      line([[18,97],[51,92],[99,81],[131,83],[153,97]],1.8,pale);
      line([[18,73],[46,75],[92,66],[127,65],[149,75]],1.6,gold);
      line([[19,86],[72,79],[111,71],[128,76],[116,81]],1.3,gold);
      for(const x of [51,89,145]) ball([sign*x,x===51?82: x===89?73:81,f*11],[3.1,3.1,2.3],gold);
    }
  }
  plate([[0,48],[-31,78],[-40,111],[-18,106],[0,145],[18,106],[40,111],[31,78]],0,22,gold,2);
  plate([[0,54],[-28,79],[-35,106],[-13,99],[0,134],[13,99],[35,106],[28,79]],0,28,iron,1);
  for(const f of [-1,1]) {
    const disk=(r,z,h,color)=>bar([0,88,z*f],[0,88,(z+h)*f],r,r-1,color,1,24);
    disk(22,15,4,brass);
    disk(20,19,3,gold);
    disk(17,22,2,iron);
    const rays=Array.from({length:16},(_,i)=>{
      const a=i*Math.PI/8, r=i%2 ? 8 : i%4 ? 15 : 19;
      return [r*Math.sin(a),88+r*Math.cos(a)];
    });
    plate(rays,25*f,2,pale,.5);
    disk(9,26,2,brass);
    add(new T.DodecahedronGeometry(8,0).scale(1,1,.74).translate(0,88,28*f),ruby,.58);
    plate([[0,170],[2.5,184],[0,201],[-2.5,184]],4.7*f,.6,pale,.35);
  }
  bar([0,-147,0],[0,-110,0],18,23,blue,1,10);
  bar([0,-154,0],[0,-146,0],8,21,gold,1,10);
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5;
    bar([19*Math.sin(a),-146,19*Math.cos(a)],[23*Math.sin(a),-110,23*Math.cos(a)],1.2,1.8,gold);
  }
  return mesh('Arming sword');
}

// Right fist. The fingertips turn back towards the palm on the near side
// of the hilt; the thumb crosses them just below the index knuckle.
function glove(material) {
  const {ball,bar,cord,mesh}=assembly(material);
  ball([22,-3,8],[29,47,38],hide,.02);
  ball([23,-10,28],[35,43,33],seam,.04);
  ball([33,0,1],[19,47,36],iron,.81);
  for(let i=0;i<4;i++){
    const y=34-22*i, r=[11.6,12,11,9.7][i], s=i===3?.9:1;
    const joints=[[31,y,-10],[10,y,-29],[-18*s,y-1,-23],[-27*s,y-3,3],[-13*s,y-5,21]];
    joints.forEach((p,k)=>{
      const radius=k===4?r*.92:r;
      ball(p,[radius+1,radius,radius+1],leather,.05);
      if(!k) return;
      bar(joints[k-1],p,r+.4,radius,hide,.05);
      // Rounded articulated plates outside each knuckle.
      const a=vec(joints[k-1]), b=vec(p);
      const n=a.clone().add(b).setY(0).normalize();
      const p1=a.clone().lerp(b,.04).addScaledVector(n,r*.62);
      const p2=b.clone().lerp(a,.16).addScaledVector(n,r*.62);
      const tint=k===4?hide:k===3?blue:iron;
      const m=k===4?.12:.87;
      bar(p1.toArray(),p2.toArray(),r*.89,r*.8,tint,m,10);
      ball(p1.toArray(),[r*.9,r*.89,r*.84],tint,m);
      if(k<4) {
        const collar=p2.clone().lerp(p1,.08);
        bar(collar.toArray(),p2.toArray(),r*.85,r*.86,k===1?gold:steel,1,10);
        ball(p1.clone().addScaledVector(n,r*.8).toArray(),[2.4,2.4,2.4],gold);
      }
    });
    cord([[42,y,-16],[52,y,5],[45,y-1,24],[35,y-4,38]],2,gold);
  }
  // Opposable thumb and two overlapping scales.
  const thumb=[[27,4,36],[7,27,34],[-15,33,30],[-34,15,20]];
  thumb.forEach((p,i)=>{
    const r=[22,18,16,14][i];
    ball(p,[r,r,r],leather,.06);
    if(i) bar(thumb[i-1],p,r+2,r,hide,.02);
  });
  ball([9,26,43],[26,18,11],iron,.82,.59);
  ball([-11,32,41],[18,16,9],blue,.87,-.08);
  ball([-27,22,32],[14,20,10],iron,.87,.82);
  cord([[-35,30,34],[-23,23,42],[-14,12,38]],1.65,gold);
  cord([[-3,47,35],[-2,33,49],[2,18,47],[10,12,42]],1.5,brass);
  ball([-13,32,50],[3.3,3.3,2],gold);
  return mesh('Gauntlet');
}

function vambrace(material) {
  const {bar,ball,mesh}=assembly(material);
  const band=(a,b,r,t,color,m=1)=>bar([0,0,a],[0,0,b],r,t,color,m,24);
  // Rounded leather joint stays inside the glove as the forearm swivels.
  // A flat-ended tube extending past the wrist cuts across a rolled fist.
  ball([0,0,0],[28,28,21],hide,.05);
  band(0,360,28,68,hide,.05);
  for(let i=0;i<3;i++){
    const z=16+i*14, r=36+i*3;
    band(z,z+16,r,r+3,iron,.81);
    band(z,z+2,r+.8,r+1.5,i===0?gold:steel);
  }
  band(58,66,45,53,0x762219,.09);
  band(63,84,54,55,gold);
  band(68,79,56,56,brass);
  band(84,281,53,71,blue,.96);
  for(let i=0;i<12;i++){
    const a=i*Math.PI/6, p=(r,z)=>[Math.cos(a)*r,Math.sin(a)*r,z];
    bar(p(53,83),p(72,280),i%3?1:3,2,i%3?iron:gold);
    ball(p(56,74),[3,3,3],pale);
  }
  band(265,285,73,74,gold);
  return mesh('Vambrace');
}

export function forge() {
  const material=finish();
  const grip=new T.Group();
  grip.add(sword(material),glove(material));
  const arm=vambrace(material);
  const wrist=new T.Vector3(.025,-.012,.042);
  const anchor=new T.Vector3();
  // The wrist rotates with the fist. Project the cuff along the observed
  // forearm, falling back to an offscreen elbow when the contour is hidden.
  function join(direction) {
    arm.position.copy(wrist).applyQuaternion(grip.quaternion).add(grip.position);
    if (direction) {
      const ratio=-.085/arm.position.z;
      anchor.copy(arm.position).multiplyScalar(ratio);
      anchor.x+=direction.x*.39;
      anchor.y+=direction.y*.39;
    } else anchor.set(arm.position.x*.56+.185,-.415,-.085);
    arm.lookAt(anchor);
    arm.scale.z=arm.position.distanceTo(anchor)/350;
  }
  return {grip,arm,join};
}
