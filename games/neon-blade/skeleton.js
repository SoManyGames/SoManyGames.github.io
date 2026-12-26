import {Matrix4,Quaternion,Vector3} from '../face-racing/vendor/three.module.min.js';
import {clamp} from './wrist.js?v=4';

const up=new Vector3(0,1,0),xAxis=new Vector3(1,0,0);
const parents=[0,0,1,2,3,0,5,6,7,0,9,10,11,0,13,14,15,0,17,18,19];
const radii=[11.8,9.3,9.3,9.3,8.37];
const vec=()=>new Vector3();
const joints=()=>Array.from({length:21},vec);

// Camera coordinates: right, up, towards the lens. Projecting the shaft
// must give the measured image line, even away from the screen centre.
// Form the pitch axis perpendicular to the plane through that line and
// the eye. Twist around the resulting shaft without changing its bearing.
export function gripRotation(origin,angle,tilt,twist) {
  const eye=origin.clone().normalize().negate();
  const x=new Vector3(Math.sin(angle),Math.cos(angle),0).cross(eye).normalize();
  const y=vec().crossVectors(eye,x);
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,eye))
    .multiply(new Quaternion().setFromAxisAngle(xAxis,tilt))
    .multiply(new Quaternion().setFromAxisAngle(up,twist));
}

// Centres of the distal capsules are inside the glove. Project the actual
// tips when comparing them to the five fingertip landmarks.
export function marker(target,p,i) {
  target.copy(p[i]);
  if(i && !(i%4)) {
    const length=p[i].distanceTo(p[i-1]);
    if(length>.001) target.lerp(p[i-1],-radii[i/4-1]/length);
  }
  return target;
}

// Coupled bends initialise even occluded fingers. Refine them against
// the current 21 observations, with bone lengths and shaft clearance
// enforced in millimetres. Never reflect a pose on a change of handedness.
export class Skeleton {
  local=joints();
  target=joints();
  work=joints();
  lengths=new Float32Array(21);

  fit(basis,shape,origin,rotation,points,frame,focal,follow) {
    const {work,local,target,lengths}=this;
    const tmp=vec(), delta=vec(), inverse=rotation.clone().invert();
    for(let i=0;i<21;i++) {
      const joint=target[i].fromArray(basis,i*3);
      for(let j=0;j<8;j++) {
        joint.addScaledVector(tmp.fromArray(basis,63*(j+1)+i*3),shape[j]*4);
      }
      work[i].copy(joint);
      if(i) lengths[i]=joint.distanceTo(target[parents[i]]);
    }
    // A landmark placed on the wrong side of a clenched hand has very
    // little influence. Recompute the residual after each constraint pass.
    for(let pass=0;pass<4;pass++) {
      for(let i=0;i<21;i++) {
        if(!points?.[i]) continue;
        const p=marker(tmp,work,i).applyQuaternion(rotation).add(origin);
        const dx=(points[i].x-.5)*frame.width*(-p.z)/focal-p.x;
        const dy=(.5-points[i].y)*frame.height*(-p.z)/focal-p.y;
        const gain=(i===0 ? .29 : i<6 ? .18:.15)/(1+(dx*dx+dy*dy)/320);
        work[i].addScaledVector(delta.set(dx,dy,0).applyQuaternion(inverse),gain);
      }
      for(let i=1;i<21;i++) {
        const a=work[i],b=work[parents[i]];
        delta.subVectors(a,b);
        const d=delta.length();
        if(d>0) {
          const correction=.42*(lengths[i]/d-1);
          a.addScaledVector(delta,correction);
          b.addScaledVector(delta,-correction);
        }
        const radius=Math.hypot(a.x,a.z);
        if(radius>0 && radius<20) {a.x*=20/radius;a.z*=20/radius}
        if(i>=9 && work[i-4].y-a.y<15) a.y=work[i-4].y-15;
      }
    }
    for(let i=0;i<21;i++) local[i].lerp(work[i],follow);
    return local;
  }
}

// Fit camera-facing cross sections through the measured silhouette.
// Interpolate along the forearm, then extend the last visible section
// past the edge of the viewport. Keep a rounded leather seam at the wrist.
export function sleeve({center,radius,axis,sections},origin,wrist,frame,focal) {
  const [ux,uy]=axis,theta=Math.atan2(ux,uy);
  const x=frame.width/2-wrist.x*focal/wrist.z-center[0];
  const y=frame.height/2+wrist.y*focal/wrist.z-center[1];
  const joint=(x*ux+y*uy)/radius,side=(x*uy-y*ux)/radius;
  const samples=sections.map(([x,y,r])=>{
    const a=(x-center[0])/radius,b=(y-center[1])/radius;
    return [a*ux+b*uy,a*uy-b*ux,r/radius];
  });
  const result=[];
  const span=Math.hypot(frame.width,frame.height)/radius;
  let j=0;
  for(let i=0;i<55;i++) {
    const t=-.35+(i+3*clamp((i-5)/8,0,1))/12+Math.max(0,i-34)**2*span/400;
    while(j+1<samples.length && samples[j+1][0]<t) j++;
    let offset,width;
    if(samples.length) {
      const a=samples[j], b=samples[j+1] || a;
      const weight=clamp((t-a[0])/Math.max(.001,b[0]-a[0]),0,1);
      offset=a[1]+(b[1]-a[1])*weight;
      width=a[2]+(b[2]-a[2])*weight+Math.max(0,t-b[0])*.11;
    } else {
      offset=side;
      width=.57+Math.max(0,t-joint)*.1;
    }
    // At the fist the liner runs *behind* the finger plates. Bring it
    // forward gradually to meet the wrist instead of covering the thumb.
    const h=clamp(i/13,0,1);
    const seam=1-h*h*(3-2*h);
    const depth=Math.max(-origin.z*.46,-wrist.z-.115*(t-joint)*radius)
      +seam*Math.max(0,wrist.z-origin.z+26);
    const scale=depth/focal;
    const a=center[0]+radius*(t*ux+offset*uy)-frame.width/2;
    const b=frame.height/2-center[1]-radius*(t*uy-offset*ux);
    const taper=clamp(.05+.35*i,.05,.996);
    const cuff=Math.max(radius*scale*width,i>=11 ? 23:0);
    result.push([a*scale,b*scale,-depth,cuff*taper,theta]);
  }
  // Suppress pixel stair steps without smoothing across time.
  for(let i=1;i<54;i++) for(let k=0;k<4;k++) {
    result[i][k]=result[i][k]*.5+(result[i+1][k]+result[i-1][k])*.25;
  }
  return result;
}
