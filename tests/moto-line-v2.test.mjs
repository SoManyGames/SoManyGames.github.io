import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pitch, pitchInput, pitchAngles, pitchCamera, PitchCalibration } from '../games/moto-line/pitch.js';
import { ride, advance, gestureHeight, pen, surface } from '../games/moto-line/ride.js';
import { fingerHeight, reach } from '../games/moto-line/finger.js';

// Rotate a synthetic face, then project into the camera's normalised coordinates.
function face(angle, w = 640, h = 480, side = 0, scale = 1, shift = 0) {
  const p = [];
  const a = angle * Math.PI / 180, b = side * Math.PI / 180;
  function point(x, y) {
    return {
      x: .5 + scale * (x * Math.cos(b) - y * Math.cos(a) * Math.sin(b)) / w,
      y: .5 + shift + scale * (x * Math.sin(b) + y * Math.cos(a) * Math.cos(b)) / h,
      z: -.1 - scale * y * Math.sin(a) / w
    };
  }
  p[33] = point(-54, -24);
  p[263] = point(54, -24);
  for (const [i, dx] of [-14, 0, 14].entries()) {
    p[[109,10,338][i]] = point(dx, -100);
    p[[148,152,377][i]] = point(dx, 100);
  }
  return p;
}

test('Угол кивка сохраняется при смещении лица, боковом наклоне и смене ориентации камеры', () => {
  for (const [w,h] of [[640,480],[480,640]]) {
    for (const angle of [-23, 0, 14]) {
      const actual = pitch(face(angle, w, h, 22, .76, .12), w, h);
      assert.ok(Math.abs(actual - angle) < 1e-6);
    }
  }
  assert.equal(pitch([], 640, 480), null);
  assert.equal(pitch(face(0, 640, 480, 0, .1), 640, 480), null);
  const clipped = face(5);
  clipped[10].z = NaN;
  assert.equal(pitch(clipped, 640, 480), null);
});

test('V2 запоминает удобную позу при любом угле камеры и заново измеряет её после пропуска кадров', () => {
  const c = new PitchCalibration();
  for (let t = 0; t <= 900; t += 50) c.measure(-17, t);
  assert.equal(c.measure(null, 950).phase, 'missing');
  assert.equal(c.measure(-17, 1000).progress, 0);
  assert.equal(c.measure(-17, 1500).progress, 0);
  assert.equal(c.measure(-11, 1550).progress, 0);
  let result;
  for (let t = 1600; t <= 3350; t += 50) result = c.measure(t % 150 ? -11 : -11.4, t);
  assert.equal(result.phase, 'ready');
  assert.equal(result.zero, -11);
});

test('После калибровки кивок задаёт высоту точки и удерживает её без накопления уклона', () => {
  const neutral = pitch(face(-14), 640, 480);
  const full = pitchAngles[4];
  const g = ride(() => .5, true);
  for (const direction of [-1, 1]) {
    const delta = pitch(face(-14 + direction * 5), 640, 480) - neutral;
    const offset = gestureHeight(pitchInput(delta, full));
    assert.ok(offset * direction > 1);
    const before = pen(g.path);
    for (let i = 0; i < 90; i++) {
      advance(g, { offset, time: Math.floor(i / 4) * 1000 / 30 });
      const tip = pen(g.path);
      if (tip.x > before.x) assert.equal(tip.y, offset);
      assert.equal(tip.slope, 0);
      assert.equal(g.cameraY, 0);
    }
    assert.equal(pen(g.path).y, offset);
    assert.ok(Math.abs(surface(g.path, before.x).y - before.y) < 1e-8);
    assert.equal(pitchInput(direction * 1.4, full), 0);
    assert.equal(pitchInput(direction * 30, full), direction);
    assert.ok(Math.abs(pitchInput(delta / 2, full)) < Math.abs(pitchInput(delta, full)));
  }
});

test('При одинаковой доле движения голова и палец рисуют на одной высоте', () => {
  for (const sensitivity of [1, 5, 10]) {
    const full = pitchAngles[sensitivity - 1], rest = Math.min(1.8, full * .25);
    for (const fraction of [-1, -.9, -.6, 0, .45, .8, 1]) {
      const angle = Math.sign(fraction) * rest + fraction * (full - rest);
      const y = .63 - Math.sign(fraction) * .005 - fraction * (reach(sensitivity) - .005);
      const height = gestureHeight(pitchInput(angle, full));
      assert.ok(Math.abs(height - fingerHeight(y, .63, sensitivity)) < 1e-8);
    }
  }
});

test('Сильный кивок ведёт камеру и байк далеко от старта в обе стороны, нейтраль фиксирует новый уровень', () => {
  for (const direction of [-1, 1]) {
    const g = ride(() => .5, true);
    const angle = pitch(face(direction * 12), 640, 480);
    const offset = gestureHeight(pitchInput(angle, pitchAngles[4]));
    for (let i = 0; i < 5000; i++) {
      advance(g, { offset, time: Math.floor(i / 5) * 1000 / 24 });
      assert.ok(Math.abs(g.bike.y - g.cameraY) < 6);
    }
    const level = g.cameraY;
    assert.ok(direction * level > 100 && direction * g.bike.y > 100);
    assert.ok(g.collected > 0 && g.hearts === 3);
    for (let i = 0; i < 100; i++) advance(g, { offset: gestureHeight(pitchInput(0, pitchAngles[4])) });
    assert.equal(g.cameraY, level);
    assert.equal(pen(g.path).y, level);
  }
});

test('Камера сглаживает движение, пропускает повторы и сбрасывает фильтр при потере лица', () => {
  const video = { readyState: 2, currentTime: 0, videoWidth: 640, videoHeight: 480 };
  const scanner = pitchCamera(video);
  let points = face(0);
  const model = { detectForVideo: () => ({ faceLandmarks: [points] }) };
  assert.equal(scanner.scan(model, 100), 0);
  points = face(10);
  assert.equal(scanner.scan(model, 150), undefined);
  video.currentTime = .1;
  const filtered = scanner.scan(model, 200);
  assert.ok(filtered > 0 && filtered < 10);
  points = undefined;
  video.currentTime = .2;
  assert.equal(scanner.scan(model, 300), null);
  points = face(-10);
  video.currentTime = .3;
  assert.ok(Math.abs(scanner.scan(model, 400) + 10) < 1e-6);
});
