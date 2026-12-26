import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match, outcome, readHand, handDots, beatMs, revealMs, roundResultMs, matchResultMs } from '../games/rps/match.js';

function pose(extended, mirror = 1) {
  const point = (x, y, z = 0) => ({x: x * mirror, y, z});
  const hand = Array(5).fill(point(0, 0));
  for (let i = 0; i < 4; i++) {
    const x = i - 1.5;
    hand.push(point(x, 4), point(x, 5.5));
    if (extended.includes(i)) hand.push(point(x, 6.5), point(x, 7.5));
    else hand.push(point(x, 5, 1), point(x, 4, 1));
  }
  return hand;
}

test('Жест зависит от конкретных пальцев и работает для обеих рук', () => {
  for (const mirror of [1, -1]) {
    assert.equal(readHand(pose([], mirror)), 'rock');
    assert.equal(readHand(pose([0, 1], mirror)), 'scissors');
    assert.equal(readHand(pose([0, 1, 2, 3], mirror)), 'paper');
    for (const fingers of [[0], [0, 3], [0, 1, 2]]) {
      assert.equal(readHand(pose(fingers, mirror)), 'other');
    }
  }
  assert.equal(readHand(), null);
});

test('Одна точка на кулаке, три на ножницах, шесть на ладони', () => {
  const points = pose([0, 1, 2, 3]);
  const palm = {x: 0, y: 8 / 3};
  assert.deepEqual(handDots(points, 'rock'), [palm]);
  assert.deepEqual(handDots(points, 'scissors'), [palm, points[8], points[12]]);
  assert.deepEqual(handDots(points, 'paper'), [palm, points[4], points[8], points[12], points[16], points[20]]);
  assert.deepEqual(handDots(undefined, null), []);
});

test('Все девять сочетаний жестов', () => {
  for (const [a, b] of [['paper','rock'], ['rock','scissors'], ['scissors','paper']]) {
    assert.equal(outcome(a, b), 'win');
    assert.equal(outcome(b, a), 'lose');
    assert.equal(outcome(a, a), 'draw');
  }
});

function count(match, now = 0) {
  match.step(now, 'rock');
  if (match.round === 1) {
    match.step(now + 250, 'rock');
    assert.equal(match.phase, 'waiting');
    now += 500;
    match.step(now, 'rock');
  }
  assert.equal(match.phase, 'count');
  assert.equal(match.beat, 1);
  const choice = match.choice;
  assert.ok(['rock', 'paper', 'scissors'].includes(choice));
  match.step(now + beatMs - 1, 'rock');
  assert.equal(match.beat, 1);
  match.step(now + beatMs, 'rock');
  assert.equal(match.beat, 2);
  match.step(now + 2 * beatMs, 'rock');
  assert.equal(match.beat, 3);
  assert.equal(match.choice, choice);
  return now + 2 * beatMs;
}

test('Бот отвечает через 550 мс после «фа», следующий раунд начинается через 1,5 с без лишней паузы', () => {
  assert.equal(beatMs, 1300);
  assert.equal(revealMs + roundResultMs, 1500);
  assert.equal(matchResultMs, 6000);
  const match = new Match();
  const t = count(match);
  for (let i = 0; i <= 300; i += 100) match.step(t + i, 'rock');
  match.step(t + 400, 'paper');
  match.step(t + 549, 'paper');
  assert.equal(match.phase, 'count');
  match.step(t + 550, 'paper');
  assert.equal(match.phase, 'reveal');
  assert.equal(match.hand, 'paper');
  match.next();
  match.step(t + 2050, 'rock');
  assert.equal(match.beat, 1);
  assert.equal(match.phase, 'count');
});

test('На «фа» можно сменить жест. Старый кадр и потеря руки не подтверждают ход', () => {
  const match = new Match();
  const t = count(match);
  match.step(t + 650, 'rock');
  match.step(t + 850, undefined);
  match.step(t + 900, 'paper');
  match.step(t + 1030, null);
  match.step(t + 1150, 'paper');
  match.step(t + 1240, 'scissors');
  assert.equal(match.phase, 'count');
  match.step(t + 1440, 'scissors');
  assert.equal(match.phase, 'reveal');
  assert.equal(match.hand, 'scissors');
});

test('Неясный жест и пропажа кадров оставляют тот же раунд без очков', () => {
  const match = new Match();
  match.step(0, null);
  match.step(350, 'rock');
  match.step(800, 'rock');
  assert.equal(match.phase, 'waiting');
  const t = count(match, 1200);
  match.step(t + 700, 'rock');
  match.step(t + 1200, 'rock');
  match.step(t + 1400, 'other');
  match.step(t + 2400, 'other');
  assert.equal(match.phase, 'retry');
  match.step(t + 3700, null);
  assert.deepEqual([match.phase, match.round, match.you, match.bot], ['waiting', 1, 0, 0]);
});

test('Матч до трёх побед, ничьи без очков, после финала счёт зафиксирован', () => {
  for (const [last, score] of [['rock', [3, 2, 50]], ['paper', [2, 3, 25]]]) {
    const match = new Match();
    for (const hand of ['rock', 'paper', 'scissors', 'rock', 'paper', last]) {
      assert.equal(match.points, 0);
      const t = count(match, match.round * 8500);
      match.choice = 'scissors';
      match.step(t + 700, hand);
      match.step(t + 950, hand);
      match.step(t + 1250, hand);
      match.next();
    }
    assert.equal(match.over, true);
    match.step(50000, 'paper');
    assert.deepEqual([match.you, match.bot, match.points], score);
    assert.equal(match.round, 6);
  }
});
