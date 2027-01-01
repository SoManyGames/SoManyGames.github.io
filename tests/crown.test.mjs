import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle,CAP,FALL,circle,input,cleanName} from '../games/crown/battle.js';
import {build,dist,move,clearShot} from '../games/crown/world.js';
import worker,{Arena} from '../server/crown/worker.js';

const duo=[{name:'Лис',x:0,z:1},{name:'Волк',x:0,z:-1}];
const origin='https://somanygames.github.io';
test('Crown · одинаковые остров, добыча и укрытия на обоих концах соединения',()=>{
  const a=build(12), b=build(12);
  assert.deepEqual(a.objects,b.objects);
  assert.deepEqual(a.loot,b.loot);
  assert.ok(a.loot.every(l=>a.clear(l.x,l.z)));
  assert.equal(clearShot(a,{x:10,z:14},{x:10,z:20}),false);
  const p={x:9,z:14};
  for(let i=0;i<20;i++)move(a,p,0,.4);
  assert.ok(p.z<16);
});
test('Crown · 50 игроков, ограничение скорости и авторитет сервера',()=>{
  const users=Array.from({length:50},(_,i)=>({name:'Боец'+i,x:i*2,z:5}));
  const battle=new Battle(390,users);
  assert.equal(CAP,50);
  assert.equal(battle.players.filter(p=>!p.bot).length,50);
  const before=battle.frame().actors;
  assert.equal(before.length,CAP);
  for(const p of battle.players)p.control=input({a:Infinity,x:1e10,z:NaN,hp:500,kills:100});
  battle.tick();
  for(const p of battle.players){
    assert.equal(p.kills,0);assert.equal(p.hp,100);
    assert.ok(dist(p,{x:before[p.id][1]/100,z:before[p.id][2]/100})<.45);
  }
  assert.equal(cleanName('<Игорь>'),'Игорь');
});
test('Crown · общая точка высадки разделяет бойцов и оставляет отступ до ботов',()=>{
  const b=new Battle(390,[{x:58,z:-95},{x:58,z:-95}]);
  const [a,d,...bots]=b.players;
  assert.ok(dist(a,d)>=1.8);
  assert.ok(bots.every(p=>dist(p,a)>=18 && dist(p,d)>=18));
  b.clock=FALL;
  Object.assign(a,{x:0,z:1});Object.assign(d,{x:0,z:-1});
  a.control.z=-1;d.control.z=1;
  for(let i=0;i<20;i++)b.tick();
  assert.ok(a.z>d.z && dist(a,d)>=1.47);
});
test('Crown · дуэль, щит, лечение и единственный победитель',()=>{
  const b=new Battle(42,duo,'duel'),[a,d]=b.players;
  b.loot=[];b.clock=FALL;
  d.a=Math.PI;d.guard=true;
  b.strike(a);assert.equal(d.hp,96);
  d.guard=false;d.control.heal=true;
  for(let i=0;i<26;i++)b.tick();
  assert.equal(d.hp,100);assert.equal(d.pots,0);
  a.control.attack=true;
  for(let i=0;i<100;i++)b.tick();
  assert.ok(b.done);assert.equal(a.kills,1);assert.equal(a.place,1);assert.equal(d.place,2);
  assert.equal(b.frame().events.filter(e=>e[0]==='death').length,1);
  assert.equal(b.frame().actors.length,1);
});
test('Crown · союзники не ранят друг друга, победа общая',()=>{
  const b=new Battle(99,duo,'team');
  const [a,d]=b.players;
  b.strike(a);assert.equal(d.hp,100);
  for(const p of b.players)if(p.bot)b.damage(p,null,100);
  b.tick();
  assert.ok(b.done);assert.equal(d.place,1);assert.equal(a.place,1);
});
test('Crown · лук тратит стрелы, после последней снова берётся меч',()=>{
  const b=new Battle(44,duo,'duel'),[p,q]=b.players;
  p.weapon=1;p.ammo=1;b.strike(p);
  assert.equal(q.hp,61);assert.equal(p.ammo,0);assert.equal(p.weapon,0);
});
test('Crown · огненный круг не расширяется и завершает бой',()=>{
  for(const duel of [true,false]){
    let prev=circle(12,0,duel);
    for(let i=1;i<=200;i++){
      const c=circle(12,i,duel);
      assert.ok(dist(c,prev)+c.r<=prev.r+.0001);
      prev=c;
    }
    assert.equal(prev.r,0);
  }
  const b=new Battle(155,[]);
  for(let i=0;i<4300&&!b.done;i++)b.tick();
  assert.ok(b.done);assert.equal(b.alive,1);
});
test('Crown · изолированные приглашения, смена ведущего и запрет чужого запуска',()=>{
  const request=(path,site=origin)=>new Request('https://example.com/v1/'+path,{headers:{origin:site,upgrade:'websocket'}});
  const env={ROOMS:{getByName:name=>({fetch:url=>[name,url]})}};
  assert.equal(worker.fetch(request('new','https://example.com'),env).status,403);
  const [code,url]=worker.fetch(request('new'),env);
  assert.match(code,/^[A-F0-9]{6}$/);assert.equal(url.pathname,'/new/'+code);
  assert.equal(worker.fetch(request(code),env)[0],code);
  const room=new Arena();
  const users=duo.map((p,id)=>({...p,id,socket:{send(){},close(){}}}));
  const [a,d]=users;room.users=users;
  room.receive(d,{type:'start'});assert.equal(room.phase,'lobby');
  room.leave(a);room.receive(d,{type:'mode',mode:'duel'});
  assert.equal(room.mode,'duel');
  room.receive(d,{type:'start'});assert.equal(room.phase,'lobby');
  room.leave(d);
});
