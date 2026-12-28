import * as THREE from '../face-racing/vendor/three.module.min.js';

const ink=0x0c0910, shadow=0x151422, coat=0x24243a, silk=0x35324d, edge=0x535575;
const hide=0x361d19, brass=0x986135, gold=0xd69a48, glint=0xffd989;
const steel=0x53586b, iron=0x303443, midnight=0x181b24, bronze=0x6a4626, enamel=0x29403f;
const saffron=0xba5a10, fold=0x65230b, sun=0xd98426;
const forged=new Set([brass,gold,glint,steel,iron,midnight,bronze,enamel]);
const {sin,cos,PI}=Math;
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const up=new THREE.Vector3(0,1,0);

function joint(parent,x=0,y=0,z=0){
  const o=new THREE.Group();
  o.position.set(x,y,z);
  parent.add(o);
  return o;
}

// Hammered alloy and a finer woven pattern for the cloth. Both textures tile
// in local coordinates so the patina follows the animated armour and scarf.
function grain(woven){
  const n=128,bytes=new Uint8Array(n*n*4);
  let seed=910331;
  const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=4*(y*n+x),u=x*2*PI/n,v=y*2*PI/n;
    const cloud=14*cos(3*u+1.6*sin(v))+9*cos(9*u+3*cos(v*3))+6*sin(13*v+sin(u*7));
    const fibers=14*sin(u*32)+13*cos(v*32)+9*sin((u+v)*20);
    const tint=197+cloud+(rand()-.5)*53+(woven?fibers:rand()<.035?-98:0);
    bytes[i]=bytes[i+1]=bytes[i+2]=Math.min(255,tint);
    bytes[i+3]=255;
  }
  if(!woven)for(let i=0;i<94;i++){
    const x=rand()*n,y=rand()*n,dir=rand()-.5,len=rand()*18;
    for(let j=0;j<len;j++){
      const k=4*((Math.floor(y+j)%n)*n+(Math.floor(x+dir*j)+n)%n);
      bytes[k]=bytes[k+1]=bytes[k+2]=i%3?116:252;
    }
  }
  const map=new THREE.DataTexture(bytes,n,n);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.magFilter=THREE.LinearFilter;
  map.minFilter=THREE.LinearMipmapLinearFilter;
  map.generateMipmaps=true;
  map.needsUpdate=true;
  return map;
}

function finishes(){
  const common={side:THREE.DoubleSide,vertexColors:true};
  const brocade=grain(true),alloy=grain(false);
  return {
    cloth:new THREE.MeshPhongMaterial({...common,map:brocade,bumpMap:brocade,bumpScale:.21,
      shininess:16,specular:0x2a2428}),
    plate:new THREE.MeshPhongMaterial({...common,map:alloy,bumpMap:alloy,bumpScale:.17,
      shininess:31,specular:0xbab5a5})
  };
}

// Batch the rigid parts at each joint. Smooth sections share edge normals,
// while the narrow beveled edges and gemstone facets remain sharp.
function sculpt(parent,material,build){
  const xyz=[],rgb=[],uv=[],color=new THREE.Color(),cloth=[],plate=[];
  const indices=c=>material.plate&&forged.has(c)?plate:cloth;
  function point(c,[x,y,z]){
    const i=xyz.length/3;
    color.setHex(c);
    xyz.push(x,y,z);
    rgb.push(color.r,color.g,color.b);
    uv.push((x+.4*z)/27,(y+.47*z)/27);
    return i;
  }
  function face(c,a,b,d,e){
    const i=point(c,a),tri=indices(c);
    point(c,b);point(c,d);
    tri.push(i,i+1,i+2);
    if(e){point(c,e);tri.push(i,i+2,i+3)}
  }
  function band(c,left,right){
    const tri=indices(c);
    for(let i=0;i<left.length;i++){
      const j=point(c,left[i]);
      point(c,right[i]);
      if(i)tri.push(j-2,j-1,j+1,j+1,j,j-2);
    }
  }
  function shell(c,rings){
    const tri=indices(c);
    let prev;
    for(const row of rings){
      const base=xyz.length/3;
      for(let j=0;j<row.length;j++){
        point(c,row[j]);
        const k=(j+1)%row.length;
        if(prev!==undefined)tri.push(prev+j,prev+k,base+k,base+k,base+j,prev+j);
      }
      prev=base;
    }
  }
  // Height, half-width, depth, x/z offset, slope, centre dip, fluting.
  function loft(c,sections,n=20){
    shell(c,sections.map(([y,w,d,x=0,z=0,tilt=0,dip=0,ribs=0])=>
      Array.from({length:n},(_,i)=>{
        const a=2*PI*i/n,k=1+ribs*cos(a*8);
        return [x+w*k*sin(a),y+tilt*sin(a)-dip*Math.max(0,cos(a))**4,z+d*k*cos(a)];
      })));
  }
  function bead(c,[x,y,z],r,aspect=1){
    loft(c,[[-1,0],[-.65,.76],[0,1],[.65,.76],[1,0]].map(([h,k])=>[y+h*r*aspect,k*r,k*r,x,z]),7);
  }
  function pipe(c,path,radius,n=6){
    let normal;
    shell(c,path.map((p,i)=>{
      const axis=new THREE.Vector3(...path[Math.min(path.length-1,i+1)])
        .sub(new THREE.Vector3(...path[Math.max(0,i-1)])).normalize();
      normal??=Math.abs(axis.y)>.91?new THREE.Vector3(1,0,0):up;
      const right=new THREE.Vector3().crossVectors(axis,normal).normalize();
      normal=new THREE.Vector3().crossVectors(right,axis).normalize();
      const r=typeof radius==='number'?radius:radius[i];
      return Array.from({length:n},(_,k)=>{
        const a=2*PI*k/n;
        return new THREE.Vector3(...p).addScaledVector(normal,r*cos(a)).addScaledVector(right,r*sin(a)).toArray();
      });
    }));
  }
  function chain(a,b,sag,n){
    for(let i=0;i<n;i++){
      const u=(i+.5)/n;
      const [x,y,z]=mix(a,b,u);
      const path=Array.from({length:9},(_,j)=>{
        const angle=j*PI/4,dx=1.35*cos(angle);
        return [x+dx,y-4*u*(1-u)*sag+.74*sin(angle),z+sin(PI*u)*3+(i%2 ? .54 : 0)*sin(angle)];
      });
      pipe(i%2?gold:brass,path,.29,4);
    }
  }
  function gem(c,x,y,z,w,h,d){
    const tip=[x,y,z+d],rim=[[x,y+h,z],[x+w,y,z],[x,y-h,z],[x-w,y,z]];
    rim.forEach((p,i)=>face(c,p,rim[(i+1)%4],tip));
  }
  build({face,band,loft,gem,pipe,bead,chain});
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(cloth.concat(plate));
  if(material.plate){
    geometry.addGroup(0,cloth.length,0);
    geometry.addGroup(cloth.length,plate.length,1);
    material=[material.cloth,material.plate];
  }
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,material);
  parent.add(mesh);
  return mesh;
}

function mask(head,lit,glow){
  sculpt(head,lit,({loft,face,band,gem,pipe,bead})=>{
    loft(midnight,[[-17,3,7],[-12,12,13],[1,15,15],[9,14,13],[14,11,10],[17,5,6],[18,0,0]],24);
    loft(iron,[[-1,15.3,14,0,-1,0,0,.03],[5,15,15,0,0,0,0,.03],[13,12,11],[17,7,6],[18,1,1]],32);
    for(const s of [-1,1]){
      const p=(x,y,z)=>[x*s,y,z];
      // Separate gilded vanes sweep backwards along the helmet.
      for(let i=0;i<6;i++){
        const base=p(10,-10+i*3.4,4);
        const tip=p(20+i*1.35,2+i*7.1,-3-i*1.5);
        const ridge=[base,p(14+i*.54,-5+i*4,8),p(17+i*1.35,-1+i*5,6),tip];
        const outside=[base,p(17+i*.65,-7+i*4,2),p(20+i*1.5,-1+i*5,1),tip];
        const inside=[base,p(13+i*.33,-2+i*4,4),p(15+i*1.16,1+i*5,2),tip];
        band(i%2?gold:brass,inside,ridge);
        band(bronze,ridge,outside);
        pipe(gold,ridge,[.44,.68,.42,.06],5);
        pipe(brass,outside,[.64,.8,.44,0],4);
      }
      const top=p(16,14,7),brow=p(7,4,16),nose=p(0,-3,19);
      const jaw=p(9,-10,12),chin=p(0,-20,17),cheek=p(14,-4,8);
      face(gold,top,brow,nose,p(0,2,17));
      face(brass,top,cheek,jaw,brow);
      face(gold,brow,jaw,chin,nose);
      face(bronze,cheek,p(11,-9,4),p(0,-16,10),chin);
      face(glint,nose,chin,p(0,-7,21));
      face(gold,top,p(15,9,10),brow,nose);
      band(brass,[p(0,1,18),p(6,7,15),top],[p(0,-1,18.5),p(6,5.4,15.8),p(15.7,13,8)]);
      pipe(gold,[nose,p(7,5,16.9),p(14,11,11),p(19,22,3)],[.9,1.3,1,.04]);
      pipe(brass,[p(1,2,18.8),p(6,9,14),p(11,12,10),p(10,16,6)],[.53,.61,.43,.06]);
      pipe(gold,[p(0,18,0),p(4,17,5),p(5,14,10),p(4,8,15.6)],[.48,.61,.41,.13]);
      pipe(iron,[p(1,-17,18),p(6,-13,15),p(13,-6,10),p(16,9,8)],[.58,1.1,1.1,.12]);
      for(let i=0;i<3;i++){
        const y=-14+i*2;
        pipe(bronze,[p(2.4,y-2,18.4),p(5,y+1,17),p(11,y+4,12.5)],[.47,.76,.16],5);
      }
      bead(brass,p(15,-3,3),3.7);
      bead(enamel,p(16,-3,6),2.1);
      pipe(gold,[p(16,-5,4),p(17,-10,5),p(16,-14,5)],.32,5);
      gem(gold,...p(16,-15,5),1.6,4,.9);
      // Deep sockets around angled, luminous slits.
      face(ink,p(2,-3,19),p(12,5,13),p(10,-3,14),p(5,-6,18));
      face(ink,p(2,-3,19),p(5,-6,18),p(2,-9,18.5));
      face(brass,p(10,-3.3,14.4),p(7,-10,14),p(8,-4.8,16.3));
      face(gold,p(0,-8,21),p(1,-5,20),chin);
      pipe(gold,[p(0,18,1),p(0,15.5,9),p(0,10,15)],[.68,.78,.62]);
    }
    gem(gold,0,7,15,3.8,6,1.8);
    gem(enamel,0,7,16,2.4,3.6,1.6);
  });
  sculpt(head,glow,({face,gem})=>{
    for(const s of [-1,1]){
      face(0xff4a08,[s*3,-3,19.5],[s*10.8,2.5,14.7],[s*9,-2.5,15.7],[s*6,-4.5,18.4]);
      face(0xffffb1,[s*4,-3,19.4],[s*9.4,.8,16.3],[s*8,-2,17.6],[s*6,-3.5,18.6]);
    }
    gem(0xffc644,0,7,17,1.5,2.4,1.2);
  });
  // Soft amber spill on the mask without a screen-space bloom pass.
  const halo=new THREE.MeshBasicMaterial({
    vertexColors:true,transparent:true,side:THREE.DoubleSide,depthWrite:false,
    toneMapped:false,blending:THREE.AdditiveBlending,forceSinglePass:true
  });
  const radiance=sculpt(head,halo,({face})=>{
    for(const s of [-1,1]){
      const rim=a=>[s*(6.7+8*cos(a)),-1.7+5*cos(a)+6*sin(a),23];
      for(let i=0;i<16;i++)face(0,[6.7*s,-1.7,23],rim(i*PI/8),rim((i+1)*PI/8));
    }
  });
  const colors=radiance.geometry.attributes.color;
  for(let i=0;i<colors.count;i+=3)colors.setXYZ(i,1,.11,.008);
  return halo;
}

function tunic(torso,lit,glow){
  sculpt(torso,lit,({loft,band,gem,face,bead,pipe,chain})=>{
    loft(coat,[[-6,18,14],[11,17,14],[30,23,15],[43,25,17],[50,19,12],[54,8,7]]);
    for(let i=0;i<4;i++){
      const y=10+i*5,w=19+i*1.35,d=15+i*1.39;
      loft(iron,[[y,w,d,0,0,0,6,.035],[y+5,w+.5,d+.6,0,0,0,6,.04],[y+9,w,d-.3,0,0,0,4,.02]],32);
      loft(i%2?bronze:brass,[[y,w+.3,d+.4,0,0,0,6,.035],[y+1,w+.6,d+.8,0,0,0,6,.035]],32);
    }
    loft(midnight,[[26,22,19,0,0,0,6,.04],[36,27,21,0,0,0,5,.05],[48,25,18],[53,20,16]],32);
    pipe(gold,[[0,8,17],[0,20,21],[0,31,23],[0,47,19]],[.16,1.3,1.5,.4]);
    for(const s of [-1,1]){
      const p=(x,y,z)=>[x*s,y,z];
      // Fanned lamellae meet in a point above the waist.
      for(let i=0;i<4;i++){
        const x=18+2.6*i,y=13+5.25*i;
        const spine=[p(1,y,21+1.3*i),p(10,y+5,18+1.7*i),p(x,y+15,13+i),p(x+1,y+20,10)];
        const ridge=spine.map(([x,y,z])=>[x,y+3.4,z+.9]);
        band(i%2?iron:steel,spine,ridge);
        pipe(i===3?gold:brass,spine,[.42,.84,.71,0]);
        for(let j=0;j<3;j++){
          const [a,b,c]=mix(spine[1],spine[2],.24+j*.24);
          bead(gold,[a,b+1.5,c+.58],.59);
        }
      }
      // Raised collar frames the mask behind the scarf.
      face(shadow,p(12,46,-7),p(27,65,-4),p(19,80,-5),p(2,64,-15));
      pipe(brass,[p(14,47,0),p(27,65,-4),p(19,80,-5),p(2,71,-12)],[1.2,1.1,.78,.26]);
      // Articulated, ribbed pauldrons with raised gold edging.
      for(let i=0;i<3;i++){
        const x=(30-2*i)*s,y=34+i*6,w=14+i,d=16+i*1.7;
        loft(i===1?midnight:iron,[[y-3,w-1,d-1,x,0,-3*s,3],
          [y,w+.6,d+.6,x,0,-3*s,3],[y+5,w,d,x,0,-3*s,2,.03],
          [y+10,w-3,d-3,x,0,-2*s,1,.04],[y+14,w-8,d-9,x,0,-s,0,.03],[y+15,0,0,x]],24);
        loft(i===1?brass:gold,[[y-.6,w+.6,d+1,x,0,-3*s,3],[y+.2,w+1,d+1.5,x,0,-3*s,3],
          [y+1.2,w+.9,d+1,x,0,-3*s,3]],24);
        for(let j=-1;j<3;j++){
          const a=j*.45;
          bead(brass,[x+s*w*sin(a),y+2-3*sin(a)-3*cos(a)**4,(d+1.4)*cos(a)],.88);
        }
      }
      for(let i=0;i<5;i++){
        const base=p(21+i,46+i,17-i*2),tip=p(48-i*2,48+i*5,-1-i*3);
        const keel=[base,p(30+i,50+i*2.35,20-2*i),p(40,52+i*3,11-i*3),tip];
        const bevel=keel.map(([x,y,z],j)=>[x,y+(j===1||j===2?3:0),z-1.6]);
        band(i%2?bronze:brass,keel,bevel);
        pipe(gold,keel,[1,1.1,.91,0]);
      }
      bead(bronze,p(24,46,19),5.2);
      bead(gold,p(24,46,21),4.4);
      bead(midnight,p(24,46,23),3.6);
      gem(glint,...p(24,46,26),2,3.8,1.2);
      chain(p(24,45,24),p(0,30,25),7,14);
      chain(p(24,45,24),p(0,30,25),4.2,13);
    }
    loft(hide,[[-2,23,18],[9,21,17,0,0,-2],[10,15,12]]);
    for(const y of [-2,8])loft(brass,[[y,23-y*.17,18.3,0,0,-2],[y+1,23-y*.17,18.3,0,0,-2]]);
    for(const s of [-1,1]){
      for(let i=1;i<=3;i++)bead(brass,[s*(6+i*4),3,18-i*i*.55],1.2);
      if(s>0)chain([18,0,13],[37,-29,14],13,22);
    }
    bead(bronze,[0,3,18],7.5);
    bead(gold,[0,3,20],6.4);
    bead(midnight,[0,3,22],5.5);
    gem(gold,0,3,26,4.2,7,1.9);
    gem(enamel,0,3,28,3,4,1.2);
    // The scarf folds over a high gorget.
    loft(fold,[[38,14,16,0,2],[49,23,21],[60,22,20],[64,16,15]],24);
    for(let i=0;i<4;i++){
      const y=43+i*4.55,dip=9-1.5*i,tilt=i<2?5:-4;
      loft(i===1?fold:saffron,[[y-1,18,18,1,2,tilt,dip],[y+1,22,21.5,1,2,tilt,dip,.025],
        [y+5,23,22,0,2,tilt,dip,.022],[y+8,19,18,0,1,tilt,dip],[y+9,13,14]],28);
      loft(sun,[[y+3,23,22,0,2,tilt,dip,.024],[y+3.65,23.2,22.4,0,2,tilt,dip,.024]],28);
    }
    gem(gold,0,31,25,7,11,3);
    gem(midnight,0,31,28,5.5,8,2);
    gem(brass,0,31,30,4.1,6,1);
  });
  sculpt(torso,glow,({gem})=>{
    gem(0xff7621,0,31,31,2.4,4.6,1);
    gem(0xffde81,0,31,32,1,2,.4);
  });
}

// A loose, double-folded streamer. Cache bind vertices so the wind never accumulates.
function streamer(torso,lit,short){
  const pivot=joint(torso,13,52,-7);
  const mesh=sculpt(pivot,lit,({band,face})=>{
    let prev;
    for(let j=0;j<=16;j++){
      const row=[],v=j/8-1;
      for(let i=0;i<=32;i++){
        const u=i/32,edge=1-.31*u**6;
        const x=u*(short?76:101)+(3*v+2*cos(j*2.7)+.9*sin(j*6.2))*u**5;
        const y=short?8*sin(5*u)-24*u:19*sin(4.1*u)-4*u;
        const fold=sin(u*8+v*6.7)+.54*cos(u*5+v*10);
        const twist=sin(u*5+.42)*.86;
        const w=v*(short?9:13)*edge;
        row.push([x,y+w*cos(twist)+fold*.5,2-10*u+w*sin(twist)+2*fold]);
      }
      if(prev){
        const c=j===2||j===15?gold:j===1||j===16?fold:j%6===1?sun:short?0x9d440d:saffron;
        band(c,prev,row);
        const [x,y,z]=row.at(-1),length=2.3+4*cos(j*2.2)**2;
        face(c,row.at(-1),prev.at(-1),[x+length,y-1-length*.3,z-1]);
      }
      prev=row;
    }
  });
  const geo=mesh.geometry, pos=geo.attributes.position,rest=pos.array.slice();
  pos.setUsage(THREE.DynamicDrawUsage);
  return (t,speed)=>{
    for(let i=0;i<rest.length;i+=3){
      const x=rest[i],u=x/95,phase=4.4*t-.093*x+(short?1:0);
      pos.array[i+1]=rest[i+1]+u*(speed*15+sin(phase)*9+cos(.4*phase)*3);
      pos.array[i+2]=rest[i+2]+u*(sin(phase*.86)*11+sin(phase*1.35+rest[i+1]*.08)*3);
    }
    pos.needsUpdate=true;
    geo.computeVertexNormals();
  };
}

function tails(body,lit,s){
  const skirt=joint(body,0,85,0);
  sculpt(skirt,lit,({band,face,gem,pipe,bead})=>{
    const p=(x,y,z)=>[x*s,y,z];
    // Indigo lining and a long, overlapping swallowtail behind each leg.
    const lining=[p(-1,0,-12),p(-1,-17,-17),p(1,-36,-20),p(3,-60,-25)];
    const mid=[p(10,0,-11),p(21,-16,-20),p(25,-35,-26),p(39,-54,-35)];
    const side=[p(16,0,1),p(28,-14,-4),p(49,-22,-10),p(64,-49,-18)];
    band(shadow,lining,mid);
    band(ink,mid,side);
    band(brass,lining,lining.map(([x,y,z])=>[x+1.5*s,y,z+.5]));
    band(coat,side,mid.map(([x,y,z])=>[x+4*s,y,z+1]));
    let prev;
    for(let i=0;i<=14;i++){
      const u=i/14,x=67*u,y=-71+28*u+4*cos(i*3),z=-29+7*sin(1.9*i);
      const row=[p(u*16,0,-12),p(.56*x,-24,z*.73),p(.79*x,-42+9*u,z),p(x,y,z-8)];
      const c=i%4===0?shadow:i%4===1?coat:ink;
      if(prev){
        band(c,prev,row);
        face(c,prev[3],row[3],p(x+1,y-7*sin(i*2)**2,z-9));
      }
      prev=row;
    }
    // Curved front lapel and embroidered hems. Each row is a quadratic cloth section.
    const outside=[p(19,1,1),p(32,-9,-1),p(52,-12,-2),p(68,-17,0),p(75,-24,3),p(78,-47,8)];
    const ridge=[p(18,1,15),p(31,-7,26),p(42,-14,31),p(61,-22,27),p(73,-31,22),p(78,-47,12)];
    const inside=[p(3,0,17),p(14,-13,32),p(29,-25,42),p(47,-36,31),p(64,-39,23),p(78,-47,10)];
    band(coat,outside,[p(17,0,-6),p(28,-12,-12),p(42,-21,-14),p(59,-33,-13),p(64,-49,-18),p(78,-47,9)]);
    const curve=(u,v)=>{
      const i=Math.min(4,Math.floor(u));
      const point=row=>mix(row[i],row[i+1],u-i);
      const pos=mix(mix(point(inside),point(ridge),v),mix(point(ridge),point(outside),v),v);
      const pleat=sin(u*PI/5)*cos(3*v*PI+u*.44);
      pos[1]+=pleat*1.7;
      pos[2]+=pleat*3;
      return pos;
    };
    const line=v=>Array.from({length:21},(_,i)=>curve(i/4,v));
    const seams=[0,.025,.085,.11,.21,.32,.49,.63,.74,.85,.94,.98,1];
    [brass,shadow,gold,coat,silk,coat,coat,silk,shadow,coat,shadow,brass].forEach((c,i)=>band(c,line(seams[i]),line(seams[i+1])));
    const stitch=(points,c=gold,width=.065)=>{
      const cord=(offset)=>points.map(([u,v])=>{
        const [x,y,z]=curve(u,v+offset);
        return [x,y,z+1.2];
      });
      band(c,cord(0),cord(width));
    };
    stitch([[1,.12],[2,.13],[3,.12],[4,.13],[4.8,.22]],brass,.036);
    stitch([[2.6,.24],[3.3,.57],[3.96,.29],[3.3,.16],[2.6,.24]]);
    stitch([[3.3,.56],[3.8,.66],[4.7,.34],[3.95,.36]]);
    for(let i=0;i<10;i++){
      const u=1.5+i*.23;
      const start=curve(u,.19),tip=curve(u+.32,.42+.14*sin(i*.57));
      start[2]+=1.1;tip[2]+=1.4;
      pipe(brass,[start,tip],[.61,.12],4);
      bead(gold,start,.53);
    }
    gem(glint,...curve(3.3,.34),2.5,2,1.8);
    face(gold,p(5,-1,19),p(19,-6,27),p(26,-11,30),p(15,-9,28));
    face(hide,p(4,-1,20),p(19,-5,28),p(26,-10,30.5),p(15,-8,29));
    gem(gold,...p(16,-6,30),1.9,2,1.3);
    if(s>0){
      band(coat,[[0,0,14],[-9,-13,19],[-6,-35,26],[4,-55,21]],[[8,0,15],[8,-13,20],[10,-28,28],[4,-55,21]]);
      band(brass,[[0,0,15],[-9,-13,19],[-6,-35,26],[4,-55,21]],[[2,0,15],[-7,-13,20],[-4,-35,27],[4,-55,21]]);
      gem(gold,2,-23,25,5,9,2);
      gem(ink,2,-23,27,3,6,2);
      gem(glint,2,-23,29,1,3,1);
      for(const sign of [-1,1]){
        pipe(brass,[[2,-6,20],[2+6*sign,-16,26],[2+7*sign,-25,27],[2,-43,26]],[.44,.55,.72,.16]);
        pipe(gold,[[2+sign*3,-30,29],[2+sign*4,-34,29],[2,-41,28]],[.4,.51,.1]);
      }
    }
  });
  return skirt;
}

// Each limb is modelled from the distal joint upward, then fitted between its endpoints.
function limb(parent,lit,length,build){
  const bone=joint(parent),axis=new THREE.Vector3();
  sculpt(bone,lit,build);
  return (a,b)=>{
    bone.position.copy(a);
    axis.subVectors(b,a);
    bone.scale.y=axis.length()/length;
    bone.quaternion.setFromUnitVectors(up,axis.normalize());
  };
}

function leg(body,lit,s){
  const ankle=new THREE.Vector3(50*s,9,-21*s);
  const knee=new THREE.Vector3(),hip=new THREE.Vector3();
  const boot=joint(body,ankle.x,0,ankle.z);
  boot.rotation.y=s<0?-.32:.87;
  sculpt(boot,lit,({loft,gem,pipe})=>{
    loft(ink,[[0,7,16,0,5],[2,8,17,0,5],[3.5,8,17,0,5]]);
    loft(hide,[[3,8.2,17.2,0,5],[6,8,16,0,5],[10,7,11,0,1],[15,6.8,7],[16,0,0]]);
    loft(brass,[[3,8.3,17.4,0,5],[4,8.3,17.4,0,5]]);
    loft(midnight,[[4,8.3,10,0,13],[7,7,8,0,12],[9,4,5,0,9],[10,0,0,0,10]]);
    for(let i=0;i<3;i++){
      const y=4+i*2,z=15-i*3;
      loft(iron,[[y,8.2,9.5,0,z],[y+2,8,9,0,z],[y+4,6.6,6,0,z-2],[y+5,0,0,0,z-3]]);
      loft(i?bronze:brass,[[y,8.4,9.8,0,z],[y+.96,8.3,9.7,0,z]]);
    }
    pipe(brass,[[-7,6,4],[0,11,14],[7,6,4]],[.68,.97,.68]);
    gem(gold,0,11,11,3.8,4,2);
    gem(ink,0,11,13,2.1,2.6,1);
  });
  const shin=limb(body,lit,40,({loft,band,gem,face,bead,pipe})=>{
    loft(hide,[[0,6.8,7],[8,6,7],[20,8,9],[32,9,9],[39,8,7]]);
    loft(iron,[[3,8,8,0,0,0,1.5,.04],[11,8,9,0,0,0,2,.04],
      [27,11,11,0,0,0,1,.04],[35,10,10],[40,9,9]],24);
    bead(midnight,[0,38,3],10.9,.94);
    for(const y of [5,10,31]){
      const r=y===31?11:8.45;
      loft(y===10?brass:gold,[[y,r,r+1],[y+1.5,r+.22,r+1.1],[y+2,r-.4,r+.5]]);
    }
    for(const sign of [-1,1]){
      const p=(x,y,z)=>[x*sign,y,z];
      face(steel,p(0,6,10),p(6,23,9),p(9,32,8),p(0,28,12.5));
      pipe(brass,[p(0,6,10),p(1,17,11),p(4,26,12)],[.45,.75,.22]);
      face(iron,p(0,23,13),p(0,37,16),p(10,37,9));
      face(steel,p(0,37,16),p(0,47,10.5),p(10,37,9));
      band(gold,[p(0,47,11),p(10,37,9),p(0,23,13.7)],[p(0,44,13),p(8,37,11.3),p(0,26,14.4)]);
      pipe(steel,[p(7,33,8),p(11,39,7),p(14,46,1)],[3.1,2.4,0]);
      pipe(brass,[p(7,33,10.5),p(11,39,9.6),p(14,46,1)],[.7,1,0]);
      bead(brass,p(8,37,11),1.04);
    }
    gem(gold,0,36,16,3,6,1);
    gem(enamel,0,36,17,1.9,4,1);
  });
  const thigh=limb(body,lit,45,({loft,bead})=>{
    loft(ink,[[-9,0,0],[-5,8,8],[3,11,11],[11,12,13],[28,13,13],[43,9,10],[50,0,0]]);
    loft(shadow,[[6,11,11],[11,13,14],[16,12,13],[28,13,13],[43,10,11]]);
    for(let i=0;i<3;i++){
      const y=6+i*5,w=12.4+i*.62;
      loft(i===1?midnight:iron,[[y,w,w+2,0,0,1,2],[y+2,w+.6,w+2.6,0,0,1,1],[y+7,w,w+2]]);
      loft(i===2?bronze:steel,[[y,w+.5,w+2.2,0,0,1,2],[y+1,w+.78,w+2.6,0,0,1,2]]);
    }
    loft(hide,[[20,14.3,16,0,0,2],[25,14.4,16,0,0,2]]);
    loft(brass,[[20,14.6,16.3,0,0,2],[21,14.7,16.2,0,0,2]]);
    for(let i=-1;i<=1;i++)bead(brass,[5*i,22.5,16-i*i],.96);
  });
  return (x,y,z)=>{
    hip.set(x+8*s,y,z);
    knee.set(34*s+.5*x,46+.46*(y-85),13-17*s-.45*(y-85));
    shin(ankle,knee);
    thigh(knee,hip);
  };
}

function arm(torso,lit,glow,s){
  const shoulder=new THREE.Vector3(21*s,42,0);
  const elbow=new THREE.Vector3(),wrist=new THREE.Vector3();
  const sleeve=limb(torso,lit,30,({loft,face,bead})=>{
    loft(shadow,[[-6,0,0],[-2,7,7],[8,9,9],[21,11,11],[30,11,11],[37,0,0]]);
    loft(coat,[[6,9,9],[11,10,10],[20,12,12],[29,12,12],[34,10,10],[37,0,0]]);
    loft(silk,[[16,13,13],[28,14,14],[35,10,11],[38,0,0]]);
    for(const [y,r] of [[4,9],[15,13],[28,14]]){
      loft(y===4?brass:gold,[[y,r+1,r+1],[y+1.8,r+1,r+1],[y+2.5,r,r]]);
    }
    face(edge,[-6,27,12],[0,18,14],[6,27,12],[0,23,15]);
    face(gold,[-4,27,13],[0,23,15],[4,27,13],[0,24,16]);
    bead(iron,[0,0,0],9.2);
    for(let i=0;i<3;i++){
      const y=6+i*4,r=10.4+i*1.1;
      loft(i%2?midnight:iron,[[y,r,r,0,0,0,1.4],[y+3,r+.4,r+.6],[y+5,r,r]]);
      loft(brass,[[y,r+.32,r+.35,0,0,0,1.4],[y+.8,r+.46,r+.55,0,0,0,1.4]]);
    }
  });
  const guard=limb(torso,lit,29,({loft,gem,band,pipe,bead})=>{
    loft(ink,[[-2,5,5],[4,5,5],[22,8,8],[29,8,8],[31,0,0]]);
    loft(iron,[[2,6,6],[9,7,7,0,0,0,0,.03],[21,9,9,0,0,0,0,.03],[25,8,8]],24);
    for(const [y,r] of [[0,6.6],[5,7],[22,9.5]]){
      loft(gold,[[y,r,r],[y+2,r,r],[y+3,r-.7,r-.7]]);
    }
    band(midnight,[[-5,6,5],[-7,19,6],[0,27,9]],[[5,6,5],[7,19,6],[0,27,9]]);
    for(const sign of [-1,1]){
      pipe(brass,[[0,5,7],[7*sign,18,6.5],[0,27,9]],[.44,.95,.53]);
      pipe(steel,[[6*sign,13,3],[10*sign,22,3],[13*sign,33,0]],[1.7,2.3,0]);
      bead(gold,[7*sign,18,7],1.2);
    }
    gem(gold,0,15,8.5,5,9,2);
    gem(ink,0,15,10,3.8,7,1);
  });
  const palm=joint(torso);
  sculpt(palm,lit,({loft,gem,pipe,bead})=>{
    loft(ink,[[-3,4,3],[2,5,3],[9,6,3],[12,4,2],[13,0,0]]);
    loft(brass,[[0,5.5,4],[1.6,5.6,4]]);
    gem(gold,0,6,2.8,4,5,1.5);
    gem(hide,0,6,4,3,3.5,1);
    const fingers=[[-4.5,-8,7],[-1.5,-3,10],[1.5,3,10],[4.5,8,9]];
    for(const [x,tip,h] of fingers){
      const m=(x+tip)*.5;
      loft(iron,[[9,1.7,2,x],[11,1.6,1.9,x],[10+h*.55,1.45,1.6,m,1.5],[10+h,1.1,1.25,tip,3],[11+h,0,0,tip,3.4]],8);
      loft(brass,[[10,1.8,2,x],[11.3,1.7,2,x]]);
      bead(brass,[m,10+h*.55,1.5],1.62,.65);
      pipe(gold,[[tip,9+h,3],[tip,11+h,3.2],[tip,13+h,4]],[1.22,1,0]);
    }
    loft(hide,[[2,1,1,3],[4,2.6,2.5,5,1],[6,2.3,2,9,2],[8,1.6,1.6,11,4],[9,0,0,12,5]],7);
  });
  sculpt(palm,glow,({gem})=>gem(0xffc654,0,6,5,2,2.5,1));
  const marker=joint(torso);
  return {
    marker,
    move(ex,ey,ez,wx,wy,wz,pitch,yaw,roll){
      elbow.set(ex,ey,ez);
      wrist.set(wx,wy,wz);
      sleeve(elbow,shoulder);
      guard(wrist,elbow);
      palm.position.copy(wrist);
      palm.rotation.set(pitch,yaw,roll,'ZXY');
      marker.position.set(0,7,0).applyQuaternion(palm.quaternion).add(wrist);
      marker.position.y+=10;
      marker.position.z+=6;
    }
  };
}

export function makeWarden(){
  const root=new THREE.Group(),body=joint(root);
  body.scale.setScalar(.01);
  const lit=finishes();
  const glow=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  const torso=joint(body),head=joint(torso,0,77,5);
  tunic(torso,lit,glow);
  const halo=mask(head,lit,glow);
  const lead=arm(torso,lit,glow,-1),rear=arm(torso,lit,glow,1);
  const left=leg(body,lit,-1),right=leg(body,lit,1);
  const front=tails(body,lit,-1),back=tails(body,lit,1);
  const scarf=streamer(torso,lit,false),knot=streamer(torso,lit,true);

  function animate(t,{charge=0,cast=0,hit=0,dead=0,rage=false,progress=0}={}){
    const breath=sin(t*2.4)+(rage ? .25*sin(t*4.8) : 0);
    // The combat simulation keeps the projectile fully charged during flight.
    if(progress>0)charge=0;
    // Reach full extension at release so the projectile starts on the same
    // point of the palm as the last frame of the charging effect.
    const strike=Math.max(THREE.MathUtils.smoothstep(charge,.85,1),THREE.MathUtils.smoothstep(cast,0,1));
    charge=THREE.MathUtils.smoothstep(charge,0,.85)*(1-strike);
    const fall=dead*dead*(3-2*dead);
    const sway=2.4*sin(1.7*t)+5*charge-7*strike+5*hit;
    const hips=85+1.6*breath-4*charge-5*strike+3*hit-44*fall;
    const shift=-4*charge+5*strike-6*hit;
    left(sway,hips,shift);
    right(sway,hips,shift);
    torso.position.set(sway,hips,shift);
    const twist=.22+.04*sin(t*1.6)-.24*charge+.09*strike+.18*hit;
    torso.rotation.set(.13+.02*breath-.12*charge+.05*strike-.39*hit+.99*fall,twist,
      .07+.02*breath-.07*charge+.08*strike-.21*hit-.45*fall,'YXZ');
    head.rotation.set(.04+.09*charge-.08*hit+.52*fall,-twist-.05,-.08+.05*sin(2*t)-.2*charge+.28*hit,'YXZ');
    lead.move(-39-4*charge+6*strike,22+10*charge+18*strike,14-7*charge+14*strike,
      -51-6*charge+8*strike-3*hit,31+24*charge+17*strike+3*breath-40*fall,36-11*charge+21*strike,
      .88-.12*charge-.91*strike,-.43,.57+.2*charge-.12*strike);
    lead.marker.position.y-=8*strike;
    lead.marker.position.z+=5*strike;
    rear.move(42-8*charge,23+charge*4,-3+16*charge,66-32*charge+5*strike,
      10-2*breath+18*charge+14*hit-11*fall,-12+45*charge,2.4-.8*charge,-.18,-.97+.19*breath+.55*charge);
    for(const panel of [front,back]){
      panel.position.copy(torso.position);
      panel.scale.y=1-.4*fall;
      panel.rotation.set(-.03-.08*strike,-.03*breath+.04*charge,
        (panel===front?-1:1)*(.04+.04*sin(t*3)+.13*strike+.16*fall));
    }
    scarf(t,strike+.33*charge);
    knot(t+.37,strike+.33*charge);
    lit.plate.emissive.setRGB(.43*hit+(rage ? .042 : 0),.105*hit,.035*hit);
    lit.cloth.emissive.copy(lit.plate.emissive);
    glow.color.setRGB(1,rage ? .32 : 1,rage ? .17 : 1);
    halo.color.setRGB(1,rage ? .24 : 1,1);
    halo.opacity=.67+.20*charge+.07*breath;
    body.scale.setScalar(.01*(1-Math.max(0,dead-.6)**2*6.25));
    body.visible=dead<1;
  }
  animate(0);
  return {root,hand:lead.marker,animate};
}
