import {PointFilter, TiltFilter} from '../tracking.js?v=1';
import {Vector3} from '../face-racing/vendor/three.module.min.js';

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const rest = {x:0, y:0, depth:0, roll:0, pitch:0, twist:0};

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

// Use the metacarpals only. Finger curl shouldn't change the sword direction.
// Camera coordinates here are right, up, towards the viewer (like the 3D scene).
export function measure(points, world, width, height) {
  const ids = [0,5,9,13,17];
  if (!ids.every(i => points?.[i])) return null;
  const screen = ids.map(i => {
    const p = points[i];
    return new Vector3(p.x*width, -p.y*height, -(p.z || 0)*width);
  });
  const metric = ids.map((i,k) => {
    const p = world?.[i];
    return p ? new Vector3(p.x, -p.y, -p.z) : screen[k].clone();
  });
  const knuckles = a => a[1].clone().add(a[2]).add(a[3]).add(a[4]).multiplyScalar(.25);
  const c = knuckles(screen).lerp(screen[0], .35);
  const along = knuckles(metric).sub(metric[0]).normalize();
  const across = metric[1].clone().sub(metric[4]).normalize();
  const normal = new Vector3().crossVectors(along, across);
  if (!(normal.lengthSq() > .06)) return null;
  normal.normalize();
  const axes = [along, new Vector3().crossVectors(normal, along), normal];
  const bars = [knuckles(screen).sub(screen[0]), screen[1].clone().sub(screen[4])];
  // When the arm points towards the horizon the wrist can disappear behind
  // the fist. The index-to-pinky line is still a usable rotation reference.
  const extent = Math.hypot(...bars.flatMap(v => [v.x,v.y]));
  const size = Math.hypot(...bars.map(v => v.length())) / Math.min(width,height);
  const x = c.x/width, y = -c.y/height;
  if (!(extent > Math.min(width,height)*.031 && x>=0 && x<=1 && y>=0 && y<=1)) return null;
  return {x,y,size,axes,bars};
}

export function relative(a, b) {
  let cross = 0, dot = 0;
  a.bars.forEach((v,i) => {
    const u = b.bars[i];
    cross += v.x*u.y - v.y*u.x;
    dot += v.x*u.x + v.y*u.y;
  });
  // Last row of R_current * transpose(R_rest). Separate depth tilt from
  // rotation in the image so a sideways swing doesn't also shorten the blade.
  const z = new Vector3();
  a.axes.forEach((v,i) => z.addScaledVector(v, b.axes[i].z));
  return {
    x:clamp((b.x-a.x)*1.48,-1,1),
    y:clamp((b.y-a.y)*1.43,-1,1),
    depth:clamp(Math.log(b.size/a.size),-.56,.56),
    roll:clamp(-Math.atan2(cross,dot),-1.96,1.96),
    pitch:Math.asin(clamp(z.y,-.97,.97)),
    twist:Math.atan2(-z.x,Math.max(.15,z.z))
  };
}

export class Wrist {
  position = new PointFilter();
  filters = {roll:new TiltFilter(), pitch:new TiltFilter(), twist:new TiltFilter(), depth:new TiltFilter()};
  initial = [];

  reset() {
    this.position.reset();
    for (const f of Object.values(this.filters)) f.reset();
    this.time = undefined;
    this.last = null;
    this.initial.length = 0;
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
    if (!this.origin) {
      // On the first frames the detector refines its palm crop. A closed
      // fist can initially report nearly a right angle of spurious tilt.
      this.initial.push(hand);
      if (this.initial.length < 6) return rest;
      const recent = this.initial.slice(-3);
      const error = candidate => recent.reduce((sum,h) => {
        const p = relative(candidate,h);
        return sum + Math.hypot(p.roll,p.pitch,p.twist,p.depth,p.x,p.y);
      },0);
      this.origin = recent.reduce((best,h) => error(h)<error(best) ? h : best);
      this.initial.length = 0;
      return rest;
    }
    const target = relative(this.origin, hand);
    if (!adaptive) return target;
    const pose = this.position.sample(target,time,2);
    const degrees = 180/Math.PI;
    for (const [k,f] of Object.entries(this.filters)) {
      pose[k] = f.sample(target[k]*degrees,dt)/degrees;
    }
    return pose;
  }
}

export function pointerPose(x,y) {
  return {...rest, x:(x-.74)*.72, y:(y-.24)*.22, aim:{x,y}};
}
