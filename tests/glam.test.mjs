import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bare, challenges, initial, shades, surprise } from '../games/glam/looks.js';
import { fitHair, hairPoint } from '../games/glam/hair.js';
import { portrait } from '../games/glam/portrait.js';

function transform({x,y},angle,zoom) {
  return {
    x:100+zoom*(x*Math.cos(angle)-y*Math.sin(angle)),
    y:70+zoom*(x*Math.sin(angle)+y*Math.cos(angle))
  };
}

test('Пряди остаются на парике при наклоне, смещении и приближении лица',()=>{
  assert.equal(portrait.length,478*3);
  const points=Array.from({length:478},(_,i)=>({x:portrait[3*i]/10,y:portrait[3*i+1]/10}));
  const pose=fitHair(points);
  assert.ok(pose.width>350 && pose.width<500);
  assert.ok(Math.abs(pose.tilt)<.02);
  const target={x:pose.x+pose.width*.56,y:pose.y+pose.height*.65};
  for(const hair of [1,2,3,4]) {
    const look={...initial,hair};
    const uv=hairPoint(points,look,target.x,target.y);
    for(const angle of [-.5,.4]) {
      const moved=points.map(p=>transform(p,angle,1.3));
      const {x,y}=transform(target,angle,1.3);
      const rotated=hairPoint(moved,look,x,y);
      assert.ok(Math.abs(rotated.x-uv.x)<1e-6);
      assert.ok(Math.abs(rotated.y-uv.y)<1e-6);
    }
    const longer=hairPoint(points,{...look,length:1.3},target.x,target.y);
    assert.ok(longer.y<uv.y);
  }
});

test('Каждое задание можно пройти доступными инструментами и нельзя с пустым образом',()=>{
  const answers=[
    {hair:2,lip:shades.lip[5][1],lash:2},
    {hair:1,hairColor:shades.hairColor[6][1],lash:1,lashColor:shades.lashColor[5][1],lip:initial.lip,finish:'gloss'},
    {hair:1,brow:2,skin:shades.skin[4][1]},
    {hair:3,ombre:true,lipSize:.5,brow:4,strokes:[[{x:0,y:.5},{x:1,y:.3}]]},
    {hair:4,lash:3,lip:initial.lip,finish:'matte',brow:3}
  ];
  assert.equal(answers.length,challenges.length);
  for(const [i,[name,goals]] of challenges.entries()) {
    for(const [,,done] of goals) {
      assert.ok(!done(bare),name);
      assert.ok(done({...bare,...answers[i]}),name);
    }
  }
  assert.ok(challenges[1][1].every(([,,done])=>!done({...bare,hairColor:answers[1].hairColor,lashColor:answers[1].lashColor,finish:'gloss'})));
});

test('Случайные образы совместимы с палитрами и не меняют исходные настройки',()=>{
  for(let i=0;i<60;i++) {
    const look=surprise();
    assert.ok(look.hair>=1 && look.hair<=4);
    for(const [key,items] of Object.entries(shades))assert.ok(items.some(([,color])=>color===look[key]));
  }
  assert.equal(bare.hair,0);
  assert.equal(initial.hair,1);
});
