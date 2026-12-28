import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Duel, EYE_Z, WARD_Z, RADIUS, flightZ, contact, nearShield} from '../games/rift/duel.js';
import {
  profile, stats, encounter, stages, reward, item, equip, forge, forgeCost,
  rate, balance, collect
} from '../games/rift/campaign.js';

const hour = 3600000;

test('За первое прохождение герой получает уровень и открывает бой. Повтор даёт меньшую награду', () => {
  const hero = profile(null, 0);
  const first = encounter(0);
  assert.deepEqual(stats(hero), {level:1, hp:100, damage:20, staff:0, ring:null, spell:item(12)});
  assert.equal(reward(hero, first, 0).first, true);
  assert.deepEqual([hero.cleared, hero.gold, hero.xp], [1, first.prize, 100]);
  const {level, hp, damage} = stats(hero);
  assert.deepEqual([level, hp, damage], [2, 108, 23]);
  const again = reward(hero, first, 0);
  assert.equal(again.first, false);
  assert.deepEqual([hero.cleared, hero.gold, hero.xp], [1, first.prize + Math.ceil(first.prize*.45), 130]);
  for (let i=1; i<stages.length; i++) reward(hero, encounter(i), 0);
  const next = encounter(hero.cleared);
  assert.equal(next.round, 1);
  assert.equal(next.kind, first.kind);
  assert.ok(next.hp > first.hp && next.dmg > first.dmg && next.prize > first.prize);
});

test('Купленная вещь остаётся в сумке. Посох, броня, заклинание и кузница дают независимые бонусы', () => {
  const h = profile();
  assert.equal(equip(h, 1), false);
  assert.equal(forge(h), false);
  assert.deepEqual([h.gold, h.rank, h.staff], [0, 0, 0]);
  h.gold = 55 + 75 + 115 + 35;
  for (const id of [1, 5, 14]) assert.equal(equip(h, id), true);
  assert.equal(h.gold, 35);
  assert.equal(equip(h, 0), true);
  assert.equal(equip(h, 1), true);
  assert.equal(h.gold, 35);
  assert.equal(forgeCost(h), 35);
  assert.equal(forge(h), true);
  assert.equal(forgeCost(h), 55);
  assert.equal(h.gold, 0);
  assert.deepEqual(stats(h), {level:1, hp:145, damage:32, staff:1, ring:null, spell:item(14)});
  const restored = profile(JSON.parse(JSON.stringify({...h, intro:true, learned:true})));
  assert.deepEqual(stats(restored), stats(h));
  assert.ok(restored.intro && restored.learned);
});

test('Уникальные кольца выпадают один раз. Вторая находка сохраняет выбор игрока', () => {
  const h = profile({gold:1000});
  assert.equal(equip(h, 8), false);
  assert.equal(equip(h, 9), false);
  assert.equal(h.gold, 1000);
  reward(h, encounter(0));
  const king = encounter(1);
  assert.equal(reward(h, king).drop.id, 8);
  assert.equal(h.ring, 8);
  assert.equal(reward(h, king).drop, undefined);
  for (const n of [2,3,4]) reward(h, encounter(n));
  assert.equal(h.ring, 8);
  assert.equal(equip(h, 9), true);
  assert.equal(h.ring, 9);
  assert.equal(h.owned.filter(id => id === 8).length, 1);
});

test('Возвращение в лагерь сохраняет дробные монеты, прежнюю скорость добычи и лимит восьми часов', () => {
  const h = profile(null, 0);
  assert.equal(balance(h, hour), 0);
  reward(h, encounter(0), hour);
  assert.equal(balance(h, hour), 0);
  assert.equal(rate(h), 60);
  const now = 2*hour + 30000;
  reward(h, encounter(1), now);
  assert.equal(h.chest, 60.5);
  assert.equal(rate(h), 84);
  const loaded = profile(JSON.parse(JSON.stringify(h)), now);
  const before = loaded.gold;
  assert.equal(collect(loaded, now), 60);
  assert.equal(loaded.chest, .5);
  assert.equal(collect(loaded, now), 0);
  assert.equal(collect(loaded, now + 24*hour), 8*84);
  assert.equal(loaded.gold, before + 60 + 8*84);
  assert.equal(balance(loaded, now + 24*hour), 0);
});

test('Повреждённое сохранение не выдаёт чужие предметы и не создаёт отрицательный баланс', () => {
  const h = profile({gold:-10, rank:2.5, xp:Infinity, chest:-1, since:300,
    staff:3, ring:8, coat:1, spell:15, owned:[1, 1, 999]}, 100);
  assert.deepEqual(h.owned, [0,4,12,1]);
  assert.deepEqual([h.gold,h.rank,h.xp,h.chest,h.since], [0,0,0,0,100]);
  assert.deepEqual([h.staff,h.coat,h.spell,h.ring], [0,4,12,null]);
  assert.equal(equip(h, 999), false);
});

const fist = {id:0, pose:'fist'};
const open = {id:0, pose:'open'};
const thumb = {id:1, pose:'thumb'};
const startZ = .73;

function battle({stage=0, tutorial=false, ring=null, spell=12, rank=0}={}) {
  const events = [];
  const h = profile({ring, spell, rank, owned:[ring,spell]});
  const d = new Duel((name, data) => {
    // The renderer supplies the launch point when the enemy releases the orb.
    if (name === 'incoming') data.z0 = startZ;
    events.push(name);
  }, encounter(stage), stats(h), tutorial);
  const run = (frames, hands) => {
    for (let i=0; i<frames; i++) d.update(.01, hands);
  };
  const until = (condition, hands=[]) => {
    for (let i=0; i<1000 && !condition(); i++) d.update(.01, hands);
    assert.ok(condition(), 'Ожидаемое событие не наступило за 10 секунд боя');
  };
  function cast() {
    run(Math.ceil(d.hero.spell.delay*100)+1, [fist]);
    run(1, [open]);
  }
  return {d, events, run, until, cast};
}

test('Враг ждёт первый выстрел. Задержка камеры, пропажа руки и сброс не стреляют сами', () => {
  const {d, run, events} = battle();
  run(1500, [open]);
  assert.deepEqual(events, []);
  run(35, [fist]);
  run(8, undefined);
  run(7, [{pose:'other'}]);
  run(50, [open]);
  assert.equal(d.casts, 1);
  assert.ok(d.life < d.enemy.hp && d.life > d.enemy.hp - d.hero.damage);
  run(60, [fist]);
  run(65, []);
  run(30, [open]);
  run(60, [fist]);
  d.resetHands();
  run(1, [open]);
  assert.equal(d.casts, 1);
});

test('Урок ждёт полный жест, останавливает шар и завершается только после попадания отражения', () => {
  const {d, run, until, events} = battle({tutorial:true});
  run(20, [fist]);
  run(1, [open]);
  assert.equal(d.lesson, 'charge');
  assert.equal(d.casts, 0);
  until(() => d.lesson === 'release', [fist]);
  run(1, [open]);
  assert.equal(d.lesson, 'guard');
  run(800, [open]);
  assert.equal(d.progress, .7);
  assert.equal(d.hp, d.hero.hp);
  const life = d.life;
  until(() => d.lesson === 'return', [thumb, open]);
  assert.equal(d.life, life);
  assert.equal(d.saves, 1);
  assert.ok(!events.includes('learned'));
  until(() => d.lesson === '');
  assert.equal(d.life, life - 33);
  assert.deepEqual(events.slice(-3), ['parry','hit','learned']);
});

test('Пропуск урока освобождает остановившийся шар и снимает защиту от урона', () => {
  const {d, cast, until, events} = battle({tutorial:true});
  cast();
  until(() => d.progress === .7);
  d.skipLesson();
  until(() => d.attack === 1);
  assert.equal(d.lesson, '');
  assert.equal(d.hp, d.hero.hp - d.enemy.dmg);
  assert.ok(!events.includes('learned'));
});

test('Сфера проходит до камеры. Кадр касания виден до урона даже при скачке времени', () => {
  const {d, cast, until, events} = battle();
  cast();
  until(() => d.charge === 1);
  assert.equal(flightZ(startZ, 0), startZ);
  assert.ok(Math.abs(flightZ(startZ, .5) - (startZ + contact) / 2) < 1e-10);
  assert.equal(nearShield + RADIUS, WARD_Z);
  assert.equal(contact + RADIUS, EYE_Z);
  assert.ok(nearShield < contact);
  until(() => d.progress > .94);
  d.update(.2, [open]);
  assert.equal(d.progress, 1);
  assert.ok(Math.abs(flightZ(d.incoming.z0, d.progress) - contact) < 1e-10);
  assert.equal(d.hp, d.hero.hp);
  assert.ok(!events.includes('hurt'));
  d.update(.01, [open]);
  assert.equal(d.hp, d.hero.hp - d.enemy.dmg);
  assert.equal(d.incoming, null);
});

test('Рано поднятый щит блокирует без урона обеим сторонам и без ответного выстрела', () => {
  const {d, cast, until, run, events} = battle();
  cast();
  until(() => d.life < d.enemy.hp);
  const life = d.life;
  until(() => d.blocks === 1, [fist, thumb]);
  run(70, [thumb, fist]);
  assert.equal(d.life, life);
  assert.equal(d.hp, d.hero.hp);
  assert.equal(d.power, 0);
  assert.equal(d.saves, 0);
  assert.equal(d.casts, 1);
  assert.deepEqual(events.slice(-2), ['incoming','block']);
});

test('Своевременный лайк отражает на границе щита. Урон приходит после обратного полёта', () => {
  const {d, cast, until, run, events} = battle();
  cast();
  until(() => d.progress > .65);
  const life = d.life, flight = d.incoming;
  const z = () => flightZ(flight.z0, flight.progress);
  until(() => !d.incoming || z() >= nearShield, [open, thumb]);
  assert.ok(z() >= nearShield && z() < contact);
  assert.equal(d.incoming, null);
  assert.equal(d.shots[0].reflected, true);
  assert.equal(d.saves, 1);
  assert.equal(d.hp, d.hero.hp);
  run(40, []);
  assert.equal(d.life, life);
  until(() => d.life < life);
  assert.equal(d.life, life - 33);
  assert.deepEqual(events.slice(-2), ['parry','hit']);
});

test('Кольца расширяют окно отражения, усиливают ответ или восстанавливают здоровье', () => {
  for (const ring of [null, 8, 9, 7]) {
    const {d, cast, until} = battle({ring});
    cast();
    if (ring === 7) until(() => d.hp < d.hero.hp);
    until(() => d.progress >= (ring === 7 || ring === 9 ? .6 : .15));
    const life = d.life, hp = d.hp;
    until(() => d.incoming === null, [thumb]);
    until(() => d.shots.length === 0);
    assert.equal(d.blocks, ring === null ? 1 : 0);
    assert.equal(life - d.life, ring === null ? 0 : ring === 9 ? 50 : 33);
    assert.equal(d.hp - hp, ring === 7 ? 6 : 0);
  }
});

test('Разряд пробивает броню, отражение разбивает её, лёд замедляет врага, метеор удваивает урон', () => {
  for (const spell of [12,13,14,15]) {
    const {d, cast, until, events} = battle({stage:spell === 15 ? 0 : 2, spell});
    cast();
    until(() => d.charge === 1);
    assert.equal(d.enemy.hp - d.life, spell === 15 ? 40 : spell === 14 ? 24 : 5);
    assert.equal(d.incoming.duration, spell === 13 ? d.enemy.fly*(1/.7) : d.enemy.fly);
    if (spell === 15) continue;
    assert.equal(d.armor, 2);
    until(() => d.progress > .7);
    until(() => d.saves === 1, [thumb]);
    until(() => d.armor === 0);
    assert.deepEqual(events.slice(-2), ['break','hit']);
  }
});

test('Победа и поражение завершают бой один раз, снаряды исчезают', () => {
  for (const won of [true,false]) {
    const {d, cast, run, events} = battle({rank:won ? 35 : 0});
    cast();
    run(3500, []);
    assert.equal(d.ended, true);
    assert.equal(d.hp === 0, !won);
    assert.equal(d.life === 0, won);
    assert.equal(d.incoming, null);
    assert.equal(d.shots.length, 0);
    assert.equal(d.dead, won ? 1 : 0);
    assert.deepEqual(events.filter(e => ['lose','win'].includes(e)), [won ? 'win' : 'lose']);
    const count = events.length;
    cast();
    assert.equal(events.length, count);
  }
});
