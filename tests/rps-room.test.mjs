import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Duel } from '../server/rps/duel.js';
import worker from '../server/rps/worker.js';
import { FriendMatch } from '../games/rps/friend.js';

const ready = { type: 'ready', value: true };
const move = (id, hand) => ({ type: 'move', hand, id });
const time = t => t;

function start(game, now) {
  assert.equal(game.receive(0, ready, now), undefined);
  const msg = game.receive(1, ready, now);
  assert.equal(msg.type, 'start');
  return msg;
}

test('Комнаты доступны только по WebSocket с игрового сайта, код создаёт сервер', () => {
  const origin = 'https://somanygames.github.io';
  const request = (path, site = origin, upgrade = 'websocket') =>
    new Request('https://example.com' + path, { headers: { origin: site, upgrade } });
  assert.equal(worker.fetch(request('/v1/new', 'https://example.com')).status, 403);
  assert.equal(worker.fetch(request('/v1/new', origin, 'http')).status, 400);
  assert.equal(worker.fetch(request('/v1/not-a-room')).status, 400);
  const env = { ROOMS: { getByName: name => ({ fetch: url => [name, url] }) } };
  const [code, created] = worker.fetch(request('/v1/new'), env);
  assert.match(code, /^[a-f0-9]{32}$/);
  assert.equal(created, 'https://room/' + code);
  assert.deepEqual(worker.fetch(request('/v1/' + code), env), [code, 'https://room/join']);
});

test('До «фа» ходы не принимаются. Повторный ход не меняет результат и не раскрывает чужой жест', () => {
  const game = new Duel();
  const { id, at } = start(game, 1000);
  assert.equal(game.receive(0, move(id, 'paper'), at + 2599), undefined);
  assert.equal(game.receive(0, move(id, 'invalid'), at + 2800), undefined);
  assert.equal(game.receive(0, move(id, 'rock'), at + 3200), undefined);
  assert.equal(game.receive(0, move(id, 'scissors'), at + 3300), undefined);
  const score = game.receive(1, move(id, 'scissors'), at + 3500);
  assert.deepEqual(score.moves, ['rock', 'scissors']);
  assert.deepEqual(score.scores, [1, 0]);
  assert.equal(game.receive(1, move(id, 'paper'), at + 3510), undefined);
  const second = start(game, at + 4300);
  assert.equal(second.at, at + 3500 + 1500);
  assert.equal(second.round, 2);
  game.receive(1, move(id, 'rock'), second.at + 3200);
  assert.deepEqual(game.moves, [null, null]);
});

test('Пауза прерывает отсчёт у обоих. Если вторая рука не видна, раунд повторяется без очков', () => {
  const game = new Duel();
  const first = start(game, 10);
  const away = value => ({ type: 'away', value });
  game.receive(0, move(first.id, 'rock'), first.at + 3100);
  assert.equal(game.receive(1, away(true), 3900).paused, true);
  assert.equal(game.receive(0, ready, 4000), undefined);
  assert.equal(game.receive(1, away(false), 5000).paused, false);
  const next = start(game, 5100);
  assert.equal(next.round, first.round);
  game.receive(1, move(next.id, 'scissors'), next.at + 3200);
  assert.equal(game.expire(game.deadline - 1), undefined);
  assert.deepEqual(game.expire(game.deadline), { type: 'retry', id: next.id });
  assert.deepEqual(game.scores, [0, 0]);
  assert.equal(start(game, game.deadline).round, 1);
});

test('Два игрока видят один отсчёт, фиксируют новые жесты и получают зеркальный счёт и реванш', () => {
  const game = new Duel();
  const events = [];
  const players = [0, 1].map(seat => new FriendMatch(seat, msg => events.push([seat, msg])));
  function flush(now) {
    let update;
    for (const [seat, msg] of events.splice(0)) {
      update = game.receive(seat, msg, now);
      if (update) for (const p of players) p.receive(update, now + 20, time);
    }
    return update;
  }
  for (const now of [100, 350, 600]) players.forEach(p => p.step(now, 'paper', true));
  let next = flush(600);
  for (let round = 1; round <= 4; round++) {
    const { at } = next;
    for (const p of players) {
      for (let beat = 1; beat <= 3; beat++) {
        p.step(at + (beat - 1) * 1300, 'paper', true);
        assert.deepEqual([p.round, p.beat, p.phase], [round, beat, 'count']);
      }
      const hand = round === 1 || p.seat ? 'scissors' : 'rock';
      p.step(at + 3000, hand, true);
      p.step(at + 3150, undefined, true);
      assert.equal(p.phase, 'count');
      p.step(at + 3200, hand, true);
      assert.equal(p.phase, 'locked');
    }
    const score = flush(at + 3250);
    assert.deepEqual(players.map(p => p.result), round === 1 ? ['draw', 'draw'] : ['win', 'lose']);
    assert.deepEqual(players.map(p => p.you), [round - 1, 0]);
    if (round === 4) {
      assert.equal(score.next, at + 3250 + 1500 + 6000);
      for (const p of players) p.step(score.next - 6000, 'paper', true);
      assert.deepEqual(players.map(p => p.points), [50, 5]);
      assert.ok(players.every(p => p.phase === 'final'));
    }
    players.forEach(p => p.step(score.next - 850, 'rock', true));
    next = flush(score.next - 800);
    assert.equal(next.at, score.next);
  }
  assert.equal(next.round, 1);
  for (const p of players) {
    p.step(next.at, 'rock', true);
    assert.deepEqual([p.you, p.bot, p.round, p.beat], [0, 0, 1, 1]);
  }
});
