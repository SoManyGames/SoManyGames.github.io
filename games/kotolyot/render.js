'use strict';

class SpaceScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.art = {};
    for (const name of ['rocket', 'gate', 'star', 'bead', 'rock']) {
      const image = new Image();
      if (name === 'gate') image.onload = () => this.lightGate(image);
      image.src = name + '.webp';
      this.art[name] = image;
    }
    this.stars = Array.from({length: 55}, () => ({
      x: Math.random(), y: Math.random(), z: .2 + .8 * Math.random()
    }));
    this.motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.fx = [];
    this.resize();
    new ResizeObserver(() => this.resize()).observe(canvas);
  }

  lightGate(gate) {
    // Draw the aura once instead of blurring the portal on every frame.
    const layer = document.createElement('canvas');
    layer.width = 528;
    layer.height = 928;
    const ctx = layer.getContext('2d');
    ctx.shadowColor = '#24fff3';
    ctx.shadowBlur = 34;
    ctx.drawImage(gate, 64, 64);
    this.litGate = layer;
  }

  resize() {
    const {width, height} = this.canvas.getBoundingClientRect();
    const scale = Math.min(2.5, window.devicePixelRatio || 1, 1200 / width);
    this.w = this.canvas.width = Math.round(width * scale);
    this.h = this.canvas.height = Math.round(height * scale);
    this.dirty = true;
  }

  burst(type, x, y, points) {
    this.fx.push({type, x, y, points, age: 0});
  }

  draw(flight, time, dt, demo) {
    this.dirty = false;
    const c = this.ctx, w = this.w, h = this.h;
    c.clearRect(0, 0, w, h);
    const t = this.motion ? time : 0;
    c.fillStyle = '#fff';
    for (const s of this.stars) {
      const x = (s.x + 1 - ((flight.distance * .22 + t * .025) * s.z % 1)) * w % w;
      const y = s.y * h;
      c.globalAlpha = s.z * (.64 + .33 * Math.sin(s.x * 23 + t * 2.8));
      c.beginPath();
      c.arc(x, y, s.z * w * .0024, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    for (const g of flight.gates) {
      if (g.x > 1.4) continue;
      this.rocks(g);
      this.portal(g, t, false);
    }
    this.ship(flight, t, demo);
    for (const g of flight.gates) this.portal(g, t, true);
    for (const fx of this.fx) {
      fx.age += dt;
      this.sparkles(fx);
    }
    this.fx = this.fx.filter(f => f.age < .72);
  }

  rocks(g) {
    const c = this.ctx, w = this.w, h = this.h;
    const rock = this.art.rock;
    if (!rock.naturalWidth) return;
    const edge = g.radius + .025;
    const x = (g.x + .086) * w;
    const size = .66 * w;
    c.save();
    c.translate(x, (g.y - edge) * h);
    c.scale(-1, -1);
    c.drawImage(rock, -size * .55, 0, size, Math.max(h * .55, h * g.y));
    c.restore();
    c.save();
    c.translate(x, (g.y + edge) * h);
    c.drawImage(rock, -size * .51, 0, size, Math.max(h * .56, h * (1 - g.y)));
    c.restore();
  }

  portal(g, time, front) {
    if (g.x > 1.36 || g.x < -.18) return;
    const c = this.ctx, w = this.w, h = this.h;
    const x = g.x * w, y = g.y * h;
    const {star, bead} = this.art;
    const gate = this.litGate;
    const gh = h * g.radius * 2.28;
    const gw = w * g.radius * 1.94;
    c.save();
    if (g.result === 'miss') c.globalAlpha = .44;
    // The right rim passes in front of the ship, the left rim behind it.
    if (gate) {
      const half = gate.width / 2;
      const width = gw * half / this.art.gate.naturalWidth;
      const height = gh * gate.height / this.art.gate.naturalHeight;
      c.drawImage(gate, front ? half : 0, 0, half, gate.height,
        front ? x : x - width, y - height/2, width, height);
    }
    if (!front && !g.result) {
      const r = w * (.092 + .003 * Math.sin(time * 4));
      const halo = c.createRadialGradient(x, y, r/3, x, y, 1.45*r);
      halo.addColorStop(0, '#ffef86be');
      halo.addColorStop(1, '#ffc32700');
      c.fillStyle = halo;
      c.fillRect(x-1.5*r, y-1.5*r, 3*r, 3*r);
      if (star.naturalWidth) c.drawImage(star, x-r, y-r, 2*r, 2*r);
      if (bead.naturalWidth) {
        const d = .048*w;
        for (const b of g.beads) {
          if (!b.taken) c.drawImage(bead, x - b.dx*w - d/2, b.y*h - d/2, d, d);
        }
      }
    }
    c.restore();
  }

  ship(flight, time, demo) {
    const c = this.ctx, w = this.w;
    const rocket = this.art.rocket;
    if (!rocket.naturalWidth) return;
    const size = Math.min(.504*w, .305*this.h);
    const bob = demo ? Math.sin(time * 2.6) * .009 : 0;
    c.save();
    c.translate(SHIP_X*w, (flight.y + bob)*this.h);
    c.rotate(flight.tilt + (demo ? Math.sin(time * 2.3) * .035 : 0));
    // Anchor the jet to the nozzle and aim it along the rocket's axis.
    c.save();
    c.translate(-size*.266, size*.14);
    c.rotate(-.295);
    c.globalCompositeOperation = 'lighter';
    c.save();
    c.scale(size, size * (.22 + Math.sin(time*35)*.02));
    const jet = c.createRadialGradient(-.155, 0, 0, -.155, 0, .49);
    jet.addColorStop(0, '#78f6ff');
    jet.addColorStop(.26, '#27c7ff9e');
    jet.addColorStop(.58, '#5255f964');
    jet.addColorStop(1, '#534aff00');
    c.fillStyle = jet;
    c.fillRect(-.65, -.5, .82, 1);
    c.restore();
    const core = c.createLinearGradient(0, 0, -size*.48, 0);
    core.addColorStop(0, '#e8ffff00');
    core.addColorStop(.14, '#e8ffffcf');
    core.addColorStop(1, '#396dff00');
    c.fillStyle = core;
    for (let i=-2; i<=2; i++) {
      const y = size * i * .014;
      c.beginPath();
      c.moveTo(0, y - size*.013);
      c.quadraticCurveTo(-size*.18, y, -size*.49, 2*y + size*.03*Math.sin(i+time*8));
      c.lineTo(0, y + size*.013);
      c.fill();
    }
    for (let i=0; i<17; i++) {
      const p = (i/17 + time*1.35) % 1;
      c.globalAlpha = (1-p)*.85;
      c.fillStyle = i%2 ? '#f0f8ff' : '#58cfff';
      c.beginPath();
      c.arc(-p*size*.51, Math.sin(i*81)*size*(.03+.09*p), size*(.002+i%4*.0017), 0, Math.PI*2);
      c.fill();
    }
    c.restore();
    if (this.fx.some(f => f.type === 'miss' && f.age < .42 && f.age % .16 < .07)) c.globalAlpha = .48;
    c.drawImage(rocket, -size*.54, -size/3, size, size*2/3);
    c.restore();
  }

  sparkles(fx) {
    const c = this.ctx, w = this.w;
    const p = fx.age / .72, small = fx.type === 'bead';
    const x = w*fx.x, y = this.h*fx.y;
    c.save();
    c.globalAlpha = Math.max(0, 1 - p);
    c.fillStyle = fx.type === 'miss' ? '#ff7a91' : '#fff47b';
    if (this.motion) {
      for (let i=0; i<(small ? 7 : 19); i++) {
        const angle = i*2.4;
        const radius = Math.sqrt(p) * w * (small ? .1 : .24) * (1 - (i%4)*.12);
        c.beginPath();
        c.arc(x + Math.cos(angle)*radius, y + Math.sin(angle)*radius, (.004 + .002*(i%3))*w, 0, Math.PI*2);
        c.fill();
      }
    }
    if (!small) {
      c.textAlign = 'center';
      c.font = '900 ' + Math.round(.059*w) + 'px Unbounded, Arial';
      c.lineWidth = .013*w;
      c.lineJoin = 'round';
      c.strokeStyle = '#341566';
      const text = fx.points ? '+' + fx.points : '−1';
      const top = y > this.h*.31 ? y - (.194+p*.095)*w : y + (.255+p*.095)*w;
      c.strokeText(text, x+.08*w, top);
      c.fillText(text, x+.08*w, top);
    }
    c.restore();
  }
}
