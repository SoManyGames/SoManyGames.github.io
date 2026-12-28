import * as THREE from '../face-racing/vendor/three.module.min.js';

const ink=0x100f21, shadow=0x19142f, coat=0x302b56, silk=0x423c75, edge=0x655a96;
const hide=0x39212c, brass=0xa55d24, gold=0xefab44, glint=0xffdf8d;
const saffron=0xf59713, fold=0xb84c0b, sun=0xffc333;
const {sin,cos,PI}=Math;
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const up=new THREE.Vector3(0,1,0);

function joint(parent,x=0,y=0,z=0){
  const o=new THREE.Group();
  o.position.set(x,y,z);
  parent.add(o);
  return o;
}

// Keep all the facets, seams and inlays on each rigid part in one draw call.
function sculpt(parent,material,build){
  const xyz=[],rgb=[],color=new THREE.Color();
  function face(c,a,b,d,e){
    color.setHex(c);
    xyz.push(...a,...b,...d);
    for(let i=0;i<3;i++)rgb.push(color.r,color.g,color.b);
    if(e)face(c,a,d,e);
  }
  function band(c,left,right){
    for(let i=1;i<left.length;i++)face(c,left[i-1],right[i-1],right[i],left[i]);
  }
  // Cross sections: height, half-width, depth, optional x/z offset, lateral slope.
  function loft(c,sections,n=12){
    let prev;
    for(const [y,w,d,x=0,z=0,tilt=0] of sections){
      const row=[];
      for(let j=0;j<=n;j++){
        const a=j*2*PI/n;
        row.push([x+w*sin(a),y+tilt*sin(a),z+d*cos(a)]);
      }
      if(prev)band(c,prev,row);
      prev=row;
    }
  }
  function gem(c,x,y,z,w,h,d){
    const tip=[x,y,z+d],rim=[[x,y+h,z],[x+w,y,z],[x,y-h,z],[x-w,y,z]];
    rim.forEach((p,i)=>face(c,p,rim[(i+1)%4],tip));
  }
  build({face,band,loft,gem});
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  geometry.computeVertexNormals();
  const mesh=new THREE.Mesh(geometry,material);
  parent.add(mesh);
  return mesh;
}

function mask(head,lit,glow){
  sculpt(head,lit,({loft,face,band,gem})=>{
    loft(shadow,[[-15,0,0],[-10,12,12],[3,15,14],[10,13,12],[15,8,7],[17,0,0]],16);
    for(const s of [-1,1]){
      const p=(x,y,z)=>[x*s,y,z];
      // Swept gold pinions, each with a separate bevel and spine.
      for(let i=0;i<4;i++){
        const base=p(10,-5+i*4,4);
        const tip=p(21+i*2,8+i*10,-2-i*1.5);
        const keel=p(16+i,1+i*6,7);
        const side=p(19+i*1.6,1+i*6,3);
        face(gold,base,keel,tip,p(12+i,5+i*6,5));
        face(brass,base,side,tip,keel);
        face(glint,base,p(16.8+i,1+i*6,7),tip,keel);
      }
      const top=p(16,14,7),brow=p(7,4,16),nose=p(0,-3,19);
      const jaw=p(9,-10,12),chin=p(0,-19,16),cheek=p(14,-4,8);
      face(0xfff0cc,top,brow,nose,p(0,2,17));
      face(0xfaf3ec,top,cheek,jaw,brow);
      face(0xede2d7,brow,jaw,chin,nose);
      face(0xb2a19e,cheek,p(11,-9,4),p(0,-16,10),chin);
      face(0xfffbec,nose,chin,p(0,-7,21));
      face(brass,top,p(15,9,10),brow,nose);
      band(gold,[p(0,1,18),p(6,7,15),top],[p(0,-1,18.5),p(6,5.4,15.8),p(15.7,13,8)]);
      // Deep sockets around angled, luminous slits.
      face(ink,p(2,-3,19),p(12,5,13),p(10,-3,14),p(5,-6,18));
      face(ink,p(2,-3,19),p(5,-6,18),p(2,-9,18.5));
      face(gold,p(10,-3.3,14.4),p(7,-10,14),p(8,-4.8,16.3));
      face(brass,p(0,-8,21),p(1,-5,20),chin);
      band(gold,[p(0,17.4,1),p(0,15.3,8),p(0,10,14)],[p(.5,17.4,1),p(.5,15.3,8),p(.5,10,14)]);
    }
    gem(gold,0,7,15,3.8,5,1.8);
    gem(ink,0,7,16,2.4,3.6,1.6);
  });
  sculpt(head,glow,({face,gem})=>{
    for(const s of [-1,1]){
      face(0xff8411,[s*3,-3,19.5],[s*10.8,2.5,14.7],[s*9,-2.5,15.7],[s*6,-4.5,18.4]);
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
  for(let i=0;i<colors.count;i+=3)colors.setXYZ(i,1,.23,.012);
  return halo;
}

function tunic(torso,lit,glow){
  sculpt(torso,lit,({loft,band,gem,face})=>{
    loft(coat,[[-6,18,14],[11,15,12],[30,22,14],[43,24,15],[50,19,12],[54,8,7]]);
    for(const s of [-1,1]){
      const p=(x,y,z)=>[x*s,y,z];
      const lapel=[p(21,43,9),p(10,27,15),p(-4,7,13)];
      const seam=[p(15,45,13),p(4,28,16),p(-8,11,13)];
      band(s>0?silk:shadow,lapel,seam);
      band(gold,lapel,lapel.map(([x,y,z])=>[x-1*s,y,z+.5]));
      band(brass,[p(5,13,13),p(13,20,11),p(18,25,8)],[p(5,15,13),p(13,21,11),p(18,28,8)]);
      // Raised collar frames the mask behind the scarf.
      face(shadow,p(12,46,-7),p(23,61,-4),p(15,77,-5),p(2,64,-15));
      band(gold,[p(23,61,-4),p(15,77,-5),p(2,69,-12)],[p(21,62,-3),p(15,75,-4),p(2,67,-11)]);
      // Two rows of gold binding on each shoulder.
      const rim=[p(12,51,14),p(23,57,9),p(32,54,9),p(41,42,6)];
      const flange=[p(17,41,17),p(23,44,16),p(32,42,15),p(41,39,9)];
      band(shadow,rim,flange);
      for(const row of [rim,flange])band(gold,row,row.map(([x,y,z])=>[x,y+1.5,z+.75]));
      band(brass,rim,rim.map(([x,y])=>[x,y-1,-9]));
      gem(gold,...p(26,49,15),4,5,2);
      gem(coat,...p(26,49,17),2.5,3,1);
    }
    loft(hide,[[-2,21,15],[9,18,14,0,0,-2],[10,14,11]]);
    for(const y of [-2,8])loft(brass,[[y,21-y*.27,15.4,0,0,-2],[y+1,21-y*.27,15.4,0,0,-2]]);
    gem(gold,0,4,14,8,8,2);
    gem(ink,0,4,16,5.8,6,2);
    loft(fold,[[38,14,15,0,2],[49,23,20],[60,22,19],[63,16,14]],16);
    loft(saffron,[[33,2,2,4,16],[42,18,18,2,3,6],[52,23,20,0,2,4],[55,21,18,0,1,4]],16);
    loft(fold,[[41,9,14,2,6,-5],[50,22,21,0,1,-6],[55,21,18,0,1,-5]],16);
    loft(saffron,[[45,16,18,2,3,-4],[52,23,21,0,1,-5],[59,21,19,0,0,-4],[62,14,14]],16);
    face(sun,[-17,50,16],[-10,43,20],[4,35,19],[-6,40,20]);
    face(sun,[-17,58,16],[-6,50,22],[10,47,21],[-7,49,22]);
    gem(gold,17,47,14,5,7,4);
  });
  sculpt(torso,glow,({gem})=>gem(0xffb12d,0,4,18,3.2,4,1.3));
}

// A loose, double-folded streamer. Cache bind vertices so the wind never accumulates.
function streamer(torso,lit,short){
  const pivot=joint(torso,13,52,-7);
  const mesh=sculpt(pivot,lit,({band})=>{
    const a=[],b=[],c=[],d=[];
    for(let i=0;i<=22;i++){
      const u=i/22,x=u*(short?62:93),y=short?6*sin(5*u)-20*u:17*sin(3.9*u)-4*u;
      const w=(short?7:10)*(1-.85*u**6);
      a.push([x,y+w,-8*u]);
      b.push([x+u*2,y+2,4-7*u]);
      c.push([x+u*4,y-w,-5*u]);
      d.push([x+u*4,y-w+1,1-5*u]);
    }
    band(short?fold:sun,a,b);
    band(saffron,b,c);
    band(glint,c,d);
  });
  const geo=mesh.geometry, pos=geo.attributes.position,rest=pos.array.slice();
  return (t,speed)=>{
    for(let i=0;i<rest.length;i+=3){
      const x=rest[i],u=x/90,phase=5*t-.09*x+(short?1:0);
      pos.array[i+1]=rest[i+1]+u*(speed*14+sin(phase)*10+cos(.4*phase)*3);
      pos.array[i+2]=rest[i+2]+u*sin(phase*.86)*10;
    }
    pos.needsUpdate=true;
    geo.computeVertexNormals();
  };
}

function tails(body,lit,s){
  const skirt=joint(body,0,85,0);
  sculpt(skirt,lit,({band,face,gem})=>{
    const p=(x,y,z)=>[x*s,y,z];
    // Indigo lining and a long, overlapping swallowtail behind each leg.
    const lining=[p(-1,0,-12),p(-1,-17,-17),p(1,-36,-20),p(3,-60,-25)];
    const mid=[p(10,0,-11),p(21,-16,-20),p(25,-35,-26),p(39,-54,-35)];
    const side=[p(16,0,1),p(28,-14,-4),p(49,-22,-10),p(64,-49,-18)];
    band(shadow,lining,mid);
    band(ink,mid,side);
    band(brass,lining,lining.map(([x,y,z])=>[x+1.5*s,y,z+.5]));
    band(coat,side,mid.map(([x,y,z])=>[x+4*s,y,z+1]));
    // Curved front lapel and embroidered hems. Each row is a quadratic cloth section.
    const outside=[p(19,1,1),p(32,-9,-1),p(52,-12,-2),p(68,-17,0),p(75,-24,3),p(78,-47,8)];
    const ridge=[p(18,1,15),p(31,-7,26),p(42,-14,31),p(61,-22,27),p(73,-31,22),p(78,-47,12)];
    const inside=[p(3,0,17),p(14,-13,32),p(29,-25,42),p(47,-36,31),p(64,-39,23),p(78,-47,10)];
    band(coat,outside,[p(17,0,-6),p(28,-12,-12),p(42,-21,-14),p(59,-33,-13),p(64,-49,-18),p(78,-47,9)]);
    const curve=(u,v)=>{
      const i=Math.min(4,Math.floor(u));
      const point=row=>mix(row[i],row[i+1],u-i);
      return mix(mix(point(inside),point(ridge),v),mix(point(ridge),point(outside),v),v);
    };
    const line=v=>inside.map((_,i)=>curve(i,v));
    const seams=[0,.05,.22,.46,.66,.9,.98,1];
    [gold,coat,silk,coat,shadow,coat,brass].forEach((c,i)=>band(c,line(seams[i]),line(seams[i+1])));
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
    gem(glint,...curve(3.3,.34),2.5,2,.8);
    face(gold,p(5,-1,19),p(19,-6,27),p(26,-11,30),p(15,-9,28));
    face(hide,p(4,-1,20),p(19,-5,28),p(26,-10,30.5),p(15,-8,29));
    gem(gold,...p(16,-6,30),1.9,2,1.3);
    if(s>0){
      band(coat,[[0,0,14],[-9,-13,19],[-6,-35,26],[4,-55,21]],[[8,0,15],[8,-13,20],[10,-28,28],[4,-55,21]]);
      band(brass,[[0,0,15],[-9,-13,19],[-6,-35,26],[4,-55,21]],[[2,0,15],[-7,-13,20],[-4,-35,27],[4,-55,21]]);
      gem(gold,2,-23,25,5,9,2);
      gem(ink,2,-23,27,3,6,2);
      gem(glint,2,-23,29,1,3,1);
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
  sculpt(boot,lit,({loft,gem})=>{
    loft(ink,[[0,7,16,0,5],[2,8,17,0,5],[3.5,8,17,0,5]]);
    loft(hide,[[3,8.2,17.2,0,5],[6,8,16,0,5],[10,7,11,0,1],[15,6.8,7],[16,0,0]]);
    loft(brass,[[3,8.3,17.4,0,5],[4,8.3,17.4,0,5]]);
    loft(shadow,[[4,8.3,10,0,13],[7,7,8,0,12],[9,4,5,0,9],[10,0,0,0,10]]);
    gem(gold,0,11,11,3.8,4,2);
    gem(ink,0,11,13,2.1,2.6,1);
  });
  const shin=limb(body,lit,40,({loft,band,gem,face})=>{
    loft(hide,[[0,6.8,7],[8,6,7],[20,8,9],[32,9,9],[39,8,7]]);
    loft(shadow,[[5,7,8],[9,7.3,8],[27,10,10],[34,10,10]]);
    for(const y of [5,10,31]){
      const r=y===31?10.4:7.7;
      loft(y===10?brass:gold,[[y,r,r+.5],[y+1.5,r,r+.5]]);
    }
    for(const sign of [-1,1]){
      const p=(x,y,z)=>[x*sign,y,z];
      face(coat,p(0,6,9),p(6,23,8),p(9,32,7),p(0,28,12));
      face(brass,p(0,6,9),p(0,28,12),p(1,28,12));
      face(hide,p(0,23,12),p(0,37,14),p(10,37,7));
      face(shadow,p(0,37,14),p(0,46,9.5),p(10,37,7));
      band(gold,[p(0,46,10),p(10,37,8),p(0,23,12.5)],[p(0,43,12),p(8,37,9.5),p(0,26,13)]);
    }
    gem(gold,0,36,14,2,4,1);
  });
  const thigh=limb(body,lit,45,({loft})=>{
    loft(ink,[[-9,0,0],[-5,8,8],[3,11,11],[11,12,13],[28,13,13],[43,9,10],[50,0,0]]);
    loft(shadow,[[6,11,11],[11,13,14],[16,12,13],[28,13,13],[43,10,11]]);
    loft(hide,[[20,13.8,14,0,0,2],[24,14.4,14.5,0,0,2]]);
    loft(brass,[[20,13.9,14.2,0,0,2],[21,14,14.2,0,0,2]]);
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
  const sleeve=limb(torso,lit,30,({loft,face})=>{
    loft(shadow,[[-6,0,0],[-2,7,7],[8,9,9],[21,11,11],[30,11,11],[37,0,0]]);
    loft(coat,[[6,9,9],[11,10,10],[20,12,12],[29,12,12],[34,10,10],[37,0,0]]);
    loft(silk,[[16,13,13],[28,14,14],[35,10,11],[38,0,0]]);
    for(const [y,r] of [[4,9],[15,13],[28,14]]){
      loft(y===4?brass:gold,[[y,r+1,r+1],[y+1.8,r+1,r+1],[y+2.5,r,r]]);
    }
    face(edge,[-6,27,12],[0,18,14],[6,27,12],[0,23,15]);
    face(gold,[-4,27,13],[0,23,15],[4,27,13],[0,24,16]);
  });
  const guard=limb(torso,lit,29,({loft,gem,band})=>{
    loft(ink,[[-2,5,5],[4,5,5],[22,8,8],[29,8,8],[31,0,0]]);
    loft(hide,[[2,6,6],[9,6.5,6.5],[21,9,9],[25,8,8]]);
    for(const [y,r] of [[0,6.6],[5,7],[22,9.5]]){
      loft(gold,[[y,r,r],[y+2,r,r],[y+3,r-.7,r-.7]]);
    }
    band(coat,[[-5,6,5],[-7,19,6],[0,27,9]],[[5,6,5],[7,19,6],[0,27,9]]);
    gem(gold,0,15,8.5,5,9,2);
    gem(ink,0,15,10,3.8,7,1);
  });
  const palm=joint(torso);
  sculpt(palm,lit,({loft,gem})=>{
    loft(ink,[[-3,4,3],[2,5,3],[9,6,3],[12,4,2],[13,0,0]]);
    loft(brass,[[0,5.5,4],[1.6,5.6,4]]);
    gem(gold,0,6,2.8,4,5,1.5);
    gem(hide,0,6,4,3,3.5,1);
    const fingers=[[-4.5,-8,7],[-1.5,-3,10],[1.5,3,10],[4.5,8,9]];
    for(const [x,tip,h] of fingers){
      const m=(x+tip)*.5;
      loft(hide,[[9,1.7,2,x],[11,1.6,1.9,x],[10+h*.55,1.45,1.6,m,1.5],[10+h,1.1,1.25,tip,3],[11+h,0,0,tip,3.4]],6);
      loft(brass,[[10,1.8,2,x],[11.3,1.7,2,x]]);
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
  const lit=new THREE.MeshPhongMaterial({
    vertexColors:true,side:THREE.DoubleSide,flatShading:true,specular:0x171323,shininess:23
  });
  const glow=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false});
  const torso=joint(body),head=joint(torso,0,76,5);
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
    lit.emissive.setRGB(.43*hit+(rage ? .065 : 0),.105*hit,.035*hit);
    glow.color.setRGB(1,rage ? .32 : 1,rage ? .17 : 1);
    halo.color.setRGB(1,rage ? .24 : 1,1);
    halo.opacity=.46+.22*charge+.07*breath;
    body.scale.setScalar(.01*(1-Math.max(0,dead-.6)**2*6.25));
    body.visible=dead<1;
  }
  animate(0);
  return {root,hand:lead.marker,animate};
}
