import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edge, race, speedAt } from '../games/face-racing/endless.js';
import { driveWheel, wheelAngles, wheelInput } from '../games/face-racing/wheel.js';
import { TiltFilter } from '../games/face-racing/tracking.js';

const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' ≠ '+expected);
const lock=wheelAngles[5];
function hold(g,angle,seconds=1,hz=60){
 for(let i=0;i<Math.round(seconds*hz);i++)driveWheel(g,1/hz,wheelInput(angle,lock),.75);
}

test('Слабый наклон ведёт машину в сторону всё время, пока игрок его держит',()=>{
 for(const sign of [-1,1]){
  const g=race();
  hold(g,sign*1.5);
  const x=g.x;
  assert.ok(x*sign>.2&&x*sign<.4);
  hold(g,sign*1.5);
  assert.ok((g.x-x)*sign>.2&&Math.abs(g.x)<1);
  const stopped=g.x;
  hold(g,0);
  assert.equal(g.turn,0);
  assert.equal(g.x,stopped);
  hold(g,-sign*1.5);
  assert.ok(Math.abs(g.x)<Math.abs(stopped));
 }
});

test('V2 с адаптивным фильтром сразу выпрямляет руль и сохраняет положение машины',()=>{
 for(const hz of [30,60]){
  const g=race(),filter=new TiltFilter(),dt=1/hz;
  const tick=a=>driveWheel(g,dt,wheelInput(a,lock,filter,dt),.75);
  for(let i=0;i<hz;i++)tick(-1.5);
  const left=g.x;
  assert.ok(left<-.2);
  for(let i=0;i<hz;i++)tick(-1.5);
  const stopped=g.x;
  assert.ok(stopped<left-.2);
  for(const a of [-.4,0,.2,0])tick(a);
  assert.equal(g.turn,0);
  assert.equal(g.x,stopped);
  tick(1.5);
  assert.ok(g.x>stopped);
  assert.ok(wheelInput(-1,lock,filter,dt)<=0);
 }
});

test('Шум у нуля не сдвигает машину, чувствительность монотонна, поворот ограничен',()=>{
 const g=race();
 g.x=.86;
 for(const angle of [0,.5,-.5,.32,-.1])hold(g,angle,.1);
 assert.equal(g.x,.86);
 let previous=0;
 for(const angle of wheelAngles){
  assert.ok(wheelInput(2,angle)>previous);
  previous=wheelInput(2,angle);
  assert.equal(wheelInput(-2,angle),-previous);
  assert.equal(wheelInput(angle,angle),1);
  assert.equal(wheelInput(-90,angle),-1);
 }
 hold(g,17);assert.equal(g.x,edge);
 hold(g,-17);assert.equal(g.x,-edge);
 hold(g,0);assert.equal(g.x,-edge);
});

test('Одинаковые повороты при 15, 30, 60 и 120 кадрах в секунду',()=>{
 const path=hz=>{
  const g=race();
  for(const angle of [-1,-2,1.5,0,2])hold(g,angle,1,hz);
  return g.x;
 };
 for(const fps of [15,30,120])close(path(fps),path(60));
});

test('Быстрый манёвр успевает сменить полосу, столкновения и молнии работают',()=>{
 const g=race(false,()=>.5),other=race(false,()=>.5);
 hold(g,lock,.35);
 assert.ok(g.x>.9&&g.x<1.1);
 const until=g.traffic[0].pass+.3;
 while(g.time<until)driveWheel(g,.04,0,.75);
 while(other.time<until)driveWheel(other,.04,0,.75);
 assert.equal(g.energy,1);
 assert.equal(g.hearts,3);
 assert.equal(g.speed,speedAt(g.distance));
 assert.equal(other.hearts,2);
});
