import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gesture, points, questions, speedBonus } from '../games/fingers/round.js';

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

test('Быстрые жесты распознаются на третьем кадре без паузы между ними', () => {
  const gesture = new Gesture();
  let t = 0;
  for (const n of [5, 10, 3, 4]) {
    assert.equal(gesture.update(n, t), false);
    assert.equal(gesture.update(n, t + 34), false);
    assert.equal(gesture.update(n, t + 68), true);
    t += 102;
  }
});

test('При низкой частоте кадров достаточно двух совпадений, но одного кадра всегда мало', () => {
  const gesture = new Gesture();
  assert.equal(gesture.update(5, 0), false);
  assert.equal(gesture.update(5, 90), true);
  assert.equal(gesture.update(10, 200), false);
  assert.equal(gesture.update(3, 300), false);
  assert.equal(gesture.update(3, 410), true);
});

test('Неподвижная рука не отправляет повторный ответ даже при краткой потере трекинга', () => {
  const gesture = new Gesture();
  const inputs = [5,5,5,5,5,0,5,5,5,4,4,5,5,5,4,4,4,4,4];
  const submitted = inputs.filter((v, i) => gesture.update(v, 40 * i));
  assert.deepEqual(submitted, [5,4]);
});

test('Случайные положения пальцев и прерванные серии кадров не считаются ответом', () => {
  const gesture = new Gesture();
  const samples = [[1,0],[1,40],[2,80],[3,120],[3,160],[3,600],[3,640]];
  for (const [n,t] of samples) assert.equal(gesture.update(n,t), false);
  assert.equal(gesture.update(3,680), true);
  for (const t of [720,810,910]) assert.equal(gesture.update(0,t), false);
  for (const t of [950,990]) assert.equal(gesture.update(3,t), false);
  assert.equal(gesture.update(3,1030), true);
});

test('Новый жест можно начать во время зелёной подсветки', () => {
  const gesture = new Gesture();
  for (const t of [0,40,80]) assert.equal(gesture.update(7,t,false), false);
  assert.equal(gesture.update(7,120), true);
  assert.equal(gesture.update(7,160), false);
});
