import * as T from '../face-racing/vendor/three.module.min.js';
import {courtyard} from './court.js?v=1';
import {forge} from './forge.js?v=1';
import {clamp} from './wrist.js?v=1';

const ray = new T.Vector3(), vertical = new T.Vector3(0,1,0);

// Render the near model with its own perspective, just like a first-person
// viewmodel. A narrow display still shows the guard and an upright blade.
export function positionGrip(grip,pose,aspect,t) {
  const narrow=clamp(1.45-aspect,0,1);
  const height=Math.tan((56+12*narrow)*Math.PI/360);
  const distance=.49+.052*narrow+pose.depth*.18;
  const x=clamp(.68+pose.x*.66-.14*narrow*clamp(pose.roll,-1,1),.17,.82);
  const y=clamp(.791-.055*narrow+pose.y*.72,.235,.865);
  const roll=(.48-.34*narrow)+pose.roll*1.14+pose.x*.36;
  const pitch=clamp(-.59+pose.pitch*.86-pose.y*.47,-1.79,-.21);
  const twist=clamp(-.26+pose.twist,-1.36,1.2);
  grip.position.set((x-.5)*height*distance*2*aspect,
    (.5-y)*height*distance*2+.002*Math.sin(t*1.7),-distance);
  if (pose.aim) {
    // Intersect the pointer ray with the sphere swept by the tip.
    ray.set((pose.aim.x*2-1)*height*aspect,(1-pose.aim.y*2)*height,-1).normalize();
    const d=ray.dot(grip.position);
    const along=d+Math.sqrt(Math.max(0,d*d+.75**2-grip.position.lengthSq()));
    ray.multiplyScalar(along).sub(grip.position).normalize();
    grip.quaternion.setFromUnitVectors(vertical,ray);
    // At full extension the thumb turns outwards, keeping the wrist below
    // the guard as the sword points down the camera axis.
    grip.rotateY(twist+1.05*clamp((.69-ray.y)*1.85,0,1));
    return;
  }
  const extension=clamp((-pitch-.7)*1.23,0,1);
  grip.rotation.set(pitch,twist+extension*1.1,-roll+.006*Math.cos(t*1.45),'ZXY');
}

export function createView(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.autoClear=false;
  const court=courtyard(renderer);
  const camera=new T.PerspectiveCamera(56,1,.018,2);
  const scene=new T.Scene();
  const {grip,arm,join}=forge();
  scene.add(grip,arm);
  renderer.setClearColor(0x9fadbc);
  function resize(w,h) {
    camera.aspect=w/h;
    camera.fov=56+12*clamp(1.45-camera.aspect,0,1);
    camera.updateProjectionMatrix();
    court.resize(camera.aspect);
    renderer.setPixelRatio(Math.min(2,window.devicePixelRatio || 1,Math.sqrt(1920000/(w*h))));
    renderer.setSize(w,h,false);
  }
  function draw(pose,t) {
    positionGrip(grip,pose,camera.aspect,t);
    join();
    renderer.clear();
    court.draw(t);
    renderer.clearDepth();
    renderer.render(scene,camera);
  }
  return {resize,draw};
}
