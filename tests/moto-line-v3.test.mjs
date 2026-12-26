import { test } from 'node:test';
import assert from 'node:assert/strict';
import { center, fingerCamera, fingerHeight } from '../games/moto-line/finger.js';
import { ride, advance, limit, pen, projection, surface, spacing } from '../games/moto-line/ride.js';

test('Высота пальца задаёт высоту дороги, чувствительность меняет диапазон движения', () => {
  for (const level of [1, 5, 10]) {
    assert.equal(fingerHeight(center, level), 0);
    assert.equal(fingerHeight(0, level), limit);
    assert.equal(fingerHeight(1, level), -limit);
    assert.ok(fingerHeight(center - .1, level) > 0);
    assert.ok(fingerHeight(center + .1, level) < 0);
  }
  assert.ok(fingerHeight(.3, 10) > fingerHeight(.3, 1));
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

test('Удержание пальца выравнивает трассу, а пунктир совпадает с нарисованной дорогой', () => {
  const g = ride(() => .5);
  for (const height of [1.35, -1.6, 0]) {
    const target = { height };
    const start = pen(g.path);
    const preview = projection(g.path, target);
    assert.deepEqual(pen(g.path), start);
    for (let i = 0; i < 360; i++) {
      const before = pen(g.path);
      advance(g, target);
      const after = pen(g.path);
      assert.ok(Math.abs(after.slope) <= .62);
      assert.ok(Math.abs(after.slope - before.slope) <= .038001);
      assert.ok(Math.abs(after.y) <= limit);
    }
    assert.ok(Math.abs(pen(g.path).y - height) < .003);
    assert.equal(pen(g.path).slope, 0);
    preview.forEach((y, i) => assert.ok(Math.abs(surface(g.path, start.x + spacing * i).y - y) < 1e-8));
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
