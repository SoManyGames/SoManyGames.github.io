import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Pen} from '../games/rift/pen.js';
import {Duel} from '../games/rift/duel.js';
import {profile,stats,encounter} from '../games/rift/campaign.js';

function setup(width=1200,height=700){
  const events=[];
  const pen=new Pen((rune,center,small)=>events.push({rune,center,small}),()=>{});
  pen.size(width,height);
  let now=0;
  // Simulate a 4:3 camera on wide and narrow screens, with raw landmarks.
  function frame(x,y,gap=.11,id=0,turned=false){
    const points=Array.from({length:21},()=>({x:0,y:0}));
    const pt=(dx,dy)=>({x:(x+dx)/640,y:(y+dy)/480});
    points[0]=pt(-28,123);
    points[4]=pt(-gap*40,0);
    points[5]=turned?pt(4,12):pt(-26,49);
    points[8]=pt(gap*40,0);
    points[9]=pt(-28,43);
    points[17]=pt(33,60);
    pen.scan(x==null?[]:[{id,points}],now+=40,640,480,true);
  }
  return {pen,events,frame};
}

const strokes={
  fire:[[320,139],[434,331],[206,331],[320,139]],
  ward:Array.from({length:39},(_,i)=>[320+96*Math.cos(i*Math.PI/19),240+96*Math.sin(i*Math.PI/19)]),
  bolt:[[380,130],[244,243],[390,226],[258,350]]
};

test('A filtered camera stroke fires only on separation, regardless of viewport aspect',()=>{
  for(const [w,h] of [[1366,768],[390,844],[780,360]]){
    for(const [name,path] of Object.entries(strokes)){
      const {frame,events,pen}=setup(w,h);
      frame(...path[0],.72);
      frame(...path[0]);frame(...path[0]);
      for(let j=1;j<path.length;j++){
        const [x,y]=path[j-1],dx=path[j][0]-x,dy=path[j][1]-y;
        const steps=Math.ceil(Math.hypot(dx,dy)/19);
        for(let i=1;i<=steps;i++)frame(x+dx*i/steps,y+dy*i/steps,i%2?.13:.26);
      }
      frame(...path.at(-1),.59);
      assert.ok(pen.current);assert.equal(events.length,0);
      frame(...path.at(-1),.68);frame(...path.at(-1),.68);
      assert.equal(events.length,1);
      assert.equal(events[0].rune,name,w+'×'+h+' '+name);
      assert.ok(Math.abs(events[0].center.x-.5)<.05&&Math.abs(events[0].center.y-.5)<.05);
    }
  }
});

test('Interrupted pinch, stationary pinch and another hand cannot fire a spell',()=>{
  const {frame,events,pen}=setup();
  frame(320,130);frame(320,130,.65);
  assert.ok(!pen.current);
  frame(320,130);frame(320,130);frame(320,130,.7);frame(320,130,.7);
  assert.equal(events.length,0);
  frame(320,140);frame(320,140);frame(405,270);frame(238,273);frame(320,140);
  frame(320,140,.67,1);frame(320,140,.67,1);
  assert.ok(pen.current);
  for(let i=0;i<8;i++)frame(null);
  frame(320,140,.7);frame(320,140,.7);
  assert.equal(pen.current,null);
  assert.equal(events.length,0);
});

test('Turning the wrist or briefly losing sight of a finger does not lift the pen',()=>{
  const {frame,events,pen}=setup();
  const path=strokes.ward;
  frame(...path[0]);frame(...path[0]);
  for(let i=1;i<path.length;i++)frame(...path[i],.12,0,i>=8&&i<=15);
  assert.ok(pen.current);
  frame(...path.at(-1),.6);
  frame(null);
  frame(...path.at(-1),.6);
  assert.equal(events.length,0);
  frame(...path.at(-1),.6);
  assert.deepEqual(events.map(e=>e.rune),['ward']);
});

test('Manual input ignores stationary clicks and supports free drawing',()=>{
  const {pen,events}=setup();
  const a={x:170,y:210};
  pen.down(a,3);pen.drag({x:173,y:211},3);pen.up(a,3);
  assert.equal(pen.after,null);
  assert.equal(events.length,0);
  pen.down(a,3);pen.drag({x:300,y:270},3);pen.up({x:350,y:330},3);
  assert.equal(events[0].rune,null);
  assert.equal(pen.after.points.length,3);
  pen.down(a,3);pen.drag({x:300,y:280},3);pen.up(a,3,true);
  assert.equal(pen.current,null);
  assert.equal(events.length,1);
});

function battle(stage=0,lesson=false){
  const events=[];
  const d=new Duel((type,detail)=>events.push([type,detail]),encounter(stage),stats(profile()),lesson);
  const tick=(n,drawing=false)=>{for(let i=0;i<n;i++)d.update(.01,[],drawing)};
  return {d,events,tick};
}

test('Triangle casts a fireball and lightning deals direct damage through armour',()=>{
  const {d,tick,events}=battle();
  d.inscribe('fire',{x:.25,y:.36});
  assert.equal(events[0][1].center.x,.25);
  tick(45);assert.equal(d.life,d.enemy.hp);
  tick(6);assert.equal(d.life,d.enemy.hp-37);
  const knight=battle(2);
  knight.d.inscribe('bolt',{x:.5,y:.5});
  knight.tick(20);
  assert.equal(knight.d.life,knight.d.enemy.hp-23);
  assert.ok(knight.d.armor>0);
});

test('Drawn shield allows attacking, reflects a training shot and expires on its own',()=>{
  const {d,tick}=battle(0,true);
  d.inscribe('fire');
  tick(390);
  assert.equal(d.progress,.7);
  d.inscribe('ward');
  tick(120);
  assert.equal(d.saves,1);
  assert.equal(d.hp,100);
  assert.equal(d.lesson,'');
  d.inscribe('bolt');tick(22);
  assert.equal(d.life,52);
  assert.ok(d.shield);
  tick(165);
  assert.ok(!d.shield);
});

test('Drawing cancels an equipped charge, slows a hostile shot briefly and cannot freeze it forever',()=>{
  const {d,tick}=battle();
  d.update(.2,[{pose:'fist'}]);
  d.update(.1,[{pose:'open'}],true);
  assert.equal(d.casts,0);
  d.inscribe('fire');
  tick(190);
  const before=d.progress;
  tick(100,true);
  assert.ok(d.progress-before<.25);
  tick(300,true);
  assert.ok(d.hp<100);
});
