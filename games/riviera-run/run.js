import {follow} from '../head-control.js?v=2';

// Distances in metres, lateral coordinates in lane widths, time in seconds.
export const laneWidth = 2.55, roof = 2.55, ramp = 6, car = 12;
const jumpTime = .74, height = 1.95, gravity = 8 * height / jumpTime ** 2;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lanes = [-1, 0, 1];

export function newRun(random = Math.random) {
  const g = {
    time: 0, distance: 0, speed: 10, hearts: 3, coins: 0, safe: 0, shake: 0,
    x: 0, lane: 0, from: 0, shift: 1, lean: 0, turn: 0, y: 0, vy: 0, grounded: true,
    floor: 0, slide: 0, land: 0, stride: 0, items: [], events: [],
    random, row: 0, next: 24, route: 0, last: '', buffer: 0
  };
  fill(g);
  return g;
}

export const score = g => Math.floor(g.distance) + g.coins * 5;
function add(g, kind, lane, at, y = 0) {
  g.items.push({kind, lane, at, y});
}

function fill(g) {
  // The gold trail marks one guaranteed route. The next decision is never
  // more than one lane away and is spaced from the END of the previous row.
  while (g.next < g.distance + 104) {
    const n = g.row++, at = g.next, rand = g.random;
    const opening = ['jump', 'slide', 'dodge', 'ramp', 'jump', 'slide'];
    const types = ['jump','slide','dodge','ramp','jump','slide','dodge'];
    let kind = opening[n] || types[Math.floor(rand()*types.length)];
    if (kind === g.last && (kind === 'ramp' || kind === 'dodge')) kind = 'jump';
    const old = g.route;
    if (kind === 'dodge' || n > 4 && rand() < .36) {
      g.route += old === 0 ? (rand() > .5 ? 1 : -1) : -old;
    }
    const path = g.route, end = kind === 'ramp' ? car + ramp : kind === 'dodge' ? car : 0;
    for (const lane of lanes) {
      if (lane === path) {
        if (kind !== 'dodge') add(g, kind, lane, at);
      } else if (kind === 'dodge' && lane === old) add(g, 'tram', lane, at);
      else if (n >= 3 && rand() < Math.min(.76, n*.063)) {
        const other = kind === 'slide' ? 'jump' : 'slide';
        add(g, end && rand() < .6 ? 'tram' : other, lane, at);
      }
    }
    const span = g.speed * jumpTime / 2;
    for (let d = -8; d <= end + 4; d += 2) {
      let y = .88;
      if (kind === 'jump') y += height * Math.max(0, 1 - (d/span)**2);
      if (kind === 'slide' && Math.abs(d) < 3) y = .46;
      if (kind === 'ramp') y += roof * clamp(d/ramp,0,1);
      add(g, 'coin', path, at + d, y);
    }
    g.last = kind;
    g.next += end + (n < 3 ? 22 : Math.max(15, 20 - n*.27) + rand()*3)
      + (kind === 'ramp' ? 7 : 0) + (path !== old && n > 5 ? 2 : 0);
  }
}

export function command(g, key) {
  if (g.hearts <= 0) return;
  if (key === 'left' || key === 'right') {
    const lane = clamp(g.lane + (key === 'right' ? 1 : -1), -1, 1);
    if (lane === g.lane) return;
    g.from = g.x;
    g.lane = lane;
    g.shift = 0;
    g.events.push('shift');
  } else if (key === 'up') {
    // Keep a tap just before touchdown without allowing a second jump in flight.
    if (!g.grounded) { if (g.vy < 0) g.buffer = .105; return }
    g.buffer = 0;
    g.slide = 0;
    g.grounded = false;
    g.vy = gravity * jumpTime / 2;
    g.land = 0;
    g.events.push('jump');
  } else if (key === 'down' && g.slide <= .14) {
    g.buffer = 0;
    if (!g.grounded) g.vy = -Math.max(19, g.y * 10);
    g.slide = .7;
    g.events.push('slide');
  }
}

function hit(g, item) {
  if (g.safe > 0 || item.hit) return;
  item.hit = true;
  g.hearts--;
  g.shake = .33;
  g.safe = 1.68;
  g.events.push('hit');
}

function step(g, dt, target) {
  g.time += dt;
  g.speed = 10 + 9 * (1 - Math.exp(-g.time / 65));
  g.distance += dt * g.speed;
  for (const k of ['slide','land','safe','shake','buffer']) g[k] = Math.max(0, g[k] - dt);
  if (target !== null) {
    follow(g,dt,target);
    g.lean = g.turn;
    // Keep a valid starting point if the player switches to manual controls.
    g.lane = Math.round(g.x);
    g.from = g.x;
    g.shift = 0;
  } else {
    g.shift = Math.min(1, g.shift + dt / (.17 * Math.max(1, Math.abs(g.lane - g.from))));
    const u = g.shift;
    g.x = g.from + (g.lane - g.from) * (1 - (1-u)**2 * (1+.85*u));
    g.lean += (clamp((g.lane - g.x)*1.8,-1,1) - g.lean) * (1-Math.exp(-22*dt));
  }

  let floor = 0;
  for (const item of g.items) {
    if (item.kind !== 'tram' && item.kind !== 'ramp') continue;
    const d = g.distance - item.at, slope = item.kind === 'ramp' ? ramp : 0;
    if (d < 0 || d > car + slope || Math.abs(g.x-item.lane) > (target===null ? .49 : .52)) continue;
    const surface = slope ? roof * Math.min(1,d/slope) : roof;
    // A tram hit must not imprison the runner inside its body during immunity.
    if (g.y < surface - .23 && !item.hit) {
      hit(g, item);
      if (!g.hearts) return;
    }
    floor = surface;
  }
  g.floor = floor;
  if (g.grounded && g.y > floor + .15) g.grounded = false;
  if (g.grounded) g.y = floor;
  else {
    g.y += g.vy * dt - .5 * gravity * dt * dt;
    g.vy -= gravity * dt;
    if (g.y <= floor && g.vy <= 0) {
      g.grounded = true;
      g.y = floor;
      g.vy = 0;
      g.land = .16;
      g.events.push('land');
      if (g.buffer > 0) command(g,'up');
    }
  }
  if (g.grounded && !g.slide) {
    const prev = g.stride;
    g.stride += dt * (11.8 + .29 * g.speed);
    if (Math.floor(prev/Math.PI) !== Math.floor(g.stride/Math.PI)) g.events.push('step');
  }
  for (const item of g.items) {
    const d = g.distance - item.at, side = Math.abs(g.x-item.lane);
    if (item.kind === 'coin') {
      if (item.taken || Math.abs(d) > .82 || side > .52) continue;
      if (Math.abs(g.y + (g.slide ? .45 : .95) - item.y) < 1.12) {
        item.taken = true;
        g.coins++;
        g.events.push('coin');
      }
    } else if (item.kind === 'jump' || item.kind === 'slide') {
      if (item.hit || side > (target===null ? .43 : .52) || Math.abs(d) > .38) continue;
      const clears = item.kind === 'jump' ? g.y > .78 : g.slide > 0 && g.y < .38;
      if (!clears) hit(g,item);
    }
  }
}

export function advance(g, dt, target = null) {
  while (dt > 0 && g.hearts > 0) {
    const h = Math.min(dt, 1/120);
    step(g, h, target);
    dt -= h;
  }
  g.items = g.items.filter(i => !i.taken && i.at + (i.kind === 'ramp' ? ramp+car : i.kind === 'tram' ? car : 0) > g.distance-7);
  fill(g);
}
