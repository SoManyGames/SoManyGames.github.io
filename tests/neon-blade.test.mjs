import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Battle, blade, handPose, locationOf, strike, waves} from '../games/neon-blade/battle.js';
import {cameraFrame} from '../games/neon-blade/environment.js';

test('Один кадр для меча и окружения, зеркально только на фронтальной камере', () => {
  const transforms = [], draws = [];
  const video = {videoWidth:1280, videoHeight:720};
  const buffer = {getContext:() => ({
    setTransform:(...args) => transforms.push(args),
    drawImage:(_, ...args) => draws.push(args)
  })};
  cameraFrame(video, buffer, 400, 800, true);
  cameraFrame(video, buffer, 400, 800, false);
  assert.deepEqual(transforms, [[-1,0,0,1,400,0], [1,0,0,1,0,0]]);
  assert.deepEqual(draws[0], draws[1]);
  const [x,y,w,h] = draws[0];
  assert.equal(x + w/2, 200);
  assert.equal(y + h/2, 400);
});

test('Рукоять лежит внутри ладони, поворот кисти направляет клинок', () => {
  const p = {0:{x:.5,y:.7}};
  for (const i of [5,9,13,17]) p[i] = {x:.55,y:.6};
  const pose = handPose(p, 1000, 500);
  assert.ok(pose.x > 500 && pose.x < 550 && pose.y > 300 && pose.y < 350);
  assert.ok(Math.abs(pose.angle - Math.PI/4) < .001);
  const sword = blade(pose, 1000, 500);
  assert.ok(sword.bx > pose.x && sword.by < pose.y);
  assert.equal(handPose(null, 1000, 500), null);
  for (const i of [8,12,16,20]) p[i] = {x:.56,y:.4};
  assert.equal(handPose(p, 1000, 500).curled, false);
  for (const i of [8,12,16,20]) p[i] = {x:.54,y:.64};
  assert.equal(handPose(p, 1000, 500).curled, true);
  p[0] = p[5];
  assert.equal(handPose(p, 1000, 500), null);
});

const swordAt = (x, y=620) => blade({x,y,angle:0,size:74},1000,800);
test('Быстрый взмах попадает между кадрами, покой, дрожание и движение мимо не засчитываются', () => {
  const foe = {x:500,y:300,r:45};
  assert.equal(strike(swordAt(120), swordAt(900), foe, 800), 0);
  assert.equal(strike(swordAt(500), swordAt(500), foe, 800), undefined);
  assert.equal(strike(swordAt(485), swordAt(506), foe, 800), undefined);
  assert.equal(strike(swordAt(120), swordAt(270), foe, 800), undefined);
  assert.equal(strike(swordAt(200,300), swordAt(800,300), {x:500,y:380,r:50}, 800), undefined);
  const rotate = angle => blade({x:500,y:620,size:80,angle},1000,800);
  assert.equal(strike(rotate(-.47),rotate(.47),foe,800),0);
});

test('Один взмах разрубает двух врагов. Урон сбрасывает серию, три пропуска завершают бой', () => {
  const b = new Battle();
  b.spawn();
  b.spawn();
  for (let i=0;i<60;i++) b.update(1/60);
  assert.equal(b.slash(swordAt(0), swordAt(1000), 1000, 800).length, 2);
  assert.equal(b.kills, 2);
  assert.equal(b.score, 300);
  let attacks = 0;
  for (let i=0; i<1800; i++) attacks += b.update(1/60).length;
  assert.equal(attacks, 3);
  assert.equal(b.lives, 0);
  assert.equal(b.combo, 0);
  assert.equal(b.over, true);
  assert.deepEqual(b.slash(swordAt(0),swordAt(1000),1000,800), []);
});

test('Пять волн проходимы на телефоне и компьютере, босс требует пять отдельных ударов', () => {
  for (const [w,h] of [[320,524],[1366,724],[667,331]]) {
    const b = new Battle();
    const swipe = x => blade({x,y:h*.66,angle:0,size:Math.min(w,h)*.15},w,h);
    let blows = 0;
    for (let i=0; i<3600 && !b.over; i++) {
      b.update(1/60);
      for (const foe of b.foes) {
        const {x,y} = locationOf(foe,w,h);
        assert.ok(x>0 && x<w && y>0 && y<h);
      }
      if (i%24 === 0) {
        const hits = b.slash(swipe(0),swipe(w),w,h);
        blows += hits.filter(e => e.kind === 2).length;
        assert.deepEqual(b.slash(swipe(w),swipe(0),w,h),[]);
      }
    }
    assert.ok(b.over && b.lives===3);
    assert.equal(b.wave,4);
    assert.equal(b.kills, waves.flat().length);
    assert.equal(blows,5);
  }
});
