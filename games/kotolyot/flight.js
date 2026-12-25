'use strict';

// Coordinates are fractions of the playfield, y increases downwards.
const SHIP_X = .29;
const CENTER = .51;
const TRAVEL = .35;
const clamp = (x, min, max) => Math.min(max, Math.max(min, x));

class Flight {
  constructor(random = Math.random) {
    this.random = random;
    this.y = this.target = CENTER;
    this.tilt = 0;
    this.score = this.passed = this.distance = 0;
    this.lives = 3;
    this.gates = [];
    this.addGate(.79, .434, CENTER);
  }

  addGate(x, y, previous) {
    const radius = .152 - .027 * Math.min(this.passed / 28, 1);
    const beads = [.29, .225, .16].map((dx, i) => ({
      dx, y: y + (previous - y) * [.44, .23, .065][i], taken: false
    }));
    this.gates.push({ x, y, radius, beads, result: null });
  }

  nextHeight(y) {
    const limit = .255 + .115 * Math.min(1, this.passed / 14);
    const lo = Math.max(.225, y - limit), hi = Math.min(.798, y + limit);
    const up = Math.max(0, y - .137 - lo), down = Math.max(0, hi - y - .137);
    const d = this.random() * (up + down);
    return d < up ? lo + d : hi - (d - up);
  }

  steer(dt) {
    const diff = clamp(this.target, CENTER - TRAVEL, CENTER + TRAVEL) - this.y;
    const dy = clamp(diff * (1 - Math.exp(-dt / .085)), -1.32 * dt, 1.32 * dt);
    this.y += dy;
    const slope = dy / Math.max(dt, .001);
    this.tilt += (clamp(slope * .32, -.21, .5) - this.tilt) * (1 - Math.exp(-dt / .11));
  }

  tick(dt, signal) {
    if (!this.lives) return;
    this.steer(dt);
    const dx = dt * (.285 + .21 * Math.min(1, this.passed / 35));
    this.distance += dx;
    for (const g of this.gates) {
      g.x -= dx;
      if (g.result) continue;
      for (const b of g.beads) {
        const offset = g.x - b.dx - SHIP_X;
        if (b.taken || offset < -.065 || offset > .14 || Math.abs(this.y - b.y) > .073) continue;
        b.taken = true;
        this.score += 10;
        signal('bead', g.x - b.dx, b.y, 10);
      }
      // Judge the centre of the cockpit once at the plane of the hoop.
      if (g.x > SHIP_X) continue;
      const miss = Math.abs(this.y - g.y);
      if (miss <= g.radius - .038) {
        g.result = miss < .043 ? 'perfect' : 'pass';
        const points = g.result === 'perfect' ? 150 : 100;
        this.score += points;
        this.passed++;
        signal(g.result, g.x, g.y, points);
      } else {
        this.lives--;
        g.result = 'miss';
        signal('miss', g.x, this.y, 0);
      }
    }
    const last = this.gates[this.gates.length - 1];
    if (last.x < .56) this.addGate(last.x + .99, this.nextHeight(last.y), last.y);
    if (this.gates[0].x < -.45) this.gates.shift();
  }
}

if (typeof module !== 'undefined') module.exports = { Flight, SHIP_X, CENTER, TRAVEL };
