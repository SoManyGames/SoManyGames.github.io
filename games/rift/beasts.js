import * as T from '../face-racing/vendor/three.module.min.js';

const {PI,sin,cos,sqrt}=Math;
const TAU=2*PI, V=(...p)=>new T.Vector3(...p);
const lerp=(a,b,t)=>a.map((v,i)=>v+t*(b[i]-v));
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const scale=(a,k)=>a.map(v=>v*k);
const smooth=T.MathUtils.smoothstep;
const iron=0x323d4c, steel=0x637185, silver=0x9ca9b6, black=0x192132, gilt=0xc39455, bronze=0x86603a;
const dark=0x0d0a10, leather=0x39211b, hide=0x5d3530, red=0x791717, wine=0x390e14;
const bone=0xe0c694, ivory=0xffe6b2, flame=0xff3508, hot=0xffbd49, coal=0xa11103;
const metal=new Set([iron,steel,silver,black,gilt,bronze]);
const burning=new Set([flame,hot,coal]);

function randomSource(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
function joint(parent,x=0,y=0,z=0){
  const obj=new T.Group();
  obj.position.set(x,y,z);
  parent.add(obj);
  return obj;
}

// Keep a small penumbra under every planted foot, independent of the broad
// shadow on the arena. All contacts share one draw call.
function contacts(body,feet){
  const xyz=[],rgba=[],index=[];
  for(const [x,z,r,d,angle] of feet){
    const start=xyz.length/3;
    xyz.push(x,1,z);rgba.push(.002,.001,.005,.99);
    for(let i=0;i<20;i++){
      const u=r*sin(i*TAU/20),v=d*cos(i*TAU/20);
      xyz.push(x+u*cos(angle)+v*sin(angle),1,z-u*sin(angle)+v*cos(angle));
      rgba.push(0,0,0,0);
      index.push(start,start+1+i,start+1+(i+1)%20);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(rgba,4));
  geo.setIndex(index);
  const shadow=new T.Mesh(geo,new T.MeshBasicMaterial({transparent:true,vertexColors:true,
    toneMapped:false,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}));
  body.add(shadow);
}

// A repeating, pitted surface with diagonal scuffs. Coordinates are in centimetres.
function patina(){
  const n=128, pixels=new Uint8Array(n*n*4), rand=randomSource(748);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(y*n+x), u=TAU*x/n, v=TAU*y/n;
    const mottling=10*sin(u*3+2*sin(v))+8*cos(u-v*2)+7*cos(9*u+3*cos(4*v));
    const value=212+mottling+56*(rand()-.5)-(rand()<.035?82:0);
    pixels[i]=pixels[i+1]=pixels[i+2]=Math.min(255,value);
    pixels[i+3]=255;
  }
  for(let i=0;i<80;i++){
    const x=rand()*n,y=rand()*n,dx=rand()-.5;
    for(let j=0;j<rand()*24;j++){
      const k=4*((Math.floor(y+j)%n)*n+(Math.floor(x+dx*j)+n)%n);
      pixels[k]=pixels[k+1]=pixels[k+2]=i%3?251:108;
    }
  }
  const map=new T.DataTexture(pixels,n,n);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

function surfaces(){
  const map=patina();
  const common={side:T.DoubleSide,vertexColors:true};
  const armour=new T.MeshPhongMaterial({...common,map,bumpMap:map,bumpScale:.21,specular:0xa9bbc9,shininess:27});
  const skin=new T.MeshPhongMaterial({...common,map,bumpMap:map,bumpScale:.42,specular:0x241d1c,shininess:13});
  const light=new T.MeshBasicMaterial({...common,toneMapped:false});
  const glow=new T.MeshBasicMaterial({...common,toneMapped:false,transparent:true,opacity:.8,
    depthWrite:false,forceSinglePass:true,blending:T.AdditiveBlending});
  return {armour,skin,light,glow};
}

// A builder merges every fixed part on a joint, including the fur, into one mesh
// per material. Ring strips use shared normals. Plates keep their hard bevels.
function sculpt(parent,materials,build){
  const batches=new Map(),paint=new T.Color();
  function batch(c){
    const mat=metal.has(c)?materials.armour:burning.has(c)?materials.light:materials.skin;
    if(!batches.has(mat))batches.set(mat,{xyz:[],col:[],tri:[],uv:[]});
    return batches.get(mat);
  }
  function vertex(b,[x,y,z],c,light=1){
    paint.setHex(c);
    const i=b.xyz.length/3;
    b.xyz.push(x,y,z);
    b.uv.push((x+.38*z)/32,(y+.52*z)/32);
    b.col.push(paint.r*light,paint.g*light,paint.b*light);
    return i;
  }
  function face(c,a,b,d,e){
    const g=batch(c),i=vertex(g,a,c);
    vertex(g,b,c);vertex(g,d,c);
    g.tri.push(i,i+1,i+2);
    if(e){vertex(g,e,c);g.tri.push(i,i+2,i+3)}
  }
  function strip(c,a,b){
    for(let i=1;i<a.length;i++)face(c,a[i-1],a[i],b[i],b[i-1]);
  }
  function rows(c,rings){
    const g=batch(c);
    let prev;
    for(const ring of rings){
      const n=ring.length,start=g.xyz.length/3;
      for(let j=0;j<n;j++){
        vertex(g,ring[j],c);
        if(prev===undefined)continue;
        const k=(j+1)%n;
        g.tri.push(prev+j,prev+k,start+k,start+k,start+j,prev+j);
      }
      prev=start;
    }
  }
  // Stacked ellipses: height, width, depth, offset x/z, tilt, front dip, fluting.
  function loft(c,profile,n=16){
    rows(c,profile.map(([y,w,d,x=0,z=0,slope=0,dip=0,ribs=0])=>
      Array.from({length:n},(_,i)=>{
        const a=i*TAU/n,k=1+ribs*cos(a*8);
        return [x+w*k*sin(a),y+slope*sin(a)-dip*Math.max(0,cos(a))**4,z+d*k*cos(a)];
      })));
  }
  function oval(c,[x,y,z],[w,h,d],n=12,m=8,tilt=0){
    const profile=[];
    for(let i=0;i<=m;i++){
      const a=i*PI/m-PI/2,r=cos(a);
      profile.push([y+h*sin(a),w*r,d*r,x,z,tilt*r]);
    }
    loft(c,profile,n);
  }
  function tube(c,points,widths,n=7){
    let side;
    const rings=points.map((p,i)=>{
      const next=points[Math.min(points.length-1,i+1)],prev=points[Math.max(0,i-1)];
      const dir=V(...next).sub(V(...prev)).normalize();
      side??=Math.abs(dir.y)>.9?V(1,0,0):V(0,1,0);
      const normal=V().crossVectors(dir,side).normalize();
      side=V().crossVectors(normal,dir).normalize();
      const radius=typeof widths==='number'?widths:widths[i];
      return Array.from({length:n},(_,k)=>{
        const a=TAU*k/n;
        return V(...p).addScaledVector(side,radius*cos(a)).addScaledVector(normal,radius*sin(a)).toArray();
      });
    });
    rows(c,rings);
  }
  function spike(c,a,b,w,curve=[0,0,0]){
    tube(c,[a,add(lerp(a,b,.42),curve),b],[w,w*.58,0],7);
  }
  function jewel(c,[x,y,z],w,h,d){
    const edge=[[x-w,y,z],[x,y+h,z],[x+w,y,z],[x,y-h,z]];
    for(let i=0;i<4;i++)face(c,edge[i],edge[(i+1)%4],[x,y,z+d]);
  }
  function halo([x,y,z],w,h,tint=0xff3a06){
    if(!batches.has(materials.glow))batches.set(materials.glow,{xyz:[],col:[],tri:[],uv:[]});
    const b=batches.get(materials.glow),center=vertex(b,[x,y,z],tint);
    for(let i=0;i<14;i++){
      const a=i*TAU/14;
      vertex(b,[x+w*sin(a),y+h*cos(a),z],0);
      b.tri.push(center,center+i+1,center+(i+1)%14+1);
    }
  }
  build({face,strip,loft,oval,tube,spike,jewel,halo});
  const meshes=[];
  for(const [mat,b] of batches){
    if(!b.xyz.length)continue;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(b.xyz,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(b.col,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
    geometry.setIndex(b.tri);
    geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,mat);
    parent.add(mesh);
    meshes.push(mesh);
  }
  return meshes;
}

function crown(g,y,w,d,h){
  const {loft,spike,jewel}=g;
  loft(bronze,[[y-3,w,d],[y+5,w*1.04,d*1.04],[y+7,w*.93,d*.93]],24);
  for(const b of [y-3,y+3])loft(gilt,[[b,w+1,d+1],[b+1,w+1,d+1],[b+2,w,d]],24);
  for(let i=0;i<11;i++){
    const a=TAU*i/11,l=i===0 ? 1 : (i%2 ? .62 : .78);
    const from=[w*sin(a),y+3,d*cos(a)],to=[(w+6)*sin(a),y+3+h*l,(d+4)*cos(a)];
    spike(gilt,from,to,4);
    spike(bronze,add(from,[0,0,1]),add(to,[0,-3,1]),2);
  }
  jewel(black,[0,y+3,d+4],4.6,7,2);
  jewel(flame,[0,y+3,d+6],2.2,4,1);
}

function deformation(meshes,offset){
  const parts=meshes.map(({geometry})=>{
    const pos=geometry.attributes.position;
    pos.setUsage(T.DynamicDrawUsage);
    return {geometry,pos,base:pos.array.slice()};
  });
  return (t,power)=>{
    for(const {geometry,pos,base} of parts){
      for(let i=0;i<base.length;i+=3)offset(pos.array,base,i,t,power);
      pos.needsUpdate=true;
      geometry.computeVertexNormals();
    }
  };
}

const pelt=[0x302725,0x443832,0x544842,0x493729,0x695748,0x807266,0x392a22];
const flesh=0x9c5e55, scab=0x572a27, muzzle=0x897462;

// Scattered tapered locks, combed back over the shoulders and down the jaw.
function shag(g,rng,center,radii,count,length,flow=[0,-.8,-1],colors=pelt){
  g.oval(colors[1],center,radii,18,12);
  for(let i=0;i<count;i++){
    const a=TAU*rng(),y=rng()*2-1,w=sqrt(1-y*y),n=[w*sin(a),y,w*cos(a)];
    const point=add(center,n.map((v,k)=>v*radii[k]));
    const dir=add(flow,[rng()*.43-.215,rng()*.43-.215,rng()*.36-.18]);
    const h=length*(.64+.65*rng());
    const along=n[0]*dir[0]+n[1]*dir[1]+n[2]*dir[2];
    const tip=add(point,scale(add(dir,scale(n,.43-along)),h));
    const side=V(...n).cross(V(...dir)).normalize().multiplyScalar((.48+rng())*length*.17).toArray();
    const base=add(point,scale(n,-.2)),l=add(base,side),r=add(base,scale(side,-1));
    const crest=add(lerp(point,tip,.29),scale(n,h*.095)),c=colors[Math.floor(rng()*colors.length)];
    g.face(c,l,crest,tip);
    g.face(rng()>.75?colors[0]:c,r,tip,crest);
  }
}

function ratEar(parent,m,s){
  const ear=joint(parent,22*s,16,1);
  sculpt(ear,m,({face,tube,oval})=>{
    const edge=[],rim=[];
    for(let i=0;i<=30;i++){
      const a=i/30*TAU;
      const torn=(s>0?i===6||i===8:i===4||i===23);
      const r=torn ? .67 : 1+.04*cos(5*a);
      const x=14*sin(a)*r,y=14+19*cos(a)*r,z=5+3*cos(a*3);
      edge.push([s*x,y,z]);
      rim.push([s*x*.74,14+.72*(y-14),z-3]);
      if(i){
        face(i%5?scab:hide,edge[i-1],edge[i],rim[i],rim[i-1]);
        face(i%4?0x834339:0x9f4d43,rim[i-1],rim[i],[0,9,-3]);
      }
    }
    tube(hide,edge,2.1,6);
    tube(flesh,[[s*6,1,7],[s*3,10,5],[s*6,19,3],[s*4,25,2]],[3.5,2.7,1.4,0]);
    tube(scab,[[0,5,4],[-5*s,15,3],[-7*s,18,2]],[3,1.5,0]);
    if(s>0)oval(bronze,[13,10,6],[1.6,1.6,1.6]);
  });
  return ear;
}

function ratSkull(body,m,rng,elite){
  const skull=joint(body),jaw=joint(skull,0,-12,9);
  const ears=[-1,1].map(s=>ratEar(skull,m,s));
  const mouth=joint(skull,0,-25,59);
  sculpt(skull,m,g=>{
    const {face,tube,oval,spike,halo}=g;
    shag(g,rng,[0,3,-2],[32,30,31],580,6,[0,-.3,-1]);
    // Narrow muzzle with a broken bridge, pads and a wet nose.
    tube(0x675341,[[0,1,9],[0,1,22],[0,-3,36],[0,-7,51]],[23,18,13,9],18);
    shag(g,rng,[0,1,31],[13,13,16],260,3,[0,.25,-1]);
    oval(wine,[0,-16,27],[19,12,22]);
    oval(dark,[0,-19,32],[17,11,19]);
    oval(coal,[0,-19,47],[10,6,6]);
    for(const s of [-1,1]){
      const p=(x,y,z)=>[x*s,y,z];
      shag(g,rng,p(19,-4,9),[15,18,17],205,8,[s*.3,-1,-.68]);
      shag(g,rng,p(7,-9,45),[10,9,13],105,3.8,[s*.55,-.34,-1],[0x695345,muzzle,0xb7a58d,0x725952]);
      // Recessed bloody eyes and prominent brows.
      oval(dark,p(16.6,7.5,22),[9,6.6,6],12,8,2*s);
      oval(coal,p(16.6,7.8,25),[6.1,4.6,5.3],12,7,2*s);
      oval(flame,p(16.7,7.5,27),[5.1,3.1,4.5],10,7,1.2*s);
      oval(hot,p(16.7,7.7,30),[2.2,1.6,2.2],8,5,s);
      halo(p(16.8,7.9,33),10.4,8);
      tube(0x382a26,[p(6,7.5,27),p(13,11.8,26),p(20,14.7,21),p(28,16,12)],[2.5,5,6,1]);
      spike(muzzle,p(13,14,26),p(30,21,17),2.6);
      for(let i=0;i<6;i++){
        const x=12+3*sin(i),z=18+5.25*i;
        const base=p(x,-14,z);
        tube(hide,[base,p(x,-17,z+1)],[4,2]);
        spike(i%2?bone:ivory,p(x,-16,z+1),p(x+1,-22-i*.48,z+3),2.9,[s*.7,0,1]);
      }
      tube(bone,[p(11,-13,46),p(13,-19,49),p(12,-29,51),p(10,-36,49)],[4.3,3.4,2.2,0],9);
      tube(bone,[p(3,-14,51),p(3.2,-19,55),p(3.4,-25,55),p(3.4,-27+s,54)],[3.5,3.5,2.9,1.3],8);
      face(ivory,p(1.7,-26,56),p(5,-26+s,56),p(3,-19,58.4));
      for(let i=0;i<10;i++){
        const k=i/9-.5,x=13+rng()*3,z=42+rng()*10;
        oval(dark,p(x,-8+6*k,z),[.95,.85,.85],5,3);
        tube(i%3?0xb7ab98:0x53463f,[p(x,-8+6*k,z),p(30,-7+22*k,48+rng()*6),p(51+rng()*14,-11+40*k,41+rng()*19)],[.48,.33,.06],3);
      }
      tube(0x756455,[p(11,4,36),p(8,7,29),p(7,12,22)],[1.7,2.6,.5]);
      tube(0x504033,[p(7,6,35),p(8,8,31),p(8,10,28)],[1.3,1.6,.5]);
      if(elite){
        face(iron,p(1,8,30),p(19,18,25),p(27,24,5),p(0,30,10));
        tube(gilt,[p(0,8,31),p(19,18,26),p(30,20,11)],[1.5,1.5,1.1]);
        spike(steel,p(24,18,14),p(46,27,6),4);
      }
    }
    oval(0x23191a,[0,-4,55],[10,6.2,7],14,8);
    oval(0x543937,[0,-2,58],[7,2.6,4]);
    for(const s of [-1,1])oval(dark,[s*4.6,-4,60],[3.4,2.6,2.8],10,7,s);
    tube(scab,[[0,-6,60],[0,-10,57],[0,-14,56]],[1.7,1.3,.5]);
    if(elite)crown(g,29,21,19,25);
  });
  sculpt(jaw,m,g=>{
    const {oval,tube,spike}=g;
    shag(g,rng,[0,-9,16],[17,12,23],180,5,[0,-.9,-1]);
    oval(0x7f3030,[0,-6,21],[14,7,21]);
    oval(0xb24a42,[0,-3,26],[10,4.7,16]);
    tube(wine,[[0,1,15],[0,1.4,24],[0,1,34]],[1.4,1.2,.3]);
    for(const s of [-1,1]){
      tube(hide,[[s*11,-5,3],[s*14,-6,21],[s*10,-6,36],[s*3,-7,41]],[5,4,4,4]);
      spike(ivory,[s*10,-6,36],[s*15,8,40],3.7,[s*.8,1,2.3]);
      for(let i=0;i<4;i++)spike(bone,[s*13,-5,15+i*5],[s*14,2,16+i*5],2.7);
    }
  });
  return {skull,jaw,ears,mouth};
}

function tail(body,m){
  const meshes=sculpt(body,m,({tube})=>{
    const path=new T.CatmullRomCurve3([
      [18,61,-85],[74,17,-92],[127,11,-40],[141,28,3],[125,56,19],
      [98,60,21],[87,78,20],[96,98,17],[112,104,8],[127,101,4]
    ].map(p=>V(...p))).getPoints(60).map(p=>p.toArray());
    const radii=path.map((_,i)=>10*(1-i/60)**.74);
    tube(0x874c40,path,radii,10);
    for(let i=1;i<59;i++){
      const radius=radii[i];
      tube(i%3?scab:flesh,[path[i],lerp(path[i],path[i+1],.22)],[radius+.43,radius+.65],9);
    }
  });
  const wave=deformation(meshes,(out,base,i,t,power)=>{
    const x=base[i],y=base[i+1],z=base[i+2];
    const u=smooth(z,-75,0)*(.15+.85*y/115);
    out[i]=x+u*(8*sin(t*3+y*.05)+power*14);
    out[i+1]=y+u*(11*sin(t*2-y*.056)+power*10);
    out[i+2]=z+u*18*cos(t*1.6-y*.024);
  });
  return (t,power,fall)=>{
    wave(t,power);
    meshes[0].scale.y=1-.77*fall;
  };
}

function ratLeg(body,m,rng,s,fore,elite){
  const x=fore?42*s-13:49*s+30,z=fore?48-9*s:-24+15*s;
  const foot=joint(body,x,0,z);
  foot.rotation.y=fore?s*.32-.08:.38*s;
  sculpt(foot,m,g=>{
    const {tube,oval}=g;
    oval(scab,[0,7,3],[11,7,15]);
    for(let i=0;i<4;i++){
      const f=i-1.5,len=28-3*f*f;
      tube(hide,[[3*f,9,1],[6*f,7,13],[7*f,6,len-3],[8*f,3,len]],[4.9,4.5,3.9,2.7],8);
      oval(0x884a40,[6*f,8,15],[4,3.4,5],7,5);
      tube(bone,[[7*f,6,len-3],[8*f,6,len+2],[8.6*f,3,len+8],[9*f,.4,len+10]],[2.8,2.1,1.2,0],7);
    }
  });
  const upper=joint(body,x,0,z);
  sculpt(upper,m,g=>{
    const {oval,tube,loft,spike}=g;
    const elbow=[6*s,35,-11],thigh=fore?[-6*s,62,-24]:[-7*s,49,-6];
    tube(0x46382f,[[0,5,0],[0,17,-1],elbow,thigh],[8,9,14,16],14);
    shag(g,rng,elbow,[13,17,14],130,5,[.3*s,-.7,-.9]);
    shag(g,rng,thigh,fore?[19,30,23]:[27,34,32],250,7,[s*.45,-1,-.6]);
    for(let i=-1;i<=1;i++)tube(muzzle,[[3*i,11,7],[4*i,21,7],[5*i+5*s,34,2]],[1.1,1.6,.4]);
    if(elite&&fore){
      loft(iron,[[16,11,12,0,-2],[31,15,14,5*s,-9],[35,14,14,5*s,-9]]);
      loft(gilt,[[17,12,13,0,-2],[20,12,13,s,-3]]);
      spike(steel,[15*s,28,-6],[29*s,41,-10],5);
      oval(gilt,[4*s,24,8],[2,2,2]);
    }
  });
  return upper;
}

function rat(body,m,rng,elite){
  const spine=joint(body),tailWave=tail(body,m);
  contacts(body,[[-61,72,29,37,-.4],[32,54,30,39,.2],[-24,-24,24,36,-.38],[85,6,26,38,.38],[102,-46,35,51,.88]]);
  const legs=[ratLeg(body,m,rng,-1,true,elite),ratLeg(body,m,rng,1,true,elite),
    ratLeg(body,m,rng,-1,false,elite),ratLeg(body,m,rng,1,false,elite)];
  sculpt(spine,m,g=>{
    const {tube,spike,oval,loft}=g;
    shag(g,rng,[24,69,-46],[57,54,60],940,8,[.4,-.78,-1]);
    shag(g,rng,[-3,82,-1],[52,56,56],1260,10,[.35,-.4,-1]);
    shag(g,rng,[-14,93,26],[41,42,39],620,8,[.1,-.53,-1]);
    for(let i=0;i<19;i++){
      const p=[-20+i*3,126+8*sin(i*.27),25-5*i];
      spike(i%3?0x332822:muzzle,p,add(p,[11,12+rng()*10,-24]),5);
    }
    for(let i=0;i<21;i++){
      const a=rng()*TAU,r=rng()*13;
      const p=[33+cos(a)*r,107+sin(a)*r,26+7*rng()-cos(a)*r*.35],w=2+rng()*5;
      oval(i%3?scab:0x855744,p,[w,w*.91,w],8,5);
      oval(i%4?0xc47733:coal,add(p,[0,2,w*.68]),[w*.62,w*.55,w*.55],7,5);
    }
    tube(hide,[[-46,67,40],[-24,50,53],[3,52,55],[29,80,40],[26,113,19]],[6,7,7,7,6],9);
    for(let i=0;i<=7;i++){
      const a=i*PI/7;
      oval(steel,[-8+35*cos(a),76-22*sin(a)-6*i/7,46+14*sin(a)],[2.1,2.1,2.1],7,4);
    }
    if(elite){
      for(const s of [-1,1]){
        const x=-1+s*39;
        loft(iron,[[84,20,28,x,4],[100,25,34,x,3],[116,19,24,x,1],[123,5,8,x,0]]);
        loft(bronze,[[93,24,34,x,5],[97,26,34,x,4]]);
        for(let i=0;i<3;i++){
          const base=[x+9*s,101+i*5,25-i*15];
          spike(steel,base,add(base,[26*s,24+i*8,-7]),7);
        }
      }
    }
  });
  const {skull,jaw,ears,mouth}=ratSkull(body,m,rng,elite);
  return {hand:mouth,pose(t,q,l,h,d){
    const breath=sin(t*3.1),flick=Math.pow(Math.max(0,sin(t*4.5)),8);
    spine.scale.y=1+.016*breath+.055*q-.09*l-.58*d;
    spine.position.z=12*l-8*h;
    for(let i=0;i<legs.length;i++){
      const leg=legs[i];
      leg.scale.y=1+.015*breath+.04*q-.06*l-.58*d;
      leg.rotation.x=i<2?l*.12-h*.11:.02*sin(t*2);
    }
    skull.position.set(-20+4*sin(1.7*t)+13*l-7*h,91+3*breath+18*q-10*l+8*h-42*d,43+5*cos(1.7*t)-8*q+21*l-21*h);
    skull.rotation.set(.11+.035*breath-.35*q-.03*l-.35*h-.19*d,-.37+.08*cos(t*1.7)+.33*l+.2*q-.32*h,.055*sin(t*3)+.19*h+.43*d);
    jaw.rotation.x=.33+.055*breath+.60*q+.53*l+.3*h-.12*d;
    ears.forEach((ear,i)=>{
      const s=i?1:-1;
      ear.rotation.set(-.33-.56*l-.4*h+.17*flick,s*.48,s*(-.49-.22*flick-.32*l));
    });
    tailWave(t,q+l,d);
  }};
}

function helmet(torso,m,elite){
  const head=joint(torso,0,105,6);
  sculpt(head,m,g=>{
    const {loft,oval,strip,face,tube,jewel,spike,halo}=g;
    loft(black,[[-21,12,12],[-12,17,16],[2,18,16],[14,14,14],[21,5,7],[23,0,0]],24);
    loft(iron,[[1,20,20,0,-1,0,3],[8,19,19],[15,16,16],[21,10,10],[24,3,7],[24.5,0,0]],24);
    // Narrow visor gap, a fluted sallet and a beaked, vented bevor.
    for(const s of [-1,1]){
      const p=(x,y,z)=>[x*s,y,z];
      const ledge=[p(0,-1,25),p(10,1,21),p(18,4,13),p(21,4,0)];
      const cheek=[p(0,-9,26),p(11,-6,21),p(18,-3,14),p(20,-3,0)];
      const lower=[p(0,-26,20),p(10,-21,17),p(16,-17,10),p(17,-16,1)];
      strip(dark,ledge,cheek);
      strip(steel,cheek,lower);
      strip(iron,lower,lower.map(([x,y,z])=>[x*.85,y-3,z-3]));
      strip(gilt,lower,lower.map(([x,y,z])=>[x,y+1,z+1]));
      strip(iron,ledge,[p(0,14,18),p(10,13,16),p(14,12,11),p(19,8,1)]);
      strip(silver,ledge,ledge.map(([x,y,z])=>[x,y+1.6,z+.23]));
      strip(black,cheek,cheek.map(([x,y,z])=>[x,y-2,z+.5]));
      face(flame,p(.5,-4,25.3),p(16,1,16),p(14,-2,18),p(4,-6,25));
      face(hot,p(4,-4.5,25),p(12,-1,20.5),p(10,-2.8,22),p(5,-5.2,25));
      halo(p(7,-3.5,27),11,7);
      for(let i=0;i<4;i++){
        const x=3.2+i*3.1,y=-10+i*.74,z=26.2-i*1.35;
        const a=p(x,y,z),b=p(.9*x,y-10+i*.84,z-3.1);
        tube(black,[a,b],[1.13,.77],6);
        tube(dark,[add(a,[0,0,.8]),add(b,[0,0,.5])],[.8,.43],4);
      }
      oval(bronze,p(19,0,7),[3,4,4],10,5);
      oval(silver,p(20,0,9),[2,2,2],8,5);
      tube(steel,[p(0,25,-2),p(4,21,10),p(7,15,16),p(12,6,19)],[1,1.3,1,.5],5);
      if(elite){
        const path=[p(16,5,3),p(28,9,2),p(38,22,-4),p(39,44,-12),p(35,51,-13)];
        tube(black,path,[7,6,4,2,0],9);
        tube(gilt,[p(16,6,9),p(28,10,8),p(38,22,.5),p(39,44,-10)],[1.3,1.9,1,.4]);
        for(let i=0;i<3;i++)spike(bronze,p(22+i*5,7+i*5,3),p(33+i*7,4+i*6,2),3.6);
      }
    }
    tube(gilt,[[0,-24,20],[0,-9,26],[0,-1,25],[0,9,22],[0,21,13],[0,26,2],[0,19,-13]],[.4,1.5,1.9,2,2.1,2.3,.4],7);
    jewel(bronze,[0,9,22],5,8,2);
    jewel(black,[0,9,24],3,6,1);
    if(elite)crown(g,14,20,20,22);
    else{
      // Riveted comb above the crest.
      strip(iron,[[0,5,22],[0,24,16],[0,29,0],[0,26,-13],[0,16,-24]],
        [[0,3,17],[0,18,9],[0,21,0],[0,17,-12],[0,5,-18]]);
      tube(silver,[[0,5,22],[0,24,16],[0,29,0],[0,26,-13],[0,16,-24]],[1,1.2,1.6,1.4,.4],6);
    }
  });
  return head;
}

function pauldrons(g,elite,s){
  const {loft,spike,oval,tube}=g;
  const p=(x,y,z)=>[s*x,y,z];
  for(let i=0;i<3;i++){
    const x=(43-i*3)*s,y=53+i*10,w=21+i*2,d=24+i*2;
    loft(i===1?black:iron,[[y-3,w-3,d-3,x,0,-4*s,4],[y,w+2,d+1,x,0,-5*s,4],
      [y+8,w,d,x,0,-5*s,2],[y+15,w-5,d-3,x,0,-4*s,2],[y+21,w-12,d-9,x,0,-2*s],[y+23,0,0,x]],24);
    loft(i===1?bronze:steel,[[y,w+2.3,d+1.4,x,0,-5*s,4],[y+1,w+2.5,d+1.7,x,0,-5*s,4],
      [y+2,w+2,d+1.4,x,0,-5*s,4]],24);
    for(let j=-1;j<3;j++){
      const a=j*.45;
      oval(gilt,[x+s*w*sin(a),y+3-4*sin(a)-4*cos(a)**4,(d+1)*cos(a)],[1.26,1.26,1.26],6,4);
    }
  }
  tube(bronze,[p(16,83,10),p(25,92,12),p(36,96,7),p(49,92,5),p(61,82,2),p(68,69,1)],[1.2,1.4,1.6,1.4,1.4,1.2]);
  // Jagged, swept blades surround the crown of the pauldron.
  for(let i=0;i<(elite?6:3);i++){
    const x=i<3?35+9*i:29+10*(i-3),z=i<3?0:17;
    const start=p(x,88-i%3*3,z),end=p(x+12+i%3*6+(elite?6:0),i<3?109+(elite?13:0)-i*8:106-(i-3)*7,z-12);
    const mid=lerp(start,end,.3);
    spike(i%2?steel:iron,start,end,i<3?7.2:5.1,[0,1.7,-1]);
    tube(bronze,[start,mid],[i<3?7.7:5.9,i<3?6:4.7]);
  }
}

function cuirass(torso,m,elite){
  sculpt(torso,m,g=>{
    const {loft,face,tube,strip,oval,jewel}=g;
    loft(leather,[[-6,27,19],[22,27,18],[62,38,25],[77,28,21],[88,12,10]],24);
    // Overlapping plackart plates, raised central ridge and collar.
    for(let i=0;i<4;i++){
      const w=27+i*1.8,z=21+i*1.7,y=7+i*8;
      loft(iron,[[y,w+1,z,0,0,0,4,.03],[y+4,w+1,z+1,0,0,0,5,.05],[y+12,w,z,0,0,0,7,.01]],32);
      loft(i===3?bronze:steel,[[y,w+1,z+.3,0,0,0,4,.03],[y+1.15,w+1.3,z+.8,0,0,0,4,.03]],32);
    }
    loft(iron,[[38,32,28,0,0,0,13,.025],[53,40,31,0,0,0,8,.035],[66,42,28,0,0,0,3,.04],
      [76,34,25,0,0,0,3,.035],[83,22,17,0,0,0,1,.02]],32);
    loft(wine,[[68,31,24],[77,32,27,0,0,3,5],[89,24,23],[94,20,19]],24);
    loft(black,[[69,29,27,0,2,0,8],[77,26,26,0,2,0,4],[86,21,20,0,1],[89,16,17]],24);
    loft(bronze,[[69,29,27.5,0,2,0,8],[70.7,29,27.5,0,2,0,8]],24);
    tube(steel,[[0,26,30],[0,42,33],[0,54,33],[0,69,29]],[.35,2.1,1.8,.8]);
    for(const s of [-1,1]){
      const p=(x,y,z)=>[s*x,y,z];
      pauldrons(g,elite,s);
      const a=[p(0,23,30),p(15,35,27),p(24,43,24),p(31,53,21)];
      const b=[p(0,27,31),p(14,39,29),p(22,46,26),p(31,58,22)];
      strip(steel,a,b);
      strip(bronze,a,a.map(([x,y,z])=>[x,y+1,z+.8]));
      // Clasp and chain across the clavicle.
      oval(bronze,p(26,69,26),[6.1,6.1,2.8],10,6);
      oval(black,p(26,69,28),[4.2,4.2,1.6],10,6);
      jewel(gilt,p(26,69,30),2.6,3.8,1);
      for(let i=1;i<=9;i++){
        const a=i/10,x=26*(1-a),y=51+18*(1-a)**2,z=31+4*sin(PI*a*.65);
        const path=[];
        for(let j=0;j<=8;j++){
          const angle=TAU*j/8,dx=2.6*sin(angle);
          path.push(p(x+dx,y+dx*(1-a)+1.55*cos(angle),z+(i%2 ? .97 : 0)*cos(angle)));
        }
        tube(i%2?gilt:bronze,path,.64,4);
      }
      for(let i=0;i<3;i++){
        const y=43+i*4;
        face(i===0?bronze:steel,p(3,y,35),p(12+i*2,y+5,32),p(17+i*2,y+9,30),p(5,y+4,35));
      }
    }
    jewel(gilt,[0,50,35],7,13,3);
    jewel(black,[0,50,38],5.4,10,2);
    jewel(coal,[0,50,40],3.2,6,1.6);
    jewel(flame,[0,50,42],1.3,3.6,.6);
    loft(leather,[[-6,30,23],[-4,29,23],[6,28,23],[8,26,22]],24);
    for(const y of [-5,5])loft(bronze,[[y,30,23.5],[y+1,30,23.5]],24);
    oval(bronze,[0,0,24],[10,8,3],12,7);
    oval(black,[0,0,26],[8,6,3],12,7);
    jewel(gilt,[0,0,29],5,7,2);
    for(let i=-2;i<=2;i++)if(i)oval(gilt,[i*10,0,23-1.6*i*i],[1.5,1.5,1.6],7,4);
  });
}

function tassets(torso,m,s){
  const panel=joint(torso,16*s,-4,0);
  sculpt(panel,m,({loft,oval,tube})=>{
    for(let i=0;i<4;i++){
      const w=18-i*1.3,d=21-i*1.1,x=5-i*2.7,y=-32+i*8;
      loft(iron,[[y,w,d,s*x,4,-3*s,4,.04],[y+4,w+1,d,s*x,4,-3*s,3,.04],[y+12,w-2,d-2,s*(x-1),4,-2*s,2]],24);
      loft(i===0?bronze:steel,[[y,w+.5,d+.5,s*x,4,-3*s,4,.04],[y+1.6,w+1,d+.5,s*x,4,-3*s,4,.04]],24);
      for(const sign of [-1,1])oval(gilt,[s*x+sign*w*.62,y+2-sign*1.3*s,4+d*.87],[1.2,1.2,1.1],6,4);
    }
    tube(leather,[[s*6,2,16],[s*7,-7,21],[s*11,-14,22]],[2.5,3,2]);
  });
  return panel;
}

function mantle(torso,m,rng){
  const coat=joint(torso);
  const meshes=sculpt(coat,m,({strip,face,tube})=>{
    // Deep folds behind the pauldrons taper into torn tails.
    let prev;
    for(let i=0;i<=36;i++){
      const u=i/18-1,x=u*(1+.1*sin(i*1.8)),fold=8*cos(i*1.85);
      const hem=-91+18*rng()+Math.abs(u)*39+(i%7===0?23:0);
      const points=[[24*u,82,-10],[46*u,59,-19+fold*.54],[64*u,27,-29+fold],
        [68*x+4,-13,-39+fold],[76*x+9,hem+18,-53+fold],[87*x+15,hem,-57+fold]];
      if(prev){
        const c=i%4===0?0x3d0c12:i%4===1?0x591219:0x751a1f;
        strip(c,prev,points);
        if(i%5!==0)face(c,prev[5],points[5],add(points[5],[rng()*5,-rng()*21,-5]));
      }
      if(i===0||i===36)tube(0x9b4424,points,1.7,5);
      prev=points;
    }
    // A front tabard whose weight pulls it below the knee.
    prev=null;
    for(let i=0;i<=12;i++){
      const x=i-6,z=cos(i*1.3);
      const line=[[x*2,-3,22],[x*2.5,-18,28+z],[x*2.8,-42,30+2*z],[x*2.6+3,-65+rng()*10,28+2*z]];
      if(prev)strip(i===1||i===12?0x99602c:i%3===0?wine:red,prev,line);
      prev=line;
    }
    for(const s of [-1,1]){
      const p=(x,y)=>[x*s,y,33];
      strip(0xc49356,[p(0,-14),p(10,-26),p(2,-34),p(0,-48)],
        [p(0,-19),p(6,-26),p(0,-32),p(0,-48)]);
      face(0xdead6b,p(0,-23),p(3,-26),p(0,-36));
    }
  });
  const wave=deformation(meshes,(out,b,i,t,p)=>{
    const x=b[i],y=b[i+1],z=b[i+2];
    const u=smooth(-y,-50,95)*(z>0 ? .29 : 1);
    out[i]=x+u*(8*sin(.03*y+t*2)+7+13*p);
    out[i+1]=y+u*(6*sin(.09*x+2*t)+7*p);
    out[i+2]=z+u*(9*cos(.06*x-2*t)-12*p);
  });
  return (t,power,fall)=>{
    coat.scale.y=1-.32*fall;
    wave(t,power);
  };
}

function link(parent,m,len,model){
  const part=joint(parent),axis=V(),up=V(0,1,0);
  sculpt(part,m,model);
  return (a,b)=>{
    part.position.fromArray(a);
    axis.fromArray(b).sub(part.position);
    part.scale.y=axis.length()/len;
    part.quaternion.setFromUnitVectors(up,axis.normalize());
  };
}

function greave(body,m,s,elite){
  const ankle=[s*36,12,-s*18],shoe=joint(body,ankle[0],0,ankle[2]);
  shoe.rotation.y=s<0?-.19:.6;
  sculpt(shoe,m,({loft})=>{
    loft(leather,[[.12,12,22,0,9],[4,12,22,0,9],[9,11,18,0,8],[18,10,11,0,1]],18);
    loft(black,[[2,12.5,23,0,10],[5,12.5,23,0,10],[8,12,22,0,10],[13,10,16,0,6],[17,9,11]],18);
    for(let i=0;i<4;i++){
      const y=4+i*2.5,z=24-i*5,w=11.6-i*.2;
      loft(iron,[[y,w,11,0,z],[y+3,w,11,0,z],[y+6,w-1,8,0,z-2],[y+8,1,1,0,z-5]]);
      loft(i?steel:bronze,[[y,w+.4,11.3,0,z],[y+1,w+.4,11.3,0,z]]);
    }
  });
  const shin=link(body,m,43,({loft,oval,spike,tube,jewel})=>{
    loft(black,[[-2,10,10],[6,10,11],[22,13,15],[38,12,13],[44,12,12]],20);
    loft(iron,[[2,12,12,0,0,0,4,.04],[13,11,13,0,0,0,4,.04],
      [28,14,15,0,0,0,4,.04],[39,13,14,0,0,0,4,.04]],32);
    tube(steel,[[0,-1,13],[0,12,14],[0,22,16],[0,36,16]],[.6,1.3,1.4,.8]);
    for(const [y,w] of [[4,12],[30,14.4],[36,14.3]]){
      loft(y===4?bronze:steel,[[y,w,w+2,0,0,0,4],[y+1.5,w+.5,w+2,0,0,0,4]]);
    }
    oval(iron,[0,43,3],[15,15,16],14,9);
    jewel(steel,[0,44,12],16,20,10);
    jewel(iron,[0,44,16],12,16,7);
    tube(bronze,[[-13,44,16],[0,30,19],[13,44,16]],[.6,1,.6]);
    spike(iron,[s*11,44,3],[s*26,52,1],7);
    if(elite)spike(gilt,[0,42,20],[0,49,34],4);
  });
  const thigh=link(body,m,51,({loft})=>{
    loft(leather,[[-5,12,13],[8,14,14],[27,16,16],[49,16,18],[54,9,12]]);
    loft(iron,[[6,14,15],[17,16,17],[30,17,18],[40,17,17]]);
    for(const y of [8,21])loft(steel,[[y,17,18],[y+2,17,18]]);
  });
  return (x,y,z)=>{
    const knee=[s*31+x*.51,55+(y-106)*.42,14-16*s-(y-106)*.4];
    shin(ankle,knee);
    thigh(knee,[x+17*s,y,z]);
  };
}

function sword(grip,m,elite){
  const blade=joint(grip);
  const point=joint(blade,0,131,0);
  sculpt(blade,m,g=>{
    const {loft,oval,face,strip,tube,spike,jewel,halo}=g;
    loft(leather,[[-22,3.8,3.8],[16,3.8,3.8]]);
    for(let i=0;i<10;i++){
      const y=-18+i*3;
      loft(i%3?bronze:steel,[[y,4,4,0,0,1],[y+1,4,4,0,0,1]]);
    }
    oval(bronze,[0,-22,0],[6,7,6]);
    jewel(gilt,[0,-22,5],4,6,2);
    for(const s of [-1,1]){
      const p=(x,y,z)=>[x*s,y,z];
      tube(bronze,[p(0,16,0),p(13,15,0),p(23,19,0),p(29,31,0)],[5.3,4,2.4,0]);
      tube(steel,[p(0,16,4),p(13,17,4),p(23,20,2),p(29,31,0)],[1.9,1.3,1,.1]);
      spike(iron,p(11,14,0),p(23,8,1),3.7);
      const rim=[p(11,16,0),p(10,36,0),p(8,51,0),p(7,102,0),p(0,130,0)];
      const bevel=[p(8,16,2),p(7,36,2),p(5,51,2),p(4,102,2),p(0,130,0)];
      const core=[p(0,16,4),p(0,36,4),p(0,51,4),p(0,102,4),p(0,130,0)];
      strip(silver,rim,bevel);
      strip(s===1?steel:iron,bevel,core);
      strip(iron,rim,core.map(([x,y,z])=>[x,y,-z]));
      face(black,p(0,19,5),p(4,38,4),p(3,103,4),p(0,118,3));
      tube(elite?gilt:bronze,[p(0,24,5),p(4,36,4.7),p(3,101,4.5),p(0,117,3.5)],[.7,.74,.5,.1]);
      spike(gilt,p(6,20,5),p(13,39,5),2.2);
    }
    // Cut glowing strokes into the fuller of the blade.
    const glyphs=[
      [[-2,4],[2,1],[-2,-2],[2,-4]],[[0,-4],[0,4],[-2,1],[2,1]],
      [[0,-4],[2,0],[0,4],[-2,0],[0,-4]],[[-2,4],[2,0],[-2,0],[2,-4]]
    ];
    for(let i=0;i<7;i++){
      const y=38+i*11;
      tube(flame,glyphs[i%4].map(([x,dy])=>[x,y+dy,5.1]),.79,4);
      halo([0,y,5.5],7,8,0x961801);
    }
    jewel(iron,[0,17,5],11,13,4);
    jewel(bronze,[0,17,8],8,10,3);
    jewel(flame,[0,17,11],5,7,2);
    halo([0,17,13],14,15);
  });
  return point;
}

function shield(grip,m,elite){
  const plate=joint(grip,0,0,12);
  sculpt(plate,m,g=>{
    const {tube,face,strip,oval,jewel,spike,halo}=g;
    for(const s of [-1,1]){
      const p=(x,y,z)=>[x*s,y,z];
      const rim=[p(0,51,7),p(15,44,4),p(33,41,-2),p(32,12,-2),
        p(26,-15,0),p(16,-36,3),p(0,-55,8)];
      const contour=(ratio,z)=>rim.map(([x,y,v])=>[x*ratio,y*ratio,v+z]);
      strip(black,rim,contour(1,-6));
      strip(bronze,rim,contour(.93,2));
      strip(iron,contour(.93,2),contour(.82,3));
      strip(steel,contour(.82,3),contour(.78,4));
      strip(black,contour(.78,4),contour(.48,9));
      strip(iron,contour(.48,9),contour(.15,14));
      strip(black,contour(.15,14),contour(0,16));
      tube(elite?gilt:steel,rim,1.2,6);
      for(let i=0;i<rim.length-1;i++){
        const [x,y,z]=lerp(rim[i],rim[i+1],.5);
        oval(gilt,[x*.87,y*.87,z+3.4],[1.4,1.4,1.4],7,5);
      }
      strip(bronze,[p(0,41,12),p(8,17,17),p(24,7,10),p(5,-9,18),p(0,-45,15)],
        [p(0,37,13),p(6,13,18),p(19,6,13),p(3,-7,19),p(0,-32,16)]);
      for(let i=0;i<3;i++){
        const y=10-i*7;
        face(steel,p(6,y,16),p(24,y+12,12),p(17,y+2,15),p(9,y-4,17));
      }
      if(elite)for(let i=0;i<3;i++){
        const base=p(27-i*4,32-i*22,5);
        spike(steel,base,add(base,[s*14,10,22]),5.5);
      }
    }
    // Relief of a horned skull riveted to the boss.
    oval(steel,[0,8,20],[12,14,9],14,10);
    oval(iron,[0,-6,20],[7.6,7,7]);
    for(const s of [-1,1]){
      oval(black,[s*5.5,8,27],[4.5,4,2.6],10,6,s);
      oval(flame,[s*5.5,7,29],[2.5,1.5,1.6],8,5,s);
      halo([s*5.5,7.5,30],7,6);
      tube(bronze,[[s*8,14,22],[s*14,19,19],[s*17,32,14],[s*16,39,12]],[4.5,4,2,0]);
      tube(steel,[[s*9,2,25],[s*5,-3,26],[s*5,-8,26]],[3.3,2,1]);
      for(let i=0;i<2;i++)tube(silver,[[s*(1+i*3),-2,27],[s*(1+i*3),-8,27]],[1.45,.96]);
    }
    jewel(black,[0,1,29],2,4,1);
    jewel(bronze,[0,-26,18],4,10,2);
  });
}

function gauntlet(torso,m,s){
  const grip=joint(torso);
  const upper=link(torso,m,37,({loft,oval})=>{
    loft(leather,[[-5,9,10],[5,11,12],[13,13,14],[31,14,14],[39,13,13]]);
    for(let i=0;i<3;i++){
      const y=8+8*i,w=14+i;
      loft(iron,[[y,w,w],[y+3,w+1,w+1],[y+11,w-1,w-1]]);
      loft(steel,[[y,w+.6,w+.6],[y+1.8,w+1.4,w+1.4]]);
    }
    oval(black,[0,0,0],[13,14,14]);
  });
  const lower=link(torso,m,35,({loft,spike,tube})=>{
    loft(black,[[-3,9,9],[7,10,11],[29,14,14],[37,13,12]]);
    loft(iron,[[3,12,12],[9,11,11],[22,14,15],[31,16,16],[36,12,12]]);
    for(const [y,w] of [[3,12],[8,11],[27,16],[30,16]]){
      loft(y===3||y===30?bronze:steel,[[y,w+.7,w+1],[y+1.6,w+1,w+1.2]]);
    }
    tube(steel,[[0,4,13],[0,20,15],[0,29,17]],[.4,1.4,.8]);
    spike(iron,[s*9,29,0],[s*24,42,-5],8);
  });
  sculpt(grip,m,({oval,loft,tube})=>{
    oval(leather,[0,0,0],[10,11,10]);
    for(let i=0;i<4;i++){
      const y=6-i*4.3;
      tube(steel,[[-7*s,y,1],[-6*s,y,6],[-2*s,y,9],[4*s,y,9],[7*s,y,4]],[2.45,2.5,2.4,2,1.6]);
    }
    tube(iron,[[9*s,0,0],[7*s,7,6],[1*s,8,10],[-5*s,7,9]],[4,3.5,3.5,2]);
    loft(steel,[[-8,8,8],[-11,7,7]]);
  });
  return {grip,position(elbow,wrist){
    upper(elbow,[s*36,68,0]);
    lower(wrist,elbow);
    grip.position.fromArray(wrist);
  }};
}

function knight(body,m,rng,elite){
  const torso=joint(body),head=helmet(torso,m,elite);
  contacts(body,[[-39,29,26,45,-.19],[43,-8,26,45,.6]]);
  cuirass(torso,m,elite);
  const cloak=mantle(torso,m,rng);
  const lead=gauntlet(torso,m,-1),off=gauntlet(torso,m,1);
  const hand=sword(lead.grip,m,elite);
  shield(off.grip,m,elite);
  const left=greave(body,m,-1,elite),right=greave(body,m,1,elite);
  const tassetL=tassets(torso,m,-1),tassetR=tassets(torso,m,1);
  return {hand,pose(t,q,l,h,d){
    const breathe=sin(2.4*t),sway=sin(1.7*t);
    const x=1.6*sway+4*q-7*l+7*h,y=106+1.3*breathe-6*q-9*l+4*h-50*d,z=-6*q+8*l-5*h;
    left(x,y,z);right(x,y,z);
    torso.position.set(x,y,z);
    const twist=.13+.028*sway-.22*q+.11*l+.18*h;
    torso.rotation.set(.086-.07*q+.12*l-.28*h+.68*d,twist,.044+.07*l-.16*h-.41*d,'YXZ');
    head.rotation.set(.016+.026*breathe+.078*q-.18*h+.24*d,-twist-.05,.03*sway-.06*q+.13*h,'YXZ');
    tassetL.rotation.set(-.42+.1*l,-.14,-.38);
    tassetR.rotation.set(-.08,.12,.32);
    lead.position([-54-5*q+11*l,32+15*q+17*l,8-5*q+18*l],[-61+3*q+22*l,14+23*q+31*l+2*breathe-18*d,37-9*q+25*l]);
    lead.grip.rotation.set(.02+.046*breathe-.28*q+1.12*l-.44*h-.7*d,-.18,.25+.03*sway+.22*q-.11*l+.32*h,'ZXY');
    off.position([55,39,7],[47-7*q+8*l,24+4*q-12*l+1.4*breathe+16*d,39+7*q-6*l-24*d]);
    off.grip.rotation.set(-.16+.1*q,.21-.18*q-.18*l,-.12-.06*breathe+.18*l);
    cloak(t,q+l,d);
  }};
}

export function makeBeast(kind,elite=false){
  const root=new T.Group(),body=joint(root);
  const m=surfaces(),rng=randomSource(58903);
  const {hand,pose}=kind==='rat'?rat(body,m,rng,elite):knight(body,m,rng,elite);
  function animate(t,{charge=0,cast=0,progress=0,hit=0,dead=0,rage=false}={}){
    if(progress>0)charge=0;
    const release=Math.max(smooth(charge,.84,1),smooth(cast,0,1));
    const windup=smooth(charge,0,.84)*(1-release);
    const fall=smooth(dead,0,.8);
    pose(t,windup*(1-fall),release*(1-fall),hit*(1-fall),fall);
    m.armour.emissive.setRGB(.42*hit,.083*hit,.038*hit);
    m.skin.emissive.copy(m.armour.emissive);
    m.glow.opacity=.49+.3*windup+.1*sin(t*4)+(rage ? .1 : 0);
    m.light.color.setRGB(1,rage ? .58 : 1,1);
    body.scale.setScalar(.01*(1-smooth(dead,.72,1)));
    body.visible=dead<1;
  }
  animate(0);
  return {root,hand,animate};
}
