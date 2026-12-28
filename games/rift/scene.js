import * as T from '../face-racing/vendor/three.module.min.js';
import {makeWarden} from './warden.js?v=1';

const {sin,cos,PI} = Math, tau = 2*PI;
const cyan = 0x4cefff, fire = 0xff7629;
function mesh(parent, geometry, material) {
  const part = new T.Mesh(geometry,material);
  parent.add(part);
  return part;
}
function basic(color,opacity=1) {
  return new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthWrite:opacity===1,side:T.DoubleSide});
}
function disk(parent, radius, stops) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d');
  const g = c.createRadialGradient(128,128,0,128,128,128);
  for (const [at,color] of stops) g.addColorStop(at,color);
  c.fillStyle = g;
  c.fillRect(0,0,256,256);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const mat = basic(0xffffff,.99);
  mat.map = texture;
  return mesh(parent,new T.PlaneGeometry(radius*2,radius*2),mat);
}

function portal(scene) {
  const gate = new T.Group();
  scene.add(gate);
  gate.position.set(0,1.08,-.62);
  const stone = new T.MeshPhongMaterial({color:0x34304a,flatShading:true,shininess:22});
  const gold = new T.MeshPhongMaterial({color:0xf9bd57,emissive:0x6e370c});
  const crystal = basic(0x88fcff);
  const mist = disk(gate,1.48,[[0,'#000f2199'],[.56,'#03193587'],[.66,'#0795b7ba'],[.69,'#8effffea'],[.77,'#00abc55e'],[1,'#0cacbf00']]);
  mist.position.z = -.1;
  const ring = new T.Group();
  gate.add(ring);
  mesh(ring,new T.TorusGeometry(1.015,.009,5,96),crystal);
  mesh(ring,new T.TorusGeometry(.975,.004,4,96),crystal);
  const pieces = [];
  // Broken basalt arch. Every piece floats independently around a common axis.
  for (let i=0;i<14;i++) {
    const a = i*tau/14, arc = (.11+.08*(.5+.5*sin(i*7.7)));
    const block = new T.Group();
    ring.add(block);
    const shape = new T.Shape();
    shape.absarc(0,0,1.175,-arc,arc,false);
    shape.absarc(0,0,1.048,arc-.025,-arc+.015,true);
    shape.closePath();
    const rock = mesh(block,new T.ExtrudeGeometry(shape,{depth:.115,bevelSegments:1,bevelThickness:.018,bevelSize:.014,curveSegments:26}),stone);
    rock.position.z = -.06;
    const seam = mesh(block,new T.TorusGeometry(1.097,.009,5,10,2*arc-.03),gold);
    seam.rotation.z = -arc+.015;
    seam.position.z = .077;
    const rune = mesh(block,new T.OctahedronGeometry(.057),i%2 ? gold : crystal);
    rune.position.set(1.117,0,.087);
    rune.scale.set(1.3,.7,.5);
    block.rotation.z = a;
    pieces.push(block);
  }
  const flakes = new T.InstancedMesh(new T.IcosahedronGeometry(1), stone, 48);
  const dummy = new T.Object3D();
  gate.add(flakes);
  return (t,scale,rage)=>{
    gate.scale.setScalar(Math.max(scale,.0001));
    crystal.color.setHex(rage ? 0xffbc53 : 0x94ffff);
    mist.material.color.setHex(rage ? 0xffa4ac : 0xffffff);
    ring.rotation.z = .065*t;
    pieces.forEach((b,i)=>{
      const s = .038*sin(1.45*t+i*1.6)+.031;
      b.position.set(s*cos(b.rotation.z),s*sin(b.rotation.z),.14*cos(t+i));
      b.rotation.y = .075*sin(t+i);
    });
    for (let i=0;i<flakes.count;i++){
      const a=i*2.39-t*.095, r=1.28+.137*sin(42*i+t);
      dummy.position.set(r*cos(a),r*sin(a),.2*cos(i*24+t));
      dummy.rotation.set(t+i,a,t*.4);
      dummy.scale.setScalar(.012+.031*(.5+.5*cos(i*21.79)));
      dummy.updateMatrix();
      flakes.setMatrixAt(i,dummy.matrix);
    }
    flakes.instanceMatrix.needsUpdate = true;
  };
}

function barrier(scene,color) {
  const group = new T.Group();
  scene.add(group);
  const geo = new T.IcosahedronGeometry(1,1);
  const shell = mesh(group,geo,new T.MeshPhongMaterial({color,flatShading:true,transparent:true,opacity:.22,
    emissive:color,emissiveIntensity:.23,shininess:17,depthWrite:false}));
  group.add(new T.LineSegments(new T.EdgesGeometry(geo),new T.LineBasicMaterial({color,opacity:.53,transparent:true,depthWrite:false})));
  mesh(group,new T.TorusGeometry(.99,.012,6,64),basic(color,.85));
  return {group,shell};
}

// Reveal the mirrored video through a soft, landmark-based hand silhouette.
// Only the opponent and portal are cut out. Wards and spells stay in front.
function makeOcclusion(scene) {
  const mask=document.createElement('canvas'), c=mask.getContext('2d');
  const texture=new T.CanvasTexture(mask);
  texture.generateMipmaps=false;
  texture.minFilter=T.LinearFilter;
  const erase=mesh(scene,new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{silhouette:{value:texture}},
    vertexShader:'varying vec2 v; void main(){v=uv; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:'varying vec2 v; uniform sampler2D silhouette; void main(){gl_FragColor=texture2D(silhouette,v);}',
    depthWrite:false,depthTest:false,transparent:true,blending:T.CustomBlending,
    blendSrc:T.ZeroFactor,blendDst:T.OneMinusSrcAlphaFactor
  }));
  erase.frustumCulled=false;
  erase.renderOrder=10;
  let lastFrame;
  return (hands,w,h)=>{
    const active=[...hands.values()].filter(p=>p.points);
    erase.visible=!!active.length;
    if (!active.length || active[0].points===lastFrame) return;
    lastFrame=active[0].points;
    const scale=420/Math.max(w,h);
    const width=Math.round(w*scale),height=Math.round(h*scale);
    if(mask.width!==width||mask.height!==height){mask.width=width;mask.height=height}
    c.clearRect(0,0,width,height);
    c.lineJoin=c.lineCap='round';
    c.fillStyle=c.strokeStyle='#fff';
    for (const {points,size} of active) {
      const p=points.map(a=>[a.x*width,a.y*height]);
      const span=Math.max(size*scale,.78*Math.hypot(p[9][0]-p[0][0],p[9][1]-p[0][1]));
      const stroke=(coords,r,fill=false)=>{
        c.lineWidth=r*span;
        c.beginPath();c.moveTo(...coords[0]);
        for(let i=1;i<coords.length;i++)c.lineTo(...coords[i]);
        if(fill){c.closePath();c.fill()}
        c.stroke();
      };
      c.filter='blur('+Math.max(1,span*.048)+'px)';
      stroke([p[0],p[1],p[5],p[9],p[13],p[17]],.4,true);
      for (let i=1;i<=17;i+=4) stroke(p.slice(i,i+4),i===1?.37:.29);
      const [x,y]=p[0];
      c.filter='blur('+Math.max(2,span*.14)+'px)';
      stroke([p[0],[x+.8*(x-p[9][0]),y+.95*span],[x+1.25*(x-p[9][0]),y+2.6*span]],.88);
    }
    texture.needsUpdate=true;
  };
}

export function makeScene(canvas) {
  const renderer = new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(38,1,.05,30);
  const warden = makeWarden();
  scene.add(warden.root);
  const animateGate = portal(scene);
  camera.position.set(0,1.1,4.7);
  const main = new T.DirectionalLight(0xffefdb,2.25);
  main.position.set(-4,7,5);
  const back = new T.DirectionalLight(0x75edff,3.8);
  back.position.set(3,3,-4);
  const flame = new T.PointLight(fire,0,2);
  scene.add(main,back,new T.HemisphereLight(0xfffaff,0xd5b7c8,1.42),flame);

  const shadow = disk(scene,1.19,[[0,'#050411ce'],[.47,'#10051a75'],[1,'#0b061100']]);
  shadow.rotation.x = -PI/2;
  shadow.scale.y = .63;
  shadow.position.set(.03,-.01,-.05);
  const armor = barrier(scene,0xffbd5b);
  armor.group.position.set(0,1,0);
  const occlude=makeOcclusion(scene);
  const wards = [barrier(scene,cyan),barrier(scene,cyan)];
  wards.forEach(ward=>ward.group.renderOrder=20);
  const balls = [];
  const sphere = new T.IcosahedronGeometry(1,2);
  const loop = new T.TorusGeometry(1.05,.05,4,40);
  let w,h,unit,count,center;
  function size(width,height) {
    w=width; h=height;
    unit=Math.min(h,w/.72);
    renderer.setPixelRatio(Math.min(1.55,devicePixelRatio,1900/Math.max(w,h)));
    renderer.setSize(w,h,false);
    // Offset the frustum, rather than turning the camera towards the player.
    center=.5+Math.min(.185,Math.max(0,(w/h-.67)*.32));
    camera.fov=2*Math.atan((1.60*h/unit)/camera.position.z)*180/PI;
    camera.setViewOffset(w,h,(.5-center)*w,-.006*h,w,h);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  function project(v) {
    const p=v.clone().project(camera);
    return {x:(1+p.x)/2,y:(1-p.y)/2};
  }
  function at(p,z) {
    const k=3.2*(camera.position.z-z)/camera.position.z;
    return new T.Vector3((p.x-center)*w/unit*k,1.1+(.506-p.y)*h/unit*k,z);
  }
  function projectile(p,radius,hot,turn) {
    let ball=balls[count++];
    if (!ball) {
      ball=new T.Group();
      scene.add(ball);
      ball.renderOrder=30;
      mesh(ball,sphere,basic(0xfff9d1));
      mesh(ball,loop,basic(cyan));
      mesh(ball,loop,basic(cyan)).rotation.y=PI/2;
      ball.children.forEach(part=>part.material.transparent=true);
      balls.push(ball);
    }
    ball.visible=true;
    ball.position.copy(p);
    ball.scale.setScalar(radius);
    ball.rotation.set(turn,turn*.69,turn*.3);
    const [core,rim,halo]=ball.children;
    core.scale.setScalar(.75);
    core.material.color.setHex(hot?0xffef93:0xdeffff);
    rim.material.color.setHex(hot?fire:cyan);
    halo.material.color.copy(rim.material.color);
    return {...project(p), r:radius*unit/3.2*camera.position.z/(camera.position.z-p.z),hot};
  }
  function render(d) {
    const t=d.time, orbs=[];
    count=0;
    const appear=1-(1-Math.min(1,t/.65))**3;
    warden.root.scale.setScalar(Math.max(.001,appear));
    warden.animate(t,d);
    animateGate(t,appear*(1-d.dead*d.dead),d.rage);
    shadow.material.opacity=.98*(1-d.dead)*appear;
    armor.group.visible=!!d.armor && !d.ended;
    armor.group.rotation.z=t*.22;
    armor.group.scale.set(.93,1.05,.84);
    armor.shell.material.opacity=.12+.05*sin(t*4);
    flame.intensity=0;
    occlude(d.hands,w,h);
    for (const {group} of wards) group.visible=false;
    for (const hand of d.hands.values()) {
      if (hand.pose==='open') {
        const {group}=wards[hand.id];
        group.visible=true;
        group.position.copy(at(hand,3.48));
        group.rotation.set(.05*sin(t),.1*cos(t),t*.24);
        const scale=.114*(1+.024*sin(t*5));
        group.scale.set(scale,scale,scale*.35);
      } else if (hand.power>0) {
        orbs.push(projectile(at(hand,3.48),.013+.044*hand.power,false,t*6));
      }
    }
    const chest=new T.Vector3(0,1.25,.25);
    for (const s of d.shots) {
      const u=s.progress, p=at(s,3.48).lerp(chest,u);
      p.y+=sin(u*PI)*.21;
      p.x+=sin(u*PI)*(s.x<.5?-.14:.14);
      orbs.push({...projectile(p,.04+s.power*.063,false,t*9),id:s,reflected:s.reflected});
    }
    if (d.incoming) {
      const source=warden.hand.getWorldPosition(new T.Vector3());
      const b=d.incoming;
      // Anchor takeoff to the actual throwing hand, then let the missile travel in depth.
      if (d.charge>=1 && !b.source) b.source=source;
      const u=1-(1-Math.min(d.progress,1))**1.4;
      const p=(b.source || source).clone().lerp(at(d.target(w/h),3.48),u);
      p.y+=.21*sin(u*PI);
      flame.position.copy(p);
      flame.intensity=d.charge*.6;
      orbs.push({...projectile(p,.024+.102*d.charge-.052*u,true,t*8),id:b});
    }
    for (let i=count;i<balls.length;i++) balls[i].visible=false;
    renderer.render(scene,camera);
    return {orbs,enemy:project(chest)};
  }
  return {size,render};
}
