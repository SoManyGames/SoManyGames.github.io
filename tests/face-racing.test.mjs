import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Calibration, drive, edge, pilot, race, speedAt, steering } from '../games/face-racing/endless.js';

test('Заезд продолжается после 1,5 км, скорость растёт и очередь машин ограничена',()=>{
 for(const [dt,scale] of [[1/60,.75],[.068,1]]){
  const g=race();
  let collected=0,previous=0;
  while(g.distance<100000){
   const event=drive(g,dt,pilot(g),scale);
   if(event==='bonus')collected++;
   assert.ok(g.speed>=previous&&g.speed<240);
   previous=g.speed;
   assert.ok(g.rows.length<=7);
   assert.ok(g.rows.at(-1).at>g.distance+240);
   assert.equal(g.hearts,3);
  }
  assert.ok(collected>1600);
  assert.equal(g.energy,g.rows.find(r=>!r.done).id);
  assert.equal(g.energy,collected);
  assert.ok(speedAt(100000)>speedAt(20000)&&speedAt(20000)>speedAt(1500));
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
 const g=race();
 g.distance=89;
 assert.equal(drive(g,.02,0,.75),'crash');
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
