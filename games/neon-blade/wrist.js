import {PointFilter, TiltFilter} from '../tracking.js?v=1';
import {Matrix4, Quaternion, Vector3} from '../face-racing/vendor/three.module.min.js';

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const rest = {x:.68, y:.791, depth:0};

// Keep the whole camera frame irrespective of the aspect ratio of the game.
export function cameraFrame(video, buffer, mirror) {
  const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.round(video.videoWidth*scale), h = Math.round(video.videoHeight*scale);
  if (buffer.width !== w || buffer.height !== h) {
    buffer.width = w;
    buffer.height = h;
  }
  const ctx = buffer.getContext('2d', {alpha:false});
  ctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? w : 0, 0);
  ctx.drawImage(video, 0, 0, w, h);
}

// The hilt emerges between the thumb and index finger. In a right fist
// the proximal phalanges wrap around it from right to left. Their projected
// normal and the row of knuckles give independent estimates of the same axis.
function fistFrame(points,world,screen,metric,width,height,blade,back,arm) {
  const bases=[5,9,13,17];
  if (!points[2] || !bases.every(k=>points[k+1] && points[k+3])) return 0;
  const pixel=i=>new Vector3(points[i].x*width,-points[i].y*height,-(points[i].z??0)*width);
  const joint=i=>world?.[i] ? new Vector3(world[i].x,-world[i].y,-world[i].z) : pixel(i);
  const length=bases.reduce((v,k)=>v+joint(k).distanceTo(metric[0]),0);
  const reach=bases.reduce((v,k)=>v+joint(k+3).distanceTo(metric[0]),0)/length;
  const curl=clamp((1.68-reach)/.28,0,1);
  if (!curl) return 0;

  const flat=i=>pixel(i).sub(screen[0]).setZ(0);
  const index=flat(5), thumb=flat(2);
  const row=flat(5).sub(flat(17)).lerp(flat(6).sub(flat(18)),.38);
  const bend=new Vector3(), palm=new Vector3();
  let scale=0;
  for (const i of bases) {
    const knuckle=flat(i), next=flat(i+1);
    scale=Math.max(scale,knuckle.length(),next.length());
    palm.add(knuckle);
    bend.add(next.sub(knuckle));
  }
  if (!(scale>0)) return 0;
  const widthRatio=row.length()/scale;
  const bent=bend.length()/(4*scale);
  const projected=clamp(index.length()/scale/.55,0,1);
  const normal=new Vector3(bend.y,-bend.x,0).normalize();
  index.normalize();
  thumb.normalize();
  const heading=index.clone().lerp(thumb,.2*Math.max(0,thumb.dot(index))).normalize();
  row.normalize();
  const opening=clamp((index.distanceTo(thumb)-.1)/.22,0,1);
  const wrapped=clamp((bent-.095)/.11,0,1);
  const distinct=clamp((widthRatio-.38)/.36,0,1);
  const agreement=normal.dot(row);
  // Trust an exposed row (either the back of the hand or the curled
  // fingers). End-on, the detector can place all four knuckles in the
  // space of one. Use the thumb/index opening and the bend instead.
  const center=palm.clone().multiplyScalar(.25);
  const reachRatio=center.clone().addScaledVector(bend,.25).length()/Math.max(1,center.length());
  const along=center.clone().normalize();
  const thumbSide=thumb.clone().sub(along).dot(row);
  const consistent=clamp((thumbSide-.04)/.28,0,1);
  const exposed=distinct*consistent*opening*clamp((agreement+.12)/.65,0,1);
  // A dorsal view sometimes produces a mirrored row. The knuckles
  // are wide apart, yet the folded fingers point back along that row.
  // Reconstruct the radial side of the player's right fist.
  const folded=clamp((1.075-reachRatio)/.07,0,1);
  const reversed=clamp((-bend.normalize().dot(row)-.68)/.17,0,1);
  const inverted=wrapped*folded*reversed*clamp((widthRatio-.33)/.22,0,1)
    *clamp((row.x*along.y-row.y*along.x-.42)/.26,0,1);
  const dorsal=along.clone().addScaledVector(row,-.84).normalize();
  const facing=clamp((normal.dot(heading)+.2)/.8,0,1);
  const weight=curl*(projected+(1-projected)*exposed);
  heading.lerp(normal,wrapped*facing*.38).normalize();
  heading.lerp(row,.86*exposed).normalize().lerp(dorsal,inverted).normalize();

  const span=screen[1].clone().sub(screen[4]).normalize();
  const acrossDepth=blade.z;
  if (span.z*blade.z>0) {
    const endOn=clamp((Math.abs(span.z)-.55)/.4,0,1);
    blade.z+=(span.z-blade.z)*endOn*weight*.85;
  }
  if (world?.[2] && world[6]) {
    // When the palm rolls edge-on, a single misplaced pinky can invert
    // depth. Check how the thumb and index advance relative to the wrist.
    const near=(joint(2).z+joint(5).z+joint(6).z)/3-metric[0].z;
    const advance=near/(length/4);
    const depth=advance/Math.hypot(.68,advance);
    const uncertain=1-clamp((Math.min(Math.abs(acrossDepth),Math.abs(span.z))-.7)/.2,0,1);
    blade.z+=(depth-blade.z)*(1-exposed)*weight*uncertain*.86;
    blade.z+=(-span.z-blade.z)*inverted*weight*uncertain;
  }
  const radial=Math.sqrt(Math.max(0,1-blade.z*blade.z));
  const angle=Math.atan2(blade.x,blade.y);
  const delta=Math.atan2(heading.x*blade.y-heading.y*blade.x,heading.dot(blade));
  const roll=angle+delta*weight;
  blade.x=radial*Math.sin(roll);
  blade.y=radial*Math.cos(roll);

  // Local +Z leads from the knuckles to the cuff. Keep a right-handed
  // frame when looking into the grip. The knuckle offset controls twist.
  const right=new Vector3(Math.cos(roll),-Math.sin(roll),0);
  const near=right.clone().cross(blade);
  const lateral=-along.dot(right);
  const elbow=arm ? right.x*arm.x+right.y*arm.y : lateral;
  const twist=1.32*(.82*lateral+.18*elbow);
  const brace=near.multiplyScalar(Math.cos(twist)).addScaledVector(right,Math.sin(twist));
  back.lerp(brace,weight);
  return curl;
}

// Camera space is right, up, towards the viewer. Use all four knuckles for
// depth and for the open-hand pose. The blade is local +Y, the guard is +X.
export function measure(points, world, width, height, arm=null) {
  const ids = [0,5,9,13,17];
  if (!ids.every(i => points?.[i])) return null;
  const screen = ids.map(i => {
    const p = points[i];
    return new Vector3(p.x*width, -p.y*height, -(p.z ?? 0)*width);
  });
  const metric = ids.every(i => world?.[i]) ? ids.map(i => {
    const p = world[i];
    return new Vector3(p.x, -p.y, -p.z);
  }) : screen;
  const middle = a => a[1].clone().add(a[2]).add(a[3]).add(a[4]).multiplyScalar(.25);
  const across = a => a[1].clone().sub(a[4]).multiplyScalar(3).add(a[2]).sub(a[3]).multiplyScalar(.3);
  const blade = across(metric).normalize();
  const back = metric[0].clone().sub(middle(metric)).normalize();
  const fist = fistFrame(points,world,screen,metric,width,height,blade,back,arm);
  const guard = new Vector3().crossVectors(blade,back);
  if (!(guard.lengthSq() > .001)) return null;
  guard.normalize();
  back.crossVectors(guard,blade);
  const rotation = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(guard,blade,back));

  // Estimate range from both palm dimensions, including foreshortening.
  // Normalized landmark Z uses image width as its unit, even in portrait.
  const span = across(screen), palm = middle(screen).sub(screen[0]);
  const unit = Math.min(width,height);
  let size = Math.hypot(span.length(),palm.length())/unit;
  if (fist) {
    // The projected span of the MCP row can collapse as the fist turns.
    // Use the diameter of the whole grasp for range, including the thumb.
    const hull=[0,2,5,6,9,10,13,14,17,18].map(i=>points[i]);
    let diameter=0;
    for(let i=1;i<hull.length;i++) for(let j=0;j<i;j++) {
      const a=hull[i], b=hull[j];
      diameter=Math.max(diameter,((a.x-b.x)*width)**2+((a.y-b.y)*height)**2);
    }
    size+=(Math.sqrt(diameter)*.59/unit-size)*fist;
  }
  // The grip lies inside the fist. Seen end-on the four MCPs can project
  // onto one edge, so include the thumb base and first finger segments.
  const center = middle(screen).lerp(screen[0],.35);
  const wrap = [2,6,10,14,18];
  if (wrap.every(i => points[i])) {
    const side = new Vector3();
    for (const i of wrap) {
      side.x += points[i].x*width;
      side.y -= points[i].y*height;
    }
    center.lerp(side.divideScalar(wrap.length),.45);
  }
  const x = center.x/width, y = -center.y/height;
  if (!(Math.hypot(span.x,span.y,palm.x,palm.y) > unit*.031 && x>=0 && x<=1 && y>=0 && y<=1
    && Number.isFinite(size))) return null;
  // The thumb can jump to the opposite edge when the model mistakes the
  // player's right hand for a left hand. This is a consistency check only.
  const side=Math.sign((screen[1].x-screen[0].x)*(screen[4].y-screen[0].y)-
    (screen[1].y-screen[0].y)*(screen[4].x-screen[0].x));
  return {x,y,depth:Math.log(size/.32),rotation,arm,fist,side};
}

// One Euro on rotations. Estimate a *signed* velocity vector on the shortest
// arc before taking its length. Adding absolute angular distances would count
// alternating landmark noise as a fast swing and turn smoothing off.
function gain(hz,dt) {
  return 1-1/(1+2*Math.PI*hz*dt);
}

class RotationFilter {
  velocity=new Vector3();

  reset() {
    this.velocity.set(0,0,0);
    this.previous=null;
  }

  sample(q,dt,activity) {
    if (!this.previous) this.value=q.clone();
    else {
      const delta=q.clone().multiply(this.previous.clone().invert());
      const step=new Vector3(delta.x,delta.y,delta.z);
      const angle=2*Math.atan2(step.length(),Math.abs(delta.w));
      // Large changes without matching image motion are poor estimates of
      // speed. Only the gain changes, never the target or its range.
      const support=.09+activity*.52;
      const trust=1/(1+(angle/support)**2);
      step.normalize().multiplyScalar((delta.w<0 ? -1 : 1)*angle*trust/dt);
      this.velocity.lerp(step,gain(1.6,dt));
      const gap=this.value.angleTo(q);
      const follow=1-Math.exp(-((gap/.48)**2));
      const hz=.52+activity*1.55+follow*.85+this.velocity.length()*(.38+activity);
      const confidence=1/Math.hypot(1,gap/(.41+activity*.46));
      this.value.slerp(q,gain(hz*confidence,dt));
    }
    this.previous=q;
    return this.value.clone();
  }
}

export class Wrist {
  position = new PointFilter();
  distance = new TiltFilter();
  orientation = new RotationFilter();
  elbow = new PointFilter();

  activity=0;
  filterTime=0;
  flow={x:0,y:0};

  reset(resume=null) {
    this.resume=resume;
    this.position.reset();
    this.distance.reset();
    this.orientation.reset();
    this.elbow.reset();
    this.time = undefined;
    this.activity=0;
    this.filterTime=0;
    this.flow={x:0,y:0};
    this.arm=null;
    this.last = null;
    this.pending = null;
  }

  center() {
    this.origin = this.last;
    this.reset();
  }

  sample(hand, time, adaptive, motion) {
    if (time - this.time > 280) this.reset();
    const dt = clamp((time-(this.time ?? time))/1000,.008,.04);
    this.time = time;
    // Missing camera frames are not elapsed motion. Give position and
    // rotation the same time step on the first frame after a dropout.
    this.filterTime+=dt*1000;
    const change=motion ? Math.hypot(motion.error/18,motion.x*9,motion.y*9) : 0;
    const activity=clamp((change-.1)/1.3,0,1);
    this.activity+=(activity-this.activity)*gain(2,dt);
    // A changed pose with no matching pixel motion may be a swapped row
    // of knuckles. Require persistent evidence, independent of frame rate.
    const last=this.last;
    if (last?.fist && hand.fist && motion && change<.84 &&
        (last.rotation.angleTo(hand.rotation)>.45 || Math.abs(last.depth-hand.depth)>.17 ||
          Math.hypot(hand.x-last.x-motion.x,hand.y-last.y-motion.y)>.067 || last.side!==hand.side)) {
      this.pending??=time;
      if (time-this.pending < (adaptive ? 85*(1-change) : 1)) {
        hand={...last,x:last.x+motion.x,y:last.y+motion.y};
      } else this.pending=null;
    } else this.pending=null;
    this.last = hand;
    // The very first pose already has an absolute heading. Only an explicit
    // press of Center applies an offset, in the local frame of the grip.
    const a = this.origin;
    const target = a ? {
      arm:hand.arm, fist:hand.fist,
      x:.5 + hand.x-a.x, y:.65 + hand.y-a.y, depth:hand.depth-a.depth,
      rotation:hand.rotation.clone().multiply(a.rotation.clone().invert())
    } : hand;
    if (!adaptive) return target;
    if(this.resume?.rotation) {
      // A brief loss resets the detector and all velocity estimates. Start
      // the new interpolation at the pose still displayed on screen.
      const prev=this.resume;
      this.position.sample(prev,this.filterTime-16,18);
      this.distance.sample(prev.depth,dt);
      this.orientation.sample(prev.rotation,dt,0);
      if(prev.arm) this.arm=this.elbow.sample(prev.arm,this.filterTime-16,30);
      this.resume=null;
    }
    // Track the residual relative to pixel motion. A displaced patch moves
    // the hilt immediately. Re-labelling an unmoving fist only changes the
    // slowly varying residual, even when the detector swaps the whole hand.
    if (motion && motion.error<24) {
      this.flow.x+=motion.x;
      this.flow.y+=motion.y;
    }
    const residual={...target,x:target.x-this.flow.x,y:target.y-this.flow.y};
    const pose=this.position.sample(residual,this.filterTime,18);
    pose.x+=this.flow.x;
    pose.y+=this.flow.y;
    pose.depth=this.distance.sample(target.depth,dt);
    if (hand.arm) this.arm=this.elbow.sample(hand.arm,this.filterTime,30);
    pose.arm=this.arm;
    pose.rotation = this.orientation.sample(target.rotation,dt,this.activity);
    return pose;
  }
}

export function pointerPose(x,y) {
  return {...rest, x:rest.x+(x-.74)*.72*.66, y:rest.y+(y-.24)*.22*.72, aim:{x,y}};
}
