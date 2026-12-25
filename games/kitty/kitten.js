const ink = '#432440';
export const coats = [
  { name:'Рыжик', top:'#ffe98a', coat:'#ffb53b', edge:'#fa782d', stripe:'#da5522', light:'#fff6bf', iris:'#19ccc0', glow:'#bdfff1' },
  { name:'Дымок', top:'#a4a8db', coat:'#666299', edge:'#423465', stripe:'#382956', light:'#e6dfff', iris:'#9274ff', glow:'#f3ceff' },
  { name:'Снежок', top:'#ffffff', coat:'#fffaf6', edge:'#d2ceff', stripe:'#b4a1db', light:'#fff', iris:'#4094ff', glow:'#8cffff' }
];

function shape(g, d, fill, stroke = ink, width = 8) {
  const path = typeof d === 'string' ? new Path2D(d) : d;
  if (fill) { g.fillStyle = fill; g.fill(path); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(path); }
}
function oval(g, x,y,rx,ry,fill,stroke = null,width) {
  const path = new Path2D();
  path.ellipse(x,y,rx,ry,0,0,Math.PI*2);
  shape(g,path,fill,stroke,width);
}
function ramp(gradient, ...colors) {
  colors.forEach((c,i) => gradient.addColorStop(i / (colors.length - 1),c));
  return gradient;
}
function vertical(g, y, end, ...colors) { return ramp(g.createLinearGradient(0,y,0,end), ...colors); }
function soft(g, x,y,w,h,color) {
  g.save();
  g.translate(x,y);
  g.scale(w,h);
  oval(g,0,0,1,1,ramp(g.createRadialGradient(0,0,.2,0,0,1), color, color+'00'));
  g.restore();
}
const ear = 'M61 -147 Q114 -218 170 -243 C188 -252 200 -246 204 -225 Q224 -124 182 -43 Z';
const skull = new Path2D('M0 -179 C97 -179 181 -137 203 -45 Q209 -19 224 -13 L213 -5 Q222 10 230 13 Q226 23 215 26 L224 39 Q220 48 209 51 C201 122 122 179 0 179 C-122 179 -201 122 -209 51 Q-220 48 -224 39 L-215 26 Q-226 23 -230 13 Q-222 10 -213 -5 L-224 -13 Q-209 -19 -203 -45 C-181 -137 -97 -179 0 -179 Z');
const star = 'M0 -11 Q1 -2 9 0 Q1 2 0 11 Q-1 2 -9 0 Q-1 -2 0 -11';

function drawEar(g, c, movement) {
  g.save();
  g.translate(117,-94);
  g.rotate(movement);
  g.translate(-117,94);
  shape(g,ear,vertical(g,-244,-90,c.top,c.coat,c.edge),ink,10);
  shape(g,'M93 -147 Q134 -202 177 -218 Q187 -210 186 -179 Q185 -117 169 -83Z',
    vertical(g,-220,-99,'#ee5975','#ff9f91','#ffbd97'),'#ad474c',6);
  shape(g,'M81 -161 Q135 -226 177 -236',null,c.light,6);
  shape(g,'M113 -142 Q124 -165 144 -178 L142 -157 Q162 -176 173 -172 L166 -148 Q183 -156 190 -150 Q191 -119 173 -96Z',
    '#fff6db',null);
  g.restore();
}

function fur(g, c, p) {
  const fur = ramp(g.createRadialGradient(0,-95,5,0,-80,260),c.top,c.coat,c.edge);
  shape(g,skull,fur,null);
  g.save();
  g.clip(skull);
  g.translate(47*p.yaw, 25*p.pitch);
  shape(g,'M-23 -195 C-20 -144 -14 -115 0 -113 C14 -115 20 -144 23 -195Z',c.stripe,null);
  for (const sign of [-1,1]) {
    g.save();
    g.scale(sign,1);
    shape(g,'M44 -190 Q37 -130 51 -129 Q64 -127 87 -185Z',c.stripe,null);
    g.restore();
  }
  g.restore();
  for (const sign of [-1,1]) {
    g.save();
    g.scale(sign,1);
    g.clip(skull);
    shape(g,'M225 -67 Q164 -48 169 -34 Q171 -25 220 -30 M238 -9 Q171 -7 176 7 Q184 19 232 24',c.stripe,null);
    shape(g,'M55 -163 Q101 -156 125 -136 M138 -127 L142 -124',null,c.light,7);
    g.restore();
  }
  g.save();
  g.clip(skull);
  g.translate(p.yaw*45,p.pitch*27);
  shape(g,'M-300 105 Q-221 34 -156 47 C-57 71 -47 -68 0 -69 C47 -68 57 71 156 47 Q221 34 300 105 V235 H-300Z',
    vertical(g,26,177,'#fffdf2','#fff6db','#ffcfad'),null);
  soft(g,0,102,100,58,'#ffb398');
  g.restore();
  shape(g,skull,null,ink,10);
}

function eye(g, c, p, sign, key) {
  const blink = p['blink'+key], squint = p['squint'+key], wide = p['wide'+key];
  const smile = p['smile'+key], brow = p['brow'+key];
  const arch = 16 + smile * 15 - p['frown'+key]*22;
  g.save();
  g.translate(92, -2 - smile*3);
  g.save();
  g.translate(0,-76 - 20*brow + 8*squint);
  g.rotate(brow*.52 + .03);
  shape(g,'M-19 6 Q-2 -6 15 1',null,ink,9);
  g.restore();
  g.translate(0,blink*10);
  if (blink > .84) {
    shape(g,'M-45 8 Q0 '+(-arch*1.6)+' 45 8', null, ink, 13);
    shape(g,'M35 2 Q46 4 54 -4',null,ink,7);
  } else {
    g.scale(1 + .055*wide, 1 + .16*wide);
    // Close the lids over the iris while keeping the pupil and reflections round.
    const opening = 55 * (1 - blink) * (1 - .25*squint);
    const lift = -arch * .73 * blink;
    const lid = new Path2D();
    lid.moveTo(-52,0);
    lid.bezierCurveTo(-52,-opening*.56,-28,lift-opening,0,lift-opening);
    lid.bezierCurveTo(28,lift-opening,52,-opening*.56,52,0);
    const eyeShape = new Path2D(lid);
    eyeShape.bezierCurveTo(52,opening*.56,28,lift+opening,0,lift+opening);
    eyeShape.bezierCurveTo(-28,lift+opening,-52,opening*.56,-52,0);
    shape(g,eyeShape,'#fffdf5',null);
    g.save();
    g.clip(eyeShape);
    g.translate(-4 + 16*sign*p.lookX, 2 + 13*p.lookY);
    oval(g,0,0,45,51, vertical(g,-25,51,'#23152e','#17425c',c.iris,c.glow), ink, 3);
    oval(g,0,-7,34,41,'#20162e');
    oval(g,0,-18,31,26,vertical(g,-40,6,'#513871','#20162e'));
    shape(g,'M-31 31 Q-17 46 2 44',null,c.glow,5);
    g.scale(sign,1);
    oval(g,-15,-24,14,15,'#fff');
    oval(g,11,-33,5,5,'#fff');
    oval(g,21,21,7,7,'#fff');
    g.translate(-27,12);
    shape(g,star,'#fffce0',null);
    g.restore();
    shape(g,eyeShape,null,ink,7);
    shape(g,lid,null,ink,10);
  }
  g.restore();
}

function mouth(g,p) {
  const smile = (p.smileL + p.smileR)*.5;
  const frown = (p.frownL + p.frownR)*.5;
  const round = p.round;
  const w = (34 + 21*smile - 5*frown) * (1 - .62*round);
  const lip = key => 14 - 23*p['smile'+key] + 20*p['frown'+key] + 8*round;
  const l = lip('L'), r = lip('R');
  const top = 7 + 7*p.nose;
  const upper = 'M'+(-w)+' '+l+' Q'+(-w*.54)+' '+(25-15*smile+8*frown)+' 0 '+top+
    ' Q'+(w*.54)+' '+(25-15*smile+8*frown)+' '+w+' '+r;
  const fall = p.open * (62 - smile*11) + 10*round;
  g.save();
  g.translate(p.shift*20,53 - p.nose*9);
  if (fall > 3) {
    const bottom = 17 + fall + 10*frown;
    const lipPath = new Path2D(upper+' C'+(w*.72)+' '+bottom+' '+(w*.45)+' '+bottom+' 0 '+bottom+
      ' C'+(-w*.45)+' '+bottom+' '+(-w*.72)+' '+bottom+' '+(-w)+' '+l+'Z');
    shape(g,lipPath,vertical(g,5,bottom,'#4d1f3a','#b73757'),null);
    g.save();
    g.clip(lipPath);
    oval(g,0,bottom+1,w*.86,fall*.55+3,vertical(g,bottom-fall*.55,bottom,'#ff8b93','#ff506e'),ink,4);
    if (fall > 23 && w > 26) {
      for (const side of [-1,1]) {
        g.save();
        g.scale(side,1);
        g.translate(w*.57,9-smile*5);
        shape(g,'M-8 -14 L-5 11 Q-3 17 2 12 L13 -14Z','#fffbea',ink,3);
        g.restore();
      }
    }
    g.restore();
    shape(g,lipPath,null,ink,7);
  } else shape(g,upper,null,ink,8);
  shape(g,'M0 -14 V'+top,null,ink,6);
  g.restore();
  g.save();
  g.translate(p.shift*8,34-p.nose*11);
  shape(g,'M-16 0 C-20 -13 20 -13 16 0 Q13 9 0 12 Q-13 9 -16 0Z',
    vertical(g,-9,10,'#ff9695','#ec5273'),ink,5);
  oval(g,-5,-4,4,2,'#fff2e1');
  g.restore();
}

const neutral = {yaw:0,pitch:0,lookX:0,lookY:0,blinkL:0,blinkR:0,squintL:0,squintR:0,
  wideL:0,wideR:0,browL:0,browR:0,smileL:0,smileR:0,frownL:0,frownR:0,round:0,open:0,shift:0,puff:0,nose:0};

export function kitten(g, coat, pose) {
  const c = coats[coat], p = { ...neutral, ...pose };
  g.save();
  g.lineJoin = g.lineCap = 'round';
  for (const sign of [-1,1]) {
    const key = sign < 0 ? 'L' : 'R';
    g.save();
    g.scale(sign,1);
    drawEar(g,c,.18*p['blink'+key] - .12*p['brow'+key] + .1*sign*p.yaw);
    g.restore();
  }
  g.save();
  g.scale(1+.085*p.puff,1+.03*p.puff);
  fur(g,c,p);
  g.restore();
  g.translate(52*p.yaw,31*p.pitch);
  g.scale(1 - .18*Math.abs(p.yaw),1 - .07*Math.abs(p.pitch));
  for (const sign of [-1,1]) {
    const key = sign < 0 ? 'L' : 'R';
    g.save();
    g.scale(sign,1);
    g.translate(-sign*p.yaw*9,0);
    soft(g,129,70-7*p['smile'+key],61,31,'#ff8890');
    eye(g,c,p,sign,key);
    g.translate(0,-7*p['smile'+key]);
    for (let i=0;i<3;i++) {
      g.save();
      g.translate(113 + i*14,65);
      shape(g,'M-3 5 L2 -4', null, '#ed6676',4);
      g.restore();
    }
    g.translate(p.puff*11,-p.puff*12);
    g.rotate((p['frown'+key]-p['smile'+key])*.055);
    shape(g,'M164 53 Q216 38 266 38 M166 74 Q222 73 255 89 M159 94 Q195 104 223 124', null, ink,6);
    g.restore();
  }
  mouth(g,p);
  g.restore();
}

export function paw(g) {
  g.save();
  g.lineJoin = g.lineCap = 'round';
  const d = 'M-60 3 C-60 -55 55 -55 60 2 C65 42 27 44 20 38 Q0 54 -20 38 C-38 46 -63 33 -60 3Z';
  shape(g,d,vertical(g,1,42,'#fffdf2','#ffd7b3'),ink,9);
  shape(g,'M-20 38 Q-29 31 -24 14 M20 38 Q11 30 16 14',null,ink,6);
  g.restore();
}
