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

// With a closed hand the detector can swap the thumb and pinky sides while
// refining the hidden fingers. The visible wrist-to-index ray is much steadier.
function fistFrame(points,world,screen,metric,width,height,blade,back,arm) {
  const bases=[5,9,13,17];
  if (!points[2] || !bases.every(k=>points[k+3])) return 0;
  const pixel=i=>new Vector3(points[i].x*width,-points[i].y*height,-(points[i].z??0)*width);
  const joint=i=>world?.[i] ? new Vector3(world[i].x,-world[i].y,-world[i].z) : pixel(i);
  const length=bases.reduce((v,k)=>v+joint(k).distanceTo(metric[0]),0);
  const reach=bases.reduce((v,k)=>v+joint(k+3).distanceTo(metric[0]),0)/length;
  const curl=clamp((1.68-reach)/.28,0,1);
  if (!curl) return 0;

  const index=screen[1].clone().sub(screen[0]).setZ(0);
  const thumb=pixel(2).sub(screen[0]).setZ(0);
  const scale=Math.max(...screen.slice(1).map(p=>Math.hypot(p.x-screen[0].x,p.y-screen[0].y)));
  if (!(scale>0)) return 0;
  const visible=clamp(index.length()/scale/.55,0,1);
  index.normalize();
  // Let the thumb MCP refine the axis only when both joints agree. A folded
  // thumb tip or a spurious left-hand classification must not reverse the grip.
  const thumbWeight=.2*clamp(thumb.length()/scale,0,1)*Math.max(0,thumb.normalize().dot(index));
  const heading=index.lerp(thumb,thumbWeight).normalize();
  const weight=curl*visible;
  // When the knuckles overlap in projection, their normalized depth is a
  // second estimate independent of the metric fit's foreshortening.
  const span=screen[1].clone().sub(screen[4]).normalize();
  if (span.z*blade.z>0) {
    const endOn=clamp((Math.abs(span.z)-.55)/.4,0,1);
    blade.z+=(span.z-blade.z)*endOn*weight*.85;
  }
  const radial=Math.sqrt(Math.max(0,1-blade.z*blade.z));
  const angle=Math.atan2(blade.x,blade.y);
  const delta=Math.atan2(heading.x*blade.y-heading.y*blade.x,heading.dot(blade));
  const roll=angle+delta*weight;
  // Preserve the measured depth, including through the pole and towards the eye.
  blade.x=radial*Math.sin(roll);
  blade.y=radial*Math.cos(roll);

  // Local +Z leads from the knuckles to the cuff. A right fist has its thumb
  // over the near side of the grip. Use the actual forearm to disambiguate
  // occluded knuckles, especially when the palm estimate points away.
  // Build a right-handed frame even if the knuckles are seen end-on.
  // Projecting the wrist alone becomes singular when it lines up with
  // the blade. Keep the cuff on the near side and fit its lateral tilt.
  const right=new Vector3(Math.cos(roll),-Math.sin(roll),0);
  const near=right.clone().cross(blade);
  const elbow=arm ? right.x*arm.x+right.y*arm.y : 0;
  const lateral=.6*back.dot(right)+.4*elbow;
  const brace=near.multiplyScalar(.7+.3*near.dot(back)).addScaledVector(right,lateral);
  back.lerp(brace.normalize(),weight);
  return weight;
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
  const size = Math.hypot(span.length(),palm.length())/unit;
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

// One adaptive gain for the whole rotation. Interpolate on the shortest arc
// so a change of quaternion sign cannot turn the hand inside out.
class RotationFilter {
  angle = new TiltFilter();

  reset() {
    this.angle.reset();
    this.previous = null;
  }

  sample(q,dt,motion) {
    if (!this.previous) {
      this.distance = this.filtered = this.angle.sample(0,dt);
      this.value = q.clone();
    } else {
      // Similar patches should not make a noisy depth estimate look like
      // a fast swing to the adaptive filter.
      const speedWeight=motion ? clamp(motion.error/12,.05,1)**2 : 1;
      this.distance += this.previous.angleTo(q)*180/Math.PI*speedWeight;
      const next = this.angle.sample(this.distance,dt);
      const gap = this.distance-this.filtered;
      this.value.slerp(q,gap>1e-8 ? (next-this.filtered)/gap : 1);
      this.filtered = next;
    }
    this.previous = q;
    return this.value.clone();
  }
}

export class Wrist {
  position = new PointFilter();
  distance = new TiltFilter();
  orientation = new RotationFilter();
  elbow = new PointFilter();

  reset() {
    this.position.reset();
    this.distance.reset();
    this.orientation.reset();
    this.elbow.reset();
    this.time = undefined;
    this.last = null;
    this.pending = null;
  }

  center() {
    this.origin = this.last;
    this.reset();
  }

  sample(hand, time, adaptive, motion) {
    if (time - this.time > 280) this.reset();
    const dt = Math.max(.008, (time-(this.time ?? time))/1000);
    this.time = time;
    // When only a small translation is visible, verify a contradictory
    // skeleton on the next frame. Carry the grip with the measured pixels.
    // A real swing, including any full turn, passes without an angle cap.
    const last=this.last;
    if (last?.fist && hand.fist && motion?.error<12 &&
        (last.side!==hand.side || last.rotation.angleTo(hand.rotation)>.62 ||
          Math.hypot(hand.x-last.x-motion.x,hand.y-last.y-motion.y)>.085) &&
        !(this.pending?.rotation.angleTo(hand.rotation)<.35)) {
      this.pending=hand;
      hand={...last,x:last.x+motion.x,y:last.y+motion.y};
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
    const pose = this.position.sample(target,time,2);
    pose.depth = this.distance.sample(target.depth*60,dt)/60;
    if (hand.arm) pose.arm = this.elbow.sample(hand.arm,time,1);
    pose.rotation = this.orientation.sample(target.rotation,dt,motion);
    return pose;
  }
}

export function pointerPose(x,y) {
  return {...rest, x:rest.x+(x-.74)*.72*.66, y:rest.y+(y-.24)*.22*.72, aim:{x,y}};
}
