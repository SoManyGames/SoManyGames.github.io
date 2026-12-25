import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gesture, points, questions, raisedTips, speedBonus } from '../games/fingers/round.js';

test('В раунде все ответы от 1 до 10, первые два можно показать одной рукой', () => {
  for (let i = 0; i < 500; i++) {
    const tasks = questions();
    assert.ok(tasks[0].answer < 5); // Стартовый жест с пятью пальцами ещё удерживается.
    assert.ok(tasks[1].answer <= 5);
    assert.deepEqual(tasks.map(t => t.answer).sort((a, b) => a - b), [1,2,3,4,5,6,7,8,9,10]);
    for (const { left, sign, right, answer } of tasks) {
      assert.ok(left > 0 && right > 0);
      assert.equal(sign === '+' ? left + right : left - right, answer);
    }
  }
});

test('Бонусы за скорость, точность и первую попытку независимы', () => {
  assert.equal(points(0, 0), 250);
  assert.equal(points(4000, 0), 200);
  assert.equal(points(4000, 1), 135);
  assert.equal(points(4000, 2), 120);
});

test('Можно думать сколько угодно, скорость влияет только на бонус', () => {
  assert.ok(speedBonus(8000) > speedBonus(16000));
  assert.ok(speedBonus(16000) > 0);
  assert.equal(points(3600000, 0), 150);
  assert.equal(points(3600000, 1), 85);
  assert.equal(points(3600000, 20), 25);
});

// MediaPipe world landmarks in millimetres from synthetic test images.
// The old classifier counted the thumb of this side-on fist.
const hand = coords => coords.map(([x, y, z]) => ({x, y, z}));
const fist = hand([
  [-68,47,39], [-45,36,8], [-8,28,-5], [28,22,-21], [42,11,-30],
  [7,-13,-10], [24,1,-21], [28,17,-14], [14,21,-7],
  [1,-5,0], [26,11,-16], [16,30,-14], [-2,30,-1],
  [-1,4,6], [14,29,-10], [3,39,-7], [-10,40,7],
  [-18,22,17], [-1,30,-5], [-10,43,-15], [-23,45,-8]
]);
const four = hand([
  [2,99,10], [-26,74,-5], [-35,49,-21], [-31,22,-40], [-17,2,-50],
  [-31,-1,0], [-32,-32,-6], [-32,-54,-13], [-37,-72,-38],
  [-5,-4,6], [-5,-45,-3], [-10,-68,-20], [-15,-91,-37],
  [19,-2,0], [22,-34,-11], [19,-58,-28], [16,-78,-42],
  [34,15,-5], [44,-11,-7], [45,-34,-18], [42,-52,-31]
]);

test('Четыре пальца и кулак дают четыре в том числе в зеркале', () => {
  for (const sign of [-1, 1]) {
    const mirror = points => points.map(p => ({...p, x: sign * p.x}));
    assert.deepEqual(raisedTips(mirror(fist)), []);
    assert.deepEqual(raisedTips(mirror(four)), [8, 12, 16, 20]);
  }
});

test('Явно отведённый большой палец считается отдельно', () => {
  const thumb = hand([[-26,74,-5], [-47,50,-7], [-68,35,-7], [-85,25,-8]]);
  const open = [four[0], ...thumb, ...four.slice(5)];
  assert.equal(raisedTips(open).length, 5);
  assert.equal(raisedTips(open, four).length, 4);
});

test('Открытая ладонь запускает игру за 500 мс и не отвечает на первый пример', () => {
  const gesture = new Gesture();
  assert.equal(gesture.update(4, 0, null), 0);
  assert.equal(gesture.update(4, 200, null), 0);
  assert.equal(gesture.update(5, 300, null), 0);
  assert.equal(gesture.update(5, 550, null), 0.5);
  assert.equal(gesture.update(5, 800, null), 1);
  gesture.resetCandidate();
  for (let t = 900; t <= 4100; t += 200) assert.equal(gesture.update(5, t, 3), 0);
});

test('Пока игрок подбирает жест двумя руками, штрафа нет. Верный ответ занимает 350 мс', () => {
  const gesture = new Gesture();
  for (const [value, start] of [[5, 0], [7, 3000]]) {
    for (let ms = 0; ms < 3000; ms += 250) {
      assert.equal(gesture.update(value, start + ms, 8), ms / 3000);
    }
    assert.ok(gesture.update(value, start + 2999, 8) < 1);
  }
  assert.equal(gesture.blocked, 0);
  assert.equal(gesture.update(8, 6000, 8), 0);
  assert.equal(gesture.update(8, 6175, 8), 0.5);
  assert.ok(gesture.update(8, 6349, 8) < 1);
  assert.equal(gesture.update(8, 6350, 8), 1);
  assert.equal(gesture.update(8, 6400, 8), 0);
});

test('Неверный жест засчитывается один раз через 3 секунды и сразу допускает исправление', () => {
  const gesture = new Gesture();
  const attempts = [];
  for (let t = 0; t <= 6300; t += 100) {
    if (gesture.update(6, t, 9) === 1) attempts.push(t);
  }
  assert.deepEqual(attempts, [3000]);
  assert.equal(gesture.update(9, 6400, 9), 0);
  assert.equal(gesture.update(9, 6575, 9), 0.5);
  assert.equal(gesture.update(9, 6750, 9), 1);
});

test('Кулаки не отправляют ответ, краткий сбой не дублирует прежний жест', () => {
  const gesture = new Gesture();
  const inputs = [5,5,5,5,5,0,5,5,5,5,5,0,0,0,0,0,5,5,5,5,5];
  const submitted = inputs.filter((v, i) => gesture.update(v, 100 * i, 5) === 1);
  assert.deepEqual(submitted, [5,5]);
});

test('Пропуски кадров и пауза сбрасывают незавершённое подтверждение', () => {
  const gesture = new Gesture();
  gesture.update(3, 100, 3);
  assert.equal(gesture.update(3, 600, 3), 0);
  gesture.update(3, 800, 3);
  gesture.resetCandidate();
  assert.equal(gesture.update(3, 950, 3), 0);
});
