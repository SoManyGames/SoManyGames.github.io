import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Group, Quaternion, Vector3} from '../games/face-racing/vendor/three.module.min.js';
import {cameraFrame, measure, Wrist, pointerPose, rest} from '../games/neon-blade/wrist.js';
import {positionGrip} from '../games/neon-blade/view.js';
import {forge} from '../games/neon-blade/forge.js';
import {HandScan, matchPatch} from '../games/neon-blade/preview.js';
import {armAxis} from '../games/neon-blade/forearm.js';

const close = (x,y) => assert.ok(Math.abs(x-y)<1e-5, x+' != '+y);
function sample({roll=0,pitch=0,twist=0,w=960,h=540,x=.5,y=.52,size=1}={}) {
  const p=[], world=[];
  for(const [id,u,v] of [[0,0,-40],[5,-34,40],[9,-11,48],[13,11,48],[17,34,40]]) {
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

test('Вертикальный кадр для распознавания сохраняет пропорции и не рисует поверх видео', () => {
  const video={videoWidth:720,videoHeight:1280};
  const calls=[];
  const ctx={
    setTransform:(...args)=>calls.push(args),
    drawImage:(...args)=>calls.push(args)
  };
  const buffer={getContext:()=>ctx};
  cameraFrame(video,buffer,true);
  assert.deepEqual([buffer.width,buffer.height],[405,720]);
  assert.deepEqual(calls,[[-1,0,0,1,405,0],[video,0,0,405,720]]);
});

test('Неподвижный кулак сохраняет позу, изменение картинки возобновляет анализ', () => {
  let value=0, calls=0;
  const scan=new HandScan(()=>({
    getContext:()=>({
      drawImage(){}, clearRect(){}, putImageData(){},
      getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4).fill(value)})
    })
  }));
  const frame={width:64,height:64};
  const detector={detectForVideo(source) {
    calls++;
    if (calls===1 || calls===7) return {landmarks:[]};
    assert.notEqual(source,frame);
    return {landmarks:[[{x:.3,y:.4},{x:.7,y:.6}]]};
  }};
  let pose;
  for(let i=0;i<6;i++) pose=scan.detect(detector,frame,i*40);
  assert.equal(scan.detect(detector,frame,240),pose);
  assert.equal(calls,6);
  value=60;
  assert.deepEqual(scan.detect(detector,frame,280).landmarks,[]);
  assert.equal(calls,7);
  scan.reset();
  assert.equal(scan.exposure,0);
  assert.equal(scan.held,null);
});

test('Уменьшение области до одной костяшки отличимо от удаления всего кулака', () => {
  const patch=value=>new Uint8ClampedArray(32*32*4).fill(value);
  const scan=new HandScan(()=>({getContext:()=>({clearRect(){}})}));
  const grip={time:0,side:100,pixels:patch(80),result:{landmarks:[[]]}};
  assert.equal(scan.partial(null,grip,0),false);
  scan.pixels=()=>({pixels:patch(84)});
  assert.equal(scan.partial(null,{side:54,pixels:patch(126)},160),true);
  scan.pixels=()=>({pixels:patch(125)});
  assert.equal(scan.partial(null,{side:54,pixels:patch(83)},200),false);
  scan.reset();
  assert.equal(scan.reference,null);
});

test('Повторный поиск кулака возвращает точки в координатах всего видео', () => {
  for (const [width,height] of [[400,720],[720,400]]) {
    const scan=new HandScan(()=>({
      getContext:()=>({
        drawImage(){},clearRect(){},
        getImageData:()=>({data:new Uint8ClampedArray(32*32*4)})
      })
    }));
    scan.exposure=3;
    const detector={detectForVideo:()=>({landmarks:[[{x:.5,y:.5,z:-.1}]]})};
    const {landmarks:[[p]]}=scan.detect(detector,{width,height},100);
    close(p.x,.5);
    close(p.y,(Math.round((height-504)*.8)+252)/height);
    close(p.z,-50.4/width);
  }
});

const blade = pose => new Vector3(0,1,0).applyQuaternion(pose.rotation);
const tip = grip => grip.localToWorld(new Vector3(0,.75,0));

// Two ambiguous knuckle orderings for the same right fist. The index MCP
// remains above the wrist and the folded fingertips are hidden in the palm.
function fist({side=1,angle=0,z=0,x=.5}={}) {
  const points=[], world=[];
  for (const [i,u,v] of [[0,0,0],[2,4,50],[5,0,70],[6,-4,68],[8,1,35],
    [9,15,62],[10,14,55],[12,14,30],[13,30,54],[14,26,47],[16,23,30],
    [17,45,46],[18,37,44],[20,35,28]]) {
    const r=new Vector3(u*side,v,u*z).applyAxisAngle(new Vector3(0,0,1),-angle);
    points[i]={x:x+r.x/405,y:.65-r.y/720,z:-r.z/405};
    world[i]={x:r.x/1000,y:-r.y/1000,z:-r.z/1000};
  }
  return measure(points,world,405,720,{x:.44,y:-.9});
}

test('Смена стороны костяшек не выворачивает правый кулак. Наклон сохраняется у края экрана', () => {
  const grip=new Group();
  for (const side of [-1,1]) for (const angle of [-.22,0,.15,1.8,Math.PI,-2.4]) {
    const p=fist({side,angle,x:.72,z:.6});
    assert.equal(p.fist,1);
    positionGrip(grip,p,.5,0);
    const projected=v=>[v.x/-v.z,v.y/-v.z];
    const [x,y]=projected(grip.position), [u,v]=projected(tip(grip));
    const roll=Math.atan2(u-x,v-y);
    assert.ok(Math.cos(roll-angle)>.999);
    assert.ok(new Vector3(0,0,1).applyQuaternion(p.rotation).z>0);
  }
  assert.ok(blade(fist({z:-3})).z>.9);
  assert.ok(blade(fist({z:3})).z<-.9);
});

test('Открытый ряд костяшек задаёт ось хвата при повороте кулака обеими сторонами', () => {
  function grasp(bases,thumb,fold) {
    const points=[];
    const put=(i,x,y)=>{points[i]={x:.5+x/405,y:.65-y/720,z:0}};
    put(0,0,0);
    put(2,...thumb);
    bases.forEach(([x,y],j)=>{
      put(5+4*j,x,y);
      put(6+4*j,x+fold[0],y+fold[1]);
      put(8+4*j,x*.7,y*.7);
    });
    const hand=measure(points,null,405,720);
    assert.equal(hand.fist,1);
    return blade(hand);
  }
  const back=grasp([[-57,79],[-31,81],[-7,77],[17,70]],[-65,0],[-15,-22]);
  const palm=grasp([[10,82],[-15,68],[-38,54],[-63,40]],[50,70],[-8,24]);
  assert.ok(back.x<-.8 && back.y>0);
  assert.ok(palm.x>.65 && palm.y>0);
});

test('Перспектива не переворачивает меч у края экрана при сгибе к камере', () => {
  const grip=new Group();
  for(const z of [-3,-6,-12,-30]) {
    const pose=fist({x:.78,z});
    pose.y=.79;
    positionGrip(grip,pose,.49,0);
    const v=new Vector3(0,1,0).applyQuaternion(grip.quaternion);
    const {x,y,z:depth}=grip.position;
    const dx=v.x-x*v.z/depth, dy=v.y-y*v.z/depth;
    const measured=blade(pose);
    assert.ok(measured.z>.9 && v.z>0 && dy>0);
    close(dx/dy,measured.x/measured.y);
  }
});

test('Дрожание угла не разгоняет фильтр. Устойчивый поворот проходит целиком', () => {
  for (const fps of [20,30,60]) {
    const wrist=new Wrist(), step=1000/fps;
    const noise={x:0,y:0,error:3};
    wrist.sample(fist(),0,true,noise);
    const angles=[];
    for(let i=1;i<=fps;i++) {
      const pose=wrist.sample(fist({angle:i%2?.06:-.06}),i*step,true,noise);
      angles.push(Math.asin(blade(pose).x));
    }
    assert.ok(Math.max(...angles)-Math.min(...angles)<.03);
    let pose;
    for(let i=1;i<=fps;i++) {
      pose=wrist.sample(fist({angle:1.55}),1000+i*step,true,{x:0,y:0,error:24});
    }
    assert.ok(blade(pose).x>.99);
  }
});

test('Новая поза после пропуска начинается от видимого хвата и не скачет за один кадр', () => {
  const wrist=new Wrist(), start=wrist.sample(fist(),0,true);
  const end=fist({angle:1.4,x:.65});
  wrist.reset(start);
  const first=wrist.sample(end,300,true);
  assert.ok(start.rotation.angleTo(first.rotation)<.15);
  const progress=(first.x-start.x)/(end.x-start.x);
  assert.ok(progress>0 && progress<.25);
  const normal=new Wrist(), delayed=new Wrist();
  for (const w of [normal,delayed]) w.sample(fist(),0,true);
  const continuous=normal.sample(end,40,true);
  const resumed=delayed.sample(end,145,true);
  close(continuous.x,resumed.x);
  close(continuous.y,resumed.y);
  close(continuous.rotation.angleTo(resumed.rotation),0);
  wrist.reset();
  close(wrist.sample(end,600,true).rotation.angleTo(end.rotation),0);
});

test('Смещение изображения переносит хват при одиночном сбое. Реальный взмах проходит сразу', () => {
  const patch=(x,y)=>{
    const data=new Uint8ClampedArray(32*32*4);
    for(let i=0;i<32;i++) for(let j=0;j<32;j++)
      data[(j*32+i)*4+1]=((i-x)*37+(j-y)*17+500)%241;
    return data;
  };
  const motion=matchPatch(patch(0,0),patch(2,-1),160,400,800);
  close(motion.x,.025);
  close(motion.y,-.00625);
  const wrist=new Wrist();
  const a=wrist.sample(fist(),0,false);
  const glitch=wrist.sample(fist({side:-1,angle:2}),40,false,motion);
  close(a.rotation.angleTo(glitch.rotation),0);
  close(glitch.x-a.x,motion.x);
  const swung=fist({angle:2.4});
  const b=wrist.sample(swung,80,false,{...motion,error:45});
  close(b.rotation.angleTo(swung.rotation),0);
});

test('Ось предплечья берётся по двум границам. Однотонный фон не задаёт ложный локоть', () => {
  const data=new Uint8ClampedArray(96*96*4).fill(255);
  assert.equal(armAxis(data,Math.PI/2),null);
  for(let y=0;y<96;y++) for(let x=0;x<96;x++) {
    if(Math.abs(x-48-(y-48)*.5)<12) data[(y*96+x)*4]=65;
  }
  const arm=armAxis(data,Math.PI/2);
  assert.ok(arm.y<-.8 && Math.abs(arm.x/(-arm.y)-.5)<.1);
});

test('Клинок всегда направлен от мизинца к указательному пальцу, в том числе за спину', () => {
  const grip=new Group();
  for (const [w,h] of [[960,540],[540,960]]) {
    for (let i=0;i<24;i++) {
      const angle=Math.PI*i/12;
      for (const axis of ['pitch','roll','twist']) {
        const input = {[axis]:angle,w,h};
        const pose = sample(input);
        const expected = new Vector3(-1,0,0)
          .applyAxisAngle(new Vector3(0,1,0),input.twist||0)
          .applyAxisAngle(new Vector3(1,0,0),input.pitch||0)
          .applyAxisAngle(new Vector3(0,0,1),-(input.roll||0));
        positionGrip(grip,pose,w/h,0);
        close(tip(grip).sub(grip.position).normalize().distanceTo(expected),0);
      }
    }
  }
  assert.equal(measure(null,null,640,480),null);
  assert.equal(sample({size:.01}),null);
});

test('Сгиб на себя и от себя меняет знак глубины острия уже на первом кадре', () => {
  const grip=new Group();
  for (const sign of [-1,1]) {
    const pose=new Wrist().sample(sample({twist:sign*Math.PI/2}),0,true);
    positionGrip(grip,pose,1.6,0);
    assert.ok(sign*(tip(grip).z-grip.position.z)>.73);
    if (sign>0) assert.ok(tip(grip).z>0);
  }
});

test('Приближение кулака приближает рукоять. Смещение руки не меняет направления', () => {
  const grip=new Group();
  let last=-Infinity;
  for (const size of [.55,.8,1,1.35,1.9]) {
    const pose=sample({x:.32*size,y:.28*size,size});
    positionGrip(grip,pose,1.6,0);
    assert.ok(grip.position.z>last);
    last=grip.position.z;
    close(grip.quaternion.angleTo(sample().rotation),0);
  }
});

test('Сглаживание проходит через 180° без переворота. Потеря руки очищает историю', () => {
  const wrist=new Wrist();
  const a=sample({roll:Math.PI-.03}), b=sample({roll:Math.PI+.03});
  wrist.sample(a,0,true);
  b.rotation.fromArray(b.rotation.toArray().map(n=>-n));
  assert.ok(wrist.sample(b,40,true).rotation.angleTo(a.rotation)<.07);
  wrist.reset();
  close(wrist.sample(sample(),80,true).rotation.angleTo(sample().rotation),0);
});

test('Центр меняет исходный хват только по запросу и сохраняет полный оборот', () => {
  const wrist=new Wrist(), start=sample({roll:.65});
  wrist.sample(start,0,true);
  wrist.center();
  const centered=wrist.sample(start,40,true);
  close(centered.rotation.angleTo(new Quaternion()),0);
  close(centered.x,.5);
  close(centered.depth,0);
  for(const angle of [1.1,Math.PI,4.8,Math.PI*2]) {
    const pose=wrist.sample(sample({roll:.65+angle}),80,false);
    close(blade(pose).distanceTo(new Vector3(Math.sin(angle),Math.cos(angle),0)),0);
  }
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
    positionGrip(grip,sample({roll,twist:roll*2}),1.7,1);
    join();
    close(grip.localToWorld(new Vector3(.025,-.012,.042)).distanceTo(arm.position),0);
    close(grip.localToWorld(new Vector3(0,.75,0)).distanceTo(grip.position),.75);
  }
});
