import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gesture, HOLD_MS, points, questions, raisedTips, speedBonus } from '../games/fingers/round.js';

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

test('Короткие переходные жесты не засчитываются, ответ принимается через 350 мс', () => {
  const gesture = new Gesture();
  assert.equal(HOLD_MS, 350);
  assert.equal(gesture.update(5, 0), 0);
  assert.ok(gesture.update(5, 120) < 1);
  assert.equal(gesture.update(4, 150), 0);
  assert.equal(gesture.update(4, 325), 0.5);
  assert.ok(gesture.update(4, 499) < 1);
  assert.equal(gesture.update(4, 500), 1);
  assert.equal(gesture.update(4, 550), 0);
  assert.equal(gesture.update(3, 560), 0);
  assert.equal(gesture.update(3, 735), 0.5);
  assert.equal(gesture.update(3, 910), 1);
});

test('Кулаки не отправляют ответ, краткий сбой не дублирует прежний жест', () => {
  const gesture = new Gesture();
  const inputs = [5,5,5,5,5,0,5,5,5,5,5,0,0,0,0,0,5,5,5,5,5];
  const submitted = inputs.filter((v, i) => gesture.update(v, 100 * i) === 1);
  assert.deepEqual(submitted, [5,5]);
});

test('Пропуски кадров и пауза сбрасывают незавершённое подтверждение', () => {
  const gesture = new Gesture();
  gesture.update(3, 100);
  assert.equal(gesture.update(3, 600), 0);
  gesture.update(3, 800);
  gesture.resetCandidate();
  assert.equal(gesture.update(3, 950), 0);
});
