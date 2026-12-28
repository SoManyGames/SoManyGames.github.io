import {test} from 'node:test';
import assert from 'node:assert/strict';
import {World, screenHand} from '../games/telekinesis/world.js';

function setup() {
  const events = [];
  const world = new World(400,800, event => events.push(event));
  const cube = world.items[1];
  function advance(ms) {
    for(let i=0;i<ms;i+=10) world.update(.01);
  }
  function show(pose, point = cube, n = 4) {
    for(let i=0;i<n;i++) {
      world.observe(pose && {pose,x:point.x,y:point.y,palmX:.62,palmY:.74},world.time*1000);
      advance(40);
    }
  }
  return {events,world,cube,advance,show};
}

test('Видеокадр, прицел и центр ладони используют один масштаб и одно отражение',()=>{
  const hand={pose:'lock',x:.6,y:.3,palmX:.52,palmY:.6};
  const front=screenHand(hand,800,600,400,900,true);
  const rear=screenHand(hand,800,600,400,900,false);
  assert.ok(Math.abs(front.x-.2)<1e-6 && Math.abs(rear.x-.8)<1e-6);
  assert.ok(Math.abs(front.palmX-.44)<1e-6 && Math.abs(rear.palmX-.56)<1e-6);
  assert.equal(front.y,.3);
  assert.equal(front.palmY,.6);
  assert.equal(front.pose,'lock');
  assert.ok(Math.abs(screenHand(hand,400,800,800,400,false).y+.3)<1e-6);
});

test('Кулак подсвечивает одну цель. Смена позы сохраняет её до захвата',()=>{
  const {world,cube,show,events}=setup();
  show('aim');
  assert.equal(world.hover,cube);
  assert.equal(world.held,null);
  show('lock',{x:.5,y:.41},2);
  assert.equal(world.held,null);
  show('lock',{x:.5,y:.41},2);
  assert.equal(world.held,cube);
  show('aim',world.items[0]);
  assert.ok(world.distance(cube,world.items[0])<10);
  assert.equal(world.hover,null);
  assert.deepEqual(events,['lock']);
});

test('Без захвата открытая ладонь ничего не бросает. Вдали от цели захват не срабатывает',()=>{
  const {world,events,show,advance}=setup();
  show('push');
  show('pull');
  show('aim');
  advance(500);
  show('lock',{x:.9,y:.2});
  assert.equal(world.held,null);
  assert.deepEqual(events,[]);
});

test('При потере руки и кратком повороте кисти предмет остаётся закреплённым',()=>{
  const {world,cube,events,show,advance}=setup();
  show('lock');
  show('push',world.gate,2);
  show(null);
  advance(600);
  show('push',world.gate,1);
  show('pull',world.gate,2);
  show('lock');
  assert.equal(world.held,cube);
  assert.deepEqual(events,['lock']);
});

test('Разворот притягивает реликвию к ладони, повторный захват и бросок дают одно очко',()=>{
  const {world,cube,events,show,advance}=setup();
  show('aim');
  show('lock');
  show('pull');
  assert.equal(cube.state,'pulling');
  show('pull',world.gate,18);
  assert.equal(cube.state,'near');
  assert.ok(Math.abs(cube.x-.62)<.01 && cube.y>.65 && cube.z>1.5);
  show('lock',world.gate,10);
  assert.equal(cube.state,'held');
  assert.ok(world.inRing);
  show('push',{x:.1,y:.81});
  assert.equal(cube.state,'flying');
  assert.ok(cube.z<1);
  assert.equal(world.held,null);
  advance(600);
  assert.equal(world.hits,1);
  assert.equal(cube.state,'returning');
  world.resize(1280,720);
  advance(800);
  assert.equal(cube.state,'free');
  assert.equal(world.hits,1);
  assert.deepEqual(events,['lock','pull','catch','lock','push','hit']);
});

test('Без камеры можно притянуть и бросить прямо из руки. При промахе реликвия возвращается',()=>{
  const {world,cube,events,advance}=setup();
  world.aim(cube);
  world.lock(world.hover);
  world.cast('pull');
  advance(520);
  assert.equal(cube.state,'near');
  world.cast('push');
  assert.equal(cube.state,'flying');
  advance(1300);
  assert.equal(cube.state,'free');
  assert.equal(world.hits,0);
  assert.deepEqual(events,['lock','pull','catch','push']);
});
