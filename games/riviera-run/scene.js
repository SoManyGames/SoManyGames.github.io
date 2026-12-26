import * as T from '../face-racing/vendor/three.module.min.js';
import {coast} from './coast.js?v=2';
import {models} from './objects.js?v=2';
import {courier} from './courier.js?v=2';
import {attach,painted} from './shapes.js?v=1';
import {laneWidth} from './run.js?v=2';

function effects(scene,hero){
  const count=140, tmp=new T.Object3D(), color=new T.Color(), sparks=[];
  const particles=attach(scene,new T.InstancedMesh(new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({transparent:true,opacity:.87,depthWrite:false}),count));
  particles.frustumCulled=false;
  const foot=new T.Vector3();
  function spray(g,event){
    const gold=event==='coin', crash=event==='hit', land=event==='land', shoe=event==='trail';
    if(shoe)hero.feet[Math.sin(g.stride)>0?0:1].getWorldPosition(foot);
    for(let i=0;i<(shoe?2:crash?24:gold?11:land?17:8);i++){
      const side=Math.random()>.5?1:-1;
      const tint=gold?[0xffe11c,0xfffcab,0xffaa00]:crash?[0xff4b10,0xffd21c,0xfff2cd]:
        land?[0xffdfb1,0xfffcde,0xfff6d2]:[0x5ffbff,0xfbffff,0x24f6fc];
      const life=(shoe?.114:.28)*(.68+Math.random()*.6);
      sparks.push({
        x:shoe?foot.x:laneWidth*g.x+side*(gold?.28:.12),y:shoe?foot.y:g.y+(gold?.9+Math.random()*.59:.07),
        z:shoe?foot.z:.04, vx:side*Math.random()*(shoe?.52:3.1),vy:(gold?4:land?1.7:2.6)*Math.random(),
        scale:(shoe?.033:.052)*(.51+Math.random()), tint:tint[i%3], life, start:life, shoe, gold
      });
    }
  }
  let since=0;
  return (g,dt,events)=>{
    if(g.time===0)sparks.length=0;
    for(const ev of events)if(ev!=='step')spray(g,ev);
    since+=dt;
    if(since>.017 && g.time>0 && g.grounded){
      since=0;spray(g,g.slide?'slide':'trail');
    }
    let n=0;
    for(let i=sparks.length-1;i>=0;i--){
      const p=sparks[i];
      p.life-=dt;
      if(p.life<=0 || n>=count){sparks.splice(i,1);continue}
      p.vy-=dt*(p.shoe?1:7);
      p.x+=dt*p.vx;p.y+=dt*p.vy;p.z+=dt*g.speed*(p.gold?.39:.89);
      tmp.position.set(p.x,p.y,p.z);
      const s=p.scale*p.life/p.start;
      tmp.scale.set(s,s*(p.gold?1.93:1),s*(p.shoe?14:2));
      tmp.rotation.set(p.shoe?0:p.life*6,p.shoe?0:p.vx,.34*p.vx);
      tmp.updateMatrix();
      particles.setMatrixAt(n,tmp.matrix);
      particles.setColorAt(n++,color.set(p.tint));
    }
    particles.count=n;
    particles.instanceMatrix.needsUpdate=true;
    if(n)particles.instanceColor.needsUpdate=true;
  };
}

function obstacles(scene) {
  const bases=models(), pools={};
  const coins=attach(scene,new T.InstancedMesh(bases.coin.geometry,bases.coin.material,96));
  coins.frustumCulled=false;
  const tmp=new T.Object3D();
  const halo=painted(128,128,c=>{
    const g=c.createRadialGradient(64,64,16,64,64,64);
    g.addColorStop(0,'#ffb811ae');g.addColorStop(.4,'#ffb2004f');g.addColorStop(1,'#ffbf0000');
    c.fillStyle=g;c.fillRect(0,0,128,128);
    c.fillStyle='#fff9cc';
    c.beginPath();c.moveTo(38,13);c.quadraticCurveTo(39,37,56,38);c.quadraticCurveTo(39,39,38,61);
    c.quadraticCurveTo(37,39,18,38);c.quadraticCurveTo(37,37,38,13);c.fill();
  });
  const halos=attach(scene,new T.InstancedMesh(new T.PlaneGeometry(1.09,1.09),
    new T.MeshBasicMaterial({map:halo,transparent:true,opacity:.46,blending:T.AdditiveBlending,depthWrite:false}),96));
  halos.frustumCulled=false;
  return g=>{
    const used={};
    let n=0;
    for(const item of g.items){
      const x=item.lane*laneWidth,z=g.distance-item.at;
      if(z < -77 || item.taken)continue;
      if(item.kind==='coin'){
        if(z>2.6)continue;
        const t=g.time*4.8+.28*item.at;
        tmp.position.set(x,item.y+.05*Math.sin(t),z);
        tmp.rotation.set(-.19,.89*Math.sin(t),0);
        tmp.updateMatrix();coins.setMatrixAt(n,tmp.matrix);
        tmp.rotation.set(-.24,0,.4*Math.cos(t));
        tmp.position.z+=.103;tmp.updateMatrix();
        halos.setMatrixAt(n++,tmp.matrix);
      }else{
        const list=pools[item.kind]??=[];
        const index=used[item.kind]??0;
        const mesh=list[index]??=attach(scene,bases[item.kind].clone());
        mesh.position.set(x,0,z);
        mesh.visible=item.kind==='tram'||item.kind==='ramp'||(!item.hit && z<.62);
        used[item.kind]=index+1;
      }
    }
    for(const [kind,list] of Object.entries(pools))for(let i=used[kind]||0;i<list.length;i++)list[i].visible=false;
    coins.count=halos.count=n;
    coins.instanceMatrix.needsUpdate=halos.instanceMatrix.needsUpdate=true;
  };
}

export function gameScene(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(57,1,.12,105);
  scene.add(new T.HemisphereLight(0xfff8fa,0xffc7cf,2.14));
  const sun=attach(scene,new T.DirectionalLight(0xfff2da,2.19),8,12,-2);
  sun.castShadow=true;
  attach(scene,sun.target,0,0,-6);
  Object.assign(sun.shadow.camera,{left:-12,right:12,bottom:-13,top:13,near:.35,far:40});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024,1024);
  sun.shadow.bias=-.00043;sun.shadow.normalBias=.019;
  const bg=coast(scene), objects=obstacles(scene), hero=courier(scene), fx=effects(scene,hero);
  const smear=painted(96,96,c=>{
    const g=c.createRadialGradient(48,48,1,48,48,48);
    g.addColorStop(0,'#2f0d44cc');g.addColorStop(.51,'#43154266');g.addColorStop(1,'#62164500');
    c.fillStyle=g;c.fillRect(0,0,96,96);
  });
  const shadow=attach(scene,new T.Mesh(new T.PlaneGeometry(1.34,1.65),
    new T.MeshBasicMaterial({map:smear,transparent:true,depthWrite:false})));
  shadow.rotation.x=-Math.PI/2;
  let follow=0, lift=0, resolution=1, elapsed=0, frames=0;
  function size(){
    const {width:w,height:h}=canvas.getBoundingClientRect();
    if(!w||!h)return;
    const px=Math.min(devicePixelRatio,2,Math.sqrt(1820000/(w*h)))*resolution;
    renderer.setSize(Math.round(w*px),Math.round(h*px),false);
    camera.aspect=w/h;
    camera.fov=57+Math.max(0,1-camera.aspect)*14;
    camera.updateProjectionMatrix();
  }
  size();
  function draw(g,dt,events){
    if(!g.time)follow=lift=0;
    follow+=(g.x*laneWidth-follow)*(1-Math.exp(-dt*12));
    lift+=(g.floor+(g.y-g.floor)*.43-lift)*(1-Math.exp(-dt*9.3));
    const portrait=Math.min(1,camera.aspect), kick=Math.sin(Math.PI*g.land/.16);
    const shake=g.shake*Math.sin(g.time*81);
    camera.position.set(follow*(1-.38*portrait)+shake*.35,4.14+lift-kick*.058+shake*.13,5.34+.56*(1-portrait));
    camera.rotation.set(-.319-(1-portrait)*.058,0,-g.lean*.021+shake*.035);
    bg(g,camera);
    objects(g);
    hero.pose(g,dt);
    shadow.position.set(g.x*laneWidth,g.floor+.042,0);
    shadow.material.opacity=.8/(1+Math.max(0,g.y-g.floor));
    hero.root.visible=g.safe<.1||g.shake>0||g.time% .16>.038;
    fx(g,dt,events);
    renderer.render(scene,camera);
    if(dt>0 && g.time>0){
      elapsed+=dt;frames++;
      if(elapsed>2){
        const scale=frames/elapsed<39?.79:frames/elapsed>57?1.06:1;
        const next=Math.max(.63,Math.min(1,resolution*scale));
        if(next!==resolution){resolution=next;size()}
        elapsed=frames=0;
      }
    }
  }
  return {draw,size,dispose(){renderer.dispose()}};
}
