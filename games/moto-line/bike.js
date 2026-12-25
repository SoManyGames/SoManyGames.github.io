// Side view, in centimetres relative to the sprung frame. Wheel positions come
// from the two shocks. The feet and hands stay planted as the rider crouches.
const ink = '#10212b', white = '#fff8db', red = '#fa401d', orange = '#ff8720', steel = '#819ba0';
const rim = new Path2D();
for (let i = 0; i < 32; i++) {
  const a = i * Math.PI / 16;
  rim.moveTo(32 * Math.cos(a), 32 * Math.sin(a));
  rim.lineTo(34 * Math.cos(a), 34 * Math.sin(a));
}

function wheel(c, x, y, angle, front, boost) {
  function ring(radius, color, width) {
    c.beginPath(); c.arc(0, 0, radius, 0, 2 * Math.PI);
    c.strokeStyle = color; c.lineWidth = width; c.stroke();
  }
  c.save();
  c.translate(x, y); c.rotate(angle);
  ring(28.6, ink, 9.5);
  c.lineWidth = 3.8; c.strokeStyle = ink; c.stroke(rim);
  ring(30, '#394449', 1.15);
  ring(24.6, boost ? '#ecff40' : orange, 2.4);
  ring(22.8, ink, 1.6);
  c.lineWidth = 1.4; c.strokeStyle = ink;
  c.beginPath();
  for (let i = 0; i < 18; i++) {
    c.rotate(Math.PI / 9);
    c.moveTo(0, 23); c.lineTo(i % 2 ? 5 : -5, 0);
  }
  c.stroke();
  c.strokeStyle = white; c.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    c.rotate(Math.PI * 2 / 3);
    c.beginPath(); c.arc(0, 0, 24.5, 0, .45); c.stroke();
  }
  ring(9, ink, 6);
  ring(9, front ? '#c1cebf' : steel, 3.5);
  c.setLineDash([1, 3]); ring(9, ink, 1.5);
  c.restore();
}

export function paintBike(c, b, unit, time, boost) {
  c.save();
  c.rotate(-b.pitch);
  c.scale(unit / 100, unit / 100);
  c.lineCap = c.lineJoin = 'round';
  function shape(color, d, outline = 0) {
    const p = new Path2D(d);
    if (color) { c.fillStyle = color; c.fill(p) }
    if (outline) { c.strokeStyle = ink; c.lineWidth = outline; c.stroke(p) }
  }
  function line(color, width, ...pts) {
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.lineWidth = width; c.strokeStyle = color; c.stroke();
  }
  function disc(x, y, r, color) {
    c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  }
  const wheels = b.wheels.map((w, i) => {
    const dx = (w.x - b.x) * 100, dy = (w.y - b.y) * 100;
    const x = dx * Math.cos(b.pitch) + dy * Math.sin(b.pitch);
    const y = dx * Math.sin(b.pitch) - dy * Math.cos(b.pitch);
    wheel(c, x, y, w.rotation + b.pitch, i, boost);
    return y;
  });
  const [back, front] = wheels;
  const flex = Math.min(7, Math.max(-3, (29 - (back + front) / 2) * .5 + b.spin * 1.3));
  if (boost) {
    shape('#ff6220', 'M-65 -17L-140 -22L-117 -16L-165 -16L-72 -7Z');
    shape('#fffd72', 'M-73 -14L-142 -18L-112 -13L-126 -12L-70 -10Z');
  }
  // Chain, swingarm, shock, engine cradle and pipe.
  line(ink, 3, -73, back - 9, -15, 5, -12, 21, -71, back + 9);
  line(ink, 12, -72, back, -13, 11);
  line(steel, 5, -70, back - 1, -14, 9);
  line(ink, 11, -42, (back + 11) / 2, -24, -15);
  line(orange, 6, -42, (back + 11) / 2, -24, -15);
  for (let i = 0; i < 5; i++) line(ink, 2.6, -31 - i * 2, -10 + i * 4, -22 - i * 2, -7 + i * 4);
  line(ink, 12, -54, -14, -15, 21, 14, 24, 34, -12);
  line('#c4d2cb', 5, -48, -11, -12, 22, 14, 22, 34, -12);
  line(ink, 10, 14, -5, 25, 4, 20, 15, -12, 11, -52, -9);
  line('#da8b43', 4, 14, -5, 24, 4, 20, 14, -14, 10, -52, -9);
  shape(ink, 'M-14 -4L9 -11L24 -4L15 14L9 20L-18 17Z');
  for (let i = 0; i < 4; i++) line(steel, 2, 4, -6 + 4*i, 17, -4 + 4*i);
  disc(-1, 12, 12, ink); disc(-1, 12, 8, steel); disc(-1, 12, 5.5, '#35434b');
  line(ink, 10, -54, -8, -80, -15);
  line(steel, 6, -56, -10, -77, -16);
  // Telescoping fork, triple clamps, front number plate and mudguards.
  line(ink, 10, 39, -33, 72, front);
  line('#fff0c1', 4, 39, -33, 72, front);
  line(ink, 12, 40, -30, 55, -3);
  line(orange, 7, 40, -30, 55, -3);
  line(red, 7, 62, front - 18, 72, front);
  for (const [x, y] of [[-72, back],[72, front]]) { disc(x, y, 5, ink); disc(x, y, 2.5, white) }
  shape(red, 'M44 -14Q77 -27 99 -14L92 -12Q75 -16 53 -4L40 0Z', 3);
  shape(orange, 'M55 -16Q75 -22 92 -16L74 -17L57 -12Z');
  shape(white, 'M39 -32L55 -35L63 -15L49 -13Z', 3);
  shape(red, 'M49 -30L54 -31L58 -20L54 -21Z');
  line(ink, 5, 46, -23, 36, -39, 28, -39);
  shape(red, 'M-85 -25L-29 -19L4 -17L14 -25L36 -24L44 -12L19 2L8 -4L-21 -10L-52 -4L-66 -17Z', 3.5);
  shape(orange, 'M-77 -22L-32 -17L-55 -15ZM12 -21L31 -21L35 -17L14 -16Z');
  shape(white, 'M-61 -14L-21 -13L-32 2L-48 1Z', 2);
  shape(ink, 'M-51 -11L-34 -11L-43 -1L-48 -1L-41 -8L-52 -8Z');
  shape(ink, 'M-61 -24L-16 -23L12 -28L8 -17L-28 -16L-55 -19Z');
  shape(white, 'M1 -13L35 -16L16 -6L23 -12L5 -8Z');
  // Boots, body armour, articulated arms and fluttering scarf.
  const hip = -26 + flex, shoulder = -54 + flex;
  line(ink, 19, -25, hip, 4, -9, -13, 13);
  line('#314e5b', 12, -25, hip, 4, -9);
  line(white, 3.5, -25, hip - 3, -7, -16, -3, -16);
  disc(4, -8, 8, ink); disc(4, -8, 5, red);
  shape(white, 'M-7 -4L2 1L-7 13L-1 18L-3 21L-22 19L-21 13Z', 3);
  line(ink, 3, -13, 5, -8, 8);
  c.save(); c.translate(0, flex);
  shape(red, 'M-34 -29Q-35 -41 -19 -57L-5 -64L8 -54L-5 -34L-19 -21Z', 4);
  shape('#a91d23', 'M-31 -34L-21 -48L-15 -49L-10 -38L-20 -24Z');
  shape(white, 'M-33 -34L-23 -48L-18 -50L-16 -44L-28 -31Z');
  shape(ink, 'M-37 -32Q-35 -52 -19 -60L-16 -55L-30 -30Z');
  line(ink, 12, -8, -56, 9, -68);
  const wave = Math.sin(time * 16) * 3;
  shape('#f83b1c', 'M-3 -63Q-25 -69 -38 '+(-63+wave)+'T-78 -67L-69 -62L-82 -60Q-52 -51 -34 '+(-58+wave)+'T-5 -54Z', 2);
  // Helmet shell, chin guard, visor and reflective goggles.
  shape(white, 'M-7 -65Q-17 -88 2 -98Q22 -108 35 -88L32 -74L38 -64L23 -57L11 -62L2 -60Z', 4);
  shape(red, 'M-7 -82Q-6 -94 9 -97L-1 -85L10 -86L0 -71L-7 -73Z');
  shape(ink, 'M-9 -81L34 -87L32 -74L22 -68L12 -71L8 -77L-8 -74Z');
  shape('#ffbf15', 'M14 -81L32 -84L29 -75L23 -72L17 -74Z');
  shape('#fffdae', 'M18 -81L25 -82L20 -74L17 -76Z');
  shape(red, 'M11 -91L44 -94L30 -85L16 -86Z', 3);
  shape('#b0c1be', 'M-4 -70L10 -73L17 -64L9 -67L3 -63Z');
  line(ink, 2, 25, -64, 32, -66);
  c.restore();
  line(ink, 16, -8, shoulder, 8, -33 + flex, 34, -39);
  line(white, 9, -9, shoulder, 8, -33 + flex);
  line(red, 9, 7, -34 + flex, 29, -39);
  line(orange, 3, 10, -37 + flex, 28, -41);
  disc(-9, shoulder, 8, red); disc(35, -39, 7, ink);
  line(white, 2, 32, -42, 37, -42);
  c.restore();
}
