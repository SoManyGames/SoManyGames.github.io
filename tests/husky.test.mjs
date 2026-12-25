import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../games/face-racing/vendor/three.module.min.js';
import { makeTable } from '../games/husky/table.js';
import { fingerPosition } from '../games/husky/camera.js';

test('Курсор учитывает обрезку видео, захват и отпускание имеют разные пороги', () => {
  const points = [];
  points[0] = {x:.5, y:.8};
  points[9] = {x:.5, y:.4};
  points[8] = {x:.55,y:.25};
  points[4] = {x:.6, y:.25};
  const finger = pinched => fingerPosition(points,1280,720,360,720,pinched);
  assert.ok(Math.abs(finger(false).x - 244) < 1e-6);
  assert.equal(finger(false).y,180);
  assert.equal(finger(false).pinch,true);
  points[4].x = .65;
  assert.equal(finger(false).pinch,false);
  assert.equal(finger(true).pinch,true);
  points[4].x = .75;
  assert.equal(finger(true).pinch,false);
});

test('AR пропускает стену, ставит хаски на стол и переносит на той же высоте', async t => {
  const overlay = Object.assign(new EventTarget(),{clientWidth:400,clientHeight:800});
  const lens = new T.PerspectiveCamera(60,.5,.01,30);
  lens.position.set(0,.5,0);
  lens.lookAt(0,0,-1);
  lens.updateMatrixWorld();
  const active = new EventTarget();
  let stopped = 0, canceled = 0;
  active.requestReferenceSpace = async kind => { assert.equal(kind,'viewer'); return {}; };
  active.requestHitTestSource = async () => ({cancel(){canceled++;}});
  active.end = async () => { stopped++; active.dispatchEvent(new Event('end')); };
  const xr = {
    setReferenceSpaceType(type){assert.equal(type,'local');},
    setSession(session){assert.equal(session,active);},
    getReferenceSpace(){return {};},
    getCamera(){return {cameras:[lens]};}
  };
  Object.defineProperty(navigator,'xr',{configurable:true,value:{
    requestSession:async (mode,options) => {
      assert.equal(mode,'immersive-ar');
      assert.ok(options.requiredFeatures.includes('hit-test'));
      assert.equal(options.domOverlay.root,overlay);
      return active;
    }
  }});
  t.after(() => { delete navigator.xr; });
  const table = makeTable({xr},overlay);
  await table.start(() => true,() => assert.fail('Manual exit dispatched twice'));
  const root = new T.Group();
  const hit = (up,y) => ({getPose:() => ({transform:{matrix:{5:up},position:{x:0,y,z:-1}}})});
  const frame = (...hits) => ({getHitTestResults:() => hits});
  table.scan(frame(hit(0,.45)));
  assert.equal(table.marker.visible,false);
  table.scan(frame(hit(0,.45),hit(1,0)));
  assert.equal(table.marker.visible,true);
  table.place(root);
  assert.deepEqual(root.position.toArray(),[0,0,-1]);
  assert.equal(table.marker.visible,false);
  table.move(root,280,400);
  assert.ok(root.position.x > 0);
  assert.equal(root.position.y,0);
  const position = root.position.clone();
  table.move(root,200,0);
  assert.ok(root.position.equals(position));
  await table.stop();
  assert.equal(canceled,1);
  assert.equal(stopped,1);
  await table.start(() => false,() => {});
  assert.equal(stopped,2);
});
