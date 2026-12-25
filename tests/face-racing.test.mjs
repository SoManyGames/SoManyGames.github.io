import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Calibration, drive, edge, pilot, points, race, speedAt, steering } from '../games/face-racing/endless.js';
import { distanceAt } from '../games/face-racing/traffic.js';

function seeded(seed){
 return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
}

test('Заезд продолжается после 1,5 км, скорость растёт и очередь машин ограничена',()=>{
 for(const [dt,scale] of [[1/60,.75],[.068,1]]){
  const g=race(false,seeded(109));
  let collected=0,previous=0,available=0;
  while(g.distance<100000){
   const bolt=g.bolts.find(b=>b.at>g.distance);
   const event=drive(g,dt,pilot(g),scale);
   if(bolt&&bolt.at<=g.distance)available++;
   if(event==='bonus')collected++;
   assert.ok(g.speed>=previous&&g.speed<240);
   previous=g.speed;
   assert.ok(g.traffic.length<=18&&g.bolts.length<=7&&g.route.length<=8);
   assert.ok(g.nextPass>=g.time+7);
   assert.equal(g.hearts,3);
  }
  assert.ok(collected>200&&g.closePasses>40);
  assert.equal(available,collected);
  assert.equal(g.energy,collected);
  assert.ok(speedAt(100000)>speedAt(20000)&&speedAt(20000)>speedAt(1500));
 }
});

test('До выбора полосы видны препятствия и поворотники. Водитель успевает без торможения',()=>{
 const g=race(false,seeded(37)),dt=.05;
 let pose=0,target=0,last=0;
 while(g.distance<80000){
  const [prev,next]=g.route;
  if(next.enter!==last){
   last=next.enter;
   const gap=next.enter-prev.exit;
   assert.ok(gap>=(Math.abs(prev.lane-next.lane)===2?1.16:.82));
   const decision=next.enter-1.08,seen=new Set();
   for(const c of g.traffic.filter(c=>c.pass>=next.enter&&c.pass<next.exit)){
    assert.notEqual(c.lane,next.lane);
    if(seen.has(c.lane))continue;
    seen.add(c.lane);
    assert.ok(c.meetAt+c.velocity*(decision-c.pass)-distanceAt(decision)<=53);
    if(c.from!==c.lane)assert.ok(c.start-.86+.2<=decision);
   }
   assert.ok(seen.size>0);
  }
  // 320 ms to react, then a gradual head roll of at most 21 degrees/s at 6/10.
  const aim=g.time>=Math.max(prev.exit,next.enter-1.08+.32)?next.lane:prev.lane;
  pose+=Math.max(-3.5*dt,Math.min(3.5*dt,aim-pose));
  target+=(steering(pose*6,6)-target)*(1-Math.exp(-20*dt));
  drive(g,dt,target,1);
  assert.equal(g.hearts,3);
 }
});

test('Разные интервалы и скорости, перестроения в обе стороны, машины не пересекаются',()=>{
 const g=race(false,seeded(506)),dt=.05;
 let last=0,short=0,long=0,left=0,right=0;
 const speeds=new Set(),warned=new Map();
 while(g.time<400){
  drive(g,dt,pilot(g),.75);
  for(const a of g.traffic){
   if(a.pass>last){
    if(a.pass-last<.6)short++;
    if(a.pass-last>1.8)long++;
    last=a.pass;
    speeds.add(Math.round(a.velocity*3.6));
    assert.ok(a.velocity>0&&a.velocity<speedAt(a.meetAt)/3.6);
   }
   for(const b of g.traffic){
    if(a.pass<b.pass&&Math.abs(a.x-b.x)<.61)assert.ok(Math.abs(a.at-b.at)>=10);
   }
   if(a.signal){
    assert.equal(a.signal,a.lane-a.from);
    assert.ok(a.at-g.distance<54);
    if(!warned.has(a)){
     assert.equal(a.x,a.from);
     warned.set(a,g.time);
     if(a.signal<0)left++;else right++;
    }
   }
   if(a.turn){
    assert.ok(g.time-warned.get(a)>.78);
    assert.ok(a.at-g.distance>9);
   }
   if(g.time>=a.finish){
    assert.equal(a.signal,0);
    assert.equal(a.x,a.lane);
   }
  }
 }
 assert.ok(left>10&&right>10&&short>25&&long>25&&speeds.size>45);
});

test('Впритирку даёт 150 очков один раз после обгона, без касания и без защиты',()=>{
 for(const mode of ['close','wide','hit','protected']){
  const g=race(false,()=>.5);
  const car=g.traffic[0],x=mode==='wide'?-1:-.61;
  let awards=0;
  while(g.time<car.pass+.7){
   if(mode==='protected')g.grace=1;
   const event=drive(g,.02,mode==='hit'&&g.time>=car.pass?0:x,.75);
   if(event==='close'){
    assert.ok(car.at<g.distance-3.5);
    awards++;
   }
  }
  assert.equal(awards,mode==='close'?1:0);
  assert.equal(g.closePasses,awards);
  assert.equal(g.hearts,mode==='hit'?2:3);
  assert.equal(points(g),Math.floor(g.distance)+awards*150);
 }
});

test('Каждый наклон даёт своё положение, машина может проезжать центры всех полос',()=>{
 const g=race();
 for(const angle of [0,.025,.5,2.5,4.95,5,5.05,5.75,-.025,-5.75]){
  const target=steering(angle,5);
  assert.equal(target,angle/5);
  for(let i=0;i<60;i++)drive(g,1/60,target,.75);
  assert.ok(Math.abs(g.x-target)<.00001);
 }
 assert.equal(steering(45,5),edge);
 assert.equal(steering(-45,5),-edge);
});

test('За столкновение списывается одна жизнь, новый заезд начинается с нуля',()=>{
 const g=race(false,()=>.5);
 while(g.time<g.traffic[0].pass-.3)drive(g,.02,0,.75);
 const events=Array.from({length:16},()=>drive(g,.02,0,.75));
 assert.equal(events.filter(event=>event==='crash').length,1);
 assert.equal(g.hearts,2);
 for(let i=0;i<10;i++)assert.equal(drive(g,.02,0,.75),undefined);
 const next=race();
 assert.deepEqual([next.hearts,next.distance,next.energy,next.grace,next.x,next.turn],[3,0,0,0,0,0]);
});

test('Калибровка требует времени на подготовку и двух секунд стабильного положения',()=>{
 const c=new Calibration();
 for(let t=0;t<2000;t+=50)assert.equal(c.measure(1,t).phase,'prepare');
 for(let t=2000;t<4000;t+=50)assert.equal(c.measure(t%150===0?1.5:1,t).phase,'hold');
 const ready=c.measure(1,4000);
 assert.equal(ready.phase,'ready');
 assert.equal(ready.zero,1);
});

test('Наклон, движение, пауза потока и потеря лица не засчитываются как ровная поза',()=>{
 const c=new Calibration();
 for(let t=0;t<=6000;t+=50)assert.notEqual(c.measure(-9,t).phase,'ready');
 for(let t=6050;t<7900;t+=50)c.measure(0,t);
 assert.equal(c.measure(3,7900).progress,0);
 assert.equal(c.measure(3,8400).phase,'prepare');
 assert.equal(c.measure(null,8450).phase,'missing');
 assert.equal(c.measure(0,8500).phase,'prepare');
 c.reset();
 assert.equal(c.measure(0,11000).phase,'prepare');
});
