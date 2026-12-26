// Both the detector and the arena use exactly this crop, including on rotation.
export function cameraFrame(video, buffer, w, h, mirror) {
  const scale = Math.min(1, 800 / Math.max(w, h));
  const width = Math.round(w * scale), height = Math.round(h * scale);
  if (buffer.width !== width || buffer.height !== height) {
    buffer.width = width;
    buffer.height = height;
  }
  const cover = Math.max(width / video.videoWidth, height / video.videoHeight);
  const dw = video.videoWidth * cover, dh = video.videoHeight * cover;
  const ctx = buffer.getContext('2d', {alpha:false});
  ctx.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? width : 0, 0);
  ctx.drawImage(video, (width - dw) / 2, (height - dh) / 2, dw, dh);
}

const vertex = `
attribute vec2 pos;
varying vec2 uv;
void main(){
  uv = pos * vec2(.5, -.5) + .5;
  gl_Position = vec4(pos, 0., 1.);
}`;

// Posterize real surfaces, light their silhouettes, then blend in the skyline.
// Output alpha lets more of the city show through the ceiling and the floor.
const fragment = `
precision mediump float;
varying vec2 uv;
uniform sampler2D frame;
uniform vec2 pixel;
uniform vec3 palm;
float luma(vec3 c){return dot(c,vec3(.25,.62,.13));}
float sampleAt(vec2 offset){return luma(texture2D(frame,uv+offset*pixel).rgb);}
void main(){
  vec3 c = texture2D(frame,uv).rgb;
  vec2 slope = vec2(sampleAt(vec2(1.6,0.))-sampleAt(vec2(-1.6,0.)),
                    sampleAt(vec2(0.,1.6))-sampleAt(vec2(0.,-1.6)));
  float edge = smoothstep(.055,.34,length(slope));
  float l = floor(luma(c)*8.+.5)/8.;
  vec3 night = mix(vec3(.018,.028,.093), vec3(.14,.20,.46), smoothstep(.02,.73,l));
  vec3 dusk = mix(night, vec3(.77,.27,.54), smoothstep(.50,1.15,l));
  vec3 neon = mix(vec3(.05,.79,1.),vec3(1.,.135,.38),smoothstep(-.26,.24,slope.x-.6*slope.y));
  vec3 color = dusk + neon*edge*.79 + c*.12;
  float hand = 1.-smoothstep(.7,1.65,length((uv-palm.xy)/pixel)/max(1.,palm.z));
  float sky = smoothstep(.1,.52,abs(uv.y-.46));
  gl_FragColor = vec4(mix(color,c+edge*.13,hand*.92),mix(.83-.44*sky,1.,hand));
}`;

function neon(canvas) {
  const gl = canvas.getContext('webgl', {alpha:true, premultipliedAlpha:false, antialias:false, depth:false});
  if (!gl) return;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, 'pos');
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
  const pixel = gl.getUniformLocation(program, 'pixel'), palm = gl.getUniformLocation(program, 'palm');
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return (source, x, y, radius) => {
    if (gl.isContextLost()) throw new Error('WebGL context lost');
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(pixel, 1 / canvas.width, 1 / canvas.height);
    gl.uniform3f(palm, x, y, radius);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

// CPU path for browsers without WebGL. Bound pixel work on low-end phones.
function software(canvas) {
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  return (source, x, y, radius) => {
    const w = canvas.width, h = canvas.height;
    ctx.drawImage(source, 0, 0, w, h);
    const frame = ctx.getImageData(0, 0, w, h), data = frame.data;
    const r2 = radius * radius;
    for (let j = 0, i = 0; j < h; j++) {
      for (let k = 0; k < w; k++, i += 4) {
        const d2 = (k - x * w) ** 2 + (j - y * h) ** 2;
        if (d2 < r2) continue;
        const edge = Math.min(1, (Math.abs(data[i+1] - (data[i+5] ?? data[i+1])) +
          Math.abs(data[i+1] - (data[i+w*4+1] ?? data[i+1]))) / 72);
        const t = Math.min(1, (d2 - r2) / Math.max(1, r2));
        const l = Math.round((data[i] + 2 * data[i+1] + data[i+2]) / 128);
        data[i] += (6 + l*l*2.7 + edge*24 - data[i])*t;
        data[i+1] += (12 + l*7 + edge*160 - data[i+1])*t;
        data[i+2] += (26 + l*20 + edge*200 - data[i+2])*t;
        data[i+3] = 255 - t * (40 + 170 * Math.abs(j/h - .5));
      }
    }
    ctx.putImageData(frame, 0, 0);
  };
}

export function environment(container) {
  let canvas = document.createElement('canvas'), draw, maxSide = 800;
  try { draw = neon(canvas); } catch {}
  function fallback() {
    maxSide = 420;
    canvas = document.createElement('canvas');
    draw = software(canvas);
    container.replaceChildren(canvas);
  }
  if (draw) container.replaceChildren(canvas);
  else fallback();
  return (source, hand, w, h) => {
    const scale = Math.min(1, maxSide / Math.max(source.width, source.height));
    const width = Math.round(source.width * scale), height = Math.round(source.height * scale);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    try {
      draw(source, hand ? hand.x / w : -5, hand ? hand.y / h : -5, hand ? hand.size * width / w : 0);
    } catch { fallback(); }
  };
}
