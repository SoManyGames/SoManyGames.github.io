import {test} from 'node:test';
import assert from 'node:assert/strict';
import {AirPen, readPinch} from '../games/air-draw/gesture.js';
import {Drawing} from '../games/air-draw/drawing.js';

function frame(gap, x=.5, y=.5, size=100) {
  const w = 640, h = 480;
  const points = [];
  points[0] = {x, y:y+size/h};
  points[5] = {x:x-size/(3*w), y};
  points[9] = {x,y};
  points[17] = {x:x+size/(3*w), y};
  points[4] = {x:x-gap*size/(2*w), y};
  points[8] = {x:x+gap*size/(2*w), y};
  return {w,h,points};
}

test('Щипок зависит от расстояния в долях ладони, сохраняется при дрожании и сразу отпускается', () => {
  for (const size of [40,100,170]) {
    const read = (gap,down) => readPinch(frame(gap,.5,.5,size).points,640,480,down).down;
    assert.equal(read(.48,false),false);
    assert.equal(read(.30,false),false);
    assert.equal(read(.20,false),true);
    assert.equal(read(.30,true),true);
    assert.equal(read(.36,true),false);
  }
  assert.equal(readPinch([],640,480,true),null);
  assert.equal(readPinch(frame(.1,.5,.5,0).points,640,480,true),null);
});

test('Сглаживание не задерживает отпускание и не тянет новую линию от старой', () => {
  const pen = new AirPen();
  const states = [.65,.12,.17,.30,.39,.65,.14,.45].map((gap,i) =>
    pen.update(frame(gap,.2+i*.08),i*33,640,480,true));
  assert.deepEqual(states.map(p=>p.down),[false,true,true,true,false,false,true,false]);
  assert.deepEqual(states.map(p=>p.start),[false,true,false,false,false,false,true,false]);
  assert.ok(Math.abs(states[6].x-.68*640) < .001);
  assert.ok(states[2].x > states[1].x && states[2].x < .36*640);
});

test('Повтор кадра, потеря руки, скачок и зависание камеры различаются', () => {
  const pen = new AirPen();
  const update = (sample,ms) => pen.update(sample,ms,640,480,true);
  assert.equal(update(frame(.1),0).start,true);
  assert.equal(update(undefined,16),undefined);
  assert.equal(update(frame(.2),33).start,false);
  assert.equal(update({points:[],w:640,h:480},66),null);
  assert.equal(update(frame(.15,.1),100).start,true);
  assert.equal(update(frame(.15,.9),133).start,true);
  assert.equal(update(undefined,400),null);
  assert.equal(update(frame(.1,.9),433).start,true);
});

test('Кисть совпадает с серединой щипка при обрезке видео по обеим осям', () => {
  const pen = new AirPen();
  const point = pen.update(frame(.1,.6,.4),0,1000,500,false);
  assert.ok(Math.hypot(point.x-600,point.y-175) < .001);
  assert.equal(pen.update(frame(.1,.6,.02),33,1000,500,false),null);
  const portrait = pen.update(frame(.1,.6,.4),66,360,720,false);
  assert.ok(Math.hypot(portrait.x-276,portrait.y-288) < .001);
  assert.equal(pen.update(frame(.1,.18),99,360,720,false),null);
});

test('На холст попадают только замкнутые щипки. Точки, очистку и ластик можно отменить', () => {
  const lines = [];
  const ctx = new Proxy({
    arc(x,y) { lines.push(['dot',x,y]) },
    quadraticCurveTo(x,y,a,b) { lines.push(['line',a,b]) }
  },{get:(obj,key)=>obj[key] ?? (()=>{})});
  const drawing = new Drawing({getContext:()=>ctx},()=>{});
  drawing.resize(800,600,1);
  const pen = new AirPen();
  const gestures = [[.1,100],[.1,200],[.5,300],[.6,450],[.12,700],[.4,720]];
  gestures.forEach(([gap,x],i) => {
    drawing.trace(pen.update(frame(gap,x/800),i*33,800,600,false));
    drawing.trace(pen.update(undefined,i*33+12,800,600,false));
  });
  assert.equal(drawing.active,null);
  assert.deepEqual(lines.map(l=>l[0]),['dot','line','line','dot']);
  assert.deepEqual(drawing.history.map(s=>s.points.length),[2,1]);
  drawing.edit('undo');
  assert.equal(drawing.history.length,1);
  drawing.edit('redo');
  drawing.erasing = true;
  drawing.begin(400,200);
  drawing.finish();
  assert.equal(drawing.history.at(-1).color,null);
  drawing.edit('clear');
  drawing.edit('undo');
  assert.equal(drawing.history.length,3);
  assert.equal(ctx.globalCompositeOperation,'destination-out');
  drawing.resize(320,680,2);
  assert.ok(drawing.scale*0.5 < 160);
  drawing.edit('undo');
  drawing.begin(100,200);
  assert.equal(drawing.future.length,0);
});
