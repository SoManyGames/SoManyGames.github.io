import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Hold, points, questions, speedBonus } from '../games/fingers/round.js';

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

test('Смена жеста и пропуск кадров сбрасывают время удержания', () => {
  const hold = new Hold();
  assert.equal(hold.update(2, 0), 0);
  assert.ok(hold.update(2, 250) > 0);
  assert.equal(hold.update(3, 400), 0);
  assert.equal(hold.update(3, 1050), 0);
  for (const t of [1350, 1650, 1899]) assert.ok(hold.update(3, t) < 1);
  assert.equal(hold.update(3, 1900), 1);
});

test('Неподвижная рука не отправляет повторный ответ даже при краткой потере трекинга', () => {
  const hold = new Hold();
  const inputs = [5,5,5,5,5,0,5,5,5,5,5,4,4,4,4,4];
  const submitted = inputs.filter((v, i) => hold.update(v, 250 * i) === 1);
  assert.deepEqual(submitted, [5,4]);
});
