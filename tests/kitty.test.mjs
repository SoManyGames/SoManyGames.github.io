import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measure, Motion, Round, tasks } from '../games/kitty/motion.js';

function face(scores = {}, angle = 0, gap = 1) {
  const points = [];
  function point(index,x,y,z = 0) {
    points[index] = {
      x: .5 + (x*Math.cos(angle) - y*Math.sin(angle))/640,
      y: .5 + (x*Math.sin(angle) + y*Math.cos(angle))/480,
      z: z/640
    };
  }
  point(10,0,-94,-14); point(152,0,94,12);
  point(234,-74,0); point(454,74,0);
  point(33,-52,-20); point(133,-21,-20);
  point(263,52,-20); point(362,21,-20);
  point(159,-37,-26); point(145,-37,-15);
  point(386,37,-26); point(374,37,-15);
  point(1,0,16); point(13,0,40); point(14,0,40+gap);
  const categories = Object.entries(scores).map(([categoryName,score]) => ({categoryName,score}));
  return {faceLandmarks:[points], faceBlendshapes:[{categories}]};
}

test('Маска учитывает пропорции кадра, поворот, масштаб и потерю лица', () => {
  const pose = measure(face({},.45),640,480);
  assert.equal(pose.x,320);
  assert.equal(pose.y,240);
  assert.ok(Math.abs(pose.angle - .45) < .001);
  assert.ok(Math.abs(pose.yaw) < .001);
  assert.equal(measure(face({},.45),1280,960).size,pose.size*2);
  assert.equal(measure({faceLandmarks:[]},640,480),null);
});

test('Каждый глаз моргает отдельно, даже при слабом сигнале классификатора', () => {
  const result = face({eyeBlinkLeft:.85});
  const right = measure(result,640,480);
  assert.deepEqual([right.blinkL,right.blinkR],[0,1]);
  const left = face();
  left.faceLandmarks[0][145].y = left.faceLandmarks[0][159].y;
  const wink = measure(left,640,480);
  assert.deepEqual([wink.blinkL,wink.blinkR],[1,0]);
  const tracker = new Motion();
  const open = measure(face(),640,480);
  tracker.update(open,0);
  tracker.update(wink,33);
  assert.equal(tracker.update(open,66).blinkL,1);
  assert.equal(tracker.update(open,125).blinkL,0);
  tracker.update(right,160);
  tracker.reset();
  assert.equal(tracker.update(open,190).blinkR,0);
});

test('Улыбка, брови и взгляд не требуют открытого рта', () => {
  const p = measure(face({mouthSmileLeft:.92,mouthSmileRight:.91,eyeLookInRight:.6,
    browDownRight:.7,browOuterUpLeft:.82}),640,480);
  assert.deepEqual([p.smileL,p.smileR,p.open],[1,1,0]);
  assert.ok(p.lookX > .8 && p.browL < 0 && p.browR > .5);
  const o = measure(face({mouthPucker:.84},0,42),640,480);
  assert.deepEqual([o.open,o.round,o.smileL,o.smileR],[1,1,0,0]);
});

test('Задания требуют мимики в кадре. Одного кадра достаточно для моргания', () => {
  const round = new Round();
  const smile = measure(face({mouthSmileLeft:.95,mouthSmileRight:.95}),640,480);
  assert.equal(round.update(smile,0),false);
  round.update(null,120);
  assert.equal(round.update(smile,200),false);
  assert.equal(round.update(smile,420),true);
  const blink = measure(face({eyeBlinkRight:1,eyeBlinkLeft:1}),640,480);
  assert.equal(round.update(blink,550),false);
  assert.equal(round.update({...blink,blinkL:0},1550),false);
  assert.equal(round.update(blink,1670),true);
  let t = 3000;
  for (const pose of [face({},-.38),face({},0,39),face({mouthPucker:.9})]) {
    assert.equal(round.update(measure(pose,640,480),t),false);
    assert.equal(round.update(measure(pose,640,480),t+240),true);
    t += 1500;
  }
  assert.equal(round.done,true);
  assert.equal(round.update(smile,t),false);
  assert.equal(round.index,tasks.length);
});
