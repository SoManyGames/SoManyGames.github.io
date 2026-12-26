import { crop, softwareFilter } from './filters.js?v=1';

const vertex = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = position * vec2(.5, -.5) + .5;
  gl_Position = vec4(position, 0., 1.);
}`;

const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D frame;
uniform vec4 rect;
uniform vec2 size;
uniform float amount, radius, split;
uniform int mode;
vec3 sampleAt(vec2 p) { return texture2D(frame, rect.xy + rect.zw * p).rgb; }
float luma(vec3 c) { return dot(c, vec3(.299, .587, .114)); }

// Adjacent faces share jittered vertices. Keep the pattern fixed as the camera moves.
float vertexX(float col, float row) {
  float v = fract(dot(vec2(col,row), vec2(.1031, .0973)));
  return col + .5 * mod(row, 2.) + .42 * (fract(v * (v + 19.19)) - .5);
}
vec2 sides(float col, float row) {
  return vec2(vertexX(col, row), vertexX(col, row+1.));
}
vec3 facets() {
  float side = max(size.x, size.y) * (.009 + amount * .046);
  vec2 p = uv * size / side;
  p.y /= .8660254;
  float row = floor(p.y), t = fract(p.y);
  float col = floor(p.x - .25);
  vec2 edge = sides(col, row);
  if (p.x < mix(edge.x, edge.y, t)) col -= 1.;
  edge = sides(col+1., row);
  if (p.x >= mix(edge.x, edge.y, t)) col += 1.;
  vec2 left = sides(col, row), right = sides(col+1., row);
  float odd = mod(row, 2.);
  vec2 diag = mix(vec2(right.x, left.y), vec2(left.x, right.y), odd);
  float f = step(mix(diag.x, diag.y, t), p.x);
  vec2 a = vec2(diag.x, row), b = vec2(diag.y, row+1.);
  vec2 c = mix(vec2(left.x, row), vec2(right.y, row+1.), f);
  if (odd > .5) c = mix(vec2(left.y, row+1.), vec2(right.x, row), f);
  vec2 unit = side * vec2(1., .8660254) / size;
  vec2 center = (a+b+c) / 3.;
  vec3 color = (sampleAt(mix(center,a,.38) * unit)
              + sampleAt(mix(center,b,.38) * unit)
              + sampleAt(mix(center,c,.38) * unit)) / 3.;
  return mix(vec3(luma(color)), color, 1.2) * (.96 + .08 * f);
}

void main() {
  vec3 base = sampleAt(uv);
  if (uv.x < split) { gl_FragColor = vec4(base, 1.); return; }
  if (mode == 4) { gl_FragColor = vec4(facets(), 1.); return; }
  vec2 x = vec2(radius / size.x, 0.);
  vec2 y = vec2(0., radius / size.y);
  vec3 a = sampleAt(uv-x-y), b = sampleAt(uv-y), c = sampleAt(uv+x-y);
  vec3 d = sampleAt(uv-x), e = sampleAt(uv+x);
  vec3 f = sampleAt(uv-x+y), g = sampleAt(uv+y), h = sampleAt(uv+x+y);
  vec3 blur = (a+c+f+h + 2.*(b+d+e+g) + 4.*base) / 16.;
  vec3 gx = (c-a + 2.*(e-d) + h-f) * .25;
  vec3 gy = (f-a + 2.*(g-b) + h-c) * .25;
  float slope = length(vec2(luma(gx), luma(gy)));
  // Retain boundaries between colors with similar brightness.
  slope = max(slope, .38 * sqrt(dot(gx,gx) + dot(gy,gy)));
  float threshold = .039 + .49 * (1.-amount) * (1.-amount);
  float ink = smoothstep(.5 * threshold, 1.5 * threshold, slope);
  vec3 color;
  if (mode == 3) {
    vec3 cyan = vec3(.08, .95, 1.);
    vec3 pink = vec3(1., .07, .62);
    vec3 neon = mix(cyan, pink, smoothstep(-.05, .25, blur.r - blur.g));
    vec3 glow = abs(blur - .25 * (sampleAt(uv+4.*x) + sampleAt(uv-4.*x)
                    + sampleAt(uv+4.*y) + sampleAt(uv-4.*y)));
    color = vec3(.026, .016, .092) + neon * (ink + 1.8 * length(glow)) + .3 * ink;
  } else if (mode == 2) {
    float v = luma(blur);
    float hatch = smoothstep(.35, .9, sin(dot(uv*size, vec2(.92,.98))));
    float shade = (1.-v) * (.12 + hatch * .27 * (1.-v));
    color = vec3(1., .979, .932) * (1.-shade) * (1.-.91*ink);
  } else {
    vec3 paper = base;
    if (mode == 1) {
      float v = luma(blur);
      float tone = floor(v * 6. + .5) / 6.;
      paper = mix(vec3(v), blur, 1.35) + .85 * (tone - v) + vec3(.04,.018,.02);
    }
    color = mix(paper, vec3(.034,.024,.062), ink * .98);
  }
  gl_FragColor = vec4(color, 1.);
}`;

function webgl(gl) {
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const u = {};
  for (const key of ['size', 'rect', 'mode', 'amount', 'radius', 'split']) u[key] = gl.getUniformLocation(program, key);
  return (source, w, h, area, mirror, mode, amount, radius, split) => {
    const sw = source.videoWidth || source.naturalWidth, sh = source.videoHeight || source.naturalHeight;
    const [x, y, cw, ch] = area;
    gl.viewport(0, 0, w, h);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.uniform4f(u.rect, (mirror ? x+cw : x)/sw, y/sh, (mirror ? -cw : cw)/sw, ch/sh);
    gl.uniform2f(u.size, w, h);
    gl.uniform1i(u.mode, mode);
    gl.uniform1f(u.amount, amount);
    gl.uniform1f(u.radius, radius);
    gl.uniform1f(u.split, split);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

function canvas2D(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  const filter = softwareFilter();
  return (source, w, h, area, mirror, ...options) => {
    ctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? w : 0, 0);
    ctx.drawImage(source, ...area, 0, 0, w, h);
    const pixels = ctx.getImageData(0, 0, w, h);
    filter(pixels, ...options);
    ctx.putImageData(pixels, 0, 0);
  };
}

export function renderer(canvas, refresh) {
  let draw;
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false });
  function fallback() {
    const replacement = canvas.cloneNode(false);
    canvas.replaceWith(replacement);
    canvas = replacement;
    draw = canvas2D(canvas);
  }
  if (gl) {
    try {
      draw = webgl(gl);
      canvas.addEventListener('webglcontextlost', () => { fallback(); refresh(); }, { once: true });
    } catch { fallback(); }
  } else draw = canvas2D(canvas);

  return (source, width, height, mode, settings, split = 0, mirror = false) => {
    const largest = Math.max(width, height);
    const limit = gl?.canvas === canvas ? 1600 : 800;
    const scale = Math.min(devicePixelRatio, limit / largest);
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const area = crop(source.videoWidth || source.naturalWidth, source.videoHeight || source.naturalHeight, w, h);
    const radius = Math.max(.85, settings.weight * Math.max(w, h) / 1440);
    draw(source, w, h, area, mirror, mode, settings.amount / 100, radius, split);
    return canvas;
  };
}
