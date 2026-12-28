// MediaPipe contours in display coordinates. Both lids run from nose to temple.
const oval = [10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,
  152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109];
const mouth = [61,185,40,39,37,0,267,269,270,409,291,375,321,405,314,17,84,181,91,146];
const opening = [78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95];
const sides = [
  {sign:-1, lid:[133,173,157,158,159,160,161,246,33], lower:[7,163,144,145,153,154,155], brow:[55,107,46,70]},
  {sign: 1, lid:[362,398,384,385,386,387,388,466,263], lower:[249,390,373,374,380,381,382], brow:[285,336,276,300]}
];
const dist = (a,b) => Math.hypot(b.x-a.x,b.y-a.y);
const mix = (a,b,t=.5) => ({x:a.x+(b.x-a.x)*t, y:a.y+(b.y-a.y)*t});
const clamp = t => Math.max(0, Math.min(1,t));

function loop(path, points) {
  const start = mix(points.at(-1),points[0]);
  path.moveTo(start.x,start.y);
  for (let i=0; i<points.length; i++) {
    const point = points[i], next = points[(i+1)%points.length];
    path.quadraticCurveTo(point.x,point.y,(point.x+next.x)/2,(point.y+next.y)/2);
  }
  path.closePath();
}

// Keep the lighting and texture of the original frame underneath the tint.
function tint(ctx, path, color, mode, strength, opacity) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalCompositeOperation = mode;
  ctx.globalAlpha = strength;
  ctx.fill(path,'evenodd');
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = opacity;
  ctx.fill(path,'evenodd');
  ctx.restore();
}

function foundation(ctx, p, color, amount) {
  const path = new Path2D();
  const center = mix(p[10],p[152]);
  // The mesh stops on the forehead. Extend its upper arc towards the hairline
  // in the direction of the face, tapering to zero at the temples.
  const forehead = [.19,.174,.142,.086,.036,.01];
  loop(path,oval.map((i,k) => {
    const at = mix(p[i],center,.015);
    const lift = forehead[Math.min(k,oval.length-k)] ?? 0;
    return {x:at.x+lift*(p[10].x-p[152].x),y:at.y+lift*(p[10].y-p[152].y)};
  }));
  loop(path,mouth.map(i => p[i]));
  for (const {lid,lower} of sides) loop(path,[...lid,...lower].map(i => p[i]));
  ctx.save();
  ctx.filter = 'blur('+Math.max(.7,dist(p[10],p[152])*.019)+'px)';
  tint(ctx,path,color,'soft-light',amount*.78,amount*.46);
  ctx.restore();
}

function lipstick(ctx, p, color, finish, width) {
  const path = new Path2D();
  loop(path,mouth.map(i => p[i]));
  if (dist(p[13],p[14]) > width*.025) loop(path,opening.map(i => p[i]));
  tint(ctx,path,color,'multiply',.48,finish==='matte' ? .61 : .39);
  if (finish==='matte') return;

  // Reflections sit on the moving lower lip and the two peaks of the upper lip.
  ctx.save();
  ctx.clip(path,'evenodd');
  ctx.globalCompositeOperation = 'screen';
  const angle = Math.atan2(p[291].y-p[61].y,p[291].x-p[61].x);
  function shine(at, rx, ry, alpha) {
    ctx.save();
    ctx.translate(at.x,at.y);
    ctx.rotate(angle);
    ctx.scale(rx,Math.max(.6,ry));
    const glow = ctx.createRadialGradient(0,0,0,0,0,1);
    glow.addColorStop(0,'#fff6f5');
    glow.addColorStop(1,'#fff6f500');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = glow;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  const center = mix(p[14],p[17],.47), thickness = dist(p[14],p[17]);
  shine(center,width*.31,thickness*.63,finish==='gloss' ? .38 : .16);
  if (finish==='gloss') {
    shine(mix(center,mix(p[87],p[84]),.72),width*.087,thickness*.15,.74);
    shine(mix(center,mix(p[317],p[314]),.88),width*.035,thickness*.14,.55);
    for (const i of [37,267]) shine(p[i],width*.083,width*.023,.48);
  }
  ctx.restore();
}

// Resize the frame itself, including unpainted lips. The mask covers both the
// old and the new outline so a smaller mouth leaves no duplicate contour.
let patch;
function resizeLips(ctx, p, size, width) {
  // Keep the upper edge near the cupid's bow when shrinking to avoid pulling
  // the base of the nose into the feathered border.
  const center = mix(p[0],p[17],size<0 ? .26 : .38);
  const angle = Math.atan2(p[291].y-p[61].y,p[291].x-p[61].x);
  const height = dist(p[0],p[17]);
  const sx = 1+.17*size;
  const sy = 1+size*Math.min(.39,.14*width/Math.max(1,height));
  const extent = Math.ceil(Math.max(width,height));
  patch ??= document.createElement('canvas').getContext('2d');
  if (patch.canvas.width < 2*extent || patch.canvas.height < 2*extent) {
    patch.canvas.width = patch.canvas.height = Math.ceil(extent/32)*64;
  }
  patch.clearRect(0,0,2*extent,2*extent);
  patch.save();
  patch.translate(extent,extent);
  patch.rotate(angle);
  patch.scale(Math.max(1,sx),Math.max(1,sy));
  patch.rotate(-angle);
  patch.translate(-center.x,-center.y);
  patch.beginPath();
  loop(patch,mouth.map(i => p[i]));
  patch.restore();
  patch.save();
  patch.lineJoin = 'round';
  // Feather in rings, including in browsers without CanvasRenderingContext2D.filter.
  for (let i=6; i>0; i--) {
    patch.lineWidth = i*width*.019;
    patch.globalAlpha = 1/(i+1);
    patch.stroke();
  }
  patch.globalAlpha = 1;
  patch.fill();
  patch.lineWidth = width*.03;
  patch.stroke();
  patch.globalCompositeOperation = 'source-in';
  patch.translate(extent,extent);
  patch.rotate(angle);
  patch.scale(sx,sy);
  patch.rotate(-angle);
  patch.translate(-center.x,-center.y);
  patch.drawImage(ctx.canvas,0,0);
  patch.restore();
  ctx.drawImage(patch.canvas,0,0,2*extent,2*extent,center.x-extent,center.y-extent,2*extent,2*extent);
}

function drawStrokes(ctx, strokes, size) {
  ctx.lineWidth = .039*size;
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.globalAlpha = .88;
  for (const line of strokes) {
    if (!line.length) continue;
    ctx.beginPath();
    ctx.moveTo(line[0].x,line[0].y/3);
    for (let i=1; i<line.length; i++) {
      const a = line[i-1], b = line[i];
      ctx.quadraticCurveTo(a.x,a.y/3,(a.x+b.x)/2,(a.y+b.y)/6);
    }
    const last = line.at(-1);
    ctx.lineTo(last.x,last.y/3);
    ctx.stroke();
  }
}

// The editor and both reflected brows use the same normalized 3:1 surface.
export function paintBrow(ctx,x,y,width,height,{brow,browSize=1,browColor,strokes=[]}) {
  if (!brow) return;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(width,height*3);
  ctx.strokeStyle = ctx.fillStyle = browColor;
  if (brow===4) {
    drawStrokes(ctx,strokes,browSize);
  } else {
    const shape = new Path2D();
    const hairs = new Path2D();
    const top = [], bottom = [];
    for (let i=0; i<=48; i++) {
      const t = i/48;
      const arch = brow===3 ? Math.min(t/.69,(1-t)/.31)*.142 :
        (brow===2 ? .052 : .113)*4*t*(1-t);
      const mid = .218-arch-.02*t;
      const radius = (brow===2 ? .078 : .062)*browSize*(1-t**3)*Math.min(1,.55+t*6);
      top.push({x:t,y:mid-radius});
      bottom.unshift({x:t,y:mid+radius});
      const reach = Math.min(1-t,.017+.086*t);
      hairs.moveTo(t,mid+radius);
      hairs.quadraticCurveTo(t+reach*.28,mid-radius*.32,t+reach,mid-radius*(1+.18*Math.sin(i*2.7)));
    }
    loop(shape,top.concat(bottom));
    const fade = ctx.createLinearGradient(0,0,1,0);
    fade.addColorStop(0,browColor+'16');
    fade.addColorStop(.24,browColor+'ae');
    fade.addColorStop(.77,browColor+'cb');
    fade.addColorStop(1,browColor+'99');
    ctx.fillStyle = fade;
    ctx.fill(shape);
    ctx.globalAlpha = .48;
    ctx.lineWidth = .009*browSize;
    ctx.stroke(hairs);
  }
  ctx.restore();
}

function eyebrow(ctx,p,{sign,brow:[a,b,c,d]},look) {
  const start = mix(p[a],p[b]), end = mix(p[c],p[d]);
  const dx = end.x-start.x, dy = end.y-start.y;
  ctx.save();
  ctx.transform(dx,dy,-sign*dy,sign*dx,start.x,start.y);
  paintBrow(ctx,-.015,-.21,1.08,.36,look);
  ctx.restore();
}

function lashes(ctx,p,{sign,lid,lower},{lash,lashColor}) {
  const points = lid.map(i => p[i]);
  const a = points[0], b = points.at(-1);
  const w = dist(a,b);
  if (w<2) return;
  const dx = b.x-a.x, dy = b.y-a.y;
  const open = clamp((dist(points[4],p[lower[3]])/w-.05)/.18);
  const count = [0,20,28,40][lash];
  const path = new Path2D();
  const line = new Path2D();
  line.moveTo(a.x,a.y);
  for (let i=1; i<=count; i++) {
    const t = i/count;
    const index = Math.min(7,Math.floor(t*8));
    const at = mix(points[index],points[index+1],t*8-index);
    line.lineTo(at.x,at.y);
    const length = (.42+.58*Math.sin(t*2.26))*(.91+.14*Math.cos(i*2.15))*
      (lash===2 ? .13+.21*t : lash===3 ? .28 : .176);
    const fan = (t-.34)*1.12+.09*Math.sin(i*3.4)+(lash===2 ? .32 : 0);
    const up = length*sign*(1.55*open-.62);
    const tipX = at.x+length*fan*dx+up*dy;
    const tipY = at.y+length*fan*dy-up*dx;
    const thick = .007+.007*t;
    const curlX = at.x+length*(fan*.3-.1)*dx+up*dy*.74;
    const curlY = at.y+length*(fan*.3-.1)*dy-up*dx*.74;
    path.moveTo(at.x-dx*thick,at.y-dy*thick);
    path.quadraticCurveTo(curlX,curlY,tipX,tipY);
    path.quadraticCurveTo(curlX+dx*thick,curlY+dy*thick,at.x+dx*thick,at.y+dy*thick);
    path.closePath();
  }
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = lashColor;
  ctx.globalAlpha = .9;
  ctx.lineWidth = w*(lash===1 ? .022 : .039);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.stroke(line);
  ctx.fill(path);
  ctx.restore();
}

export function paintMakeup(ctx,points,look) {
  if (!points || points.length<468) return;
  if (look.skin && look.skinAmount>0) foundation(ctx,points,look.skin,look.skinAmount);
  const width = dist(points[61],points[291]);
  if (width>3) {
    if (look.lip) lipstick(ctx,points,look.lip,look.finish,width);
    if (look.lipSize) resizeLips(ctx,points,look.lipSize,width);
  }
  for (const side of sides) {
    if (look.brow) eyebrow(ctx,points,side,look);
    if (look.lash) lashes(ctx,points,side,look);
  }
}
