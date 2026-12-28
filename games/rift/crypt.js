import * as T from '../face-racing/vendor/three.module.min.js';
import {atmosphere, masonry, planes, surface, seal, lightShafts, fireMaterials} from './abbey.js?v=1';

const {PI,sin,cos,abs}=Math, tau=2*PI;
const slate=0x8e929e, sandstone=0xc4b9ad, basalt=0x484555;
const iron=0x392f34, bronze=0x95602e, bone=0xb3a38b;

// Project the lights into the water from the eye. Both the reflected
// braziers and the skylight break up on the same travelling wave fronts.
function pool(scene,stone){
  const time={value:0};
  const water=new T.Mesh(new T.PlaneGeometry(13,23),new T.ShaderMaterial({
    uniforms:{time,stone:{value:stone}},
    vertexShader:`
      varying vec3 world;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        world=p.xyz;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D stone;
      uniform float time;
      varying vec3 world;
      float ring(vec2 center,float start){
        float r=length(world.xz-center), age=mod(time+start,3.8);
        float x=r-age*.62;
        return cos(65.*x)*exp(-17.*abs(x)-1.4*age);
      }
      void main(){
        vec2 p=world.xz;
        float t=time*.08;
        float rip=ring(vec2(-.82,2.1),.2)+ring(vec2(1.47,.85),1.85);
        vec2 q=vec2(p.x*.31,p.y*1.35);
        float a=texture2D(stone,q*.33+vec2(.02,t*.18)).r;
        float b=texture2D(stone,q*.6-vec2(t*.03,t*.11)).r;
        float wave=sin(p.y*33.+sin(p.x*7.+time)+a*24.+time)*.08+a-b+.55*rip;
        vec3 eye=cameraPosition-world;
        vec2 ray=vec2(-eye.x,eye.y)/max(eye.z,.1)+vec2(wave*.092,wave*.19);
        vec2 vault=ray*12.-vec2(0.,eye.y);
        float fog=exp(-abs(vault.x)*1.32-.55*abs(vault.y-1.6));
        float ribs=.5+.5*cos(vault.x*2.7+wave);
        vec3 col=vec3(.003,.01,.017)+vec3(.018,.04,.068)*ribs;
        col+=vec3(.09,.24,.31)*fog;
        vec2 moon=ray*10.-vec2(-1.6,eye.y+4.);
        col+=vec3(.1,.31,.52)*exp(-abs(moon.x)*1.31-abs(moon.y)*.45);
        vec2 farFire=abs(ray)*13.-vec2(1.09,eye.y+1.02);
        col+=vec3(.55,.143,.025)*exp(-abs(farFire.x)*5.-abs(farFire.y)*1.55);
        vec2 bowl=abs(ray)*6.13-vec2(2.42,eye.y+1.57);
        float fire=exp(-abs(bowl.x)*3.3-abs(bowl.y)*.78);
        float spec=exp(-abs(bowl.x)*9.4-abs(bowl.y)*1.37);
        col+=vec3(1.,.28,.038)*(fire*.73+spec*2.7)*(.89+.11*sin(time*11.));
        col+=vec3(.039,.08,.134)*max(0.,wave+1.46*rip);
        col*=.67+.26*smoothstep(-3.,.5,p.y);
        float bank=smoothstep(1.15,2.78,abs(p.x));
        float island=1.-smoothstep(.95,1.93,length(p));
        col*=1.-.72*max(bank,island);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }));
  water.rotation.x=-PI/2;
  water.position.set(0,-.038,-5);
  scene.add(water);
  return time;
}

export function makeCrypt(scene){
  let seed=59431;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const {stone,mist}=atmosphere(rand,false);
  const {glow,flameMat}=fireMaterials();
  const plane=planes(scene);
  scene.background=new T.Color(0x102038);
  scene.fog=new T.FogExp2(0x183048,.053);
  const moon=new T.DirectionalLight(0x83cfff,3.24);
  moon.position.set(-2.3,4,-3.3);
  const key=new T.DirectionalLight(0xffdfc5,1.42);
  key.position.set(3,4,5);
  const blue=new T.PointLight(0x60ceff,17,6);
  blue.position.set(-1.43,3.76,-4.24);
  scene.add(moon,key,blue,new T.HemisphereLight(0x9de8ff,0x92778d,.79));

  const rock=masonry(scene,new T.MeshPhongMaterial({map:stone,bumpMap:stone,bumpScale:.073,
    color:0xbcc6d1,shininess:32,specular:0x1d2534,side:T.DoubleSide,vertexColors:true}),rand);
  const metal=masonry(scene,new T.MeshPhongMaterial({vertexColors:true,
    side:T.DoubleSide,specular:0x5e4937,shininess:48}),rand);
  const {box,column}=rock;
  const time=pool(scene,stone);
  const shadows=[];

  // Elliptical stone courses form a continuous barrel vault, except where
  // fallen voussoirs have opened a jagged gap in the south side of the roof.
  function vault(z,depth,y,w,h,thickness,count,tint,hole=false){
    for(let i=0;i<count;i++){
      const a=i*PI/count+.002,b=(i+1)*PI/count-.002;
      if(hole && ((w*cos(a)-.12+1.42)/1.61)**2+((z+4.32)/1.57)**2 < .83+rand()*.45)continue;
      const point=(angle,d)=>[(w+d)*cos(angle),y+(h+d)*sin(angle)];
      const profile=[point(a,0),point(a,thickness),point(b,thickness),point(b,0)];
      rock.color(tint,.61+.63*rand());
      rock.loft([-.5,.5].map(k=>profile.map(([x,v])=>[x,v,z+depth*k])));
    }
  }
  for(let i=0;i<15;i++)vault(2.44-i*.624,.619,2.3,4.52,1.99,.35,22,slate,true);
  for(const z of [.38,-2.16,-5.95]){
    vault(z,.43,2.27,4.11,1.76,.52,20,sandstone);
    for(const dir of [-1,1])vault(z+dir*.222,.095,2.27,4.05,1.74,.19,20,slate);
    for(const s of [-1,1]){
      const x=4.27*s;
      box(x,-.15,z,1.13,.37,1.06,slate,.056);
      column(x,.17,z,[[0,.54],[.13,.54],[.21,.41],[.26,.42],[.32,.37],
        [1.71,.32],[1.78,.41],[1.84,.41],[1.95,.55],[2.12,.55]],sandstone,10);
      for(let j=0;j<7;j++){
        const a=tau*j/7;
        column(x+.36*cos(a),.37,z+.36*sin(a),[[0,.071],[1.58,.071]],slate,6);
      }
      for(const h of [.46,1.97])metal.column(x,h,z,[[0,.43],[.06,.43],[.08,.41]],bronze);
    }
  }

  // The vault recedes into a flooded passage. Infill on both sides follows
  // the outside edge of the doorway, leaving a genuine opening all the way through.
  for(let i=0;i<5;i++){
    const z=-6.16-i*2.16;
    vault(z,.48,1.55,1.53,1.66,.47,15,sandstone);
    vault(z+.22,.19,1.55,1.46,1.61,.14,15,slate);
    if(i<4)vault(z-1.08,2.15,1.55,1.84,1.94,.26,16,basalt);
    for(const s of [-1,1]){
      const x=s*1.77;
      for(let n=0;n<5;n++)box(x,n*.33-.1,z,.55,.326,.75,slate,.021);
      box(x,1.36,z,.75,.19,.88,sandstone,.026);
      box(1.96*s,-.2,z-1.1,.3,1.85,2.2,slate);
    }
  }
  for(let j=0;j<11;j++){
    const y=j*.41-.15;
    const gap=y<1.53?1.87:1.9*Math.sqrt(Math.max(0,1-((y-1.56)/2.02)**2));
    for(const s of [-1,1]){
      for(let u=gap;u<4.64;){
        const w=Math.min(4.65-u,.54+.66*rand());
        box((u+w/2)*s,y,-6.61,w-.009,.402,.57+rand()*.12,slate,.016,0,.68+rand()*.54);
        u+=w;
      }
    }
  }
  for(let i=-5;i<=5;i++)metal.column(i*.265,-.1,-13.1,[[0,.029],[3.25,.029]],iron,5);
  metal.box(0,1.06,-13.1,3.12,.11,.08,bronze);
  const halo=surface(256,256,(c,w,h)=>{
    const g=c.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2);
    for(const [a,v] of [[0,'#edfaff'],[.14,'#b3edff'],[.42,'#4eafed9d'],[1,'#306fee00']])g.addColorStop(a,v);
    c.fillStyle=g;c.fillRect(0,0,w,h);
  });
  plane(halo,0,1.23,-14.5,6.4,4.36,.74,false,true);
  plane(halo,-2.32,5.35,-8.32,6.4,3.8,.96,false,true);
  plane(halo,-1.47,4.05,-4.3,5.85,2.44,.39,false,true);
  const shafts=lightShafts(rand);
  for(const [x,y,z,w,h,alpha] of [[-.67,2.5,-3.63,2.67,6,.24],[-1.4,2.21,-3.33,.68,5.9,.13],
      [.15,2.1,-2.81,.53,5.3,.16],[.36,1.56,-2.46,2.25,5.3,.087]]){
    plane(shafts,x,y,z,w,h,alpha,false,true).rotation.z=.46;
  }

  // Recessed eye sockets, projecting cheekbones, jaw and individual teeth.
  function skull(x,y,z,r,angle){
    const point=(u,v,d)=>[x+r*(u*cos(angle)+d*sin(angle)),y+v*r,z+r*(d*cos(angle)-u*sin(angle))];
    function dome(profiles,hex){
      rock.color(hex,2.54);
      rock.loft(profiles.map(([h,w,d,offset=0])=>Array.from({length:10},(_,i)=>
        point(w*sin(i*tau/10),h,offset+d*cos(i*tau/10)))));
    }
    dome([[.015,.52,.45,.37],[.38,.69,.66,.28],[.66,.94,.81,.12],[.92,.81,.79],
      [1.22,.96,1.03],[1.65,.91,.93],[1.99,.59,.63],[2.1,.26,.23]],bone);
    function socket(u,v,w,h,d){
      metal.color(0x130f16);
      const rim=Array.from({length:8},(_,i)=>point(u+w*cos(i*PI/4),v+h*sin(i*PI/4),d));
      for(let i=0;i<8;i++)metal.face(point(u,v,d+.04),rim[i],rim[(i+1)%8]);
    }
    for(const s of [-1,1]){
      socket(.432*s,.94,.303,.276,.937);
      rock.color(0xc9b48d,2.24);
      rock.face(point(.03*s,1.07,1.04),point(.8*s,1.27,.97),point(.74*s,1.39,.67),point(.07*s,1.3,1.03));
      rock.face(point(.15*s,.53,1),point(.9*s,.72,.95),point(.73*s,.46,.74));
    }
    socket(0,.565,.139,.21,1.03);
    for(let i=-3;i<=3;i++){
      const u=i*.155;
      metal.color(0x88775e);
      metal.face(point(u-.069,.32,1),point(u+.069,.32,1),
        point(u+.059,.09+rand()*.06,1),point(u-.059,.09,1));
    }
  }
  for(const s of [-1,1]){
    for(let i=0;i<11;i++)for(let j=0;j<6;j++){
      box(s*4.68,j*.46-.19,2.49-.858*i,.39,.455,.85,slate,.018,0,.65+rand()*.41);
    }
    for(const z of [-.89,-4.05]){
      const width=z< -1?2.69:1.61;
      box(s*4.46,0,z,.3,2.24,width,0x1c1c25);
      for(let j=0;j<3;j++){
        const y=.18+.706*j;
        box(s*4.2,y,z,.9,.13,width,slate,.03);
        for(let i=0;i<4;i++){
          if(rand()>.16)skull(s*(4.04+rand()*.17),y+.13,z+width*(i*.23-.35),.117+rand()*.052,-s*(.7+rand()*.68));
        }
      }
    }
    // Burial sarcophagi with bronze binding and carved corner posts.
    for(const [x,z,r] of [[2.93,-4.47,1],[3.63,1.44,.94],[2.67,2.16,.52]]){
      const X=x*s;
      box(X,-.24,z,1.57*r,.45*r,2.14*r,basalt,.051);
      box(X,.04,z,1.34*r,.55*r,1.99*r,slate,.038);
      box(X,.57*r,z,1.53*r,.16*r,2.11*r,sandstone,.037);
      for(const offset of [-.58,.58]){
        metal.box(X,.725*r,z+offset*r,1.48*r,.031*r,.091*r,bronze,.01);
        metal.box(X+offset*r,.05,z+1.01*r,.1*r,.57*r,.1*r,bronze,.012);
      }
      skull(X,.743*r,z+.42*r,.183*r,-s*.54);
      shadows.push([X,z+.42*r,.743*r,.83*r]);
    }
    for(let j=0;j<4;j++){
      const z=1.96-j*.61;
      box(s*1.85,-.13,z,.782,.171,.596,slate,.035,.15*(rand()-.5));
      if(j!==1){
        const x=s*(1.71+rand()*.33);
        skull(x,.04,z,.114+rand()*.064,-s*.48+rand()*.52);
        shadows.push([x,z,.043,.6]);
      }
      for(let k=0;k<4;k++){
        const x=s*(1.57+rand()*.48),v=z+rand()*.35-.17;
        const theta=rand()*tau,l=.12+rand()*.17;
        rock.color(bone,2.25);
        rock.loft([[0,.018],[.09,.029],[.22,.013],[.81,.014],[.93,.028],[1,.018]].map(([f,r])=>
          Array.from({length:6},(_,i)=>{
            const u=(f-.5)*l,d=cos(tau*i/6)*r;
            return [x+cos(theta)*u-sin(theta)*d,.058+sin(tau*i/6)*r,v+sin(theta)*u+cos(theta)*d];
          })));
      }
    }
    for(let i=0;i<75;i++){
      const z=2.96-rand()*8.9,x=s*(1.25+rand()*2.9);
      const w=.051+rand()**3*.49;
      box(x,-.13,z,w,.1+w*rand()*.54,w*.83,slate,.024,rand()*3,.58+rand()*.56);
    }
  }
  // A low, fractured island gives the enemy solid footing.
  for(let i=0;i<24;i++){
    const arc=(a,r)=>[cos(a)*r,sin(a)*r];
    const a=i*tau/24+.004,b=(i+1)*tau/24-.004;
    const r=1.09+rand()*.19;
    const outline=[arc(a,.81),arc(a,r),arc(b,r),arc(b,.81)];
    rock.color(sandstone,.6+rand()*.39);
    rock.loft([-.15,-.008-rand()*.021].map(y=>outline.map(([x,z])=>[x,y,z])));
  }
  column(0,-.15,0,[[0,.8],[.15,.8]],slate,32);
  metal.column(0,-.08,0,[[0,.812],[.078,.812]],bronze,32);
  plane(seal(rand),0,.003,0,1.63,1.63,.66,true);
  const shade=surface(96,96,c=>{
    const g=c.createRadialGradient(48,48,1,48,48,48);
    g.addColorStop(0,'#000008');g.addColorStop(.31,'#020006cd');g.addColorStop(1,'#04051500');
    c.fillStyle=g;c.fillRect(0,0,96,96);
  });
  for(const [x,z,y,w] of shadows)plane(shade,x,y,z,w,w*.86,.92,true);

  // Each iron link lies in the tangent frame of its chain. Neighbouring
  // links rotate a quarter turn so the two silhouettes visibly interlock.
  const links=[];
  function chain(start,end,sag=0,r=.047){
    const a=new T.Vector3(...start), b=new T.Vector3(...end);
    const length=a.distanceTo(b);
    const count=Math.ceil(Math.hypot(length,sag*2)/(r*2.37));
    const up=new T.Vector3(0,1,0),o=new T.Object3D();
    for(let i=0;i<=count;i++){
      const t=i/count;
      o.position.lerpVectors(a,b,t);
      o.position.y-=4*t*(1-t)*sag;
      const v=b.clone().sub(a);
      v.y-=4*(1-2*t)*sag;
      o.quaternion.setFromUnitVectors(up,v.normalize());
      o.rotateY((i%2)*PI/2+.38);
      o.scale.set(r,1.67*r,r);
      o.updateMatrix();
      links.push(o.matrix.clone());
    }
  }
  // An iron reliquary above the gate anchors the chain loops.
  skull(0,3.04,-5.69,.251,0);
  for(const s of [-1,1]){
    for(let i=0;i<6;i++){
      const a=i*.225;
      const u=s*(.22+.165*cos(a)),v=3.28+.32*sin(a);
      metal.color(i%2?bronze:iron);
      metal.face([s*.09,3.35,-5.67],[u,v,-5.59],
        [s*(.29+.48*cos(a)),3.43+.5*sin(a),-5.75],[u,v+.105,-5.64]);
    }
    for(const [x,y,z] of [[1.63,2.38,-5.72],[.34,3.31,-5.65],[2.8,3.81,-3.6]]){
      metal.box(s*x,y-.13,z,.25,.26,.17,iron,.06);
      metal.box(s*x,y-.078,z+.08,.153,.156,.13,bronze,.035);
    }
    chain([1.63*s,2.38,-5.58],[.34*s,3.31,-5.56],.48,.038);
    chain([s*.41,4.14,-2.24],[s*3.86,2.34,-2.21],.48,.039);
  }
  const fires=[];
  for(const s of [-1,1]){
    const x=2.42*s,z=-.13,y=1.2;
    chain([x,2.58,z],[x,4.2,z]);
    chain([4.1*s,2.37,.64],[x,2.72,z],.46);
    chain([4.1*s,2.62,-2.1],[1.63*s,2.38,-5.58],.65);
    chain([s*2.8,3.92,-3.6],[s*2.8,1.59+(s+1)*.43,-3.6]);
    metal.column(x,y,z,[[-.36,.018],[-.26,.14],[-.21,.11],[-.16,.22],[.025,.42],[.11,.42]],iron,14);
    for(const [v,r] of [[-.22,.157],[-.105,.32],[.024,.453],[.11,.438]]){
      metal.column(x,y+v,z,[[0,r],[.035,r]],bronze,14);
    }
    for(let i=0;i<12;i++){
      const a=i*tau/12,u=x+.388*sin(a),v=z+.388*cos(a);
      metal.column(u,y,z,[[0,.035],[.15,.04],[.28,.006]],iron,5);
      if(i%4===0)chain([u,y+.14,v],[x,2.66,z],0,.027);
    }
    for(const [u,v,w,r] of [[x,y+.12,z,1],[s*1.09,.77,-7,.55]]){
      if(r<1)column(u,-.2,w,[[0,.35],[.75,.22],[.98,.38]],slate);
      const fire=new T.Mesh(new T.PlaneGeometry(.92*r,.97*r),flameMat);
      fire.position.set(u,v+.409*r,w);
      scene.add(fire);
      const glare=plane(glow,u*(1-.45*r/(6-w)),v+.21*r,w+.45*r,3.23*r,3.05*r,.8,false,true);
      const light=new T.PointLight(0xff701e,r*8,5,1.68);
      light.position.set(u,v+.22*r,w);
      scene.add(light);
      fires.push({glare,light,u,r});
    }
  }
  const chainMesh=new T.InstancedMesh(new T.TorusGeometry(1,.234,5,10),
    new T.MeshPhongMaterial({color:0x3c3530,specular:0x989baa,shininess:34}),links.length);
  links.forEach((m,i)=>chainMesh.setMatrixAt(i,m));
  scene.add(chainMesh);
  rock.finish();
  metal.finish();
  const vapors=[];
  for(const [x,y,z,w,h,alpha] of [[0,.81,-7.3,6,2.21,.35],[-1,.35,-3.95,9,1.35,.21],
      [1,.23,-1.52,7,1.06,.13],[0,.24,.85,8,.69,.063]]){
    vapors.push({layer:plane(mist,x,y,z,w,h,alpha,false,true),x,y});
  }
  const points=new T.BufferGeometry(),dust=new Float32Array(196*3);
  points.setAttribute('position',new T.BufferAttribute(dust,3));
  const motes=new T.Points(points,new T.PointsMaterial({color:0xafe8ff,size:.018,transparent:true,
    opacity:.64,blending:T.AdditiveBlending,depthWrite:false}));
  motes.frustumCulled=false;
  scene.add(motes);
  function animate(t){
    time.value=t;
    flameMat.uniforms.time.value=t;
    for(const {glare,light,u,r} of fires){
      const pulse=sin(11*t+u)*.67+cos(21*t-u)*.41+.34*sin(7*t+u);
      light.intensity=(8+pulse)*r;
      glare.material.opacity=.61+.08*pulse;
    }
    for(const {layer,x,y} of vapors)layer.position.x=x+sin(t*.19+y*11)*.87;
    for(let i=0;i<dust.length;i+=3){
      dust[i+1]=4.2-(i*.597+t*.127)%4.2;
      dust[i]=.52-.5*dust[i+1]+1.53*sin(i*2.11)+.24*sin(t*.71+i);
      dust[i+2]=-3.1+1.86*cos(i*3.1);
    }
    points.attributes.position.needsUpdate=true;
  }
  animate(0);
  return {animate};
}
