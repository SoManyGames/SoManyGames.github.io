// Metres, seconds, positive Y up. The pen adds samples only ahead of the front wheel.
export const step = 1 / 120, spacing = .075, lead = 3.15, limit = 2.8;
export const radius = .34, axle = .72, extension = .39, gateWidth = 1.65;
const gravity = 9.81, spring = 52, travel = .255, inertia = .46, maxSlope = .62;
export const restingHeight = radius + extension - gravity / (2 * spring);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function inclination(angle, fullTilt, filter, dt) {
  // Leave a small dead zone for face landmark noise at rest.
  const neutral = 1;
  if (filter) angle = filter.direction(angle, dt, neutral);
  const fraction = clamp((Math.abs(angle) - neutral) / (fullTilt - neutral), 0, 1);
  return fraction ? Math.sign(angle) * fraction : 0;
}

export function ride(random = Math.random, free = false) {
  const bike = {
    x: 0, y: restingHeight,
    vx: 4.65, vy: 0, pitch: 0, spin: 0, contact: true,
    wheels: [-axle, axle].map(x => ({ x, y: radius, rotation: 0, rate: 0, grounded: true }))
  };
  const first = -160;
  const path = { first, heights: Array(Math.round(lead / spacing) - first + 1).fill(0), slope: 0 };
  const game = {
    bike, path, random, time: 0, hearts: 3, collected: 0, boost: 0, shield: false,
    free, cameraY: 0, cursor: 0, grade: 0,
    invincible: 0, objects: [], next: 12.5, index: 0, ground: true
  };
  populate(game);
  return game;
}

// Both head pitch and fingertip height provide a signed fraction in [-1, 1].
// Preserve the fine control near neutral. The last part of the gesture
// moves the pen into the scrolling part of the screen.
export function gestureHeight(fraction) {
  const outer = clamp((Math.abs(fraction) - .72) / .28, 0, 1);
  return 2.8 * fraction + Math.sign(fraction) * 2.3 * outer * outer;
}

// In the middle, holding the pen still draws a level line. Near either edge
// the viewport travels with the pen, in metres per metre of forward motion.
export function scrollGrade(offset) {
  const t = clamp((Math.abs(offset) - 2.25) / 1.9, 0, 1);
  return Math.sign(offset) * .68 * t * t * (3 - 2 * t);
}

export function cursorHeight(g, input) {
  return input.offset == null ? g.cursor : g.cameraY + input.offset;
}

function freeStroke(g, input, dx) {
  if (input.offset != null) {
    g.grade = scrollGrade(input.offset);
    g.cameraY += g.grade * dx;
    g.cursor = cursorHeight(g, input);
  } else {
    // Buttons move the pen in world space. On release the camera can finish
    // catching up without changing the level of the road.
    g.grade = typeof input === 'number' ? input * maxSlope : 0;
    g.cursor = input.height ?? g.cursor + g.grade * dx;
    g.cameraY += scrollGrade(g.cursor - g.cameraY) * dx;
  }
  return { height: g.cursor, grade: g.grade, time: input.time };
}

export function surface(path, x) {
  const u = clamp(x / spacing - path.first, 0, path.heights.length - 1);
  const i = Math.min(Math.floor(u), path.heights.length - 2);
  const a = path.heights[i], b = path.heights[i + 1];
  return { y: a + (b - a) * (u - i), slope: (b - a) / spacing };
}

export function pen(path) {
  return { x: (path.first + path.heights.length - 1) * spacing, y: path.heights.at(-1), slope: path.slope };
}

function draw(path, end, input) {
  let { x, y, slope } = pen(path);
  if (input.height != null) {
    // Both gestures write the actual height of every new point. Neither sets a slope.
    path.direct = true;
    slope = 0;
    const previous = path.heights.length - 1;
    while (x < end) {
      x += spacing;
      path.heights.push(input.height + (input.grade || 0) * (x - end));
    }
    // Physics can run several times between two camera frames. Connect the
    // measured points across just that interval, leaving both endpoints intact.
    const last = path.heights.length - 1;
    if (input.time != null && input.time !== path.sampleTime && last > previous) {
      const start = path.sampleTime == null ? last : path.sampleIndex - path.first;
      if (last - start > 1 && last - start <= 8 && input.time - path.sampleTime <= 120) {
        const from = path.heights[start], height = path.heights[last];
        for (let i = start + 1; i < last; i++) {
          path.heights[i] = from + (height - from) * (i - start) / (last - start);
        }
      }
      path.sampleIndex = path.first + last;
      path.sampleTime = input.time;
    }
  } else {
    path.sampleTime = undefined;
    const target = maxSlope * clamp(input, -1, 1);
    while (x < end) {
      const goal = target * clamp((limit - Math.sign(target) * y) / .85, 0, 1);
      slope += clamp((goal - slope) * .16, -.038, .038);
      if (Math.abs(slope) < .001) slope = 0;
      y = clamp(y + spacing * slope, -limit, limit);
      path.heights.push(y);
      x += spacing;
    }
  }
  path.slope = slope;
  if (end - path.first * spacing > 24) {
    path.heights.splice(0, 80);
    path.first += 80;
  }
}

export function projection(path, input) {
  const tip = pen(path);
  const ahead = { first: path.first + path.heights.length - 1, heights: [tip.y], slope: tip.slope };
  draw(ahead, tip.x + 4.4, input);
  return ahead.heights;
}

// The shock absorbers move along the local vertical of the frame. Measure the
// clearance of a round tyre along the terrain normal, not just at its bottom.
function suspension(b, path, i) {
  const c = Math.cos(b.pitch), s = Math.sin(b.pitch), fork = i ? axle : -axle;
  const x = b.x + c * fork + s * extension, y = b.y + s * fork - c * extension;
  const road = surface(path, x);
  if (path.direct) {
    // Camera samples can form tiny steps. Use the tyre footprint for the
    // contact normal while keeping the contact height on the actual stroke.
    const rise = surface(path, x + radius).y - surface(path, x - radius).y;
    road.slope = clamp(rise / (2 * radius), -.8, .8);
  }
  const norm = Math.hypot(1, road.slope);
  const nx = -road.slope / norm, ny = 1 / norm;
  const alignment = Math.max(.45, c * ny - s * nx);
  const depth = (radius - (y - road.y) * ny) / alignment;
  const compression = clamp(depth, 0, travel);
  const rx = x - b.x - s * compression, ry = y - b.y + c * compression;
  const moment = rx * ny - ry * nx;
  const velocity = (b.vx * nx + b.vy * ny + b.spin * moment) / alignment;
  const force = depth > 0 ? Math.max(0, spring * compression - 7.4 * velocity) : 0;
  return { nx, ny, moment, force, rx, ry, depth };
}

// A hard landing may use up the suspension travel. Transfer the remaining
// impulse to the frame at the axle, so the wheel cannot pass through the tank.
function bumpStop(b, path, i) {
  const { nx, ny, moment, depth } = suspension(b, path, i);
  if (depth <= travel) return;
  const mass = 1 / (1 + moment * moment / inertia);
  const impulse = Math.max(0, -(b.vx * nx + b.vy * ny + b.spin * moment)) * mass;
  b.vx += nx * impulse;
  b.vy += ny * impulse;
  b.spin += moment * impulse / inertia;
  const correction = (depth - travel) * mass;
  b.y += correction * ny;
  b.pitch += correction * moment / inertia;
  if (path.direct) b.pitch = clamp(b.pitch, -.96, .96);
}

function move(b, path, boost) {
  let ax = 0, ay = -gravity, torque = 0, load = 0;
  let tx = 1, ty = 0;
  for (let i = 0; i < 2; i++) {
    const { nx, ny, force, moment } = suspension(b, path, i);
    ax += nx * force;
    ay += ny * force;
    torque += moment * force;
    if (force > 0 && !load) { tx = ny; ty = -nx }
    load += force;
  }
  // Traction vanishes in flight. Hill starts and braking transfer weight.
  if (load) {
    const cruise = 5.25 + 1.6 * Math.min(1, b.x / 480) + (boost ? 1.45 : 0);
    const drive = clamp((cruise - (b.vx * tx + b.vy * ty)) * 4 + gravity * ty * .72,
      -Math.min(7, load * .65), Math.min(9, load * .95));
    ax += drive * tx;
    ay += drive * ty;
    torque += .36 * drive;
  } else {
    // The rider shifts forward in the air to bring the front wheel down.
    torque -= b.pitch * 2.3 + .24;
  }
  b.spin += (torque / inertia - b.spin * (load ? 1.6 : 3.5)) * step;
  b.pitch = clamp(b.pitch + b.spin * step, -.96, .96);
  // On a long descent gravity can exceed engine braking. Air resistance
  // limits the downhill speed without reducing the course's vertical range.
  if (path.direct) ax -= .8 * b.vx * Math.max(0, b.vx - 8);
  b.vx += ax * step;
  b.vy += ay * step;
  b.x += b.vx * step;
  b.y += b.vy * step;
  bumpStop(b, path, 0);
  bumpStop(b, path, 1);
  // Keep the motor pulling when a sudden change of height draws a vertical step.
  if (path.direct) b.vx = Math.max(2.5, b.vx);
  b.contact = false;
  for (let i = 0; i < 2; i++) {
    const w = b.wheels[i];
    const { rx, ry, depth, ny } = suspension(b, path, i);
    w.x = b.x + rx;
    // At full compression the remaining travel is taken up by the tyre.
    w.y = b.y + ry + Math.max(0, depth - travel) * ny;
    w.grounded = depth > 0;
    b.contact ||= w.grounded;
    if (w.grounded) w.rate = Math.hypot(b.vx, b.vy) / radius;
    w.rotation += w.rate * step;
  }
}

// Place a pickup on the safe side of each obstacle. Keep the first pair
// predictable, then vary both the clearance and the distance between gates.
function populate(g) {
  while (g.next < g.bike.x + (g.free ? 25 : 48)) {
    const x = g.next;
    const scrolling = g.free && Math.abs(g.grade) > .005;
    const up = scrolling ? g.grade > 0 : g.ground;
    const difficulty = Math.min(1, g.index / 18);
    const height = g.index < 2 ? .4 : .3 + g.random() * (.65 + difficulty * .6);
    // Choose world coordinates once. Already visible obstacles never track
    // the rider when the direction changes.
    const predicted = g.cursor + g.grade * (x - 1.8 - g.bike.x - lead);
    const edge = scrolling ? predicted + (up ? -1 : 2.55) : g.cameraY + (up ? height : 1.6 - height);
    const kind = g.index % 5 === 2 ? 'shield' : 'bolt';
    g.objects.push({ kind, x: x - 1.8, y: edge + (up ? 1.78 : -1.78) },
      { kind: 'gate', x, edge, up, length: g.free ? 2.35 + difficulty * .85 : Infinity });
    g.next += 13.7 + g.random() * 2.8 - difficulty * 2.4;
    g.index++;
    if (g.index < 3 || g.random() < .76) g.ground = !up;
  }
}

function touches(item, x, y, r) {
  if (item.kind !== 'gate') return Math.hypot(item.x - x, item.y - y) < r + .42;
  const dx = Math.max(0, Math.abs(x - item.x) - gateWidth / 2);
  const outward = item.up ? y - item.edge : item.edge - y;
  const dy = Math.max(0, outward, -outward - (item.length ?? Infinity));
  return dx * dx + dy * dy < r * r;
}

function hit(item, b) {
  const c = Math.cos(b.pitch), s = Math.sin(b.pitch);
  return b.wheels.some(w => touches(item, w.x, w.y, radius * .94))
    || touches(item, b.x, b.y, .37)
    || touches(item, b.x - .2 * c - .35 * s, b.y - .2 * s + .35 * c, .29)
    || touches(item, b.x + .14 * c - .76 * s, b.y + .14 * s + .76 * c, .235);
}

export function advance(g, input) {
  if (!g.hearts) return;
  g.time += step;
  g.boost = Math.max(0, g.boost - step);
  g.invincible = Math.max(0, g.invincible - step);
  const b = g.bike;
  const oldX = b.x;
  move(b, g.path, g.boost > 0);
  draw(g.path, b.x + lead, g.free ? freeStroke(g, input, b.x - oldX) : input);
  populate(g);
  while (g.objects[0].x < b.x - 16) g.objects.shift();
  for (const item of g.objects) {
    if (item.used || item.x < b.x - 2 || item.x > b.x + 2 || !hit(item, b)) continue;
    item.used = true;
    if (item.kind !== 'gate') {
      g.collected++;
      if (item.kind === 'bolt') g.boost = 2.3;
      else g.shield = true;
      return item.kind;
    }
    if (g.invincible) continue;
    g.invincible = 1.25;
    if (g.shield) { g.shield = false; return 'block' }
    g.hearts--;
    g.boost = 0;
    b.vx *= .68;
    return 'crash';
  }
}
