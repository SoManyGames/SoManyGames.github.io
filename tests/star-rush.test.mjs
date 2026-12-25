import {test} from 'node:test';
import assert from 'node:assert/strict';
import {edge,laneAngles,roll,smoothTilt} from '../games/head-control.js';
import {battle,pilot,shipY,step} from '../games/star-rush/battle.js';

test('Наклон в зеркальном кадре ведёт корабль к нужному краю, прямая голова возвращает в центр',()=>{
 const g=battle();
 const angle=roll({33:{x:.3,y:.45},263:{x:.7,y:.55}},960,720);
 assert.ok(Math.abs(angle-Math.atan2(72,384)*180/Math.PI)<1e-8);
 assert.equal(roll(null,960,720),null);
 assert.equal(roll({33:{x:.3,y:.45},263:{x:.31,y:.55}},960,720),null);
 let target=0;
 for(const [sample,x] of [[-angle,-edge],[angle,edge],[3,.5],[0,0]]){
  for(let i=0;i<30;i++){
   target=smoothTilt(target,sample,laneAngles[5],1/30);
   step(g,1/30,target);
   assert.ok(Math.abs(g.x)<=edge);
  }
  assert.ok(Math.abs(g.x-x)<.002);
 }
});

test('Автоогонь разбивает строй, бонус даёт три луча на восемь секунд',()=>{
 const g=battle();
 for(let i=0;i<150;i++)step(g,1/60,0);
 assert.ok(g.score>0&&g.shots.length>0&&g.enemies.length<10);
 g.drops=[{kind:'triple',x:0,y:shipY}];
 step(g,.005,0);
 assert.equal(g.triple,8);
 g.shots=[];g.cooldown=0;
 step(g,.005,0);
 assert.equal(g.shots.length,3);
 assert.equal(new Set(g.shots.map(s=>s.vx)).size,3);
 for(let i=0;i<120;i++)step(g,.068,0);
 assert.equal(g.triple,0);
});

test('Щит принимает один удар, неуязвимость не даёт потерять несколько жизней сразу',()=>{
 const g=battle();
 g.drops=[{kind:'shield',x:0,y:shipY}];
 step(g,.01,0);
 assert.ok(g.shield);
 const volley=()=>{
  g.bolts=Array.from({length:3},()=>({x:0,y:shipY-.04,vx:0,vy:.5}));
  step(g,.068,0);
 };
 volley();
 assert.equal(g.shield,false);
 assert.equal(g.hearts,3);
 volley();
 assert.equal(g.hearts,3);
 for(let i=0;i<100;i++)step(g,1/60,0);
 volley();
 assert.equal(g.hearts,2);
});

test('Бездействие ведёт к поражению. После поражения счёт и поле не меняются',()=>{
 const g=battle();
 for(let i=0;i<600;i++)step(g,.068,0);
 assert.equal(g.hearts,0);
 const snapshot=structuredClone(g);
 step(g,.068,edge);
 assert.deepEqual(g,snapshot);
});

test('Демо переживает смену волн, бой с боссом и начало второго цикла',()=>{
 for(const dt of [1/60,.068]){
  const g=battle(),types=new Set();
  while(g.time<85&&g.hearts&&g.wave<7){
   step(g,dt,pilot(g));
   for(const event of g.events)types.add(event.enemy||event.kind);
   assert.ok(g.enemies.length<=18&&g.shots.length<=15&&g.bolts.length<=16);
   assert.ok(g.multiplier>=1&&g.multiplier<=5);
  }
  assert.equal(g.wave,7);
  for(const name of ['wing','bug','tank','boss','shield','triple'])assert.ok(types.has(name),name);
  assert.ok(g.score>10000);
 }
});
