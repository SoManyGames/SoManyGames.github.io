// Painted once at the viewport resolution. Each ridge wraps at its own speed.
const tau = Math.PI * 2;
export function polygon(c, color, points) {
  c.fillStyle = color;
  c.beginPath(); c.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i+1]);
  c.closePath(); c.fill();
}
function randomSource(seed) {
  return () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
}

function pine(c, x, y, h, color, rand) {
  const w = h * (.115 + .08 * rand());
  c.fillStyle = color;
  c.fillRect(x - h * .016, y - h * .55, h * .032, h * .62);
  for (const sign of [-1, 1]) {
    const points = [x - sign, y - h];
    for (let i = 1; i < 10; i++) {
      const dx = sign * w * i / 9;
      const yy = y - h + h * i / 11;
      points.push(x + dx * (1 + rand() * .28), yy, x + dx * .51, yy - h * .044);
    }
    polygon(c, color, points.concat(x - sign, y - h * .16));
  }
}

function sky(c, w, h, rand) {
  const fill = c.createLinearGradient(0, 0, 0, h * .7);
  for (const [t, color] of [[0,'#52bcca'],[.32,'#ade0d1'],[.63,'#ffdea2'],[1,'#ff9661']]) fill.addColorStop(t, color);
  c.fillStyle = fill; c.fillRect(0, 0, w, h);
  const x = w * .789, y = h * .315, r = Math.min(w * .116, h * .115);
  const glow = c.createRadialGradient(x, y, 0, x, y, r * 3);
  glow.addColorStop(0, '#fffba8'); glow.addColorStop(.4, '#ffef96b8'); glow.addColorStop(1, '#ffe4ad00');
  c.fillStyle = glow; c.fillRect(0, 0, w, h);
  for (const [scale, color] of [[1.45,'#fff6b42f'],[1.2,'#fff8bd48'],[1,'#fffdda']]) {
    c.fillStyle = color; c.beginPath(); c.arc(x, y, r * scale, 0, tau); c.fill();
  }
  for (let i = 0; i < 27; i++) {
    const u = rand() * w, v = (.06 + rand() * .45) * h;
    const length = (.045 + rand() * .23) * w;
    const depth = (.004 + rand() * .021) * h;
    c.fillStyle = i % 2 ? '#fffad595' : '#fff3cc70';
    c.beginPath();
    c.moveTo(u - length, v);
    c.bezierCurveTo(u - length*.6, v - 1, u - length*.57, v - depth, u - length*.37, v - depth*.63);
    c.quadraticCurveTo(u - length*.28, v - depth*1.6, u, v - depth*.32);
    c.lineTo(u + length*.29, v); c.closePath(); c.fill();
    c.fillRect(u - length*.9, v + depth*.26, length * .53, Math.max(.6, depth * .09));
  }
  c.strokeStyle = '#294551'; c.lineWidth = Math.max(1, r * .024);
  for (const [dx,dy,size] of [[-1.6,-.36,.1],[-1.27,-.67,.075],[-1.03,-.31,.056],[-1.94,-.66,.057],[-2.15,-.3,.04]]) {
    const u = x + dx * r, v = y + dy * r, k = r * size;
    c.beginPath(); c.moveTo(u - k, v - .5*k);
    c.quadraticCurveTo(u, v - .5*k, u, v);
    c.quadraticCurveTo(u + .4*k, v - .8*k, u + k, v - .9*k);
    c.stroke();
  }
}

function mountains(c, w, h, rand) {
  const base = h * .735;
  for (let layer = 0; layer < 2; layer++) {
    const peaks = layer ? [[.04,.43],[.176,.33],[.4,.51],[.62,.445],[.872,.365],[1,.49]] :
      [[.08,.38],[.28,.455],[.492,.339],[.725,.41],[.947,.296]];
    const light = layer ? '#e69970' : '#f5bc83';
    const dark = layer ? '#957170' : '#c89782';
    for (const [px, py] of peaks) {
      const seed = Math.floor(rand() * 1e6);
      const height = base - py*h, span = Math.min(.38*w, height*1.46);
      const vertical = .03 * h;
      for (const wrap of [-1,0,1]) {
        const x = (px + wrap)*w, y = py*h;
        if (x + span < 0 || x - span > w) continue;
        const detail = randomSource(seed);
        const ridge = [x, y, x + span*.06, y + height*.22, x + span*.01, y + height*.24,
          x + span*.17, y + height*.5, x + span*.11, y + height*.53, x + span*.33, base];
        for (const side of [-1,1]) {
          const points = [], snow = [x,y];
          for (let i = 1; i <= 23; i++) {
            const t = i / 23;
            const u = x + span*t*side, v = y + height*t + vertical*(detail()-.45);
            points.unshift(u, v);
            if (i <= 7) snow.push(u,v);
          }
          polygon(c, side > 0 ? light : dark, ridge.concat([x+span*side,base], points));
          for (let i = 6; i > 0; i--) {
            snow.push(x + span*side*i/24, y + height*(i/25+.015+detail()*.16));
          }
          polygon(c, side > 0 ? '#fff2bf' : '#f5ceaa', snow);
          for (let i = 0; i < 8; i++) {
            const t = .16+detail()*.44;
            const u = x+side*span*t, v = y+height*(t+detail()*.21);
            polygon(c, side > 0 ? '#b675615b' : '#725d6759',
              [u,v,u+side*span*.14,v+height*.31,u+side*span*.07,v+height*.09]);
          }
        }
      }
    }
  }
  const mist = c.createLinearGradient(0, h * .4, 0, base);
  mist.addColorStop(0, '#ffd68900'); mist.addColorStop(1, '#ffc58f');
  c.fillStyle = mist; c.fillRect(0, h*.4, w, h);
}

function forest(c, w, h, layer, rand) {
  const [base, depth, tree, color, shade] = [
    [.617,.066,.048,'#906f6b','#e19b70'],
    [.702,.075,.09,'#465964','#b0826a'],
    [.814,.096,.165,'#1c414b','#396067'],
    [.97,.094,.245,'#0e2933','#0a1c29']
  ][layer];
  const altitude = x => h * (base - depth * (.75*Math.cos(tau*x/w + layer*.85-2.7)
    + .47*Math.sin(2*tau*x/w + layer*2.7) + .13*Math.sin(5*tau*x/w)));
  const points = [0,h*1.25];
  for (let i = 0; i <= 150; i++) points.push(w*i/150, altitude(w*i/150));
  polygon(c, color, points.concat(w,h*1.25));
  const count = Math.ceil(w / (h*tree*.077));
  for (let i = 0; i < count; i++) {
    const x = w * (i+rand())/count;
    const size = h * tree * (.23 + rand()**2*.79);
    for (const u of [x, x-w, x+w]) {
      if (u + size*.3 >= 0 && u - size*.3 <= w) pine(c,u,altitude(x)+size*.1,size,color,rand);
    }
  }
  const mist = c.createLinearGradient(0, h*(base - depth), 0, h*(base+.11));
  mist.addColorStop(0, shade+'00'); mist.addColorStop(1, shade);
  c.fillStyle = mist; c.fillRect(0,h*(base-depth),w,h);
}

export function valley(width, height, dpr) {
  const w = Math.max(width, height * 1.45);
  const layers = [];
  function layer(speed, draw, size = w) {
    const buffer = document.createElement('canvas');
    const fullHeight = speed ? height*1.22 : height;
    buffer.width = Math.ceil(size*dpr); buffer.height = Math.ceil(fullHeight*dpr);
    const c = buffer.getContext('2d');
    c.scale(buffer.width/size, buffer.height/fullHeight);
    draw(c, size, height, randomSource(437 + layers.length*57));
    layers.push({ speed, buffer, fullHeight });
  }
  layer(0, sky, width);
  layer(.016, mountains);
  for (let i = 0; i < 4; i++) {
    layer([.04,.089,.182,.34][i], (c, w, h, rand) => forest(c, w, h, i, rand));
  }
  // Thin banks of mist wrap vertically as well as horizontally, so the climb
  // stays visible even when the distant horizon is low on the screen.
  const rand = randomSource(724);
  const mist = Array.from({length: 28}, () => ({
    x: rand() * (width + 160), y: rand() * height,
    size: (rand() * .07 + .025) * Math.min(height*1.5, width), speed: .32 + .38 * rand()
  }));
  return (ctx, distance, altitude = 0, free = false) => {
    for (const { speed, buffer, fullHeight } of layers) {
      const x = -Math.round(distance * speed % w);
      const span = speed ? w : width;
      const y = Math.round(height * .21 * Math.tanh(altitude * speed / (height * .21)));
      for (let left = x; left < width; left += span) {
        ctx.drawImage(buffer, left, y, span, fullHeight);
      }
    }
    if (free) {
      ctx.fillStyle = '#fff9d941';
      for (const p of mist) {
        const x = (p.x - distance*p.speed % (width+160) + width+160) % (width+160) - 80;
        const y = ((p.y + altitude*p.speed) % height + height) % height;
        ctx.beginPath();
        ctx.ellipse(x,y,p.size,Math.max(.7,p.size*.027),0,0,tau);
        ctx.fill();
      }
    }
  };
}
