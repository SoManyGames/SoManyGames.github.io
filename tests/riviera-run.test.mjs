import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advance, command, newRun, roof, score} from '../games/riviera-run/run.js';
import {angles, Gestures} from '../games/riviera-run/gestures.js';
import {random} from '../games/face-racing/geometry.js';
import {courier} from '../games/riviera-run/courier.js';
import {Group, Box3} from '../games/face-racing/vendor/three.module.min.js';

function face(w,h,yaw,pitch,roll=0) {
  const rad=Math.PI/180;
  const [a,b,c]=[yaw*rad,pitch*rad,roll*rad];
  const p=[];
  function point(x,y) {
    const z=-y*Math.sin(b);
    const u=x*Math.cos(a)-z*Math.sin(a),v=y*Math.cos(b);
    return {x:.44+(u*Math.cos(c)-v*Math.sin(c))/w,y:.56+(u*Math.sin(c)+v*Math.cos(c))/h,
      z:(z*Math.cos(a)+x*Math.sin(a))/w};
  }
  for(const [l,r] of [[33,263],[127,356],[234,454]]){p[l]=point(-56,0);p[r]=point(56,0)}
  for(const [t,j] of [[109,148],[10,152],[338,377]]){p[t]=point(0,-95);p[j]=point(0,95)}
  return {faceLandmarks:[p]};
}

test('Riviera Run — знак поворота и кивка в зеркальном кадре не зависит от ориентации камеры',()=>{
  for(const [w,h] of [[640,480],[480,640]]) {
    for(const a of [-17,0,17])for(const b of [-12,0,12]){
      const [roll,nod,yaw]=angles(face(w,h,a,b,13),w,h);
      assert.ok(Math.abs(roll-13)<.001 && Math.abs(yaw-a)<.001 && Math.abs(nod-b)<.7);
    }
    const [x,y]=angles(face(w,h,0,0,-13),w,h);
    assert.ok(Math.abs(x+13)<.001 && Math.abs(y)<.001);
  }
  assert.equal(angles({faceLandmarks:[]},640,480),null);
});

test('Riviera Run — наклон и поворот по отдельности и вместе меняют ровно одну полосу',()=>{
  for(const smooth of [true,false])for(const sign of [-1,1]){
    const tracker=new Gestures(), side=sign>0?'right':'left', opposite=sign>0?'left':'right';
    const pose=(roll,yaw,nod=0)=>angles(face(640,480,4+sign*yaw,nod,-3+sign*roll),640,480);
    for(let t=0;t<=1250;t+=50)tracker.calibrate(pose(0,0),t);
    let t=1250;
    const read=(...args)=>tracker.read(pose(...args),t+=33,[6.5,6.8,8.5],smooth);
    assert.deepEqual(read(5,7),[]);
    assert.deepEqual(read(7,0),[side]);
    assert.equal(tracker.side,sign);
    assert.deepEqual(read(11,14),[]);
    assert.deepEqual(read(0,15),[]);
    assert.deepEqual(read(0,0),[]);
    assert.deepEqual(read(0,9),[side]);
    assert.equal(tracker.side,sign);
    assert.deepEqual(read(10,12),[]);
    assert.deepEqual(read(11,0),[]);
    assert.deepEqual(read(0,0),[]);
    assert.deepEqual(read(11,13,12),[side,'up']);
    assert.deepEqual(read(0,-14,-12),[opposite,'down']);
    assert.deepEqual(read(12,0),[side]);
    assert.deepEqual(read(0,0),[]);
    assert.equal(tracker.side,0);
  }
});

test('Riviera Run — противоположные сигналы не дрожат, после потери лица нужна нейтраль',()=>{
  const tracker=new Gestures();
  for(let t=0;t<=1250;t+=50)tracker.calibrate([0,0,0],t);
  let t=1250;
  const read=p=>tracker.read(p,t+=40,[6,7,9],true);
  assert.deepEqual(read([8,0,-12]),[]);
  assert.deepEqual(read([13,0,-12]),['right']);
  for(const yaw of [-13,-11,-13])assert.deepEqual(read([8,0,yaw]),[]);
  assert.deepEqual(read([0,0,-13]),['left']);
  assert.deepEqual(read(null),[]);
  assert.deepEqual(read([0,0,12]),[]);
  assert.deepEqual(read([9,0,0]),[]);
  assert.deepEqual(read([0,0,0]),[]);
  assert.deepEqual(read([0,0,12]),['right']);
});

test('Riviera Run — резкая смена наклона и поворота отсекает одиночный сбой кивка',()=>{
  for(const sign of [-1,1]){
    const tracker=new Gestures();
    for(let t=0;t<=1250;t+=50)tracker.calibrate([0,0,0],t);
    let t=1250;
    const read=(r,n,y)=>tracker.read([r,n*sign,y],t+=40,[6.5,6.8,8.5],true);
    assert.deepEqual(read(-12,.4,-12),['left']);
    assert.deepEqual(read(6.8,-5.8,8.9),['right']);
    assert.deepEqual(read(11,-3.2,12),[]);
    assert.deepEqual(read(-12,10,-12),['left',sign>0?'up':'down']);
    assert.deepEqual(read(11,-12,12),['right',sign>0?'down':'up']);
  }
});

test('Riviera Run — раздельные режимы исключают второй жест',()=>{
  for(const mode of ['roll','yaw']){
    const tracker=new Gestures();
    const pose=(roll,yaw)=>angles(face(480,640,yaw,0,roll),480,640,mode);
    for(let t=0;t<=1250;t+=50)tracker.calibrate(pose(0,0),t);
    const roll=mode==='roll';
    assert.deepEqual(tracker.read(roll?pose(0,16):pose(15,0),1290,[6,7,8],true),[]);
    assert.deepEqual(tracker.read(pose(-12,15),1330,[6,7,8],true),[roll?'left':'right']);
  }
});

test('Riviera Run — удержание жеста, шум и возврат лица не дают повторных команд',()=>{
  const tracker=new Gestures();
  for(let t=0;t<=1300;t+=50)if(tracker.calibrate([4,-5],t)===1)break;
  assert.deepEqual(tracker.zero,[4,-5]);
  let t=1300;
  const read=p=>tracker.read(p,t+=40,[8,7],true);
  assert.deepEqual(read([5,-6]),[]);
  assert.deepEqual(read([21,8]),['right','up']);
  for(let i=0;i<20;i++)assert.deepEqual(read([19+i%3,6]),[]);
  assert.deepEqual(read(null),[]);
  assert.deepEqual(read([-13,-20]),[]);
  for(let i=0;i<5;i++)assert.deepEqual(read([4,-5]),[]);
  assert.deepEqual(read([-13,-20]),['left','down']);
  assert.deepEqual(read([20,-5]),['right']);
});

function calibrated() {
  const tracker=new Gestures();
  for(let t=0;t<=1250;t+=50)tracker.calibrate([2,-9],t);
  return tracker;
}

test('Riviera Run — возврат в центр с небольшим перелётом не меняет действие',()=>{
  for(const smooth of [true,false])for(const hz of [15,30,60,120]){
    for(const dir of [-1,1])for(const hold of [0,hz]){
      const tracker=calibrated();
      let t=1250;
      const sample=y=>tracker.read([2,-9+y*dir],t+=1000/hz,[6,6],smooth);
      const first=dir>0?'up':'down', second=dir>0?'down':'up';
      assert.deepEqual(sample(14),[first]);
      for(let i=0;i<hold;i++)assert.deepEqual(sample(14),[]);
      for(const y of [12,7,2,0,-3,-4,-2,-1,0,1,-2,0])assert.deepEqual(sample(y),[]);
      for(let i=0;i<hz*.19;i++)assert.deepEqual(sample(0),[]);
      assert.equal(tracker.nodReady,true);
      assert.deepEqual(sample(-14),[second]);
      assert.deepEqual(sample(14),[first]);
    }
  }
});

test('Riviera Run — один боковой жест меняет полосу один раз, выпрямление не сдвигает героиню',()=>{
  for(const hz of [30,60,120]){
    const g=newRun(), tracker=calibrated();
    let t=1250;
    function hold(angle,duration,nod=0){
      for(let i=0;i<duration*hz;i++){
        const commands=tracker.read([2+angle,-9+nod],t+=1000/hz,[6,7],true);
        for(const key of commands)command(g,key);
        advance(g,1/hz);
      }
    }
    hold(3,.4);
    assert.equal(g.x,0);
    hold(3,.2,16);
    assert.ok(g.x===0 && g.y>1);
    hold(-16,.4);
    assert.ok(g.x===-1 && g.y>0 && !g.slide);
    hold(0,.4);
    assert.ok(g.x===-1 && !g.slide && g.grounded);
    hold(12,.6);
    assert.equal(g.x,0);
    assert.equal(g.events.filter(e=>e==='shift').length,2);
    hold(0,.2);
    hold(10,.2,-16);
    assert.ok(g.x===1 && g.slide>0);
    tracker.read(null,t+=40,[6,7],true);
    assert.equal(tracker.side,0);
    assert.equal(tracker.nod,0);
    assert.deepEqual(tracker.read([2,10],t+=40,[6,7],true),[]);
  }
});

test('Riviera Run — серия встречных кивков и наклонов без остановок и без пропуска полос',()=>{
  for(const hz of [15,24,30,60,120])for(const smooth of [true,false]){
    const tracker=calibrated(), g=newRun();
    let t=1250;
    const frames=Math.max(1,Math.round(hz*.09));
    for(let i=0;i<8;i++){
      const sign=i%2?-1:1;
      const got=[], expected=sign>0?['right','up']:['left','down'];
      for(let j=1;j<=frames;j++){
        const value=sign*(i===0?j/frames:2*j/frames-1);
        const keys=tracker.read([2+value*12,-9+value*10],t+=1000/hz,[6.5,6.8],smooth);
        for(const key of keys)command(g,key);
        got.push(...keys);
        advance(g,1/hz);
      }
      assert.deepEqual(got.sort(),expected.sort(),'camera '+hz+' smooth '+smooth+' stroke '+i);
      assert.equal(g.lane,sign>0?1:0);
      assert.equal(g.slide>0,sign<0);
    }
    for(const action of ['jump','slide','shift']){
      assert.equal(g.events.filter(e=>e===action).length,action==='shift'?8:4);
    }
  }
});

test('Riviera Run — сглаживание шкалы не съедает короткие наклоны прямо у порога',()=>{
  for(const hz of [60,120]){
    const tracker=calibrated(), got=[];
    for(let i=1;i<=hz;i++){
      const side=7*Math.sin(10*Math.PI*i/hz);
      got.push(...tracker.read([2+side,-9],1250+i*1000/hz,[6.5,6.8],true));
    }
    assert.deepEqual(got,Array(5).fill(['right','left']).flat());
  }
});

test('Riviera Run — продолжение кивка не дублирует жест, новый взмах с той же стороны срабатывает',()=>{
  for(const sign of [-1,1]){
    const tracker=calibrated(), event=sign>0?'up':'down';
    let t=1250;
    const read=angle=>tracker.read([2,-9+angle*sign],t+=20,[6.5,6.8],true);
    assert.deepEqual(read(5),[event]);
    for(const y of [7,10,12,15,18,17,14,12,14])assert.deepEqual(read(y),[]);
    assert.deepEqual(read(18),[event]);
    assert.deepEqual(read(0),[]);
    assert.deepEqual(read(7),[event]);
  }
});

test('Riviera Run — резкий кивок из уже наклонённой позы работает повторно без возврата в центр',()=>{
  for(const hz of [15,24,30,60,120])for(const sign of [-1,1])for(const smooth of [true,false]){
    const tracker=calibrated(), events=[];
    let t=1250;
    function move(from,to,ms){
      const frames=Math.max(1,Math.round(hz*ms/1000));
      for(let i=1;i<=frames;i++){
        const angle=sign*(from+(to-from)*i/frames);
        events.push(...tracker.read([2,angle-9],t+=1000/hz,[6,6.8],smooth));
      }
    }
    const event=sign>0?'up':'down';
    move(0,8,1100);
    move(8,8,300);
    assert.deepEqual(events,[]);
    move(8,13,95);
    assert.deepEqual(events,[event]);
    move(13,16,85);
    move(16,16,550);
    assert.ok(tracker.nodReady);
    move(16,22,105);
    move(22,22,550);
    move(22,0,85);
    move(0,0,300);
    assert.deepEqual(events,[event,event]);
  }
});

test('Riviera Run — короткий импульс ниже прежнего порога, смена направления и медленный дрейф',()=>{
  for(const sign of [-1,1]){
    const tracker=calibrated();
    let t=1250;
    const read=(angle,dt=40)=>tracker.read([2,-9+sign*angle],t+=dt,[6,6.8],true);
    for(let i=0;i<=30;i++)assert.deepEqual(read(-i*.25),[]);
    for(const angle of [-7,-4,-1,0,1.3])assert.deepEqual(read(angle,24),[]);
    for(let i=0;i<6;i++)assert.deepEqual(read(0),[]);
    assert.deepEqual(read(5,65),[sign>0?'up':'down']);
    for(let i=0;i<12;i++)assert.deepEqual(read(5+(i%2)*.5),[]);
    assert.deepEqual(read(-9,90),[sign>0?'down':'up']);
  }
});

test('Riviera Run — пропуск кадров и одиночный замер в центре не открывают обратный жест',()=>{
  const tracker=calibrated();
  const read=(y,t)=>tracker.read([2,-9+y],t,[6,7],true);
  assert.deepEqual(read(12,1300),['up']);
  assert.deepEqual(read(0,1450),[]);
  assert.deepEqual(read(-12,1870),[]);
  assert.deepEqual(read(0,1900),[]);
  assert.deepEqual(read(-12,1960),[]);
  assert.equal(tracker.nodReady,false);
});

function course(kind,distance) {
  const g=newRun();
  g.items=[{kind,at:distance,lane:0}];g.next=999;
  return g;
}

test('Riviera Run — сплошной барьер надо перепрыгнуть, под щитом помогает только подкат',()=>{
  for(const kind of ['jump','slide'])for(const action of ['up','down','left','right',null]){
    const g=course(kind,3.55);
    command(g,action);
    advance(g,.8);
    const fails=!action || action===(kind==='jump'?'down':'up');
    assert.equal(g.hearts,fails?2:3,kind+' '+action);
    assert.equal(g.y,0);
  }
});

test('Riviera Run — траектория воспроизводится при 30, 60 и 120 Гц и допускает манёвры в полёте',()=>{
  for(const hz of [30,60,120]){
    const g=newRun();
    command(g,'up');command(g,'left');
    for(let i=0;i<hz/5;i++)advance(g,1/hz);
    assert.equal(g.x,-1);assert.ok(g.y>1.4);
    command(g,'right');command(g,'down');
    advance(g,.18);
    assert.equal(g.x,0);assert.equal(g.y,0);assert.ok(g.slide>.4);
    command(g,'up');advance(g,.68);assert.ok(g.y>0);assert.equal(g.slide,0);
    command(g,'up');advance(g,.12);assert.ok(g.vy>0);assert.ok(g.y>.44);
  }
});

test('Riviera Run — отмена прыжка на любой высоте, встречный прыжок в спуске и на земле',()=>{
  for(const hz of [30,60,120])for(const elapsed of [.04,.21,.37,.59,.72]){
    for(const reverse of [0,1/hz,.07]){
      const g=newRun();
      command(g,'up');advance(g,elapsed);
      const y=g.y;
      command(g,'down');
      assert.ok(g.slide>0 && g.vy<0);
      advance(g,reverse);
      if(reverse>=.07)assert.ok(g.grounded && g.y===0);
      else assert.ok(g.y<=y);
      command(g,'up');
      assert.equal(g.y,0);
      assert.ok(!g.grounded && !g.slide && g.vy>0);
      advance(g,.12);
      const vy=g.vy;
      command(g,'up');
      assert.equal(g.vy,vy);
      advance(g,.25);
      assert.ok(Math.abs(g.y-1.95)<.001);
      assert.equal(g.events.filter(e=>e==='jump').length,2);
    }
  }
});

test('Riviera Run — новый подкат отменяет отложенный прыжок, разворот не ждёт конца смены полосы',()=>{
  const g=newRun();
  command(g,'up');advance(g,.37);
  command(g,'down');advance(g,.01);
  command(g,'up');advance(g,.68);
  command(g,'up');
  assert.ok(g.buffer>0);
  command(g,'down');command(g,'left');advance(g,.04);
  assert.ok(g.grounded && g.slide && g.x<0 && g.x>-.5);
  command(g,'right');advance(g,.06);
  assert.equal(g.x,0);
  assert.ok(g.grounded && g.slide);
  command(g,'up');command(g,'right');advance(g,.13);
  assert.ok(g.x===1 && g.y>1 && !g.slide);
  command(g,'left');command(g,'down');advance(g,.13);
  assert.ok(g.x===0 && g.grounded && g.slide);
});

test('Riviera Run — рост модели, просвет под щитом и подкат согласованы',()=>{
  const g=newRun(), hero=courier(new Group()), bounds=new Box3();
  hero.pose(g,.2);
  assert.ok(bounds.setFromObject(hero.root,true).max.y>1.7);
  command(g,'down');hero.pose(g,.2);
  assert.ok(bounds.setFromObject(hero.root,true).max.y<1.17);
  assert.ok(bounds.min.y>-.10);
});

test('Riviera Run — пандус поднимает на крышу, после края идёт падение',()=>{
  const g=course('ramp',1);
  advance(g,.41);assert.ok(g.y>1 && g.y<1.6);
  advance(g,.48);assert.equal(g.y,roof);
  advance(g,1.1);assert.ok(!g.grounded);
  advance(g,.52);assert.equal(g.y,0);assert.equal(g.hearts,3);
  const h=course('tram',1);advance(h,.3);assert.equal(h.hearts,2);
});

test('Riviera Run — золотая дорожка проходима на высокой скорости, счёт замерзает на финише',()=>{
  for(let seed=1;seed<=4;seed++){
    const g=newRun(random(seed));
    const passed=new Set();
    for(let i=0;i<30*145;i++) {
      const coin=g.items.find(o=>o.kind==='coin'&&o.at>=g.distance);
      if(coin && coin.at-g.distance<3 && coin.lane!==g.lane)command(g,coin.lane<g.lane?'left':'right');
      const gate=g.items.find(o=>o.lane===g.lane && ['jump','slide'].includes(o.kind)
        && o.at>=g.distance && o.at-g.distance<g.speed*.35 && !passed.has(o));
      if(gate){passed.add(gate); command(g,gate.kind==='jump'?'up':'down')}
      advance(g,1/30);
      assert.equal(g.hearts,3,'seed '+seed+' distance '+g.distance);
      assert.ok(g.items.length<96);
      g.events.length=0;
    }
    assert.ok(g.speed>17 && g.coins>250);
  }
  const g=newRun(random(33));
  advance(g,100);assert.equal(g.hearts,0);
  const final=score(g);
  command(g,'up');advance(g,10);
  assert.equal(score(g),final);
});
