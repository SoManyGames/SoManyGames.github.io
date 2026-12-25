import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ride, advance, step, inclination, pen, surface, projection, spacing, limit, lead, radius, extension } from '../games/moto-line/ride.js';

function run(g, seconds, steer) {
  const events = [];
  for (let i = 0; i < Math.round(seconds/step); i++) {
    const event = advance(g, steer);
    if (event) events.push(event);
  }
  return events;
}

test('В покое линия остаётся ровной, наклон задаёт уклон с ограничением и мёртвой зоной', () => {
  assert.equal(inclination(-.8, 10), 0);
  assert.equal(inclination(5.5, 10), .5);
  assert.equal(inclination(-23, 10), -1);
  assert.equal(inclination(15, 10), 1);
  const g = ride();
  run(g, .45, 1);
  assert.ok(pen(g.path).y > .7);
  assert.equal(surface(g.path, g.bike.x).y, 0);
  const drawn = pen(g.path);
  run(g, .7, 0);
  assert.ok(Math.abs(pen(g.path).slope) < .003);
  assert.equal(surface(g.path, drawn.x).y, drawn.y);
  assert.ok(pen(g.path).y > .7);
  run(g, .4, -1);
  assert.ok(pen(g.path).slope < -.5);
});

test('Прогноз не меняет готовый участок и совпадает с будущей трассой', () => {
  const g = ride();
  run(g, .4, .75);
  const before = structuredClone(g.path);
  const tip = pen(g.path);
  const future = projection(g.path, -1);
  assert.deepEqual(g.path, before);
  run(g, 1.1, -1);
  for (const [i, h] of future.entries()) {
    assert.ok(Math.abs(h - surface(g.path, tip.x + i*spacing).y) < 1e-8);
  }
});

test('При прямой езде три разных барьера заканчивают заезд. Дальше симуляция стоит', () => {
  const g = ride(() => .5);
  assert.deepEqual(run(g, 12, 0), ['crash', 'crash', 'crash']);
  assert.equal(g.hearts, 0);
  const distance = g.bike.x;
  assert.ok(distance > 36);
  run(g, 1, 1);
  assert.equal(g.bike.x, distance);
});

test('Молния разгоняет байк, щит срабатывает на первом ударе и исчезает', () => {
  const g = ride(() => .5);
  const normal = ride(() => .5);
  g.objects.unshift({ kind: 'bolt', x: 1, y: .65 }, { kind: 'shield', x: 3, y: .65 });
  assert.deepEqual(run(g, 1, 0), ['bolt', 'shield']);
  run(normal, 1, 0);
  assert.ok(g.bike.vx > normal.bike.vx + 1);
  assert.equal(g.shield, true);
  assert.equal(g.collected, 2);
  assert.deepEqual(run(g, 2, 0), ['block']);
  assert.equal(g.hearts, 3);
  assert.equal(g.shield, false);
  assert.equal(g.boost, 0);
  assert.deepEqual(run(g, 2.8, 0), ['crash']);
  assert.equal(g.hearts, 2);
});

test('Подвеска отрабатывает трамплины, оба колеса отрываются, байк приземляется', () => {
  const g = ride(() => .5), b = g.bike;
  let flight = false, landed = false, maxPitch = 0;
  g.objects = [{ kind: 'bolt', x: .5, y: .6 }, { kind: 'gate', x: 200, edge: 0, up: true }];
  g.next = 220;
  for (let i = 0; i < 1800; i++) {
    advance(g, i < 1000 ? Math.sign(Math.sin(i * step * 3)) : 0);
    if (!b.contact) flight = true;
    if (flight && b.wheels.every(w => w.grounded)) landed = true;
    if (!b.contact) assert.ok(b.wheels.every(w => !w.grounded));
    for (const w of b.wheels) {
      const travel = (w.x-b.x)*Math.sin(b.pitch) - (w.y-b.y)*Math.cos(b.pitch);
      assert.ok(travel > .09 && travel <= extension + .001);
      assert.ok(w.y - radius > surface(g.path, w.x).y - .018);
    }
    maxPitch = Math.max(maxPitch, Math.abs(b.pitch));
  }
  assert.ok(flight && landed && maxPitch > .4);
  assert.ok(Math.abs(b.pitch) < .01 && Math.abs(b.vy) < .01);
});

test('За километр можно пройти и верхние, и нижние преграды, собирая бонусы без урона', () => {
  let seed = 552;
  const g = ride(() => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
  for (let i = 0; i < 24000 && g.bike.x < 1000; i++) {
    const p = pen(g.path);
    assert.ok(Math.abs(p.x - g.bike.x - lead) <= spacing + 1e-8);
    const gate = g.objects.find(o => o.kind === 'gate' && o.x + 1.5 > p.x);
    const target = gate.edge + (gate.up ? .95 : -2.45);
    const event = advance(g, Math.max(-1, Math.min(1, (target - p.y)*1.6)));
    assert.ok(event !== 'block' && event !== 'crash', 'Столкновение на ' + g.bike.x);
    assert.ok(Math.abs(p.y) <= limit);
    assert.ok(g.bike.vx > 0 && g.path.heights.length < 330 && g.objects.length < 16);
  }
  assert.ok(g.bike.x >= 1000 && g.hearts === 3 && g.collected >= 70);
});
