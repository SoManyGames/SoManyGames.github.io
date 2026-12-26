import {Vector3} from '../face-racing/vendor/three.module.min.js';
import {PointFilter,TiltFilter} from '../tracking.js?v=1';
import {clamp} from './wrist.js?v=4';
import {Skeleton,gripRotation,sleeve} from './skeleton.js?v=1';

const delta=a=>Math.atan2(Math.sin(a),Math.cos(a));
const mix=(a,b,t)=>a+(b-a)*t;
const blend=(a,b,t)=>a+delta(b-a)*t;
const unit=v=>clamp(v,0,1);
const defaultShape=new Float32Array(8);

// A lost contour should not lock the player out on a busy background.
// Retain a continuous right-hand estimate using the wrist and finger bases.
function fallback(hand,frame) {
  const x=hand.x*frame.width,y=hand.y*frame.height;
  const radius=Math.exp(hand.depth)*.32*Math.min(frame.width,frame.height);
  const a=hand.arm || {x:.44,y:-.9};
  return {center:[x,y],radius,axis:[a.x,-a.y],sections:[]};
}

function freeHand(prior,hand,points,frame,outline) {
  if(!hand) return prior;
  const axis=new Vector3(0,1,0).applyQuaternion(hand.rotation);
  const arm=new Vector3(0,0,1).applyQuaternion(hand.rotation);
  const bearing=Math.atan2(axis.x,axis.y);
  const tilt=Math.asin(clamp(axis.z,-1,1));
  const twist=Math.atan2(arm.x*Math.cos(bearing)-arm.y*Math.sin(bearing),
    arm.z*Math.cos(tilt)-(arm.x*Math.sin(bearing)+arm.y*Math.cos(bearing))*Math.sin(tilt));
  if(!prior) return {angle:bearing,tilt,twist,right:0,up:0,range:54,shape:defaultShape};

  // Use the entire span of the grasp when it is visible. A closed hand
  // can cause a handedness swap or collapse all four finger bases onto
  // one pixel. In those views the silhouette is much more informative.
  const row=i=>[points[i].x+points[i+1].x,points[i].y+points[i+1].y];
  const a=row(5),b=row(17);
  const dx=(a[0]-b[0])*frame.width*.5,dy=(a[1]-b[1])*frame.height*.5;
  const length=Math.hypot(dx,dy)/outline.radius;
  const heading=Math.atan2(dx,-dy);
  const exposed=unit((length-.72)/.52)*unit((1.22-Math.abs(delta(heading-prior.angle)))/.72);
  const confidence=unit((prior.confidence-.55)*2.5);
  const angle=blend(bearing,prior.angle,confidence*.85);
  const turn=blend(angle,heading,.72*exposed);
  // Near end-on the projected row is short. Signed depth from the hand
  // model separates a thrust towards the camera from one away from it.
  const toward=unit((tilt-.04)/.28)*(1-exposed);
  const pitch=mix(prior.tilt,tilt,.22+.33*exposed+.62*toward);
  const spread=delta(turn+Math.atan2(...outline.axis));
  const facing=blend(prior.twist,twist,.12);
  const ambiguous=unit((Math.abs(delta(turn-prior.angle))-.14)*1.8);
  const roll=blend(facing,spread-.53,Math.max(exposed*.6,ambiguous*.82));
  return {...prior,angle:turn,tilt:pitch,twist:roll};
}

function target(prior,hand,points,frame,outline,handle) {
  const {center:[cx,cy],radius:r}=outline;
  const pose=handle ? prior || {tilt:handle.tilt,twist:0,range:54,seat:34,shape:defaultShape}
    : freeHand(prior,hand,points,frame,outline);
  if(!pose) return null;
  let {angle,tilt,twist,shape}=pose;
  const focal=Math.max(frame.width,frame.height)*.754;
  const distance=clamp(pose.range,38,72)*focal/r;
  let x,y;
  if(handle) {
    // Convergence of the two edges provides signed tilt. The observed
    // entry point and the point behind the little finger define the shaft.
    angle=handle.angle;
    const dx=(handle.x-cx)/r,dy=(handle.y-cy)/r;
    const reach=dx*Math.sin(angle)-dy*Math.cos(angle);
    const depthCue=Math.atan2(.61-reach,.49);
    const trust=.38/(1+((handle.tilt-tilt)/.38)**2);
    tilt=mix(tilt,handle.tilt,trust);
    if(!prior) {
      tilt=mix(tilt,depthCue,.5);
      const byHand=delta(angle+Math.atan2(...outline.axis))-.42;
      twist=blend(byHand,.78-handle.roll,.55);
    }
    const seat=clamp(pose.seat,6,54);
    const back=seat*focal*Math.cos(tilt)/distance;
    x=handle.x-back*Math.sin(angle);
    y=handle.y+back*Math.cos(angle);
  } else {
    x=cx+r*(pose.right*Math.cos(angle)+pose.up*Math.sin(angle));
    y=cy+r*(pose.right*Math.sin(angle)-pose.up*Math.cos(angle));
  }
  return {angle,tilt,twist,shape,x,y,distance,focal};
}

// Causal, circular filtering. Unwrap at +/-pi. Trust fast motion of a
// measured edge more than a single frame of estimated finger motion.
class Bearing {
  filter=new TiltFilter();
  sample(value,dt,scale) {
    this.raw=this.raw===undefined ? value : blend(this.raw,value,1);
    if(scale) return this.filter.sample(this.raw*scale,dt)/scale;
    // Bare fists have no visible shaft. Estimate angular velocity from
    // signed increments and downweight one-frame reversals. The gain
    // affects response time only, including through a full revolution.
    if(this.value===undefined) {
      this.value=this.previous=this.raw;
      this.speed=0;
    }
    const step=this.raw-this.previous;
    this.previous=this.raw;
    this.speed+=(step/dt-this.speed)*(1-Math.exp(-dt*12))/(1+(step/.28)**2);
    const gap=this.raw-this.value;
    const trust=1/Math.hypot(1,step/.16,gap/(.22+Math.abs(this.speed)*.06));
    const rate=(9+4*Math.abs(this.speed)+6*unit(Math.abs(gap)/.55))*trust;
    this.value+=gap*(1-Math.exp(-dt*rate));
    return this.value;
  }
}

export class Grip {
  constructor() {
    this.skeleton=new Skeleton();
    this.clear();
  }

  clear() {
    this.zero=null;
    this.reset();
  }

  reset() {
    this.angle=new Bearing();
    this.tilt=new Bearing();
    this.twist=new Bearing();
    this.position=new PointFilter();
    this.range=new TiltFilter();
    this.last=this.time=this.profile=null;
    this.lastSeen=undefined;
    this.openSince=this.pending=this.switching=null;
    this.current=null;
  }

  center() {
    if(!this.last) return null;
    this.zero=this.last;
    return this.pose();
  }

  sample(frame,points,hand,outline,handle,now,adaptive) {
    if(!this.net || (!hand && !outline)) return null;
    if(hand && hand.fist<.25 && !handle) {
      this.openSince??=now;
      if(!this.last || now-this.openSince>140) {
        this.reset();
        return null;
      }
    } else this.openSince=null;
    if(now-this.time>330) this.reset();
    if(!outline && hand) outline=fallback(hand,frame);
    if(!outline || !(outline.radius>3)) return null;
    if(handle && Math.hypot(handle.x-outline.center[0],handle.y-outline.center[1])>1.55*outline.radius) handle=null;
    if(hand || handle) this.lastSeen=now;
    // A disconnected blob with no new finger or handle evidence is not a hand.
    if(this.lastSeen===undefined || now-this.lastSeen>300) return null;
    const {width:w,height:h}=frame;
    const prior=this.net.predict(outline,w,h);
    const raw=target(prior,hand,points,frame,outline,handle);
    if(!raw) return null;
    const last=this.last;
    const dt=clamp((now-(this.time??now))/1000,.008,.05);
    const edge=!!handle;
    if(last && last.edge!==edge) {
      // Suppress a single missing edge or an unrelated dark line.
      this.switching??=now;
      if(adaptive && now-this.switching<(edge ? 30:85)) return this.current;
      this.angle=new Bearing();
      this.tilt=new Bearing();
      this.twist=new Bearing();
    } else this.switching=null;
    // Reject a lone background leak or an inconsistent finger assignment.
    // Persistent changes are accepted in full, irrespective of angle.
    if(adaptive && last && !edge) {
      const leap=Math.hypot(raw.x-last.x,raw.y-last.y)/outline.radius;
      if(leap>.48 || Math.abs(delta(raw.angle-last.angle))>.62 ||
          Math.abs(raw.distance/last.distance-1)>.25 || (!prior && last.prior)) {
        this.pending??=now;
        if(now-this.pending<75) return this.current;
      } else this.pending=null;
    } else this.pending=null;
    const smooth=adaptive && !!last;
    const {x,y}=adaptive ? this.position.sample(raw,now,edge ? 30:155) : raw;
    const distance=adaptive ? Math.exp(this.range.sample(Math.log(raw.distance)*12,dt)/12):raw.distance;
    const angle=adaptive ? this.angle.sample(raw.angle,dt,edge ? 205:0):raw.angle;
    const tilt=adaptive ? this.tilt.sample(raw.tilt,dt,edge ? 16:0):raw.tilt;
    const twist=adaptive ? this.twist.sample(raw.twist,dt,edge ? 20:0):raw.twist;
    const model={x,y,distance,angle,tilt,twist,focal:raw.focal,width:w,height:h,prior:!!prior,edge};
    const origin=this.origin(model);
    const rotation=gripRotation(origin,angle,tilt,twist);
    const follow=smooth ? 1-Math.exp(-dt*(edge ? 16:10)):1;
    this.skeleton.fit(this.net.basis,raw.shape,origin,rotation,points,frame,raw.focal,follow);
    this.last=model;
    this.time=now;
    const wrist=this.skeleton.local[0].clone().applyQuaternion(rotation).add(origin);
    const profile=sleeve(outline,origin,wrist,frame,raw.focal);
    if(smooth && this.profile) {
      const k=1-Math.exp(-dt*(edge ? 43:14));
      for(let i=0;i<profile.length;i++) {
        const a=this.profile[i],b=profile[i];
        for(let j=0;j<4;j++) b[j]=mix(a[j],b[j],k);
        b[4]=blend(a[4],b[4],k);
      }
    }
    this.profile=profile;
    return this.pose();
  }

  origin({x,y,width,height,distance,focal}) {
    return new Vector3((x-width/2)*distance/focal,(height/2-y)*distance/focal,-distance);
  }

  pose() {
    const m=this.last,z=this.zero;
    const {width,height,focal,distance}=m;
    const x=z ? width*.5+m.x-z.x:m.x,y=z ? height*.65+m.y-z.y:m.y;
    const origin=this.origin({...m,x,y});
    const rotation=gripRotation(origin,m.angle-(z?.angle||0),m.tilt-(z?.tilt||0),m.twist-(z?.twist||0));
    const joints=this.skeleton.local.map(p=>p.clone().applyQuaternion(rotation).add(origin));
    let shell=this.profile;
    if(z) {
      const a=shell[12][4];
      shell=sleeve({center:[x,y],axis:[Math.sin(a),Math.cos(a)],sections:[],radius:focal*54/distance},
        origin,joints[0],m,focal);
    }
    // The wrist and the thumb base share the inner cuff. Keep the
    // carpus seated in it when the two independent depth estimates differ.
    const join=new Vector3().fromArray(shell[11]).sub(joints[0]);
    joints[0].addScaledVector(join,.64);
    joints[1].addScaledVector(join,.26);
    const fit={origin,joints,shell,width,height,focal,edge:m.edge};
    return this.current={x:x/width,y:y/height,depth:Math.log(350/distance),rotation,fit};
  }
}
