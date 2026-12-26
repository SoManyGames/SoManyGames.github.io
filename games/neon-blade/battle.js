export const waves = [
  [0, 0, 0],
  [0, 1, 0, 1],
  [1, 0, 0, 1, 0],
  [1, 0, 1, 0, 1, 1],
  [2]
];
const lanes = [[0, -1, 1], [1, -1, 0, 1], [-1, 1, 0, -1, 1], [0, 1, -1, 1, -1, 0], [0]];
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const mix = (a, b, t) => a + (b - a) * t;

// The frame is already cropped and mirrored for display. Measure directions in pixels.
export function handPose(points, w, h) {
  if (!points) return null;
  const wrist = points[0];
  const knuckles = [5, 9, 13, 17].map(i => points[i]);
  const dx = (knuckles.reduce((s, p) => s + p.x, 0) / 4 - wrist.x) * w;
  const dy = (knuckles.reduce((s, p) => s + p.y, 0) / 4 - wrist.y) * h;
  const span = Math.hypot((points[5].x - points[17].x) * w, (points[5].y - points[17].y) * h);
  const reach = Math.hypot(dx, dy);
  const size = Math.max(span, reach);
  if (size < Math.min(w, h) * .033) return null;
  const x = wrist.x * w + .66 * dx, y = wrist.y * h + .66 * dy;
  if (x < 0 || x > w || y < 0 || y > h) return null;
  // A fist pointed at the lens has a foreshortened wrist axis. Prefer an upright grip.
  const angle = Math.atan2(dx, -dy + Math.max(0, span * .48 - reach));
  const curled = [8, 12, 16, 20].filter(i => {
    const tip = points[i];
    return tip && Math.hypot(tip.x*w - x, tip.y*h - y) < .92 * size;
  }).length >= 2;
  return {x, y, angle, size, curled};
}

export function blade(pose, w, h) {
  const {x, y, angle} = pose;
  const unit = Math.min(w, h);
  const grip = clamp(pose.size * .72, .065 * unit, .155 * unit);
  const length = Math.min(h * .58, unit * .63 + grip);
  const vx = Math.sin(angle), vy = -Math.cos(angle);
  return {x, y, angle, grip, curled:pose.curled, ax:x + vx * grip, ay:y + vy * grip,
    bx:x + vx * (length + grip), by:y + vy * (length + grip)};
}

// Sweep the whole luminous segment between measurements, including slow camera frames.
// Find motion at the contact point so a rotating tip cuts even with a stationary grip.
export function strike(a, b, target, unit) {
  const dx = b.ax - a.ax, dy = b.ay - a.ay;
  const tx = b.bx - a.bx, ty = b.by - a.by;
  const distance = Math.max(Math.hypot(dx, dy), Math.hypot(tx, ty));
  if (distance < .035 * unit) return;
  const steps = Math.ceil(distance / target.r);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = mix(a.ax, b.ax, t), y = mix(a.ay, b.ay, t);
    const vx = mix(a.bx, b.bx, t) - x, vy = mix(a.by, b.by, t) - y;
    const k = clamp(((target.x - x) * vx + (target.y - y) * vy) / (vx * vx + vy * vy || 1), 0, 1);
    const mx = mix(dx, tx, k), my = mix(dy, ty, k);
    if (Math.hypot(mx, my) < .035 * unit) continue;
    if (Math.hypot(x + vx * k - target.x, y + vy * k - target.y) <= target.r) {
      return Math.atan2(my, mx);
    }
  }
}

export function locationOf(foe, w, h) {
  const boss = foe.kind === 2, fast = foe.kind === 1;
  const unit = Math.min(w, h);
  const approach = 1 - (1 - Math.min(1, foe.age / .83)) ** 3;
  const danger = Math.max(0, 1 - foe.remaining / .78);
  const phase = foe.age * (fast ? 3.6 : 2.2) + foe.seed;
  const swing = boss ? .18 : fast ? .104 : .042;
  const width = Math.min(w, h * 1.5);
  const x = w * .5 + width * (foe.lane * .244 + swing * Math.sin(phase)) * approach;
  const y = h * (.55 + approach * (foe.altitude + Math.cos(phase * .86) * (boss ? .095 : .055)));
  const size = unit * (boss ? .47 : fast ? .235 : .288) *
    (.32 + .68 * approach + .22 * danger + .48 * danger ** 5 - .14 * foe.stun / .34);
  return {x, y, size, r:size * (fast ? .32 : .39), tilt:Math.cos(phase) * (fast ? .16 : .085), danger};
}

export class Battle {
  wave = 0;
  sent = 0;
  combo = 0;
  bestCombo = 0;
  score = 0;
  lives = 3;
  kills = 0;
  foes = [];
  over = false;
  delay = .64;
  banner = 1.35;
  time = 0;

  spawn() {
    const i = this.sent++, kind = waves[this.wave][i];
    const boss = kind === 2;
    this.foes.push({
      kind, age:0, stun:0, hp:boss ? 5 : 1,
      remaining:boss ? 5 : 4.7 - .48 * this.wave - .38 * kind,
      lane:lanes[this.wave][i], seed:i * 2.1 + this.wave,
      altitude:boss ? -.11 : [-.115, -.025, -.19][(i + this.wave) % 3]
    });
    this.delay = [2.4, 1.85, 1.4, 1.13, 0][this.wave];
  }

  update(dt) {
    if (this.over) return [];
    this.time += dt;
    this.delay -= dt;
    this.banner -= dt;
    const events = [];
    for (const foe of this.foes) {
      foe.stun = Math.max(0, foe.stun - dt);
      foe.age += dt;
      foe.remaining -= dt;
      if (foe.remaining <= 0) {
        this.lives--;
        this.combo = 0;
        events.push({type:'damage'});
        if (foe.kind === 2) foe.remaining = 4;
        else foe.hp = 0;
        if (!this.lives) {
          this.over = true;
          return events;
        }
      }
    }
    this.foes = this.foes.filter(foe => foe.hp);
    if (!this.foes.length) {
      if (this.sent === waves[this.wave].length) {
        if (this.wave === waves.length - 1) this.over = true;
        else {
          this.wave++;
          this.sent = 0;
          this.delay = .96;
          this.banner = 1.56;
        }
      } else this.delay = Math.min(this.delay, .48 + Math.max(0, this.banner - .5));
    }
    if (!this.over && this.delay <= 0 && this.sent < waves[this.wave].length) this.spawn();
    return events;
  }

  slash(from, to, w, h) {
    const events = [];
    if (this.over) return events;
    for (const foe of this.foes) {
      if (foe.stun > 0 || foe.age < .13) continue;
      const at = locationOf(foe, w, h);
      const angle = strike(from, to, at, Math.min(w, h));
      if (angle === undefined) continue;
      foe.hp--;
      this.combo++;
      this.bestCombo = Math.max(this.combo, this.bestCombo);
      const points = (foe.kind === 2 && !foe.hp ? 500 : 100) * Math.min(this.combo, 5);
      this.score += points;
      if (foe.hp) {
        foe.stun = .34;
        foe.remaining = Math.min(5, foe.remaining + 1.1);
      } else this.kills++;
      events.push({type:foe.hp ? 'hit' : 'cut', kind:foe.kind, at, angle, points});
    }
    this.foes = this.foes.filter(foe => foe.hp);
    return events;
  }
}
