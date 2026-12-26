import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match, outcome, readHand } from '../games/rps/match.js';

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

test('Все девять сочетаний жестов', () => {
  for (const [a, b] of [['paper','rock'], ['rock','scissors'], ['scissors','paper']]) {
    assert.equal(outcome(a, b), 'win');
    assert.equal(outcome(b, a), 'lose');
    assert.equal(outcome(a, a), 'draw');
  }
});

function count(match, now = 0) {
  match.step(now, 'rock');
  match.step(now + 250, 'rock');
  assert.equal(match.beat, 1);
  const choice = match.choice;
  assert.ok(['rock', 'paper', 'scissors'].includes(choice));
  match.step(now + 1020, 'rock');
  assert.equal(match.beat, 2);
  match.step(now + 1790, 'rock');
  assert.equal(match.beat, 3);
  assert.equal(match.choice, choice);
  return now + 1790;
}

test('На «три» можно сменить жест. Старый кадр и потеря руки не подтверждают ход', () => {
  const match = new Match();
  const t = count(match);
  match.step(t + 100, 'rock');
  match.step(t + 250, 'rock');
  match.step(t + 400, undefined);
  match.step(t + 430, 'paper');
  match.step(t + 500, null);
  match.step(t + 620, 'paper');
  match.step(t + 700, 'scissors');
  assert.equal(match.phase, 'count');
  match.step(t + 900, 'scissors');
  assert.equal(match.phase, 'reveal');
  assert.equal(match.hand, 'scissors');
});

test('Неясный жест и пропажа кадров оставляют тот же раунд без очков', () => {
  const match = new Match();
  match.step(0, null);
  match.step(350, 'rock');
  match.step(800, 'rock');
  assert.equal(match.phase, 'waiting');
  const t = count(match, 850);
  match.step(t + 300, 'rock');
  match.step(t + 800, 'rock');
  match.step(t + 1000, 'other');
  match.step(t + 1500, 'other');
  assert.equal(match.phase, 'retry');
  match.step(t + 3000, null);
  assert.deepEqual([match.phase, match.round, match.you, match.bot], ['waiting', 1, 0, 0]);
});

test('Матч до трёх побед, ничьи без очков, после финала счёт зафиксирован', () => {
  for (const [last, score] of [['rock', [3, 2, 50]], ['paper', [2, 3, 25]]]) {
    const match = new Match();
    for (const hand of ['rock', 'paper', 'scissors', 'rock', 'paper', last]) {
      assert.equal(match.points, 0);
      const t = count(match, match.round * 4000);
      match.choice = 'scissors';
      match.step(t + 300, hand);
      match.step(t + 500, hand);
      match.step(t + 750, hand);
      match.next();
    }
    assert.equal(match.over, true);
    match.step(50000, 'paper');
    assert.deepEqual([match.you, match.bot, match.points], score);
    assert.equal(match.round, 6);
  }
});
