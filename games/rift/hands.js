import {PointFilter, filterSetting, videoFrames} from '../tracking.js?v=1';
import {classify} from '../pautina/gesture.js';

const valid = points => points?.length === 21 && points.every(p =>
  Number.isFinite(p?.x) && Number.isFinite(p.y) && Number.isFinite(p.z ?? 0));

function measure(result, i, w, h) {
  const p = result.landmarks[i];
  if (!valid(p)) return;
  const size = Math.hypot((p[5].x - p[17].x) * w, (p[5].y - p[17].y) * h);
  if (size < .015 * Math.min(w, h)) return;

  // Use only the wrist and knuckles so opening the fingers doesn't shift aim.
  const center = k => .4 * p[0][k] + .15 * (p[5][k] + p[9][k] + p[13][k] + p[17][k]);
  const x = center('x'), y = center('y');
  if (x < 0 || x > 1 || y < 0 || y > 1) return;

  const world = result.worldLandmarks?.[i];
  const joints = valid(world) ? world : p.map(q => ({x:q.x*w, y:q.y*h, z:(q.z ?? 0)*w}));
  // Collapsed joints look like bent fingers to a direction classifier.
  for (const i of [5, 9, 13, 17]) {
    const a = joints[i], b = joints[i+1];
    if (a.x === b.x && a.y === b.y && a.z === b.z) return;
  }
  const {fingers} = classify(joints);
  const straight = fingers.filter(f => f === 1).length;
  const bent = fingers.filter(f => f === -1).length;
  const pose = straight >= 3 ? 'open' : !straight && bent >= 3 ? 'fist' : 'other';
  const label = (result.handednesses ?? result.handedness)?.[i]?.[0];
  return {x, y, size, pose, points:p, side:label?.score > .75 ? label.categoryName : null};
}

class Hand {
  filter = new PointFilter();
  constructor(id) { this.id = id; this.clear(); }
  clear() {
    this.filter.reset();
    this.pose = this.pending = 'other';
    this.dx = this.dy = 0;
  }
  // A short prediction resolves crossings. Handedness is only a hint, since
  // the model can change its label when a fist turns towards the lens.
  cost(p, now) {
    if (!p) return 0;
    if (!this.last || now - this.time > 320) return .65;
    const dt = Math.min(now - this.time, 55);
    const distance = Math.hypot(p.x - this.last.x - this.dx*dt, p.y - this.last.y - this.dy*dt);
    return distance + (p.side && this.last.side && p.side !== this.last.side ? .16 : 0);
  }
  sample(p, now, smooth) {
    if (!p) {
      // Keep just enough information to re-identify a returning hand.
      this.clear();
      return;
    }
    const dt = now - this.time;
    if (!this.last || dt > 180) this.clear();
    else {
      this.dx = (p.x - this.last.x) / Math.max(dt, 16);
      this.dy = (p.y - this.last.y) / Math.max(dt, 16);
    }
    this.last = p;
    this.time = now;

    // Two matching raw frames confirm a cast. Brief ambiguous poses between
    // a closed fist and a shield should neither fire nor cancel a charge.
    if (p.pose === this.pending && p.pose !== 'other') this.pose = p.pose;
    this.pending = p.pose;
    if (this.pose === p.pose) this.confirmed = now;
    else if (now - this.confirmed > 75) this.pose = 'other';
    const {x, y} = smooth ? this.filter.sample(p, now, 1) : p;
    return {id:this.id, x, y, pose:this.pose, size:p.size, points:p.points};
  }
}

export async function createHands(video, filterCheckbox) {
  const {makeTracker} = await import('../pautina/vision.js?v=3');
  const tracker = await makeTracker(2);
  const frames = videoFrames(video, 'Рука');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', {alpha:false});
  const hands = [new Hand(0), new Hand(1)];
  filterSetting(filterCheckbox, 'rift-filter-v1', () => hands.forEach(hand => hand.filter.reset()));

  return {
    reset() {
      frames.reset();
      for (const hand of hands) {
        hand.clear();
        hand.last = null;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    },
    scan(now, w, h) {
      return frames.scan(now, () => {
        const vw = video.videoWidth, vh = video.videoHeight;
        if (!(vw && vh && w > 0 && h > 0)) return;
        // Match the visible, mirrored object-fit: cover rectangle before inference.
        const crop = Math.min(vw/w, vh/h);
        const scale = Math.min(crop, 720/Math.max(w,h));
        const cw = Math.round(w*scale), ch = Math.round(h*scale);
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
        ctx.setTransform(-1, 0, 0, 1, cw, 0);
        ctx.drawImage(video, (vw-w*crop)/2, (vh-h*crop)/2, w*crop, h*crop, 0, 0, cw, ch);
        const result = tracker.detectForVideo(canvas, now);
        if (!result) return;

        // Compare both assignments, including frames with only one visible hand.
        let [a, b] = result.landmarks.map((_, i) => measure(result, i, w, h)).filter(Boolean);
        const [first, second] = hands;
        if (first.cost(b, now) + second.cost(a, now) < first.cost(a, now) + second.cost(b, now)) {
          [a, b] = [b, a];
        }
        const smooth = filterCheckbox.checked;
        return [first.sample(a, now, smooth), second.sample(b, now, smooth)].filter(Boolean);
      });
    }
  };
}
