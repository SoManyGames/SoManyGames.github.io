import {test} from 'node:test';
import assert from 'node:assert/strict';
import {profile, stats, encounter, stages} from '../games/rift/campaign.js';
import {begin, paths, opponent, build, loot, bank, gifts} from '../games/rift/run.js';
import {Duel} from '../games/rift/duel.js';

const first = () => 0;
const last = () => .99999;
const duel = (hero, run) => new Duel(() => {}, opponent(run), build(hero, run));
const step = (d, pose) => d.update(.01, pose ? [{pose}] : []);

// Use the same gesture-driven combat as the browser. Wait until the projectile
// is close to parry, then resume charging after the shield drops.
function win(hero, run, d = duel(hero, run)) {
  for (let i=0; i<12000 && !d.ended; i++) {
    step(d, d.progress >= .72 ? 'thumb' : d.power === 1 ? 'open' : 'fist');
  }
  assert.equal(d.life, 0, 'Не удалось победить ' + d.enemy.name);
  assert.ok(d.hp > 0);
  return loot(hero, run, d);
}

test('Обе ветви предлагают разные новые дары и сохраняют добычу и раны предыдущего боя', () => {
  let run = {...begin(profile()), bag:65, wounds:17};
  const areas = [
    ['Звериный лаз', 'Королевская чаща'],
    ['Зал усопших', 'Зал усопших'],
    ['Чёрный неф', 'Костяной склеп'],
    ['Алтарь разлома', 'Алтарь разлома']
  ];
  for (const [i, expected] of areas.entries()) {
    const snapshot = structuredClone(run);
    const choices = paths(run, last);
    assert.deepEqual(run, snapshot);
    assert.equal(choices.length, 2);
    const [safe, risk] = choices;
    assert.deepEqual(choices.map(option => opponent(option).area), expected);
    assert.deepEqual([safe.risk, risk.risk], [false, true]);
    assert.notEqual(safe.gifts.at(-1), risk.gifts.at(-1));
    for (const option of choices) {
      assert.equal(option.n, i+1);
      assert.deepEqual([option.bag, option.wounds], [65, 17]);
      assert.deepEqual(option.gifts.slice(0, -1), run.gifts);
      const id = option.gifts.at(-1);
      assert.ok(gifts[id] && !run.gifts.includes(id));
    }
    run = i%2 ? safe : risk;
  }
  assert.equal(opponent(run).kind, 'warden');
  assert.deepEqual(paths(run, first), []);
});

test('Опасная ветвь усиливает ответный удар и награду только на один бой. Глаз льва остаётся', () => {
  const hero = profile();
  const run = begin(hero);
  win(hero, run);
  const [safe, risk] = paths(run, first);
  assert.deepEqual([opponent(safe).dmg, opponent(safe).prize], [21, 90]);
  assert.deepEqual([opponent(risk).dmg, opponent(risk).prize], [29, 144]);
  assert.equal(opponent(safe).hp, opponent(risk).hp);
  assert.deepEqual([encounter(1).dmg, encounter(1).prize], [21, 90]);
  const [withGold] = paths(run, last);
  assert.deepEqual(withGold.gifts, [5]);
  assert.equal(win(hero, withGold).gold, 135);
  const [, harder] = paths(withGold, first);
  assert.deepEqual([opponent(harder).dmg, opponent(harder).prize], [33, 276]);
  win(hero, harder);
  assert.deepEqual([harder.bag, hero.gold], [65+135+276, 0]);
  const [normal] = paths(harder, first);
  assert.deepEqual([opponent(normal).dmg, opponent(normal).prize], [31, 240]);
});

test('Здоровье переносится через раны. Уровень и Роза льда добавляют здоровье без сброса ран', () => {
  const hero = profile();
  const run = begin(hero);
  const d = duel(hero, run);
  for (let i=0; i<71; i++) step(d, 'fist');
  step(d, 'open');
  for (let i=0; i<500 && !d.attack; i++) step(d);
  assert.equal(d.hp, 83);
  win(hero, run, d);
  assert.equal(run.wounds, 17);
  const [fire, ice] = paths(run, first);
  assert.deepEqual([duel(hero, fire).hp, duel(hero, ice).hp], [91, 121]);
  assert.deepEqual([build(hero, fire).hp, build(hero, ice).hp], [108, 138]);
  assert.equal(build(hero, {...fire, wounds:1000}).current, 1);
  assert.equal(stats(hero).hp, 108);
});

test('Огонь и Пески времени влияют на реальный заряд и урон, не изменяя исходное заклинание', () => {
  const hero = profile();
  const run = {...begin(hero), gifts:[0, 2]};
  const d = duel(hero, run);
  const ordinary = duel(hero, begin(hero));
  for (let i=0; i<53; i++) {
    step(d, 'fist');
    step(ordinary, 'fist');
  }
  assert.equal(d.power, 1);
  assert.ok(ordinary.power < 1);
  step(d, 'open');
  for (let i=0; i<50; i++) step(d);
  assert.equal(d.enemy.hp-d.life, 32);
  assert.equal(duel(hero, begin(hero)).hero.spell.delay, .7);
  assert.equal(stats(hero).damage, 20);
});

test('Зеркало душ усиливает отражение. Крыло ночи лечит за каждое попадание до максимума', () => {
  const hero = profile();
  const run = {...begin(hero), gifts:[3, 4], wounds:10};
  const d = duel(hero, run);
  d.strike({power:1, reflected:false});
  assert.equal(d.hp, 94);
  const life = d.life;
  d.strike({power:1, reflected:true});
  assert.equal(life-d.life, 56);
  assert.equal(d.hp, 98);
  d.strike({power:1, reflected:false});
  assert.equal(d.hp, 100);
  const withoutGifts = duel(hero, begin(hero));
  withoutGifts.strike({power:1, reflected:true});
  assert.equal(withoutGifts.enemy.hp-withoutGifts.life, 33);
});

test('При поражении сохраняется половина добычи с округлением вниз, а опыт, кольцо и деньги лагеря не теряются', () => {
  const hero = profile({gold:19});
  const start = begin(hero);
  win(hero, start);
  const [king] = paths(start, first);
  const reward = win(hero, king);
  assert.equal(reward.drop.id, 8);
  assert.deepEqual([hero.gold, king.bag], [19, 155]);
  const [next] = paths(king, first);
  const d = duel(hero, next);
  for (let i=0; i<71; i++) step(d, 'fist');
  step(d, 'open');
  for (let i=0; i<4000 && !d.ended; i++) step(d);
  assert.ok(d.hp === 0 && d.life > 0);
  assert.equal(bank(hero, next, true), 77);
  assert.equal(bank(hero, next, true), 0);
  assert.deepEqual([hero.gold, next.bag, hero.xp, hero.cleared, hero.ring], [96, 0, 200, 2, 8]);
  const retry = begin(hero);
  assert.deepEqual([retry.n, retry.bag, retry.gifts, retry.wounds], [0, 0, [], 0]);
  const repeated = win(hero, retry);
  assert.equal(repeated.first, false);
  assert.deepEqual([retry.bag, hero.gold, hero.xp, hero.cleared], [30, 96, 230, 2]);
});

test('Победа над Вейром закрывает круг. В лагерь уходит вся добыча, новый круг начинается с усиленной крысы', () => {
  const hero = profile({gold:10});
  let run = begin(hero);
  const original = opponent(run);
  for (let i=0; i<stages.length; i++) {
    assert.equal(run.n, i);
    const prize = win(hero, run);
    assert.equal(prize.first, true);
    assert.equal(hero.gold, 10);
    if (i<stages.length-1) [run] = paths(run, first);
  }
  assert.deepEqual(paths(run, first), []);
  assert.deepEqual([hero.cleared, hero.xp, run.bag], [5, 500, 680]);
  assert.ok(hero.owned.includes(9));
  assert.equal(bank(hero, run), 680);
  assert.equal(bank(hero, run), 0);
  const saved = profile(JSON.parse(JSON.stringify(hero)));
  assert.equal(saved.gold, 690);
  const next = begin(saved);
  assert.deepEqual(next, {n:5, place:'forest', gifts:[], risk:false, bag:0, wounds:0});
  const rat = opponent(next);
  assert.equal(rat.kind, 'rat');
  assert.equal(rat.round, 1);
  assert.ok(rat.hp > original.hp && rat.dmg > original.dmg && rat.prize > original.prize);
  win(saved, next);
  assert.equal(begin(saved).n, 5);
  assert.deepEqual(paths(next, first).map(option=>option.n), [6, 6]);
});
