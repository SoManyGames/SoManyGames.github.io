import test from 'node:test';
import assert from 'node:assert/strict';
import {headRoll,makeTracker,racingScanner,TiltFilter} from '../games/face-racing/tracking.js';
import {smoothTilt,steering} from '../games/head-control.js';

function face(degrees,matrix=degrees){
 const r=degrees*Math.PI/180,pose=matrix*Math.PI/180;
 const points=[];
 for(const [a,b] of [[33,263],[54,284],[127,356],[234,454],[93,323]]){
  points[a]={x:.5-.15*Math.cos(r),y:.5-.2*Math.sin(r)};
  points[b]={x:1-points[a].x,y:1-points[a].y};
 }
 return {faceLandmarks:[points],facialTransformationMatrixes:[{data:[Math.cos(pose),-Math.sin(pose)]}]};
}
test('Поворот в зеркальном кадре сохраняет знак и масштаб при ошибке одного глаза',()=>{
 for(const a of [-8,-2,0,3,7]){
  const frame=face(a);
  frame.faceLandmarks[0][33].y+=.12;
  assert.ok(Math.abs(headRoll(frame,640,480)-a)<1e-6);
  assert.ok(Math.abs(headRoll(face(a,70),640,480)-a)<1e-6);
 }
 assert.ok(Math.abs(headRoll(face(3,4),640,480)-3.6)<1e-6);
 assert.equal(headRoll({faceLandmarks:[]},640,480),null);
 assert.equal(headRoll({faceLandmarks:[[]]},640,480),null);
});
test('Адаптивный фильтр снижает дрожание, быстрее реагирует на манёвр и сбрасывает историю',()=>{
 for(const fps of [30,60]){
  const dt=1/fps,f=new TiltFilter();
  let s=0,classic=0,adaptive=0;
  f.sample(0,dt);
  for(let i=0;i<fps;i++){
   const a=i%2?.2:-.2;
   s=smoothTilt(s,a,6,dt);
   classic+=s*s;adaptive+=steering(f.sample(a,dt),6)**2;
  }
  assert.ok(adaptive<classic);
  assert.ok(steering(f.sample(3,dt),6)>smoothTilt(s,3,6,dt));
  for(let i=0;i<fps;i++)f.sample(-6,dt);
  assert.ok(Math.abs(f.sample(-6,dt)+6)<.01);
  f.reset();
  assert.equal(f.sample(0,dt),0);
 }
});
test('Отказ GPU при настройке или первом кадре переключает трекер на CPU без мимики',async()=>{
 for(const fail of ['setup','frame']){
  const delegates=[];
  let closed=0;
  const tracker=await makeTracker(async()=>({
   async setOptions(o){
    assert.equal(o.outputFaceBlendshapes,false);
    assert.equal(o.outputFacialTransformationMatrixes,true);
    delegates.push(o.baseOptions.delegate);
    if(fail==='setup'&&delegates.length===1)throw Error('GPU');
   },
   detectForVideo(){
    if(delegates.length===1)throw Error('GPU');
    return 'ok';
   },
   close(){closed++}
  }),true);
  if(fail==='frame'){
   assert.equal(tracker.detectForVideo(),undefined);
   await new Promise(resolve=>setImmediate(resolve));
  }
  assert.equal(tracker.detectForVideo(),'ok');
  assert.equal(closed,1);
  assert.deepEqual(delegates,['GPU','CPU']);
 }
});
test('Камера обрабатывает 60 разных кадров без повторов и отменяет подписку при выходе',t=>{
 const ctx={setTransform(){},drawImage(){},clearRect(){}};
 globalThis.document={createElement:()=>({getContext:()=>ctx})};
 t.after(()=>delete globalThis.document);
 let notify,cancelled,calls=0;
 const video={readyState:4,videoWidth:960,videoHeight:720,currentTime:0,
  requestVideoFrameCallback(fn){notify=fn;return 42},
  cancelVideoFrameCallback(id){cancelled=id}};
 const camera=racingScanner(video),model={detectForVideo(img){
  calls++;
  assert.equal(img.width,640);assert.equal(img.height,480);
  return face(0);
 }};
 assert.equal(camera.scan(model,0),undefined);
 for(let i=1;i<=60;i++){
  notify(null,{mediaTime:i/60});
  const now=Math.ceil(i*144/60)*1000/144;
  assert.equal(camera.scan(model,now),0);
  assert.equal(camera.scan(model,now+1),undefined);
 }
 assert.equal(calls,60);
 camera.reset();
 assert.equal(cancelled,42);
 delete video.requestVideoFrameCallback;
 assert.equal(camera.scan(model,1100),0);
 assert.equal(camera.scan(model,1200),undefined);
});
