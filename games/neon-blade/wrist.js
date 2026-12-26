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

// Fit a rigid grip in camera space (+X right, +Y up, +Z towards the player).
// The sword mesh runs along local +Y. Fit that axis through all four knuckles
// from little finger to index. Project the wrist onto the perpendicular plane
// to recover local +Z, so pronation rotates the guard around the blade.
export function measure(points, world, width, height) {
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
  return {x,y,depth:Math.log(size/.32),rotation};
}

// q and -q represent the same pose. Follow the continuous representation
// through 180 degrees before filtering, then project back onto the unit sphere.
class RotationFilter {
  filters = [new TiltFilter(), new TiltFilter(), new TiltFilter(), new TiltFilter()];

  reset() {
    this.previous = null;
    this.filters.forEach(filter => filter.reset());
  }

  sample(q,dt) {
    const scale = 360/Math.PI;
    const sign = this.previous?.dot(q)<0 ? -1 : 1;
    const values = q.toArray().map((n,i) => this.filters[i].sample(sign*n*scale,dt));
    this.previous = new Quaternion().fromArray(values).normalize();
    return this.previous;
  }
}

export class Wrist {
  position = new PointFilter();
  distance = new TiltFilter();
  orientation = new RotationFilter();

  reset() {
    this.position.reset();
    this.distance.reset();
    this.orientation.reset();
    this.time = undefined;
    this.last = null;
  }

  center() {
    this.origin = this.last;
    this.reset();
  }

  sample(hand, time, adaptive) {
    if (time - this.time > 280) this.reset();
    const dt = Math.max(.008, (time-(this.time ?? time))/1000);
    this.time = time;
    this.last = hand;
    // The very first pose already has an absolute heading. Only an explicit
    // press of Center applies an offset, in the local frame of the grip.
    const a = this.origin;
    const target = a ? {
      x:.5 + hand.x-a.x, y:.65 + hand.y-a.y, depth:hand.depth-a.depth,
      rotation:hand.rotation.clone().multiply(a.rotation.clone().invert())
    } : hand;
    if (!adaptive) return target;
    const pose = this.position.sample(target,time,2);
    pose.depth = this.distance.sample(target.depth*60,dt)/60;
    pose.rotation = this.orientation.sample(target.rotation,dt);
    return pose;
  }
}

export function pointerPose(x,y) {
  return {...rest, x:rest.x+(x-.74)*.72*.66, y:rest.y+(y-.24)*.22*.72, aim:{x,y}};
}
