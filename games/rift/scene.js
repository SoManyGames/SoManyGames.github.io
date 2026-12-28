import * as T from '../face-racing/vendor/three.module.min.js';
import {makeForest} from './forest.js?v=1';
import {makeAbbey} from './abbey.js?v=1';
import {makeCrypt} from './crypt.js?v=1';
import {makeStaff} from './staff.js?v=1';
import {makeWarden} from './warden.js?v=2';
import {makeBeast} from './beasts.js?v=1';
import {makeBarrier,makeSparks,makeOrb,radial} from './effects.js?v=2';
import {nearShield,RADIUS,flightZ,EYE_Z,WARD_Z,contact as eyeContact} from './duel.js?v=3';
import {makeLightning} from './lightning.js?v=1';
import {makeInk} from './ink.js?v=1';
import {makeGrade} from './grade.js?v=1';

const {sin,cos,min,max,PI}=Math;
const cold=0x5feaff,fire=0xff270a;
const colors={bolt:0xb385ff,fire:0xff600d};
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
const eye=vec(0,1.52,EYE_Z),ward=vec(0,1.49,WARD_Z);
const up=vec(0,1,0);

function projectile(parent){
  const orb=makeOrb(parent);
  const trail=new T.Group();
  parent.add(trail);
  const shell=new T.ConeGeometry(1,1,18,1,true).translate(0,.5,0);
  const axis=vec();
  for(let i=0;i<4;i++){
    const layer=new T.Mesh(shell,new T.MeshBasicMaterial({transparent:true,
      depthWrite:false,blending:T.AdditiveBlending,opacity:[.88,.48,.21,.08][i]}));
    const r=[.16,.41,.8,1.38][i];
    layer.scale.set(r,1-i*.11,r);
    trail.add(layer);
  }
  return {
    hide(){orb.root.visible=trail.visible=false},
    show(p,r,tint,t,tail,lance){
      orb.show(p,r,tint,t,lance);
      if(!tail)return;
      axis.subVectors(tail,p);
      const length=axis.length();
      if(length<.002)return;
      trail.visible=true;trail.position.copy(p);
      trail.quaternion.setFromUnitVectors(up,axis.normalize());
      trail.scale.set(r,length,r);
      trail.children.forEach((v,i)=>v.material.color.setHex(i?tint:0xfff0ce));
    }
  };
}

export function makeScene(canvas){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  const grade=makeGrade(renderer);
  const camera=new T.PerspectiveCamera(49,1,.002,55);
  const world=new T.Group();
  const ink=makeInk(world),lightning=makeLightning(world);
  const staff=makeStaff(),guard=makeBarrier(camera),armor=makeBarrier(world,true);
  const sparks=makeSparks(world),ball=projectile(world),spells=[],charged=makeOrb(world);
  const hot=new T.PointLight(fire,0,6),blue=new T.PointLight(cold,0,6);
  const strike=vec(),hand=vec(),tip=vec(),hitLight=new T.PointLight(cold,0,5);
  const shadow=new T.Mesh(new T.PlaneGeometry(4.5,2.7),new T.MeshBasicMaterial({
    map:radial([[0,1],[.27,.94],[.56,.53],[1,0]]),color:0x010407,transparent:true,opacity:.94,depthWrite:false}));
  shadow.rotation.x=-PI/2;shadow.position.y=.018;
  guard.wall.position.z=WARD_Z-EYE_Z;
  world.add(hot,blue,hitLight,shadow,camera);
  camera.add(staff.root);
  const rooms=new Map(),foes=new Map();
  let scene,location,enemy,ricochet,t=0,hpTarget,scale=1,width,height;
  let frames=0,slowTime=0;
  // The collision and the return flight must share the very same point in space.
  function path(b,u){
    if(!b.origin)return hand;
    const z=flightZ(b.z0,u);
    const arc=sin(PI*u);
    const p=vec().lerpVectors(b.origin,eye,u);
    p.x+=arc*b.bend;
    p.y+=arc*.29;
    const aim=T.MathUtils.smoothstep(u,.42,1);
    p.x*=1-aim*.74;
    p.y+=aim*(eye.y-(EYE_Z-z)/12-p.y);
    p.z=z;
    return p;
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function size(w,h){
    width=w;height=h;
    camera.aspect=w/h;
    camera.fov=camera.aspect<.74?min(65,49*.74/camera.aspect):49;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(min(devicePixelRatio,2,Math.sqrt(2450000/(w*h)))*scale);
    renderer.setSize(w,h,false);
  }
  function prepare(d){
    const type=d.enemy.kind,elite=d.enemy.elite;
    const build=d.enemy.place==='crypt'?makeCrypt:d.enemy.place==='forest'?makeForest:makeAbbey;
    if(!rooms.has(build)){
      const s=new T.Scene();
      rooms.set(build,{scene:s,location:build(s)});
    }
    ({scene,location}=rooms.get(build));
    scene.add(world);
    if(enemy)world.remove(enemy.root);
    if(!foes.has(d.enemy.index)){
      const foe=type==='warden'?makeWarden():makeBeast(type,elite);
      foe.root.scale.setScalar(type==='warden'?1.28:type==='rat'?(elite?1.27:1.13):1.08);
      foes.set(d.enemy.index,foe);
    }
    enemy=foes.get(d.enemy.index);
    world.add(enemy.root);
    hpTarget=type==='rat'?.88:1.39;
    armor.wall.position.set(0,hpTarget,1.23);
    armor.wall.scale.set(1.38,1.53,.39);
    sparks.reset();ricochet=null;
    ink.reset();lightning.reset();
    hitLight.intensity=0;
    strike.set(0,hpTarget,1.04);
    return location.ready;
  }
  // A point on the drawing plane, in front of the camera and behind the shield.
  function fromScreen(uv){
    const y=1.28*Math.tan(camera.fov*PI/360);
    return camera.localToWorld(vec((uv.x*2-1)*y*camera.aspect,(1-uv.y*2)*y,-1.28));
  }
  function event(type,shot,d){
    const color=colors[shot?.rune]??d.hero.spell.color;
    if(type==='shield')sparks.burst(ward,cold,950,'ward');
    if(type==='incoming')sparks.burst(hand,fire,230);
    if(type==='cast'){
      shot.from=shot.center?fromScreen(shot.center):tip.clone();
      if(shot.rune==='bolt')lightning.strike(shot.from,strike);
      sparks.burst(shot.from,color,shot.rune?380:95,'block');
    }
    if(type==='parry'||type==='block'){
      const b=d.incoming;
      const from=path(b,(nearShield-b.z0)/(eyeContact-b.z0));
      const surface=from.clone();surface.z=WARD_Z;
      sparks.burst(surface,fire,1170,'block');
      sparks.burst(surface,cold,1580,'block');
      if(type==='block')ricochet={progress:0,sign:Math.sign(from.x)||1,from};
      else shot.from=from;
    }
    if(type==='break')sparks.burst(strike,0xffac3c,940);
    if(type==='hit'||type==='win'){
      const hit=shot?.reflected?0xff932d:color;
      sparks.burst(strike,hit,type==='win'?1600:570);
      hitLight.position.copy(strike);hitLight.color.setHex(hit);hitLight.intensity=5;
    }
  }
  function render(d,dt,intro=0,pen){
    t+=dt;
    // Keep gestures responsive when fragment shaders compete with hand tracking.
    if(frames++>16&&dt>.046)slowTime+=dt;
    else slowTime=max(0,slowTime-dt*.3);
    if(slowTime>2.8&&scale===1){scale=.71;size(width,height)}
    const {hurt,guard:cover,recoil,flash,power,hero}=d;
    const color=hero.spell.color;
    const k=reduced?0:intro;
    const shake=reduced?0:.035*hurt+.014*flash+.004*recoil;
    camera.position.copy(eye);
    camera.position.x=sin(t*71)*shake-1.08*k;
    camera.position.y+=cos(t*82)*shake-.66*k;
    camera.position.z-=1.85*k;
    camera.lookAt(0,1.02+k*(hpTarget-.91),0);
    camera.updateMatrixWorld();
    location.animate(t);
    enemy.animate(t,d);
    enemy.hand.getWorldPosition(hand);
    shadow.material.opacity=.92*(1-d.dead);
    const halfH=.78*Math.tan(camera.fov*PI/360);
    const halfW=halfH*camera.aspect;
    const s=min(1,halfW/.34);
    staff.root.scale.setScalar(s);
    staff.root.position.set(.695*halfW+.009*sin(t*1.6)-.08*s*(power+recoil),
      -.45*halfH+.007*cos(2*t)+.07*power-.12*cover-.48*k-.14*recoil,-.78-.13*recoil);
    staff.root.rotation.set(-.06-.7*recoil,.25,.21+.014*cos(1.4*t)+.13*power);
    staff.animate(t,hero.staff,color,power);
    staff.root.localToWorld(tip.set(0,.135,-.012));
    const radius=.37*halfH/.78*min(1.5,.87*camera.aspect)*(.68+.32*cover);
    guard.wall.scale.set(radius,radius,.089);
    guard.animate(t,max(cover,flash)*.85,flash);
    if(cover>.2)sparks.burst(ward,cold,dt*920*cover,'ward');
    armor.animate(t,d.armor&&!d.ended?.52:0,d.hit);
    blue.position.copy(tip);blue.color.setHex(color);
    blue.intensity=.12+.85*power;
    if(cover||flash){
      blue.position.copy(ward);
      blue.color.setHex(cold);blue.intensity=1.5*cover+4*flash;
    }
    hitLight.intensity*=Math.exp(-dt*10);
    charged.root.visible=false;
    if(power>.08){
      charged.show(tip,.052*power*s,color,t);
      sparks.trail(tip,color,-.24,dt*365*power,.39);
    }
    lightning.tick(dt);
    ink.render(dt,pen,renderer.getPixelRatio());
    if(pen?.current){
      const p=fromScreen({x:pen.tip.x/width,y:pen.tip.y/height});
      blue.position.copy(p);blue.color.setHex(0xffad43);blue.intensity=2.2;
    }
    for(const obj of spells)obj.hide();
    d.shots.forEach((shot,i)=>{
      const f=shot.progress,a=shot.from;
      const tint=shot.reflected?0xff5115:colors[shot.rune]??color;
      if(shot.rune==='bolt'){
        blue.position.lerpVectors(a,strike,f);blue.color.setHex(tint);blue.intensity=14;
        return;
      }
      const obj=spells[i]??=projectile(world);
      const point=u=>{
        const p=vec().lerpVectors(a,strike,u);
        p.y+=sin(PI*u)*.27;
        p.x+=sin(PI*u)*(shot.reflected?-.4:.18);
        return p;
      };
      const p=point(f);
      const r=shot.reflected?RADIUS:shot.rune==='fire'?.195:.062+shot.power*.064;
      obj.show(p,r,tint,t,point(max(0,f-.32)),!shot.rune&&hero.spell.id===13);
      sparks.trail(p,tint,1.45,dt*1280,.92);
      blue.position.copy(p);blue.color.setHex(tint);blue.intensity=3+shot.power*3;
    });
    hot.intensity=0;
    ball.hide();
    const b=d.incoming;
    if(b){
      if(b.charge===1&&!b.origin){
        b.origin=hand.clone();b.z0=hand.z;
        b.bend=(d.attack%2?1:-1)*(camera.aspect<1?.26:.64);
      }
      const c=b.charge,f=b.progress;
      const point=u=>path(b,u);
      const p=point(f);
      const tint=b.lance?0xff0422:fire;
      ball.show(p,RADIUS*(.08+.92*c),tint,t,point(max(0,f-(b.lance?.75:.39))),b.lance);
      sparks.trail(p,tint,f?-1.5:-.26,dt*(f?1670:540)*c,.83);
      hot.position.copy(p);hot.position.z+=.22*(1-f);
      hot.intensity=c*(5+.6*sin(27*t));
    }else if(ricochet){
      const f=ricochet.progress;
      const point=u=>vec(ricochet.sign*u*4.85,u*3.4,-u*9.5).add(ricochet.from);
      const p=point(f);
      ball.show(p,RADIUS,fire,t,point(max(0,f-.16)));
      sparks.trail(p,fire,1.6,dt*1700,1.15);
      hot.position.copy(p);hot.intensity=5*(1-f);
      ricochet.progress+=dt/.72;
      if(ricochet.progress>=1)ricochet=null;
    }
    sparks.tick(dt);
    if(slowTime<6)grade.render(scene,camera);
    else renderer.render(scene,camera);
  }
  return {prepare,render,event,size};
}
