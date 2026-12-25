import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edge, race, speedAt } from '../games/face-racing/endless.js';
import { driveWheel, phoneRoll, wheelAngles, wheelInput } from '../games/face-racing/wheel.js';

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
 const g=race();
 hold(g,lock,.35);
 assert.ok(g.x>.9&&g.x<1.1);
 g.distance=87;
 assert.equal(driveWheel(g,.04,0,.75),'bonus');
 assert.equal(g.energy,1);
 assert.equal(g.speed,speedAt(87));
 const other=race();
 other.distance=87;
 assert.equal(driveWheel(other,.04,0,.75),'crash');
 assert.equal(other.hearts,2);
});

test('Датчик отслеживает опускание правого и левого края при развороте экрана',()=>{
 for(const sign of [-1,1]){
  close(phoneRoll(0,sign*8,0),sign*8);
  close(phoneRoll(0,sign*8,180),-sign*8);
  close(phoneRoll(sign*8,-60,90),sign*8);
  close(phoneRoll(sign*8,60,270),-sign*8);
  close(phoneRoll(sign*8,60,-90),-sign*8);
  close(phoneRoll(90,sign*85,0),0);
 }
 assert.equal(phoneRoll(null,0,0),null);
 assert.equal(phoneRoll(0,null,0),null);
 assert.equal(phoneRoll(4,NaN,90),null);
});
