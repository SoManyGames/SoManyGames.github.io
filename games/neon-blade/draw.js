import {locationOf} from './battle.js?v=1';

const tau = Math.PI * 2;
const colors = ['#ff261e', '#f921ff', '#ff9408'];
const sprites = new Image();
sprites.src = new URL('drones.webp', import.meta.url);

function flare(ctx, x, y, radius, color) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, color);
  gradient.addColorStop(.38, color + '64');
  gradient.addColorStop(1, color + '00');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function line(ctx, x, y, x2, y2, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drone(ctx, kind, size, tilt) {
  ctx.save();
  ctx.rotate(tilt);
  const cell = sprites.naturalHeight;
  if (cell) ctx.drawImage(sprites, cell * kind, 0, cell, cell, -size/2, -size/2, size, size);
  else {
    ctx.fillStyle = '#190f31';
    ctx.strokeStyle = colors[kind];
    ctx.lineWidth = size * .05;
    ctx.beginPath();
    ctx.arc(0, 0, size * .35, 0, tau);
    ctx.fill();
    ctx.stroke();
    flare(ctx, 0, 0, size * .27, colors[kind]);
  }
  ctx.restore();
}

function enemy(ctx, foe, w, h) {
  const {x, y, size, tilt, danger} = locationOf(foe, w, h);
  const color = colors[foe.kind];
  ctx.save();
  ctx.translate(x, y);
  const radius = size * .53;
  // A contracting ring and a growing visor flare telegraph the incoming lunge.
  const alert = Math.min(1, Math.max(0, (1.45 - foe.remaining) / 1.45));
  flare(ctx, 0, 0, size * .72, color);
  if (alert) {
    ctx.strokeStyle = '#ff463a';
    ctx.lineWidth = 2 + danger * 4;
    ctx.globalAlpha = Math.min(1, alert * 3);
    const r = radius * (1.42 - alert * .56);
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + alert;
      ctx.beginPath();
      ctx.arc(0, 0, r, a, a + 1.18);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  if (foe.kind === 0) {
    ctx.save();
    ctx.rotate(tilt);
    ctx.scale(.42, 1);
    ctx.globalCompositeOperation = 'lighter';
    for (const i of [-1, 0, 1]) flare(ctx, i * size * .36, size * .37 - Math.abs(i) * size * .05,
      size * (.19 + .025 * Math.sin(foe.age * 37)), color);
    ctx.restore();
  }
  drone(ctx, foe.kind, size, tilt);
  ctx.globalCompositeOperation = 'lighter';
  flare(ctx, 0, size * .045, size * (.1 + .11 * alert + .028 * Math.cos(foe.age * 6)), color);
  if (foe.stun) {
    ctx.globalAlpha = foe.stun / .34;
    flare(ctx, 0, 0, size * .65, '#fff0aa');
    ctx.globalAlpha = 1;
  }
  ctx.globalCompositeOperation = 'source-over';
  if (foe.kind === 2) {
    const u = size / 9;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = '#140e21';
      ctx.fillRect((i - 2.5) * u, size * .46, u, u * .34);
      ctx.fillStyle = i < foe.hp ? '#ffcd41' : '#4b3340';
      ctx.fillRect((i - 2.44) * u, size * .46 + .06 * u, .88 * u, u * .22);
    }
  }
  ctx.restore();
}

function swing(ctx, trail, now) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i-1], b = trail[i];
    const fade = Math.max(0, 1 - (now - b.time) / 145);
    const gradient = ctx.createLinearGradient(b.ax, b.ay, b.bx, b.by);
    gradient.addColorStop(0, '#09e8ff06');
    gradient.addColorStop(.93, '#00bdff76');
    gradient.addColorStop(1, '#81faffbd');
    ctx.globalAlpha = fade;
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(a.ax, a.ay);
    ctx.lineTo(b.ax, b.ay);
    ctx.lineTo(b.bx, b.by);
    ctx.lineTo(a.bx, a.by);
    ctx.fill();
    line(ctx, a.bx, a.by, b.bx, b.by, 2, '#c0ffff');
  }
  ctx.restore();
}

function sword(ctx, s, unit, hand, w, h) {
  const g = s.grip, width = Math.max(5, unit * .012);
  const length = Math.hypot(s.bx - s.ax, s.by - s.ay);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.angle);
  ctx.globalCompositeOperation = 'lighter';
  const fog = ctx.createLinearGradient(-width*6, 0, width*6, 0);
  for (const [t, alpha] of [[0,'00'],[.32,'1e'],[.5,'bf'],[.68,'1e'],[1,'00']]) fog.addColorStop(t, '#00aaff' + alpha);
  line(ctx, 0, -g, 0, -g-length, width*12, fog);
  ctx.lineCap = 'round';
  line(ctx, 0, -g, 0, -g-length, width*2.7, '#03baff90');
  line(ctx, 0, -g, 0, -g-length, width*1.65, '#05efff');
  line(ctx, 0, -g, 0, -g-length, width, '#ffffff');
  flare(ctx, 0, -g-length, width*3, '#6dffff');
  ctx.globalCompositeOperation = 'source-over';

  // Cylindrical grip, recessed rings, and emitter. Leave space for the curled fingers.
  ctx.scale(g, g);
  const metal = ctx.createLinearGradient(-.26, 0, .26, 0);
  for (const [t, color] of [[0,'#192543'],[.15,'#556987'],[.27,'#ebfaff'],[.48,'#657292'],
    [.65,'#323757'],[.87,'#0c1123'],[1,'#58b1dc']]) metal.addColorStop(t, color);
  ctx.fillStyle = metal;
  ctx.fillRect(-.18, -.95, .36, 1.98);
  ctx.fillRect(-.22, .84, .44, .23);
  ctx.fillStyle = '#0c1024';
  for (let i = 0; i < 9; i++) ctx.fillRect(-.19, -.46 + .15*i, .38, .11);
  ctx.fillRect(-.25, -.95, .5, .28);
  ctx.fillStyle = metal;
  ctx.fillRect(-.26, -.78, .52, .11);
  ctx.fillRect(-.32, -1.05, .64, .19);
  ctx.fillStyle = '#5cfbff';
  ctx.fillRect(-.31, -.96, .62, .037);
  ctx.fillRect(-.2, .92, .4, .045);
  ctx.fillStyle = '#ff3348';
  ctx.fillRect(-.08, -.62, .13, .11);
  if (hand && s.curled) {
    ctx.save();
    // Occlude the middle of the hilt with the player's own knuckles.
    ctx.beginPath();
    ctx.rect(-.2, -.39, .4, .84);
    ctx.clip();
    ctx.scale(1/g, 1/g);
    ctx.rotate(-s.angle);
    ctx.translate(-s.x, -s.y);
    ctx.drawImage(hand, 0, 0, w, h);
    ctx.restore();
  }
  ctx.globalCompositeOperation = 'lighter';
  flare(ctx, 0, -1.08, .74, '#00c6ff');
  ctx.scale(1, .2);
  flare(ctx, 0, -5.38, 1.25, '#57ffff');
  ctx.restore();
}

function explosion(ctx, e, unit) {
  const t = e.age, {x,y,size,tilt} = e.at, {angle} = e;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (e.type === 'cut') {
    for (const sign of [-1,1]) {
      ctx.save();
      const dx = Math.sin(angle)*unit*t*t*1.25;
      const dy = Math.cos(angle)*unit*t*t*1.25;
      ctx.translate(dx + sign*t*size*.24, dy + sign*t*size*1.13);
      ctx.rotate(sign*t*1.55);
      ctx.globalAlpha = Math.max(0, 1 - t*1.85);
      ctx.beginPath();
      ctx.rect(-size, 0, size*2, sign*size);
      ctx.clip();
      ctx.rotate(-angle);
      drone(ctx, e.kind, size, tilt);
      ctx.rotate(angle);
      line(ctx, -size*.35, 0, size*.35, 0, size*.037, '#ffbe50');
      ctx.restore();
    }
  }
  ctx.globalCompositeOperation = 'lighter';
  if (t < .22) {
    ctx.globalAlpha = 1 - t/.22;
    flare(ctx, 0, 0, size*.9, '#ffa230');
    line(ctx, -size, 0, size, 0, size*.024, '#fffff4');
  }
  for (const spark of e.sparks) {
    if (t > spark.life) continue;
    const px = t*spark.vx, py = t*spark.vy;
    ctx.globalAlpha = 1 - t/spark.life;
    line(ctx, px, py, px+spark.vx*.035, py+spark.vy*.035, spark.width, spark.color);
  }
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = Math.min(1, (.85-t)*4);
  ctx.font = '900 ' + Math.round(Math.max(19, unit*.047)) + 'px Unbounded, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#1c0c2e';
  ctx.fillStyle = '#ffe476';
  const label = ['+'+e.points, x, y - unit * (.08 + .24*t)];
  ctx.strokeText(...label);
  ctx.fillText(...label);
  ctx.restore();
}

export class Scene {
  effects = [];
  flash = 0;
  constructor(canvas) {
    this.ctx = canvas.getContext('2d');
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
    this.unit = Math.min(w, h);
    const dpr = Math.min(devicePixelRatio, 2, 2048 / Math.max(w, h));
    this.ctx.canvas.width = Math.round(dpr*w);
    this.ctx.canvas.height = Math.round(dpr*h);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.effects = [];
    this.flash = 0;
  }

  event(event) {
    if (event.type === 'damage') {
      this.flash = .38;
      return;
    }
    const sparks = Array.from({length:34}, () => {
      const angle = Math.random() * tau + event.angle;
      const speed = this.unit * (.22 + Math.random() * .85);
      return {vx:speed * Math.cos(angle), vy:speed * Math.sin(angle),
        life:.19 + Math.random()*.42, width:1+Math.random()*2.2, color:Math.random()>.4 ? '#ff8424' : '#fffba4'};
    });
    this.effects.push({...event, age:0, sparks});
  }

  paint(battle, dt, now, trail, hand) {
    const {ctx, w, h, unit} = this;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    for (let i = 1; i < 56; i++) {
      const x = w * ((i * .618 + now * .00002) % 1);
      const y = h * (1 - (i * .73 + now * (.00008 + i%5*.000008)) % 1);
      ctx.fillStyle = i%3 ? '#ff9d67a1' : '#65ffff76';
      ctx.fillRect(x, y, 1 + i%3, 1 + i%2);
    }
    for (let i = battle.foes.length - 1; i >= 0; i--) enemy(ctx, battle.foes[i], w, h);
    this.effects = this.effects.filter(e => (e.age += dt) < .85);
    for (const effect of this.effects) explosion(ctx, effect, unit);
    if (trail.length) {
      swing(ctx, trail, now);
      sword(ctx, trail.at(-1), unit, hand, w, h);
    }
    if (this.flash > 0) {
      const red = ctx.createRadialGradient(w/2, h/2, unit*.18, w/2, h/2, Math.hypot(w,h)*.54);
      red.addColorStop(0, '#ff243100');
      red.addColorStop(1, '#ff1229');
      ctx.globalAlpha = this.flash*2.5;
      ctx.fillStyle = red;
      ctx.fillRect(0, 0, w, h);
      this.flash -= dt;
    }
    ctx.restore();
  }
}
