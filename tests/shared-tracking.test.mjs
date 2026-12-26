import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeTracker, PointFilter, TiltFilter, videoFrames, withFallback } from '../games/tracking.js';
import { speedTilt } from '../games/star-rush/battle.js';

test('Мимика и матрица поворота включаются независимо для масок и кивков', async () => {
  for (const [expressions,pose] of [[true,true],[false,false],[false,true]]) {
    let options;
    await makeTracker(async () => ({ setOptions: settings => { options = settings } }), false, {expressions,pose});
    assert.equal(options.outputFaceBlendshapes, expressions);
    assert.equal(options.outputFacialTransformationMatrixes, pose);
    assert.equal(options.baseOptions.delegate, 'CPU');
  }
});

test('Отказ GPU на жесте пропускает кадр до готовности CPU и сохраняет следующий результат', async () => {
  const calls = [];
  const detector = await withFallback(async delegate => {
    calls.push(delegate);
    if (delegate === 'GPU') return { detectForVideo() { throw Error('GPU') }, close() { calls.push('close') } };
    return { detectForVideo: () => ({landmarks:[]}) };
  },true);
  assert.equal(detector.detectForVideo(),undefined);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(detector.detectForVideo(),{landmarks:[]});
  assert.deepEqual(calls,['GPU','close','CPU']);
});

test('Повторы камеры, пропуск кадра и отсутствие руки различаются, сброс допускает новый поток', () => {
  const video = {readyState:2,currentTime:0};
  const frames = videoFrames(video);
  let samples = 0;
  const sample = () => { samples++; return null };
  assert.equal(frames.scan(100,sample),null);
  assert.equal(frames.scan(150,sample),undefined);
  video.currentTime = .04;
  assert.equal(frames.scan(200,sample),null);
  frames.reset();
  assert.equal(frames.scan(205,sample),null);
  assert.equal(samples,3);
});

test('Курсор сглаживает дрожание, сохраняет щипок и сбрасывается при потере руки и смене экрана', () => {
  const filter = new PointFilter();
  filter.sample({x:100,y:50},0,600);
  const next = filter.sample({x:101,y:50,pinch:true},16,600);
  assert.ok(next.x>100 && next.x<100.5);
  assert.equal(next.pinch,true);
  assert.equal(filter.sample({x:300,y:0},400,600).x,300);
  assert.equal(filter.sample({x:50,y:0},450,300).x,50);
  filter.reset();
  assert.equal(filter.sample({x:10,y:0},460,300).x,10);
});

test('Адаптивный руль Star Rush V2 останавливается в нейтрали и сразу меняет направление', () => {
  for (const hz of [30,60]) {
    const filter = new TiltFilter();
    let speed = 0;
    const turn = angle => speed = speedTilt(speed,angle,12,1/hz,filter);
    for(let i=0;i<hz;i++) turn(-3);
    assert.ok(speed<0);
    assert.ok(turn(4)>0);
    assert.equal(turn(.5),0);
    assert.ok(turn(-4)<0);
  }
});
