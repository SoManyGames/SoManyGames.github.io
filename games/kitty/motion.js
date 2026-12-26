import { headRoll, TiltFilter } from '../tracking.js?v=1';

const clamp = (x, min = 0, max = 1) => Math.min(max, Math.max(min, x));
const range = (x, min, max) => clamp((x - min) / (max - min));

// All landmarks are in the mirrored camera frame. The model's Right is screen left.
export function measure(result, w, h) {
  const p = result.faceLandmarks[0];
  if (!p) return null;
  const dx = (a,b) => (p[b].x - p[a].x) * w;
  const dy = (a,b) => (p[b].y - p[a].y) * h;
  const dist = (a,b) => Math.hypot(dx(a,b), dy(a,b));
  const eyes = dist(33,263);
  if (eyes < Math.min(w,h) * .065) return null;
  const scores = Object.fromEntries((result.faceBlendshapes?.[0]?.categories || [])
    .map(c => [c.categoryName, c.score]));
  const score = name => scores[name] || 0;
  const avg = key => (score(key+'Right') + score(key+'Left')) / 2;
  const roll = headRoll(result,w,h);
  const angle = roll === null ? Math.atan2(dy(33,263), dx(33,263)) : roll * Math.PI / 180;
  const across = (a,b) => dx(a,b) * Math.cos(angle) + dy(a,b) * Math.sin(angle);
  const height = dist(10,152);
  const width = Math.hypot(dist(234,454), (p[454].z - p[234].z) * w);
  // Size the skull independently of jaw movement. A little extra chin covers an open mouth.
  const gap = dist(13,14);
  const yaw = clamp((across(33,1) - across(1,263)) / eyes, -1, 1);
  const pitch = clamp(((p[152].z - p[10].z) * w / height - .14) * 2.4, -1, 1);
  const pose = {
    x: (p[10].x + p[152].x + p[234].x + p[454].x) * w / 4,
    y: (p[10].y + p[152].y + p[234].y + p[454].y) * h / 4,
    size: Math.max((height - .35 * gap) / 305, width / 366),
    angle, yaw, pitch,
    lookX: clamp((score('eyeLookInRight') + score('eyeLookOutLeft')
      - score('eyeLookOutRight') - score('eyeLookInLeft')) * 1.65, -1, 1),
    lookY: clamp((avg('eyeLookDown') - avg('eyeLookUp')) * 2.6, -1, 1),
    open: Math.max(range(gap / width, .015, .27), range(score('jawOpen'), .06, .56) * .8),
    round: range(Math.max(score('mouthPucker'), score('mouthFunnel')), .18, .8),
    shift: clamp((score('mouthLeft') - score('mouthRight')) * 2, -1, 1),
    puff: range(score('cheekPuff'), .12, .68),
    nose: range(avg('noseSneer'), .08, .55)
  };
  function side(key, name, outer, inner, top, bottom) {
    const signal = base => score(base + name);
    const aperture = dist(top,bottom) / dist(outer,inner);
    pose['blink'+key] = Math.max(range(signal('eyeBlink'), .17, .55), range(.185 - aperture, 0, .13));
    pose['squint'+key] = range(signal('eyeSquint'), .2, .8);
    pose['wide'+key] = range(signal('eyeWide'), .03, .4);
    pose['brow'+key] = clamp(signal('browOuterUp') + score('browInnerUp') - signal('browDown') * 1.65, -1, 1);
    pose['smile'+key] = range(signal('mouthSmile'), .07, .8);
    pose['frown'+key] = range(signal('mouthFrown'), .045, .48);
  }
  side('L', 'Right', 33,133,159,145);
  side('R', 'Left', 263,362,386,374);
  return Object.values(pose).every(Number.isFinite) ? pose : null;
}

export class Motion {
  angle = new TiltFilter();
  reset() {
    this.pose = null;
    this.angle.reset();
    this.hold = {};
  }
  constructor() { this.reset(); }
  update(sample, now) {
    const prev = this.pose;
    const dt = now - (this.time ?? now);
    this.time = now;
    if (!prev || dt > 180) this.reset();
    const pose = { ...sample };
    for (const key of Object.keys(pose)) {
      if (key === 'angle') {
        const base = this.pose?.angle ?? sample.angle;
        const delta = sample.angle - base;
        const unwrapped = base + Math.atan2(Math.sin(delta),Math.cos(delta));
        pose.angle = this.angle.sample(unwrapped*180/Math.PI, Math.max(.008,dt/1000)) * Math.PI/180;
      } else if (key.startsWith('blink')) {
        // Preserve even a one-frame blink on a slow camera.
        if (sample[key] > .82) this.hold[key] = now + 65;
        if (this.hold[key] > now) pose[key] = 1;
      } else if (this.pose) {
        const tau = key === 'size' ? 65 : key === 'x' || key === 'y' ? 16 : 33;
        const delta = sample[key] - prev[key];
        pose[key] = prev[key] + delta * (1 - Math.exp(-dt / tau));
      }
    }
    return this.pose = pose;
  }
}

export const tasks = [
  ['Улыбнись', p => p.smileL + p.smileR > 1.1],
  ['Моргни', p => p.blinkL > .68 && p.blinkR > .68],
  ['Наклони голову', p => Math.abs(p.angle) > .27],
  ['Открой рот', p => p.open > .58],
  ['Вытяни губы', p => p.round > .5]
];

export class Round {
  index = 0;
  readyAt = 0;
  since = null;
  get done() { return this.index === tasks.length; }
  update(pose, now) {
    if (this.done || now < this.readyAt) return false;
    if (!pose || !tasks[this.index][1](pose)) {
      this.since = null;
      return false;
    }
    this.since ??= now;
    if (this.index !== 1 && now - this.since < 180) return false;
    this.index++;
    this.since = null;
    this.readyAt = now + 850;
    return true;
  }
}
