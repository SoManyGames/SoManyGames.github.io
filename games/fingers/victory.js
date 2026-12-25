import { cue } from './sound.js?v=8';

const result = document.getElementById('result');
const panel = result.parentElement;
const bar = document.getElementById('countdown');
const seconds = document.getElementById('seconds');
const canvas = document.getElementById('confetti');
const ctx = canvas.getContext('2d');
const stars = [...result.querySelectorAll('.prizes svg')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const palette = ['#ff4e98', '#6c39ff', '#19dcba', '#ffc823', '#bbef32', '#ff8847'];
const order = [0, 2, 1]; // Save the biggest star for the last beat.
const labels = document.querySelectorAll('#headline, #activeLevel, .summary');
const particles = [];
let beat, width, height;

function resize() {
  width = canvas.clientWidth;
  height = canvas.clientHeight;
  const scale = Math.min(1.5, window.devicePixelRatio || 1);
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}

function burst(star, time) {
  const box = star.getBoundingClientRect();
  const top = canvas.getBoundingClientRect().top;
  const x = box.left + box.width / 2;
  const y = box.top - top + box.height / 2;
  for (let i = 0; i < 16; i++) {
    const angle = Math.PI * 2 * (i + Math.random()) / 16;
    const speed = box.width * (1.7 + Math.random() * 2);
    particles.push({
      time, x, y, vx: speed * Math.cos(angle), vy: speed * Math.sin(angle),
      life: .45 + Math.random() * .35, size: 4 + Math.random() * 6,
      color: i % 2 ? '#fff' : '#fff248', glint: true
    });
  }
}

function cannons(time) {
  const speed = Math.min(width, height * 1.4);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 56; i++) {
      particles.push({
        time: time + Math.random() * 360, x: side < 0 ? width : 0, y: height * .78,
        vx: side * speed * (.12 + Math.random() * .8),
        vy: -height * (1.15 + Math.random() * .84),
        life: 1.4 + Math.random() * 1.1, size: 4 + Math.random() * 5,
        color: palette[i % palette.length], spin: Math.random() * 16 - 8
      });
    }
  }
}

function paint(time) {
  if (width !== canvas.clientWidth || height !== canvas.clientHeight) resize();
  ctx.clearRect(0, 0, width, height);
  const top = canvas.getBoundingClientRect().top;
  const protectedAreas = Array.from(labels, el => el.getBoundingClientRect());
  for (const p of particles) {
    const t = (time - p.time) / 1000;
    if (t <= 0 || t >= p.life) continue;
    const age = t / p.life;
    const x = p.x + p.vx * (1 - Math.exp(-1.3 * t)) / 1.3;
    const y = p.y + p.vy * t + height * (p.glint ? .3 : .98) * t * t;
    if (y > height + 20) continue;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = p.color;
    const overText = protectedAreas.some(r => x >= r.left && x <= r.right && y + top >= r.top && y + top <= r.bottom);
    ctx.globalAlpha = Math.min(1, (1 - age) * 3) * (overText ? .12 : 1);
    if (p.glint) {
      const r = p.size * Math.sin(Math.PI * age);
      ctx.rotate(age);
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.quadraticCurveTo(0, 0, r, 0);
      ctx.quadraticCurveTo(0, 0, 0, r);
      ctx.quadraticCurveTo(0, 0, -r, 0);
      ctx.quadraticCurveTo(0, 0, 0, -r);
      ctx.fill();
    } else {
      ctx.rotate(p.spin * t);
      ctx.scale(Math.cos(t * 11 + p.spin), 1);
      ctx.fillRect(-p.size / 2, -p.size, p.size, p.size * 2);
    }
    ctx.restore();
  }
}

export function showVictory(duration) {
  beat = 0;
  panel.classList.remove('arrival');
  if (ctx && !reduced.matches) {
    canvas.hidden = false;
    resize();
  }
  bar.style.transform = 'scaleX(1)';
  seconds.textContent = String(Math.ceil(duration / 1000));
}

export function celebrate(elapsed, duration) {
  const remaining = duration - elapsed;
  const count = String(Math.ceil(remaining / 1000));
  if (seconds.textContent !== count) seconds.textContent = count;
  bar.style.transform = 'scaleX(' + remaining / duration + ')';
  if (remaining <= 240) result.classList.add('leaving');
  while (beat < stars.length && elapsed >= 100 + beat * 300) {
    const star = stars[order[beat]];
    beat++;
    cue('star' + beat);
    if (!canvas.hidden) {
      burst(star, elapsed);
      if (beat === 3) cannons(elapsed);
    }
    star.classList.add('lit');
  }
  if (!canvas.hidden) paint(elapsed);
}

export function clearCelebration() {
  result.classList.remove('leaving');
  panel.classList.toggle('arrival', !result.hidden);
  for (const star of stars) star.classList.remove('lit');
  particles.length = 0;
  canvas.hidden = true;
  canvas.width = canvas.height = 0;
}
