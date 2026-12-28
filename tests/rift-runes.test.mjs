import {test} from 'node:test';
import assert from 'node:assert/strict';
import {recognize} from '../games/rift/runes.js';

const {sin,cos,PI}=Math;
const tau=2*PI;
const points=pairs=>pairs.map(([x,y])=>({x,y}));
const triangle=[[0,0],[.47,1],[1,.09],[0,0]];
const square=[[0,0],[1,0],[1,1],[0,1],[0,0]];
const bolt=[[.73,0],[.23,.56],[.74,.44],[.26,1]];
const zed=[[0,0],[1,0],[0,1],[1,1]];

function polygon(vertices) {
  return t=>{
    const u=t*(vertices.length-1);
    const i=Math.min(vertices.length-2,Math.floor(u));
    return vertices[i].map((x,k)=>x+(vertices[i+1][k]-x)*(u-i));
  };
}
const circle=t=>[cos(t*tau),sin(t*tau)];

// Camera-like stroke with changing speed, rounded corners, tremor and a
// short pause. The input is in pixels, with an arbitrary screen origin.
function stroke(path,n,{offset=0,gap=0,tilt=.34,mirror=1,scale=145}={}) {
  const raw=Array.from({length:n+1},(_,i)=>{
    const t=i/n;
    const u=offset+(1-gap)*(.83*t+.17*t*t);
    return path(u>1 ? u-1 : u);
  });
  const result=[];
  raw.forEach(([x,y],i)=>{
    const a=raw[i-1]??raw[i], b=raw[i+1]??raw[i];
    x=mirror*((a[0]+2*x+b[0])/4+.009*sin(2.61*i));
    y=(a[1]+2*y+b[1])/4+.012*cos(1.97*i);
    const p={x:148+scale*(cos(tilt)*x-sin(tilt)*y), y:269+scale*(sin(tilt)*x+cos(tilt)*y)};
    result.push(p);
    if (i===Math.floor(n/3)) for (let j=0;j<12;j++) result.push({...p});
  });
  return result;
}

test('Огонь распознаётся с вершины и с любой стороны, с недоведённым штрихом или нахлёстом',()=>{
  assert.equal(recognize(points(triangle)), 'fire');
  for (const offset of [0,.16,.41,.69,.87]) for (const gap of [-.055,0,.074]) {
    const p=stroke(polygon(triangle),67,{offset,gap,tilt:offset*tau,mirror:-1});
    assert.equal(recognize(p),'fire');
    assert.equal(recognize(p.reverse()),'fire');
  }
});

test('Щит допускает неровную окружность, овал и просвет при отпускании щепоти',()=>{
  for (const path of [circle,t=>[1.46*cos(tau*t),sin(tau*t)]]) {
    for (const offset of [0,.17,.48,.8]) for (const gap of [-.07,0,.11]) {
      const p=stroke(path,77,{offset,gap,tilt:offset*tau});
      assert.equal(recognize(p),'ward');
      assert.equal(recognize(p.reverse()),'ward');
    }
  }
});

test('Молния из трёх штрихов и Z не зависят от поворота, направления и отражения',()=>{
  for (const shape of [bolt,zed]) {
    assert.equal(recognize(points(shape)),'bolt');
    for (const mirror of [1,-1]) for (const tilt of [0,.43,PI/2,-1.7,PI]) {
      const p=stroke(polygon(shape),53,{mirror,tilt});
      assert.equal(recognize(p),'bolt');
      assert.equal(recognize(p.reverse()),'bolt');
    }
  }
});

test('Масштаб, частота измерений и повторные точки не меняют заклинание',()=>{
  for (const n of [16,27,83,224]) for (const scale of [32,156,853]) {
    for (const [path,spell] of [[polygon(triangle),'fire'],[polygon(zed),'bolt'],[circle,'ward']]) {
      const p=stroke(path,n,{scale});
      const copy=structuredClone(p);
      assert.equal(recognize(p),spell);
      assert.deepEqual(p,copy);
    }
  }
});

test('Квадрат, ромб, прямоугольник и их скруглённые варианты не создают щит',()=>{
  for (const p of [square,[[0,0],[.4,0],[.4,1],[0,1],[0,0]]]) {
    assert.equal(recognize(points(p)), null);
    for (const tilt of [0,PI/4,PI/2]) for (const offset of [0,.11,.44,.72]) {
      assert.equal(recognize(stroke(polygon(p),51,{offset,tilt,gap:.04})),null);
    }
  }
});

test('Росчерки, открытая дуга, восьмёрка, повторная петля и перечёркнутый контур ничего не вызывают',()=>{
  const scribbles=[
    [[0,0],[4,2],[8,4],[12,6]],
    [[0,0],[1,.2],[.4,.15],[1.3,.24]],
    [[0,0],[1,1],[2,0],[3,1],[4,0]],
    [[0,0],[1,1],[0,1],[1,0],[0,0]],
    [[0,0],[1,1],[1,0],[0,0],[1,1],[1,0],[0,0]],
    [[13,47],[64,12],[25,51],[61,64],[89,10],[55,36],[40,85],[8,65],[34,30]]
  ];
  for (const p of scribbles) assert.equal(recognize(points(p)),null);
  for (const path of [t=>circle(t*.74),t=>circle(2*t),t=>[sin(tau*t),sin(2*tau*t)],
    t=>[.3*sin(tau*t),t],t=>[t+.15*cos(8*tau*t),sin(6*tau*t)]]) {
    assert.equal(recognize(stroke(path,95)),null);
  }
});

test('Пустой след, нечисловая точка и остановившаяся рука безопасны',()=>{
  for (const path of [null,[],points([[1,2],[3,1],[4,5]]),Array(40).fill({x:1,y:2}),
    [...points(triangle),null],[...points(triangle),{x:NaN,y:0}],[...points(zed),{x:2,y:Infinity}]]) {
    assert.equal(recognize(path),null);
  }
});
