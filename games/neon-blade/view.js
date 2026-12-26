import * as T from '../face-racing/vendor/three.module.min.js';
import {courtyard} from './court.js?v=1';
import {forge} from './forge.js?v=3';
import {clamp} from './wrist.js?v=3';

const ray = new T.Vector3(), vertical = new T.Vector3(0,1,0);
const direction=new T.Vector3(), correction=new T.Quaternion();

// Render the near model with its own perspective, just like a first-person
// viewmodel. A narrow display still shows the guard and an upright blade.
export function positionGrip(grip,pose,aspect,t) {
  const narrow=clamp(1.45-aspect,0,1);
  const height=Math.tan((56+12*narrow)*Math.PI/360);
  const distance=(.49+.052*narrow)*Math.exp(-pose.depth*.68);
  const x=pose.x;
  const y=pose.rotation ? pose.y : pose.y-.055*narrow;
  const sway=pose.rotation ? 0 : .002*Math.sin(t*1.7);
  grip.position.set((x-.5)*height*distance*2*aspect,
    (.5-y)*height*distance*2+sway,-distance);
  if (pose.rotation) {
    // Measured pose is absolute. Even an edge-on or backwards blade is valid.
    grip.quaternion.copy(pose.rotation);
    if (pose.fist) {
      // The visible direction of a line through (X,Y,-D) includes the
      // perspective term (X,Y)*dz/D. Remove it for the measured image angle.
      // End-on, the projected length vanishes and the depth axis takes over.
      direction.copy(vertical).applyQuaternion(pose.rotation);
      const k=pose.fist*clamp((1-Math.abs(direction.z))*4,0,1)*direction.z/distance;
      ray.copy(direction);
      ray.x-=grip.position.x*k;
      ray.y-=grip.position.y*k;
      correction.setFromUnitVectors(direction,ray.normalize());
      grip.quaternion.premultiply(correction);
    }
    return;
  }
  if (pose.aim) {
    // Intersect the pointer ray with the sphere swept by the tip.
    ray.set((pose.aim.x*2-1)*height*aspect,(1-pose.aim.y*2)*height,-1).normalize();
    const d=ray.dot(grip.position);
    const along=d+Math.sqrt(Math.max(0,d*d+.75**2-grip.position.lengthSq()));
    ray.multiplyScalar(along).sub(grip.position).normalize();
    grip.quaternion.setFromUnitVectors(vertical,ray);
    // At full extension the thumb turns outwards, keeping the wrist below
    // the guard as the sword points down the camera axis.
    grip.rotateY(-.26+1.05*clamp((.69-ray.y)*1.85,0,1));
    return;
  }
  grip.rotation.set(-.59,-.26,-.48+.34*narrow+.006*Math.cos(t*1.45),'ZXY');
}

export function createView(canvas) {
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.autoClear=false;
  const court=courtyard(renderer);
  const camera=new T.PerspectiveCamera(56,1,.012,12);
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
    join(pose.arm);
    renderer.clear();
    court.draw(t);
    renderer.clearDepth();
    renderer.render(scene,camera);
  }
  return {resize,draw};
}
