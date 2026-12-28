import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HandLandmarker} from '../games/pautina/lib/mediapipe.js';
import {createHands} from '../games/rift/hands.js';

// Four fingers fold back towards the palm. The thumb stays in the same place.
function hand(x, raised = 0, side = null) {
  const points = Array(5).fill([0, 0, 0]);
  for (let i = 0; i < 4; i++) {
    const u = (i - 1.5) * (side === 'Left' ? -1 : 1);
    points.push([u, 4, 0], [u, 5.5, 0]);
    if (i < raised) points.push([u, 6.5, 0], [u, 7.5, 0]);
    else points.push([u, 5, 1], [u, 4, 1]);
  }
  return {
    world:points.map(([x, y, z]) => ({x, y, z})),
    image:points.map(([u, v, z]) => ({x:x + u*.04, y:.62 - v*.05, z:z*.04})),
    label:side ? [{categoryName:side, score:.98}] : []
  };
}

// A fist seen from the side. The thumb can point up or fold across the grip.
function profile({side = 'Right', tilt = 0, x = .5, y = .5, up = true, raised = 0,
  w = 640, h = 480} = {}) {
  const p = hand(x, raised, side);
  const sign = side === 'Right' ? 1 : -1;
  const joints = p.world.map(q => [q.y, sign * q.x, q.z]);
  joints.splice(1, 4, [1,-1,0], [2,-2,0],
    ...(up ? [[2,-3.3,0], [1.85,-4.7,0]] : [[3,-1.7,.5], [4,-1,1]]));
  const k = .052 * Math.min(w, h);
  p.world = joints.map(([u, v, z]) => ({
    x:sign * (u * Math.cos(tilt) - v * Math.sin(tilt)),
    y:u * Math.sin(tilt) + v * Math.cos(tilt), z
  }));
  p.image = p.world.map(q => ({x:x + q.x*k/w, y:y + q.y*k/h, z:q.z*k/w}));
  return p;
}

async function setup(t, options) {
  let result, time = 0;
  const video = {readyState:2, currentTime:0, videoWidth:1280, videoHeight:720};
  const ctx = {
    setTransform(...args) { this.transform = args; },
    drawImage(_, ...args) { this.crop = args; },
    clearRect() {}
  };
  const storage = new Map(), checkbox = {};
  globalThis.document = {getElementById:() => null, createElement:() => ({getContext:() => ctx})};
  globalThis.window = {};
  globalThis.location = {search:''};
  globalThis.localStorage = {getItem:k => storage.get(k), setItem:(k,v) => storage.set(k,v)};
  t.after(() => {
    for (const k of ['document', 'window', 'location', 'localStorage']) delete globalThis[k];
  });
  t.mock.method(HandLandmarker, 'createFromOptions', async (_, options) => {
    assert.equal(options.numHands, 2);
    return {detectForVideo:() => result};
  });
  const scanner = await createHands(video, checkbox, options);
  const frame = (hands, w = 640, h = 480) => {
    time += 33;
    video.currentTime = time / 1000;
    result = {
      landmarks:hands.map(p => p.image),
      worldLandmarks:hands.map(p => p.world),
      handedness:hands.map(p => p.label)
    };
    return scanner.scan(time, w, h);
  };
  return {frame, scanner, ctx, checkbox, storage, video};
}

test('Для рисования трекер выдаёт точки без команд кулака, ладони и большого пальца', async t => {
  const {frame} = await setup(t, {poses:false});
  const ambiguous = hand(.5, 4);
  ambiguous.world[6] = ambiguous.world[5];
  for (const shape of [hand(.5), hand(.5, 4), profile(), ambiguous]) {
    for (let i = 0; i < 3; i++) {
      const [tracked] = frame([shape]);
      assert.equal(tracked.pose, 'other');
      assert.equal(tracked.points, shape.image);
    }
  }
});

test('Зеркальное видео обрезается по центру. Ширина ладони измеряется в CSS-пикселях', async t => {
  const {frame, scanner, ctx} = await setup(t);
  const [p] = frame([hand(.25)], 360, 720);
  assert.deepEqual(ctx.transform, [-1, 0, 0, 1, 360, 0]);
  assert.deepEqual(ctx.crop, [460, 0, 360, 720, 0, 0, 360, 720]);
  assert.ok(Math.abs(p.x - .25) < 1e-6 && Math.abs(p.y - .5) < 1e-6);
  assert.ok(Math.abs(p.size - 43.2) < 1e-6);
  assert.equal(scanner.scan(55, 360, 720), undefined);
  assert.deepEqual(frame([], 1440, 540), []);
  assert.deepEqual(ctx.crop, [0, 120, 1280, 480, 0, 0, 720, 270]);
});

test('Одиночный шум не стреляет. Раскрытие и кулак подтверждают два кадра, нейтраль гасит позу', async t => {
  const {frame} = await setup(t);
  const pose = n => frame([hand(.5, n)])[0].pose;
  assert.deepEqual([0, 0, 4, 0, 2, 4, 4].map(pose),
    ['other', 'fist', 'fist', 'fist', 'fist', 'fist', 'open']);
  assert.deepEqual([2, 2, 2, 1, 1].map(pose), ['open', 'open', 'other', 'other', 'other']);
});

test('Лайк работает обеими руками в разных частях полного кадра, при наклоне и смене ориентации', async t => {
  const {frame, scanner, ctx, video} = await setup(t);
  for (const [w, h] of [[1280,720], [480,640]]) {
    video.videoWidth = w;
    video.videoHeight = h;
    for (const side of ['Left', 'Right']) for (const tilt of [-.4, 0, .4]) {
      scanner.reset();
      const options = {side, tilt, x:side === 'Left' ? .74 : .26, y:tilt < 0 ? .7 : .36, w, h};
      const pose = (up, raised = 0) => frame([profile({...options, up, raised})], w, h)[0].pose;
      assert.deepEqual([false,false,true,true,false,false].map(up => pose(up)),
        ['other', 'fist', 'fist', 'thumb', 'thumb', 'fist']);
      assert.deepEqual([true,true].map(up => pose(up)), ['fist', 'thumb']);
      assert.deepEqual([4,4].map(n => pose(true,n)), ['thumb', 'open']);
      assert.deepEqual(ctx.crop, [0,0,w,h,0,0,Math.min(w,720),w === 1280 ? 405 : h]);
    }
  }
});

test('Поднятый указательный палец, опущенный большой и краткий шум не вызывают лайк', async t => {
  const {frame} = await setup(t);
  const pose = opts => frame([profile(opts)])[0].pose;
  assert.deepEqual([1,1,1].map(raised => pose({raised})), ['other','other','other']);
  assert.deepEqual([Math.PI, Math.PI, 0, Math.PI].map(tilt => pose({tilt})),
    ['other','fist','fist','fist']);
  const thumb = profile();
  delete thumb.world;
  frame([thumb]);
  assert.equal(frame([thumb])[0].pose, 'thumb');
});

test('Одна рука показывает лайк, другая раскрывает кулак независимо от порядка распознавания', async t => {
  const {frame} = await setup(t);
  const left = profile({side:'Left', x:.32});
  const right = n => profile({x:.68, up:false, raised:n});
  frame([left, right(0)]);
  assert.deepEqual(frame([right(0), left]).map(p => p.pose), ['thumb', 'fist']);
  frame([right(4), left]);
  assert.deepEqual(frame([left, right(4)]).map(p => p.pose), ['thumb', 'open']);
});

test('Короткий дубль кисти и смена метки модели не сбрасывают подтверждённый кулак', async t => {
  const {frame} = await setup(t);
  const handA = hand(.4, 0, 'Left'), duplicate = hand(.405, 0, 'Right');
  frame([handA]);
  frame([handA, duplicate]);
  frame([handA]);
  const [p] = frame([duplicate]);
  assert.equal(p.id, 0);
  assert.equal(p.pose, 'fist');
});

test('Перестановка, потеря и возвращение рук сохраняют id без переноса позы с одной руки на другую', async t => {
  const {frame, scanner} = await setup(t);
  const a = hand(.25, 4, 'Left'), b = hand(.75, 0, 'Right');
  const keys = hands => frame(hands).map(p => [p.id, p.pose]);
  keys([a, b]);
  assert.deepEqual(keys([b, a]), [[0, 'open'], [1, 'fist']]);
  assert.deepEqual(keys([b]), [[1, 'fist']]);
  assert.deepEqual(keys([]), []);
  assert.deepEqual(keys([b, a]), [[0, 'other'], [1, 'other']]);
  assert.deepEqual(keys([b, a]), [[0, 'open'], [1, 'fist']]);
  scanner.reset();
  assert.deepEqual(keys([b]), [[0, 'other']]);
});

test('При пересечении без меток учитывается движение. Отключение фильтра сохраняется', async t => {
  const {frame, checkbox, storage} = await setup(t);
  assert.equal(checkbox.checked, true);
  frame([hand(.3), hand(.7)]);
  const [smoothed] = frame([hand(.301), hand(.699)]);
  assert.ok(smoothed.x > .3 && smoothed.x < .301);
  checkbox.checked = false;
  checkbox.onchange();
  assert.equal(storage.get('rift-filter-v1'), 'classic');
  frame([hand(.43), hand(.57)]);
  const [a, b] = frame([hand(.44), hand(.56)]);
  assert.ok(Math.abs(a.x - .56) < 1e-6 && Math.abs(b.x - .44) < 1e-6);
});

test('Распознавание без мировых координат и отбраковка повреждённой кисти', async t => {
  const {frame} = await setup(t);
  const p = hand(.5, 4);
  delete p.world;
  frame([p]);
  assert.equal(frame([p])[0].pose, 'open');
  p.image[7].x = NaN;
  assert.deepEqual(frame([p]), []);
  const collapsed = {...hand(.5), world:Array(21).fill({x:0, y:0, z:0})};
  assert.deepEqual(frame([collapsed]), []);
  assert.deepEqual(frame([hand(1.2)]), []);
});
