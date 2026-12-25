import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pitch, pitchInput, pitchAngles, pitchCamera, PitchCalibration } from '../games/moto-line/pitch.js';
import { ride, advance, pen } from '../games/moto-line/ride.js';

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

test('Относительно калибровки поднятый подбородок рисует подъём, опущенный — спуск', () => {
  const neutral = pitch(face(-14), 640, 480);
  const full = pitchAngles[4];
  for (const direction of [-1, 1]) {
    const delta = pitch(face(-14 + direction * 7), 640, 480) - neutral;
    const g = ride();
    for (let i = 0; i < 80; i++) advance(g, pitchInput(delta, full));
    assert.ok(pen(g.path).y * direction > 1);
    assert.equal(pitchInput(direction * 1.4, full), 0);
    assert.equal(pitchInput(direction * 30, full), direction);
    assert.ok(Math.abs(pitchInput(delta / 2, full)) < Math.abs(pitchInput(delta, full)));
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
