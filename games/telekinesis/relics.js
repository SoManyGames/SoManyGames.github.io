// Each model uses a local radius of 100. Project its rotated faces onto the
// stage, then apply the depth from the flight simulation to the entire model.
const {sin, cos, PI} = Math;
const tau = PI * 2;
export const colors = {crystal:'#c998ff', cube:'#45fff5', sun:'#ff9d47'};

export function glow(c, x, y, r, color, strength = 1) {
  const gradient = c.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, color);
  gradient.addColorStop(.4, color+'68');
  gradient.addColorStop(1, color+'00');
  const a = c.globalAlpha;
  c.globalAlpha *= strength;
  c.fillStyle = gradient;
  c.fillRect(x-r, y-r, 2*r, 2*r);
  c.globalAlpha = a;
}

export function line(c, points, color, width = 1, fill) {
  c.beginPath();
  points.forEach(([x,y],i) => i ? c.lineTo(x,y) : c.moveTo(x,y));
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (color) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
}

function metal(c, radius) {
  const g = c.createLinearGradient(-radius,-radius*.6,radius,radius*.6);
  ['#744528','#ffdd88','#a56528','#ffefa9','#fff9de','#d99235','#804625','#ffd484']
    .forEach((v,i) => g.addColorStop(i/7, v));
  return g;
}

function rotate(p, yaw, pitch) {
  const [x,y,z] = p;
  const depth = z*cos(yaw) - x*sin(yaw);
  return [x*cos(yaw) + z*sin(yaw), y*cos(pitch)-depth*sin(pitch), y*sin(pitch)+depth*cos(pitch)];
}

// Paint once at high resolution, then map onto three visible sides by their
// local axes. The fine cracks stay attached as the cube tumbles.
let tile;
function faceTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const c = canvas.getContext('2d');
  c.translate(256,256);
  const gold = metal(c, 220);
  c.fillStyle = '#061520';
  c.fillRect(-256,-256,512,512);
  glow(c,-160,-230,470,'#256d7d',.65);
  glow(c,185,235,268,'#13768d',.5);
  for (let i=0; i<2700; i++) {
    c.fillStyle = i%2 ? '#f5ffff11' : '#0000002a';
    c.fillRect(Math.random()*512-256,Math.random()*512-256, Math.random()*6, Math.random()*5);
  }
  for (let j=0; j<4; j++) {
    for(let i=0;i<6;i++) {
      let x=Math.random()*440-220, y=-240;
      const path=[[x,y]];
      for(let k=0;k<8;k++) {
        x+=Math.random()*46-22;
        y+=Math.random()*32;
        path.push([x,y]);
      }
      line(c,path, i%3 ? '#65ccc436' : '#6afff997',1.8);
    }
    c.rotate(PI/2);
  }
  c.strokeStyle = gold;
  c.lineWidth = 19;
  c.strokeRect(-247,-247,494,494);
  c.lineWidth = 3;
  c.strokeRect(-228,-228,456,456);
  for (let i=0; i<4; i++) {
    line(c,[[-232,-122],[-232,-232],[-122,-232],[-176,-207],[-205,-176]],gold,6,'#493120');
    line(c,[[-234,-234],[-128,-128]],gold,3);
    line(c,[[-204,-177],[-177,-177],[-177,-204]],gold,6,'#0e404c');
    line(c,[[-8,-224],[0,-235],[8,-224],[0,-212]],'#ffe698',3,'#16dede');
    c.rotate(PI/2);
  }
  const diamond = (r,color,width,fill) => line(c,[[0,r],[r,0],[0,-r],[-r,0],[0,r]],color,width,fill);
  diamond(212,gold,6,'#051c2d');
  glow(c,0,0,217,'#00cbdb',.76);
  diamond(184,'#008292',19);
  c.shadowColor='#07fff5'; c.shadowBlur=22;
  diamond(183,'#b3ffff',6);
  diamond(141,'#46ffe9',3,'#063442');
  diamond(101,gold,5);
  diamond(70,'#daffff',6,'#11f9f2');
  line(c,[[0,70],[-28,0],[0,-70],[28,0]],null,0,'#e6ffff');
  return canvas;
}

const faces = [
  [[1,0,0],[0,1,0],[0,0,1]], [[-1,0,0],[0,1,0],[0,0,-1]],
  [[0,0,-1],[0,1,0],[1,0,0]], [[0,0,1],[0,1,0],[-1,0,0]],
  [[1,0,0],[0,0,-1],[0,1,0]], [[1,0,0],[0,0,1],[0,-1,0]]
];
function cube(c, spin) {
  tile ??= faceTexture();
  c.rotate(-.16 + sin(spin*.68)*.17);
  c.scale(60,60);
  c.imageSmoothingQuality = 'medium';
  for (const face of faces) {
    const [u,v,n] = face.map(p => rotate(p, spin*.69-.66, -.46+.19*sin(spin)));
    if (n[2] <= 0) continue;
    c.save();
    c.transform(u[0],u[1],v[0],v[1],n[0],n[1]);
    c.drawImage(tile,-1.009,-1.009,2.018,2.018);
    const light = n[0]*.45 - n[1]*.65 + n[2]*.25;
    c.fillStyle = light < 0 ? 'rgba(0,10,26,' + (-light*.65) + ')' :
      'rgba(255,235,181,' + light**4*.45 + ')';
    c.fillRect(-1,-1,2,2);
    c.restore();
  }
}

// Draw the far and near halves of the metal cage on opposite sides of its core.
function band(c, r, roll, angle, front, width) {
  c.save();
  c.rotate(roll);
  const start = front ? 0 : PI;
  c.beginPath();
  for(let i=0;i<=36;i++){
    const a=start+PI*i/36;
    c.lineTo(r*cos(a), r*cos(angle)*sin(a));
  }
  c.strokeStyle = '#462313';
  c.lineWidth = width+2.5;
  c.stroke();
  c.strokeStyle = metal(c,r);
  c.lineWidth = width;
  c.stroke();
  c.setLineDash([2,10]);
  c.strokeStyle='#fff9c6';
  c.lineWidth = 1.8;
  c.stroke();
  c.restore();
}

function crystal(c, spin) {
  c.rotate(.17+.16*sin(spin));
  band(c,80,-.32,1.3,false,7);
  const n=6;
  const ring = (r,y) => Array.from({length:n}, (_,i) => {
    const a=spin+i*tau/n;
    return rotate([r*cos(a),y,r*sin(a)],0,-.17);
  });
  const a=ring(47,-43), b=ring(59,25);
  const top=rotate([0,-113,0],0,-.17), bottom=rotate([0,105,0],0,-.17);
  for (let i=0;i<n;i++) {
    const j=(i+1)%n;
    const nx=cos(spin+(i+.5)*tau/n);
    const facet=(p, light, dark, edge) => {
      const [u,v,w]=p;
      if ((v[0]-u[0])*(w[1]-u[1])-(v[1]-u[1])*(w[0]-u[0]) < 0) return;
      const g = c.createLinearGradient(-25,-100,nx*65,74);
      g.addColorStop(0,'#f8dbff');
      g.addColorStop(.25,light);
      g.addColorStop(.53,dark);
      g.addColorStop(.79,light);
      g.addColorStop(1,'#481c9d');
      line(c,p,edge,1.7,g);
    };
    const f= Math.round(44+26*nx);
    const light='hsl(270 100% '+(f+16)+'%)';
    facet([top,a[i],a[j]],'#9a5ade',light,'#fce5ff');
    facet([a[i],b[i],b[j],a[j]],light,'hsl(254 85% '+f*.72+'%)','#ddb2ff');
    facet([b[i],bottom,b[j]],light,'#4214a6','#f7aafa');
  }
  glow(c,0,0,55,'#e575ff',.85);
  line(c,[[0,-42],[14,-7],[0,39],[-14,-7]],'#ffcaff',2,'#fff9ff');
  band(c,80,-.32,1.3,true,7);
  band(c,89,-.32,1.3,true,1.8);
}

function sun(c, spin) {
  const cage = front => {
    band(c,94,spin*.54, .38+.24*sin(spin),front,9);
    band(c,85,-spin*.78-.2,1.5+.54*sin(spin*1.1),front,12);
    band(c,76,spin+1,1.22+.24*cos(spin),front,6);
  };
  cage(false);
  glow(c,0,0,104,'#ff912a');
  const g = c.createRadialGradient(-13,-16,2,0,0,56);
  ['#ffffff','#fffab0','#ffbe32','#e3530d','#7c210b','#fff5a2'].forEach((v,i)=>g.addColorStop(i/5,v));
  c.beginPath();
  c.arc(0,0,56,0,tau);
  c.fillStyle=g;
  c.fill();
  c.rotate(spin);
  for (let i=0; i<32; i++) {
    c.rotate(tau/32);
    line(c,[[58,0],[i%4 ? 63 : 73,0]],'#fff3a2',2);
  }
  c.rotate(-spin);
  cage(true);
}

const models={cube,crystal,sun};
export function drawRelic(c, item) {
  c.save();
  c.lineJoin = 'round';
  models[item.shape](c, item.spin);
  c.restore();
}
