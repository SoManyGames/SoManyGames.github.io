import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Vector3,Group} from '../games/face-racing/vendor/three.module.min.js';
import {GraspPrior} from '../games/neon-blade/prior.js';
import {Grip} from '../games/neon-blade/grip.js';
import {Skeleton,marker} from '../games/neon-blade/skeleton.js';
import {gauntlet} from '../games/neon-blade/gauntlet.js';
import {positionGrip} from '../games/neon-blade/view.js';

const weights=readFileSync(new URL('../games/neon-blade/grasp.bin',import.meta.url));
const net=new GraspPrior(new Uint8Array(weights).buffer);
const frame={width:405,height:720};
const outline={center:[290,441],radius:64,axis:[.6,.8],sections:[]};
const shaft=(angle,tilt)=>({
  x:290+42*Math.sin(angle),y:441-42*Math.cos(angle),width:38,angle,tilt,roll:.65,confidence:1
});
const project=p=>[frame.width/2-p.x*542.88/p.z,frame.height/2+p.y*542.88/p.z];
function heading(pose) {
  const grip=new Group();
  positionGrip(grip,pose,.49,0);
  const a=project(grip.position);
  const b=project(grip.localToWorld(new Vector3(0,.09,0)));
  return Math.atan2(b[0]-a[0],a[1]-b[1]);
}
const tracker=()=>Object.assign(new Grip(),{net});

test('Хват отслеживает обе стороны вертикали, наклон по глубине и полный оборот без точек камеры',()=>{
  const rig=tracker();
  for(let i=0;i<36;i++) {
    const angle=Math.PI*i/18;
    const into=rig.sample(frame,null,null,outline,shaft(angle,-.9),i*60,false);
    const out=rig.sample(frame,null,null,outline,shaft(angle,.9),i*60+30,false);
    for(const pose of [into,out]) {
      assert.ok(Math.cos(heading(pose)-angle)>.999999);
      assert.equal(pose.fit.joints.length,21);
      assert.ok(pose.fit.shell.flat().every(Number.isFinite));
    }
    const axis=p=>new Vector3(0,1,0).applyQuaternion(p.rotation).dot(p.fit.origin.clone().normalize());
    assert.ok(axis(into)>.2 && axis(out)<-.2);
  }
});

test('Переход через ±180°, центр, сброс и исчезновение руки',()=>{
  const rig=tracker();
  const a=rig.sample(frame,null,null,outline,shaft(3.12,.1),0,true);
  const b=rig.sample(frame,null,null,outline,shaft(-3.12,.1),32,true);
  assert.ok(a.rotation.angleTo(b.rotation)<.1);
  const centered=rig.center();
  assert.ok(Math.abs(heading(centered))<.00001);
  assert.equal(centered.x,.5);
  assert.equal(rig.sample(frame,null,null,outline,null,370,true),null);
  rig.clear();
  assert.equal(rig.center(),null);
  const again=rig.sample(frame,null,null,outline,shaft(-1.45,.2),410,true);
  assert.ok(Math.abs(heading(again)+1.45)<.00001);
});

test('Маркеры кончиков лежат на поверхности. Сдвиг наблюдаемой фаланги уточняет её позу независимо от меча',()=>{
  const {rotation,fit:{origin}}=tracker().sample(frame,null,null,outline,shaft(.1,0),0,false);
  const rig=new Skeleton();
  const fit=points=>rig.fit(net.basis,new Float32Array(8),origin,rotation,points,frame,542.88,1);
  const tip=j=>marker(new Vector3(),j,8);
  const neutral=fit(null);
  assert.ok(Math.abs(tip(neutral).distanceTo(neutral[8])-9.3)<1e-6);
  const projectTip=j=>project(tip(j).applyQuaternion(rotation).add(origin));
  const [x,y]=projectTip(neutral);
  const points=[];
  points[8]={x:(x+11)/frame.width,y:y/frame.height};
  assert.ok(projectTip(fit(points))[0]>x+1);
});

test('Веса загружаются, контур обрабатывается локально, все части подвижной перчатки конечны',()=>{
  const width=180,height=320;
  const data=new Uint8Array(width*height),rgba=new Uint8Array(width*height*4);
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const k=x+width*y;
    if(Math.hypot(x-129,y-196)<29 || (y>=196 && Math.abs(x-129-(y-196)*.75)<19)) {
      data[k]=1;
      rgba.set([210,175,145,255],k*4);
    }
  }
  const obs={...outline,mask:{data,rgba,width,height}};
  assert.ok(net.predict(obs,405,720).shape.every(Number.isFinite));
  const pose=tracker().sample(frame,null,null,obs,shaft(-1.47,-.1),100,true);
  const {joints,origin,shell}=pose.fit;
  const model=gauntlet();
  model.update(joints,pose.rotation,origin,shell);
  model.group.traverse(m=>{
    if(!m.isMesh)return;
    if(m.isInstancedMesh) {
      assert.ok(m.count<=m.instanceMatrix.count);
      assert.ok(m.instanceMatrix.array.every(Number.isFinite));
    }
    assert.ok(m.geometry.attributes.position.array.every(Number.isFinite));
  });
});
