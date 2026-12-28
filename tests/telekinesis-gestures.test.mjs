import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readHand} from '../games/telekinesis/gestures.js';

// Synthetic joints, in units of palm length. No camera frames in the test fixtures.
function sample({left = false, palm = false, raised = false, extended = 0, depth = false,
  angle = 0, width = 480, height = 640, spread = 1, score = .95} = {}) {
  const joints = [[0, 0, 0], [-.3, -.35, 0], [-.46, -.7, 0]];
  if (raised) joints.push([-.49, -1.1, 0], [-.5, -1.55, 0]);
  else joints.push([-.72, -.78, 0], [-.91, -.8, 0]);
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * .24, y = [-.94, -1, -.94, -.82][i];
    joints.push([x, y, 0]);
    if (i >= extended) joints.push([x, y - .2, -.15], [x, y - .04, -.32], [x, y + .24, -.1]);
    else for (const t of [.38, .68, .9]) joints.push([x, depth ? y : y - t, depth ? t : 0]);
  }
  const scale = Math.min(width, height) * .22;
  const points = joints.map(([u, v, z]) => {
    u *= (left === palm ? 1 : -1) * spread;
    return {
      x: .5 + (u * Math.cos(angle) - v * Math.sin(angle)) * scale / width,
      y: .65 + (u * Math.sin(angle) + v * Math.cos(angle)) * scale / height,
      z: z * scale / width
    };
  });
  const handednesses = [[{categoryName: left ? 'Left' : 'Right', score}]];
  return readHand({landmarks: [points], handednesses}, width, height);
}

test('Прицел продолжает ось кисти и не прыгает при подъёме большого пальца', () => {
  const aim = sample();
  assert.equal(aim.pose, 'aim');
  assert.ok(aim.y < aim.palmY && aim.palmY < .65);
  assert.ok(sample({angle: .5}).x > aim.x && sample({angle: -.5}).x < aim.x);
  assert.deepEqual(sample({raised: true}), {...aim, pose: 'lock'});
  assert.equal(sample({extended: 1}).pose, 'aim');
  assert.equal(sample({raised: true, extended: 1, left: true}).pose, 'lock');
  assert.equal(sample({raised: true, angle: Math.PI / 2}).pose, 'aim');
});

test('Тыл кисти отталкивает, ладонь притягивает при любой ориентации кадра и для обеих рук', () => {
  for (const left of [false, true]) {
    for (const [width, height] of [[480, 640], [1280, 720]]) {
      for (const angle of [0, -.7, 1.5]) {
        const open = {width, height, left, angle, raised: true, extended: 4};
        assert.equal(sample(open).pose, 'push');
        assert.equal(sample({...open, palm: true}).pose, 'pull');
        assert.equal(sample({...open, depth: true}).pose, 'push');
      }
    }
  }
});

test('Переходные позы, поворот ребром и ненадёжное распознавание не включают силу', () => {
  assert.equal(sample({extended: 2}).pose, 'aim');
  assert.equal(sample({extended: 4, spread: .1}).pose, 'aim');
  assert.equal(sample({extended: 4, score: .51}).pose, 'aim');
});

test('Потеря руки и повреждённые точки не создают прицел', () => {
  for (const points of [[], Array(21).fill(null), Array(21).fill({x: .5, y: .5})]) {
    assert.equal(readHand({landmarks: [points]}, 640, 480), null);
  }
  assert.equal(readHand({landmarks: []}, 640, 480), null);
});
