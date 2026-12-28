import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { paintBrow, paintMakeup } from '../games/glam/makeup.js';

// Canvas command recorder. Check the contours and transforms before rasterization.
class Path {
  starts = [];
  curves = [];
  moveTo(...p) { this.starts.push(p); }
  quadraticCurveTo(...p) { this.curves.push(p); }
  lineTo() {}
  closePath() {}
}
globalThis.Path2D = Path;
after(() => delete globalThis.Path2D);
class Surface extends Path {
  canvas = { width:320, height:240 };
  fills = [];
  transforms = [];
  scales = [];
  images = [];
  depth = 0;
  save() { this.depth++; }
  restore() { this.depth--; }
  fill(path,rule) { this.fills.push({path,rule}); }
  drawImage(...args) { this.images.push(args); }
  transform(...matrix) { this.transforms.push(matrix); }
  scale(...size) { this.scales.push(size); }
  rotate() {}
  translate() {}
  clearRect() {}
  beginPath() {}
  stroke() {}
}

function face() {
  const p = Array.from({length:478},() => ({x:150,y:110}));
  function set(i,x,y) { p[i]={x,y}; }
  set(10,150,20); set(152,150,200);
  set(61,120,150); set(291,180,150); set(0,150,140); set(17,150,163);
  set(13,150,149); set(14,150,156);
  set(133,130,100); set(33,90,100); set(159,110,93); set(145,110,107);
  set(362,170,100); set(263,210,100); set(386,190,93); set(374,190,107);
  set(55,132,80); set(107,132,70); set(46,88,80); set(70,88,70);
  set(285,168,80); set(336,168,70); set(276,212,80); set(300,212,70);
  return p;
}

test('Без лица и при сбросе косметики исходный кадр не меняется', () => {
  const ctx = new Surface();
  paintMakeup(ctx,null,{lash:1});
  paintMakeup(ctx,face(),{skin:'#ffccbb',skinAmount:0});
  assert.deepEqual(ctx,new Surface());
});

test('Тон оставляет отверстия для глаз и губ, помада исключает открытый рот', () => {
  const ctx = new Surface(), p = face();
  const look = {lip:'#e71563',finish:'matte',skin:'#ffdbb9',skinAmount:.8};
  paintMakeup(ctx,p,look);
  assert.equal(ctx.fills[0].path.starts.length,4);
  assert.ok(ctx.fills[0].path.curves[0][1] < p[10].y);
  assert.equal(ctx.fills.at(-1).path.starts.length,2);
  assert.ok(ctx.fills.every(fill => fill.rule==='evenodd'));
  p[14] = p[13];
  paintMakeup(ctx,p,look);
  assert.equal(ctx.fills.at(-1).path.starts.length,1);
  assert.equal(ctx.depth,0);
});

test('Размер меняет пиксели губ даже без помады, высоту сильнее ширины', t => {
  const patch = new Surface(), ctx = new Surface();
  globalThis.document = {createElement:() => ({getContext:() => patch})};
  t.after(() => delete globalThis.document);
  for (const lipSize of [-1,1]) {
    paintMakeup(ctx,face(),{lipSize});
    const [x,y] = patch.scales.at(-1);
    assert.ok(lipSize>0 ? y>x && x>1 : y<x && x<1);
    assert.equal(patch.images.at(-1)[0],ctx.canvas);
    assert.equal(ctx.images.at(-1)[0],patch.canvas);
    assert.equal(patch.depth,0);
  }
});

test('Линия из редактора бровей зеркально переносится от переносицы к вискам', () => {
  const look = {brow:4,browColor:'#442233',strokes:[[{x:0,y:.6},{x:1,y:.3}]]};
  const editor = new Surface(), ctx = new Surface();
  paintBrow(editor,0,0,300,100,look);
  paintMakeup(ctx,face(),look);
  assert.deepEqual(ctx.curves,[...editor.curves,...editor.curves]);
  assert.deepEqual(ctx.transforms.map(([x,,,y,origin]) => [x,y,origin]),[[-44,44,132],[44,44,168]]);
  assert.equal(ctx.depth,0);
});

test('При подмигивании ресницы меняют направление только на закрытом глазу', () => {
  const ctx = new Surface(), p = face();
  p[145] = p[159];
  paintMakeup(ctx,p,{lash:2,lashColor:'#19101b'});
  const tips = ctx.fills.map(({path}) => path.curves[26][3]);
  assert.ok(tips[0]>93 && tips[1]<93);
  assert.equal(ctx.depth,0);
});
