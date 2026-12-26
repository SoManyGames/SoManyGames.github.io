import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group, Vector3} from '../games/face-racing/vendor/three.module.min.js';
import {cameraFrame, measure, relative, Wrist, pointerPose, rest} from '../games/neon-blade/wrist.js';
import {positionGrip} from '../games/neon-blade/view.js';
import {forge} from '../games/neon-blade/forge.js';
import {markHand} from '../games/neon-blade/preview.js';

const close = (x,y) => assert.ok(Math.abs(x-y)<1e-5, x+' != '+y);
function sample({roll=0,pitch=0,twist=0,w=960,h=540,x=.5,y=.52,size=1}={}) {
  const p=[], world=[];
  for(const [id,u,v] of [[0,0,-40],[5,-34,40],[9,-11,48],[13,11,45],[17,34,32]]) {
    const r=new Vector3(u,v,0)
      .applyAxisAngle(new Vector3(0,1,0),twist)
      .applyAxisAngle(new Vector3(1,0,0),pitch)
      .applyAxisAngle(new Vector3(0,0,1),-roll);
    p[id]={x:x+r.x*size/w, y:y-r.y*size/h,z:-r.z*size/w};
    world[id]={x:r.x/1000,y:-r.y/1000,z:-r.z/1000};
  }
  return measure(p,world,w,h);
}

test('Вся кисть попадает в анализ, отражается только фронтальная камера', () => {
  const transforms=[], draws=[];
  const video={videoWidth:1280,videoHeight:720};
  const buffer={getContext:()=>({
    setTransform:(...args)=>transforms.push(args),
    drawImage:(_,...args)=>draws.push(args)
  })};
  cameraFrame(video,buffer,false);
  cameraFrame(video,buffer,true);
  assert.deepEqual(transforms,[[1,0,0,1,0,0],[-1,0,0,1,720,0]]);
  assert.deepEqual(draws,[[0,0,720,405],[0,0,720,405]]);
});

test('Разметка 21 точки совпадает с кадром в обеих ориентациях без повторного отражения', () => {
  const points = Array.from({length:21},(_,i) => ({x:.15+i*.02,y:.8-i*.01}));
  for (const [width,height] of [[720,405],[405,720]]) {
    const calls = [], dots = [];
    const ctx = {
      setTransform:(...args)=>calls.push(args),
      beginPath(){}, moveTo(){}, lineTo(){}, stroke(){}, fill(){},
      arc:(x,y)=>dots.push([x,y])
    };
    const canvas = {width,height,getContext:()=>ctx};
    markHand(canvas,undefined);
    assert.equal(dots.length,0);
    markHand(canvas,points);
    assert.deepEqual(calls,[[1,0,0,1,0,0]]);
    assert.deepEqual(dots,points.map(p=>[p.x*width,p.y*height]));
  }
});

test('Вращение кулака в обе стороны не зависит от пропорций кадра и положения пальцев', () => {
  for(const [w,h] of [[960,540],[540,960]]) {
    const a=sample({w,h,roll:.18});
    for(const angle of [-.88,.39,1.43]) {
      const pose=relative(a,sample({w,h,roll:angle}));
      close(pose.roll,angle-.18);
      close(pose.pitch,0);
      close(pose.twist,0);
    }
  }
  assert.equal(measure(null,null,640,480),null);
  assert.equal(sample({size:.01}),null);
});

test('Наклон в глубину, разворот и перемещение кисти дают независимые сигналы', () => {
  const p=relative(sample(),sample({pitch:-.34,twist:.54,x:.35,y:.64,size:1.28}));
  close(p.pitch,-.34);
  close(p.twist,.54);
  close(p.depth,Math.log(1.28));
  assert.ok(p.x<0 && p.y>0);
  assert.ok(sample({pitch:Math.PI/2}));
});

test('Стойка отбрасывает неточные первые кадры. Центр и потеря руки сбрасывают сглаживание', () => {
  const wrist=new Wrist();
  for(let i=0;i<6;i++) {
    assert.equal(wrist.sample(sample({pitch:i<3 || i===4 ? -.8 : .05}),40*i,true),rest);
  }
  close(wrist.sample(sample({pitch:.05}),240,true).pitch,0);
  const turned=sample({roll:.65});
  assert.ok(wrist.sample(turned,280,true).roll>.5);
  wrist.center();
  close(wrist.sample(turned,325,true).roll,0);
  wrist.reset();
  close(wrist.sample(sample(),365,true).roll,-.65);
  close(wrist.sample(turned,410,false).roll,0);
});

test('В стойке видны острие и рукоять. В ручном режиме острие следует за касанием', () => {
  const grip=new Group();
  for(const aspect of [.46,.73,1,1.6,2.24]) {
    const height=Math.tan((56+12*Math.min(1,Math.max(0,1.45-aspect)))*Math.PI/360);
    function project(point) {
      return [.5-point.x/(2*height*aspect*point.z), .5+point.y/(2*height*point.z)];
    }
    const tip=()=>grip.localToWorld(new Vector3(0,.75,0));
    positionGrip(grip,rest,aspect,0);
    assert.ok([...project(tip()),...project(grip.position)].every(v=>v>0 && v<1));
    for(const [x,y] of [[.5,.4],[.88,.12],[.08,.7]]) {
      positionGrip(grip,pointerPose(x,y),aspect,0);
      const [u,v]=project(tip());
      close(u,x);
      close(v,y);
    }
  }
});

test('Модели держат общий хват. Наруч остаётся соединён с запястьем во время взмаха', () => {
  const {grip,arm,join}=forge();
  assert.equal(grip.children.length,2);
  for(const mesh of [arm,...grip.children]) {
    mesh.geometry.computeBoundingSphere();
    assert.ok(mesh.geometry.boundingSphere.radius>30);
  }
  for(const roll of [-1.25,0,.8]) {
    positionGrip(grip,{...rest,roll},1.7,1);
    join();
    close(grip.localToWorld(new Vector3(.025,-.012,.042)).distanceTo(arm.position),0);
    close(grip.localToWorld(new Vector3(0,.75,0)).distanceTo(grip.position),.75);
  }
});
