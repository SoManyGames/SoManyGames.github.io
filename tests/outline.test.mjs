import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crop, softwareFilter } from '../games/outline/filters.js';

function frame(width = 16, height = 8, dark = 60, light = 210) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const v = (i % width) < width / 2 ? dark : light;
    data.set([v, v, v, 255], i * 4);
  }
  return { width, height, data };
}

test('Кадр сохраняет пропорции при смене ориентации', () => {
  assert.deepEqual(crop(1280, 720, 400, 800), [460, 0, 360, 720]);
  assert.deepEqual(crop(720, 1280, 800, 400), [0, 460, 720, 360]);
  assert.deepEqual(crop(1280, 720, 640, 360), [0, 0, 1280, 720]);
});

test('Контур обводит перепад яркости без рамки по краям кадра', () => {
  const image = frame();
  softwareFilter()(image, 0, .6, 1, 0);
  for (let i = 0; i < image.width * image.height; i++) {
    const x = i % image.width;
    if (x === 7 || x === 8) assert.ok(image.data[4*i] < 20);
    else assert.equal(image.data[4*i], x < 8 ? 60 : 210);
  }
});

test('Чувствительность и толщина меняют обводку слабого перепада', () => {
  const draw = softwareFilter();
  const a = frame(20, 8, 120, 150), b = frame(20, 8, 120, 150);
  draw(a, 0, .1, 2, 0);
  draw(b, 0, 1, 2, 0);
  assert.equal(a.data[4*8], 120);
  assert.ok(b.data[4*8] < 20);
  draw(a, 0, 1, 1, 0);
  assert.equal(a.data[4*8], 120);
  assert.ok(a.data[4*9] < 20);
});

test('Сравнение сохраняет исходные пиксели слева при смене размера и стиля', () => {
  const draw = softwareFilter();
  for (let mode = 0; mode <= 4; mode++) {
    const image = frame(17 + mode, 11);
    const original = image.data.slice();
    draw(image, mode, .65, 1, .32);
    for (let y = 0; y < image.height; y++) {
      const start = 4*y*image.width, end = start + 4*Math.round(.32*image.width);
      assert.deepEqual(image.data.slice(start, end), original.slice(start, end));
    }
    if (mode !== 4) assert.notDeepEqual(image.data, original);
    assert.ok(image.data.every((v, i) => i % 4 !== 3 || v === 255));
  }
});
