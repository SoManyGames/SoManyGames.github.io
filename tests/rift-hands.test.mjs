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

async function setup(t) {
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
  const scanner = await createHands(video, checkbox);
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
  return {frame, scanner, ctx, checkbox, storage};
}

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
