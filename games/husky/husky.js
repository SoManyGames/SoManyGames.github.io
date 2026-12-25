import * as T from '../face-racing/vendor/three.module.min.js';

const { PI, sin, cos, abs, max, pow } = Math;
const V = T.Vector3;
const snow = 0xfffcf4, coat = 0x242638, black = 0x12101e;
const sphere = new T.SphereGeometry(1, 28, 20);
const materials = new Map();

function group(parent, x = 0, y = 0, z = 0) {
  const part = new T.Group();
  parent.add(part);
  part.position.set(x, y, z);
  return part;
}

function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  if (typeof material === 'number') {
    if (!materials.has(material)) {
      materials.set(material, new T.MeshStandardMaterial({ color: material, roughness: .8 }));
    }
    material = materials.get(material);
  }
  const part = new T.Mesh(geometry, material);
  parent.add(part);
  part.position.set(x, y, z);
  return part;
}

function oval(parent, color, x, y, z, w, h = w, d = w) {
  const part = mesh(parent, sphere, color, x, y, z);
  part.scale.set(w, h, d);
  return part;
}

function line(parent, color, radius, ...points) {
  const curve = new T.CatmullRomCurve3(points.map(p => new V(...p)));
  return mesh(parent, new T.TubeGeometry(curve, 14, radius, 8), color);
}

// Sample coat markings in sphere UV space so fine details survive a low mesh density.
function coatMap(mark, width) {
  const height = width / 2;
  const pixels = new Uint8Array(width * height * 4);
  let k = 0;
  for (let j = 0; j < height; j++) {
    const theta = PI * (1 - (j+.5)/height);
    for (let i = 0; i < width; i++) {
      const phi = 2*PI*(i+.5)/width;
      const rgb = mark(-cos(phi)*sin(theta),cos(theta),sin(phi)*sin(theta));
      pixels[k++] = rgb >> 16;
      pixels[k++] = rgb >> 8;
      pixels[k++] = rgb;
      pixels[k++] = 255;
    }
  }
  const map = new T.DataTexture(pixels, width, height);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

function sculpt(parent, shape, mark, width = 512) {
  const geometry = new T.SphereGeometry(1, 64, 48);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const p = new V().fromBufferAttribute(position, i);
    shape(p);
    position.setXYZ(i, p.x, p.y, p.z);
  }
  geometry.computeVertexNormals();
  return mesh(parent, geometry, typeof mark === 'number' ? mark :
    new T.MeshStandardMaterial({ map:coatMap(mark,width), roughness:.88 }));
}

function ear(parent, side) {
  const pivot = group(parent, side * .52, .43, -.08);
  const shell = sculpt(pivot, p => {
    const { x, y, z } = p;
    const taper = 1 - .63 * y;
    p.set(x * .272 * taper + side * y * .065, y * .448, z * .178 * taper - .045 * y);
  }, (x,y,z) => {
    if (z > .79 && y > -.56 && y < .63) return y < -.33 + .07*cos(x*28) ? 0xfadecf : 0xf8939d;
    if (z > .58 && y < .8) return 0xffecd9;
    return coat;
  });
  shell.position.y = .27;
  pivot.rotation.y = side * .24;
  return pivot;
}

function face(head) {
  sculpt(head, p => {
    const { x, y, z } = p;
    const cheek = Math.exp(-((y + .24) ** 2) * 10);
    p.set(x * (.845 + .055 * cheek), y * .765, z * .735);
  }, (x,y,z) => {
    const a = abs(x);
    const blaze = a < .14 * (1 - y) && y < .83;
    const mask = y < .62 - 4.2 * (a - .404) ** 2 && a < .79;
    if (z > .18 && (mask || blaze || y < -.12 + .08 * cos(6 * x))) {
      return snow;
    }
    return y < -.19 || z < .1 && y < .39 ? 0x35384d : coat;
  }, 1024);

  const ears = [], eyes = [];
  const light = new T.MeshBasicMaterial({ color: 0xffffff });
  const gloss = new T.MeshStandardMaterial({ color: 0x100f1c, roughness: .23 });
  for (const s of [-1, 1]) {
    ears.push(ear(head, s));
    const eye = group(head, s * .339, .056, .657);
    eye.rotation.y = s * .33;
    const open = group(eye);
    oval(open, black, 0, 0, 0, .173, .198, .09);
    oval(open, 0x209eda, 0, -.009, .018, .15, .175, .09);
    oval(open, 0x73edff, 0, -.048, .052, .13, .128, .06);
    oval(open, gloss, -s * .012, .012, .077, .117, .144, .068);
    oval(open, light, -.046, .069, .14, .048, .048, .013);
    oval(open, light, .05, -.042, .143, .019, .019, .008);
    const closed = line(eye, black, .025, [-.137, -.04, .063], [0, .027, .08], [.137, -.04, .063]);
    eyes.push({ open, closed });
    oval(eye, 0x3a3346, 0, .266, -.046, .106, .036, .038).rotation.z = -s * .18;
    oval(eye, 0xffb5ad, s * .123, -.196, -.007, .112, .046, .033);
    oval(head, 0xd7d8e6, s * .294, .515, .475, .104, .042, .038).rotation.z = s * .18;
  }
  oval(head, 0x38212f, 0, -.345, .665, .271, .192, .105);
  const tongue = oval(head, 0xff6280, 0, -.438, .76, .136, .122, .06);
  for (const s of [-1, 1]) {
    oval(head, snow, s * .117, -.213, .733, .214, .146, .187);
    for (const [x, y] of [[.135,-.237],[.192,-.209],[.185,-.263]]) {
      oval(head, 0xaa9eaa, s * x, y, .909 - (x - .135) * .17, .013);
    }
  }
  const nose = sculpt(head, p => {
    p.x *= .167 * (1 + p.y * .28);
    p.y *= .107;
    p.z *= .098;
  }, black);
  nose.material = gloss;
  nose.position.set(0, -.128, .896);
  oval(head, 0x766e7b, -.043, -.083, .978, .041, .013, .009);
  for (const s of [-1, 1]) oval(head, 0x080714, .09 * s, -.137, .973, .029, .019, .014);
  return (beat, pet, held) => {
    const blink = Math.min(1, abs((beat + 2.2) % 6.7 - 3.35) * 10);
    for (const [i, eye] of eyes.entries()) {
      eye.open.visible = pet < .38;
      eye.closed.visible = !eye.open.visible;
      eye.open.scale.y = max(.035, blink);
      ears[i].rotation.z = (i ? -1 : 1) * (.165 + .1 * sin(beat * 2 * PI + i) + .61 * pet + .35 * held);
    }
    tongue.scale.y = .125 + .023 * sin(beat * PI * 2) + .04 * pet;
  };
}

function collar(body) {
  const band = mesh(body, new T.TorusGeometry(.426, .088, 14, 52), 0xff2545, 0, .55, 0);
  band.rotation.x = PI / 2;
  const tag = group(body, 0, .51, .518);
  const gold = new T.MeshStandardMaterial({ color: 0xffb219, roughness: .31, metalness: .22 });
  oval(tag, gold, 0, -.118, 0, .156, .156, .053);
  mesh(tag, new T.TorusGeometry(.137, .016, 10, 32), 0xffdf50, 0, -.118, .022);
  oval(tag, 0x964322, 0, -.141, .054, .061, .044, .008);
  for (let i = -1; i <= 1; i++) oval(tag, 0x964322, i*.062, -.063+i*i*.02, .049, .022, .027, .007);
  return tag;
}

const up = new V(0, 1, 0);
function segment(part, a, b, overlap) {
  const direction = b.clone().sub(a);
  part.position.lerpVectors(a, b, .5);
  part.scale.y = direction.length() / 2 + overlap;
  part.quaternion.setFromUnitVectors(up, direction.normalize());
}

function limb(parent, side, arm) {
  const upper = oval(parent, arm ? 0x373a52 : coat, 0, 0, 0, arm ? .171 : .227);
  const lower = oval(parent, 0xe4e4f0, 0, 0, 0, arm ? .148 : .16);
  const paw = group(parent);
  oval(paw, snow, 0, 0, 0, .198, arm ? .196 : .132, .18);
  for (let i = -1; i <= 1; i++) {
    if (arm) {
      oval(paw, snow, i * .121, .137 - i*i*.04, .02, .087, .108, .113);
      oval(paw, 0xff99a0, i * .115, .147 - i*i*.04, .122, .046, .053, .021);
    } else {
      oval(paw, snow, i * .119, -.027, .114 - i*i*.02, .093, .105, .135);
    }
  }
  if (arm) oval(paw, 0xfb838f, 0, -.04, .169, .099, .078, .028);
  return (a, joint, b, angle, pitch) => {
    segment(upper, a, joint, arm ? .113 : .14);
    segment(lower, joint, b, .105);
    paw.position.copy(b);
    paw.rotation.set(pitch, side * .19, angle);
  };
}

function makeTail(body) {
  const tail = group(body, 0, -.38, -.32);
  const points = [[0,0,0],[-.26,.08,-.32],[-.64,.35,-.52],[-.76,.7,-.49],[-.59,.879,-.42],[-.38,.912,-.4]];
  const path = new T.CatmullRomCurve3(points.map(p => new V(...p)));
  const geo = new T.TubeGeometry(path, 40, 1, 16);
  const pos = geo.attributes.position;
  const colors = [];
  for (let i = 0; i < pos.count; i++) {
    const u = geo.attributes.uv.getX(i);
    const center = path.getPointAt(u);
    const p = new V().fromBufferAttribute(pos, i).lerp(center, 1 - (.12 + .133*sin(PI*u)) * Math.min(1,(1-u)*4));
    pos.setXYZ(i, p.x, p.y, p.z);
    colors.push(...new T.Color(u > .66 ? snow : 0x464963).toArray());
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  mesh(tail, geo, new T.MeshStandardMaterial({ vertexColors:true }));
  return tail;
}

function shadow(parent) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64,64,0,64,64,64);
  g.addColorStop(0, '#160b2cba');
  g.addColorStop(.52, '#160b2c60');
  g.addColorStop(1, '#160b2c00');
  ctx.fillStyle = g;
  ctx.fillRect(0,0,128,128);
  const shade = mesh(parent, new T.PlaneGeometry(2.65, 1.65), new T.MeshBasicMaterial({
    map: new T.CanvasTexture(c), transparent:true, depthWrite:false
  }));
  shade.rotation.x = -PI/2;
  return shade;
}

export function makeHusky() {
  const root = new T.Group();
  const shade = shadow(root);
  const dancer = group(root);
  const body = group(dancer);
  sculpt(body, p => {
    const { x, y, z } = p;
    const curve = 1 + .07 * y + .035 * cos(6 * y);
    p.set(x * .49 * curve, y * .88, z * .415 * curve);
  }, (x,y,z) => {
    return z > .29 && abs(x) < .75 + .095*cos(y*6) ? snow : coat;
  });
  const tag = collar(body);
  const tail = makeTail(body);
  const head = group(body, 0, 1.196, .05);
  const expression = face(head);
  const sides = [-1,1].map(s => ({ s, arm:limb(dancer,s,true), leg:limb(dancer,s,false) }));
  const point = (x,y,z) => new V(x,y,z).applyMatrix4(body.matrix);

  function animate(beat, style, { pet, held, jump, lift, look, tilt }) {
    const groove = (1 - held) * (1 - pet * .68);
    const step = sin(PI * beat), wave = sin(PI * beat / 2), pulse = cos(2 * PI * beat);
    // Eight counts: two side kicks, then a wide stance with paws on hips.
    const kick = style === 0 ? pow(max(0, sin(PI * (beat % 8) / 2)), 2) * groove : 0;
    const lead = beat % 8 < 4 ? -1 : 1;
    const rock = style === 0 ? lead * (1 - kick) * wave : step;
    const twist = style === 2 ? .54 * wave : -.21 * rock;
    const bob = (.074 - .074 * pulse) * groove;
    const hop = style === 2 ? .36 * max(0, -pulse) * groove : 0;
    const air = hop + jump * .55 + lift;
    dancer.position.y = air;
    dancer.rotation.y = style === 2 ? 2 * PI * T.MathUtils.smootherstep(beat % 8, 5.5, 7.5) : 0;
    shade.material.opacity = 1 - Math.min(.84, air * .84);
    shade.scale.setScalar(1 - Math.min(.32, air * .3));
    body.position.set((.127 * rock - lead * kick * .11) * groove, 1.435 + bob + .117 * kick, 0);
    body.rotation.set(-.05 - .083 * pulse * groove, twist * groove,
      (-.31 * rock + lead * kick * .22) * groove + held * look * .14);
    body.updateMatrix();
    head.rotation.set(-.1 + .08 * pulse * groove - .19 * pet - tilt,
      (.45 * rock - .24 * lead * kick) * groove + look * .32, .16 * step * groove - .23 * pet);
    tag.rotation.z = .28 * sin(PI * beat - .35);
    tail.rotation.set(.16 * step, .4 + .45 * sin(PI * beat * (pet > .1 ? 4 : 2)), -.2);
    expression(beat, pet, held);

    for (const {s, arm, leg} of sides) {
      const high = kick * (lead === s ? 1 : 0);
      const foot = new V(s * (.51 + high * .76 - .35 * kick + .27 * high - held * .27),
        .135 + high * 1.28 + (style === 1 ? .33 * max(0, s * step) * groove : 0), .106 + .21 * high);
      const hip = point(s * .222, -.48, 0);
      const knee = hip.clone().lerp(foot, .49);
      knee.x += s * (.107 + .1 * high);
      knee.z += .17 + .09 * pulse * groove;
      knee.y += .226 * high;
      leg(hip, knee, foot, -s * (.98 * high + held * .13), -high * .65);
      const shoulder = point(s * .41, .322, 0);
      const raise = style === 0 ? kick : style === 1 ? .5 + s * step * .47 : .82 + .16 * pulse;
      const reach = Math.min(1, raise * groove + jump + pet * .6);
      const elbow = point(s * (.81 + .19 * reach - .26 * held), -.036 + .48 * reach, .015);
      const hand = point(s * (.453 + .823 * reach + .08 * held),
        -.205 + 1.099 * reach - .285 * held, .352 - .163 * reach);
      arm(shoulder, elbow, hand, s * (.97 - 1.32 * reach), -.35 + .6 * reach);
    }
  }
  return { root, head, body, animate };
}
