const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const gates = [.5, .29, .71, .42, .65, .35];

// Video fills the stage with object-fit: cover. Mirror only the displayed X axis.
export function screenHand(hand, vw, vh, w, h, mirror) {
  const scale = Math.max(w / vw, h / vh);
  const x = u => .5 + (u - .5) * (mirror ? -1 : 1) * vw * scale / w;
  const y = v => .5 + (v - .5) * vh * scale / h;
  return {x:x(hand.x), y:y(hand.y), palmX:x(hand.palmX), palmY:y(hand.palmY), pose:hand.pose};
}

export class World {
  time = 0;
  hits = 0;
  items = ['crystal', 'cube', 'sun'].map((shape, id) => ({
    shape, id, state:'free', z:1, spin:0, opacity:1
  }));
  held = null;
  hover = null;
  hand = null;

  constructor(w, h, effect = () => {}) {
    this.effect = effect;
    this.resize(w, h);
    this.update(0);
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
    this.unit = Math.min(w, h);
    this.radius = this.unit * (w < h ? .105 : .083);
    this.gateRadius = this.radius * 1.37;
    const spread = Math.min(.295, .48 * h / w);
    this.items.forEach((item, i) => {
      item.homeX = .5 + (i - 1) * spread;
      item.homeY = i === 1 ? .594 : .48;
    });
    this.gate = {x:gates[this.hits % gates.length], y:w < h ? .228 : .25};
  }

  distance(a, b) {
    return Math.hypot((a.x - b.x) * this.w, (a.y - b.y) * this.h);
  }

  aim(point) {
    if (this.held) return;
    let closest = null, best = Infinity;
    for (const item of this.items) {
      if (item.state !== 'free') continue;
      const d = this.distance(point, item) / this.radius;
      if (d < best && d < (this.hover === item ? 2 : 1.65)) {
        best = d;
        closest = item;
      }
    }
    this.hover = closest;
    if (closest) {
      this.recent = closest;
      this.aimedAt = this.time;
    }
  }

  lock(item) {
    if (!item || (item !== this.held && item.state !== 'free')) return;
    this.held = item;
    this.recent = this.hover = null;
    item.state = 'held';
    this.target = {x:item.x, y:item.y};
    this.effect('lock', item);
  }

  move(x, y) {
    if (!this.held) return;
    if (this.held.state === 'near') this.lock(this.held);
    if (this.held.state === 'held') this.target = {x,y};
  }

  get inRing() {
    return this.held && this.distance(this.held, this.gate) <= this.gateRadius * 1.13;
  }

  cast(pose) {
    const item = this.held;
    if (!item || item.state === 'pulling') return;
    if (pose === 'pull' && item.state === 'near') return;
    item.from = {x:item.x, y:item.y, z:item.z};
    item.since = this.time;
    if (pose === 'pull') {
      item.state = 'pulling';
    } else {
      item.hit = this.inRing;
      item.state = 'flying';
      this.held = null;
      this.recent = this.hover = null;
    }
    this.effect(pose, item);
  }

  resetHand() {
    this.hand = this.hover = this.recent = this.pose = null;
    this.lastSample = -Infinity;
  }

  // This method is called only on new observations. A skipped frame is not a lost hand.
  observe(hand, now) {
    if (!hand) {
      this.hand = this.hover = this.pose = null;
      return;
    }
    this.hand = hand;
    if (this.pose !== hand.pose || now - this.lastSample > 300) {
      this.pose = hand.pose;
      this.since = now;
      this.samples = 0;
    }
    this.lastSample = now;
    this.samples++;
    if (!this.held) this.aim(hand);
    const open = hand.pose === 'push' || hand.pose === 'pull';
    // Hold the last aim while fingers unfold, even if the palm flips over.
    if (!open && this.held?.state === 'held') this.move(hand.x, hand.y);
    if (this.samples < 3 || now - this.since < (open ? 90 : 75)) return;
    if (hand.pose === 'lock') {
      if (this.held?.state === 'near') this.lock(this.held);
      else if (!this.held && this.time - this.aimedAt < .32) this.lock(this.recent);
    } else if (open && this.held) {
      this.cast(hand.pose);
    }
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    const follow = 1 - Math.exp(-19 * dt);
    for (const item of this.items) {
      const idleX = item.homeX + .009 * Math.sin(t * .81 + item.id);
      const idleY = item.homeY + .014 * Math.cos(t * 1.5 + item.id * 2);
      const age = t - item.since;
      item.spin += dt * (item.state === 'flying' ? 8 : item === this.held ? 1.1 : .5);
      switch (item.state) {
        case 'free':
          item.x = idleX;
          item.y = idleY;
          item.z = item === this.hover ? 1.12 : 1;
          break;
        case 'held': {
          const mx = this.radius * 1.2 / this.w, my = this.radius * 1.2 / this.h;
          item.x = mix(item.x, clamp(this.target.x, mx, 1 - mx), follow);
          item.y = mix(item.y, clamp(this.target.y, my, 1 - my), follow);
          item.z = mix(item.z, 1.16, follow);
          break;
        }
        case 'pulling':
        case 'near': {
          const x = clamp(this.hand?.palmX ?? .5, .08, .92);
          const y = clamp((this.hand?.palmY ?? .72) - this.radius * .72 / this.h, .15, .81);
          if (item.state === 'near') {
            if (this.hand) {
              item.x = mix(item.x, x, follow);
              item.y = mix(item.y, y, follow);
            }
            item.z = 1.68 + .025 * Math.sin(t * 3);
            break;
          }
          if (this.hand) item.palm = {x,y};
          const p = Math.min(1, age / .43), s = smooth(p);
          item.x = mix(item.from.x, item.palm?.x ?? x, s);
          item.y = mix(item.from.y, item.palm?.y ?? y, s) - .07 * Math.sin(p * Math.PI);
          item.z = mix(item.from.z, 1.68, s) + .21 * Math.sin(p * Math.PI);
          if (p === 1) {
            item.state = 'near';
            item.palm = null;
            this.effect('catch', item);
          }
          break;
        }
        case 'flying': {
          // Perspective foreshortening along the launch ray, with a small ballistic drop.
          const p = Math.min(1, age / .5);
          const depth = 1 / (1 + 4.5 * p);
          item.z = item.from.z * depth;
          item.x = mix(item.from.x, item.hit ? this.gate.x : .5, item.hit ? p : .44 * (1-depth));
          item.y = mix(item.from.y, item.hit ? this.gate.y : .34, item.hit ? p : .62 * (1-depth))
            - .13 * p * (1 - p) + (item.hit ? 0 : .048 * p * p);
          item.opacity = Math.min(1, (1 - p) * 4);
          if (p === 1) {
            if (item.hit) {
              this.hits++;
              this.effect('hit', item);
              this.gate.x = gates[this.hits % gates.length];
            }
            item.state = 'returning';
            item.since = t;
          }
          break;
        }
        case 'returning': {
          const p = clamp((age - .2) / .42, 0, 1);
          item.z = .3 + .7 * smooth(p);
          item.opacity = p;
          item.x = idleX;
          item.y = idleY + (1 - p) * .065;
          if (p === 1) item.state = 'free';
          break;
        }
      }
    }
  }
}
