import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FingerCalibration, fingerCamera, fingerHeight } from '../games/moto-line/finger.js';
import { ride, advance, limit, pen, surface, scrollGrade, cursorHeight } from '../games/moto-line/ride.js';

test('Середину задаёт удобная поза, при движении или пропаже руки замер начинается заново', () => {
  const calibration = new FingerCalibration();
  assert.equal(calibration.measure(.28, 0).progress, 0);
  assert.equal(calibration.measure(.61, 200).progress, 0);
  assert.ok(calibration.measure(.613, 400).progress > 0);
  assert.equal(calibration.measure(null, 560).progress, 0);
  assert.equal(calibration.measure(.65, 640).progress, 0);
  calibration.measure(.647, 860);
  calibration.measure(.653, 1080);
  const held = calibration.measure(.65, 1300);
  assert.equal(held.progress, 1);
  assert.ok(Math.abs(held.zero - .65) < .001);
  assert.equal(calibration.measure(.65, 2000).progress, 0);
  calibration.reset();
  for (let i = 0; i < 7; i++) calibration.measure(.81, 2100 + 100*i);
  assert.deepEqual(calibration.measure(.81, 2800), {progress: 1, zero: .81});
});

test('Высота пальца задаёт высоту дороги, чувствительность меняет диапазон движения', () => {
  for (const center of [.19, .58, .86]) {
    for (const level of [1, 5, 10]) {
      assert.equal(fingerHeight(center, center, level), 0);
      assert.equal(fingerHeight(center + .002, center, level), 0);
      assert.ok(scrollGrade(fingerHeight(0, center, level)) > .6);
      assert.ok(scrollGrade(fingerHeight(1, center, level)) < -.6);
      assert.ok(fingerHeight(center - .05, center, level) > 0);
      assert.ok(fingerHeight(center + .05, center, level) < 0);
    }
    assert.ok(fingerHeight(center - .05, center, 10) > fingerHeight(center - .05, center, 1));
  }
});

test('Камера отслеживает кончик указательного пальца, пропускает повторы и сбрасывает фильтр при потере руки', () => {
  const video = { readyState: 2, currentTime: 0 };
  const camera = fingerCamera(video, () => true);
  let tip = { x: .75, y: .25 };
  const tracker = { detectForVideo: () => ({ landmarks: tip ? [{ 8: tip, 12: {x:.1, y:.9} }] : [] }) };
  const sample = t => {
    video.currentTime = t / 1000;
    return camera.scan(tracker, t);
  };
  assert.deepEqual(sample(100), { x: .25, y: .25 });
  assert.equal(camera.scan(tracker, 130), undefined);
  tip = { x: .75, y: .5 };
  const smoothed = sample(150);
  assert.ok(smoothed.y > .25 && smoothed.y < .5);
  tip = null;
  assert.equal(sample(200), null);
  tip = { x: .75, y: .75 };
  assert.deepEqual(sample(250), { x: .25, y: .75 });
  tip.y = -1;
  assert.equal(sample(300), null);
  camera.reset();
  tip.y = 0;
  assert.deepEqual(sample(350), { x: .25, y: 0 });
});

test('Каждая новая точка сразу на высоте пальца, без разгона, уклона или инерции', () => {
  const g = ride(() => .5);
  for (const height of [1.35, -1.6, 0, limit, -limit, 1.7]) {
    let points = 0;
    for (let i = 0; i < 60; i++) {
      const before = pen(g.path);
      advance(g, { height });
      const after = pen(g.path);
      if (after.x > before.x) {
        assert.equal(after.y, height);
        assert.equal(after.slope, 0);
        assert.ok(Math.abs(surface(g.path, before.x).y - before.y) < 1e-8);
        points++;
      }
    }
    assert.ok(points > 10);
  }
});

test('Между кадрами камеры дорога соединяет две измеренные точки, дальше сразу идёт ровно', () => {
  const g = ride();
  const point = { height: -.4, time: 40 };
  advance(g, point);
  const start = pen(g.path);
  for (let i = 0; i < 6; i++) advance(g, point);
  const next = { height: 1.4, time: 100 };
  for (let i = 0; i < 3 && pen(g.path).y !== next.height; i++) advance(g, next);
  const end = pen(g.path);
  assert.equal(end.y, next.height);
  assert.ok(Math.abs(surface(g.path, start.x).y - start.y) < 1e-8);
  assert.ok(Math.abs(surface(g.path, (start.x + end.x) / 2).y - .5) < 1e-8);
  for (let i = 0; i < 10; i++) advance(g, next);
  assert.equal(pen(g.path).y, next.height);
  assert.equal(surface(g.path, end.x + .1).slope, 0);
});

test('Кадры камеры с разной частотой и резкие перепады дороги не блокируют движение', () => {
  for (const frames of [4, 5, 12, 60]) {
    const g = ride(() => .5);
    for (let i = 0; i < 720; i++) {
      const height = limit * Math.sin(Math.floor(i / frames) * frames / 30);
      advance(g, { height, time: Math.floor(i / frames) * frames * 1000 / 120 });
      assert.ok(g.bike.vx > 0);
      assert.ok(Math.abs(g.bike.pitch) <= .96);
      assert.ok(Math.abs(g.bike.y) < 7);
    }
    assert.ok(g.bike.x > 15);
  }
});

test('При резком перемещении пальца мотоцикл едет по прежней дороге до нового участка', () => {
  const g = ride();
  for (let i = 0; i < 45; i++) advance(g, {height: limit});
  assert.equal(surface(g.path, g.bike.x).y, 0);
  const tip = pen(g.path);
  assert.ok(tip.y > 0);
  for (let i = 0; i < 105; i++) advance(g, {height: -limit});
  assert.ok(pen(g.path).y < 0);
  assert.equal(surface(g.path, tip.x).y, tip.y);
});

test('В середине экрана палец рисует напрямую, у края трасса и камера едут дальше', () => {
  const game = ride(() => .5, true);
  for (const offset of [1.5, -1.6, 0, 1.4]) {
    for (let i = 0; i < 30; i++) advance(game, { offset });
    assert.equal(game.cameraY, 0);
    assert.equal(pen(game.path).y, offset);
  }
  for (const sign of [1, -1]) {
    const input = { offset: sign * 5 };
    const before = game.cameraY;
    for (let i = 0; i < 700; i++) {
      const last = pen(game.path).x;
      advance(game, input);
      assert.ok(Math.abs(cursorHeight(game, input) - game.cameraY - input.offset) < 1e-8);
      if (pen(game.path).x > last) assert.ok(Math.abs(pen(game.path).y - game.cursor) < .06);
    }
    const after = game.cameraY;
    assert.ok(sign * (after - before) > 10);
    for (let i = 0; i < 120; i++) advance(game, { offset: 0 });
    assert.equal(game.cameraY, after);
    assert.equal(pen(game.path).y, after);
  }
});

test('Протяжённые подъёмы и спуски проходят без границ, потери камеры или разгона на спуске', () => {
  for (const sign of [1, -1]) {
    for (const input of [sign, { offset: sign * 5.1 }]) {
      const g = ride(() => .5, true);
      for (let i = 0; i < 24000; i++) {
        advance(g, input);
        assert.ok(Math.abs(g.bike.y - g.cameraY) < 6);
        assert.ok(g.bike.vx > 0 && g.bike.vx < 12);
        assert.ok(g.path.heights.length < 330 && g.objects.length < 14);
      }
      assert.ok(sign * g.cameraY > 700);
      assert.ok(sign * g.bike.y > 700 && sign * pen(g.path).y > 700);
      assert.ok(g.collected > 60 && g.hearts === 3);
    }
  }
});

test('Барьеры V3 можно объезжать с обеих сторон. После появления они остаются на месте', () => {
  for (const direction of [1, -1]) {
    const g = ride(() => .5, true);
    const gate = g.objects.find(o => o.kind === 'gate');
    const start = {...gate};
    assert.ok(Number.isFinite(gate.length));
    for (let i = 0; i < 660 && g.bike.x < gate.x + 3; i++) advance(g, {offset: direction * 5});
    assert.ok(g.bike.x > gate.x + 2);
    assert.deepEqual(gate, start);
    assert.equal(g.hearts, 3);
  }
});
