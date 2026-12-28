// For each cut: midline and eye level in the texture, then its size in face widths.
// The extra height below the eyes changes independently of the fringe.
const patterns = [
  null,
  { x:340, y:240, width:2.72, crown:1.16, fall:1.67 },
  { x:283, y:349, width:2.09, crown:1.27, fall:1.16 },
  { x:327, y:375, width:2.20, crown:1.32, fall:1.24 },
  { x:325, y:328, width:2.47, crown:1.10, fall:1.43 }
];
function canvas(width,height) {
  const c = document.createElement('canvas');
  c.width=width;
  c.height=height;
  return c;
}

// Open the hanging curls around the cheeks without stretching the ends of each lock.
function partWaves(ctx,image) {
  const center=320;
  for(let y=0;y<image.height;y++) {
    const spread=9 + 47/(1+Math.exp((259-y)/16)) - 9/(1+Math.exp((y-190)/12));
    const t=Math.min(1,y/240);
    const row=y-46*4*t*(1-t);
    const scale=1+.45*(1-t*t);
    ctx.setTransform(scale,0,0,1,patterns[1].x-center*scale,0);
    const pivot=65;
    for (const sign of [-1,1]) {
      const left = sign<0 ? center-pivot : center;
      const edge = sign<0 ? 0 : center+pivot;
      const width = sign<0 ? left : image.width-edge;
      ctx.drawImage(image,edge,row,width,1,edge+sign*spread,y,width,1);
      ctx.drawImage(image,left,row,pivot,1,left+(sign<0?-spread:0),y,pivot+spread,1);
    }
  }
}

function pigment(hex) {
  const rgb = [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
  // Map highlights towards white, leaving bright strands even on black hair.
  return rgb.map(value=>Uint8ClampedArray.from({length:256},(_,i)=>
    i<=159 ? value*(i/159)**1.17 : value+(255-value)*((i-159)/96)**1.5
  ));
}

function recolor(image,{hair,hairColor,ombre}) {
  const w=hair===1 ? 680 : image.naturalWidth,h=image.naturalHeight;
  const c=canvas(w,h);
  const ctx=c.getContext('2d',{willReadFrequently:true});
  if(hair===1) partWaves(ctx,image);
  else ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,w,h);
  const rgba=pixels.data;
  const root=pigment(hairColor);
  const tip=pigment('#ffe5f8');
  for (let y=0;y<h;y++) {
    const mix=ombre ? Math.min(1,Math.max(0,(y/h-.45)*2.1)) : 0;
    for(let i=y*w*4;i<(y+1)*w*4;i+=4) {
      if(!rgba[i+3])continue;
      const luma=(rgba[i]*3+rgba[i+1]*6+rgba[i+2])/10|0;
      for(let j=0;j<3;j++)rgba[i+j]=root[j][luma]*(1-mix)+tip[j][luma]*mix;
    }
  }
  ctx.putImageData(pixels,0,0);
  return c;
}

export function fitHair(points) {
  const a=points[127], b=points[356], bridge=points[168];
  const dx=b.x-a.x,dy=b.y-a.y;
  const width=Math.hypot(dx,dy);
  const height=Math.hypot(points[152].x-points[10].x,points[152].y-points[10].y);
  const size=Math.max(width,height*.77);
  // As the face turns, the visible part follows the nose more slowly than the eyes.
  return {
    x:(a.x+b.x)*.34+bridge.x*.32,
    y:(a.y+b.y)*.34+bridge.y*.32,
    width:size, height:Math.max(size*.92,Math.min(size*1.08,height*.82)),
    tilt:Math.atan2(dy,dx)
  };
}

// Invert the transform of both pieces of the wig, so a strand stays in the
// same place when the player moves, tilts their head or changes the length.
export function hairPoint(points,{hair,length},x,y) {
  const pose=fitHair(points);
  const cut=patterns[hair];
  const cos=Math.cos(pose.tilt),sin=Math.sin(pose.tilt);
  const dx=x-pose.x,dy=y-pose.y;
  const u=(dx*cos+dy*sin)/pose.width;
  const v=(dy*cos-dx*sin)/pose.height;
  return {x:u/cut.width,y:v/(v<0?cut.crown:cut.fall*length)};
}

function paintStrands(ctx,base,cut,strands) {
  ctx.clearRect(0,0,base.width,base.height);
  ctx.drawImage(base,0,0);
  ctx.save();
  ctx.globalCompositeOperation='source-atop';
  ctx.lineWidth=base.width*.052;
  ctx.lineJoin=ctx.lineCap='round';
  ctx.globalAlpha=.66;
  ctx.filter='blur(5px)';
  for(const {color,points} of strands) {
    ctx.beginPath();
    ctx.strokeStyle=color;
    for(const {x,y} of points) {
      ctx.lineTo(cut.x+x*base.width,cut.y+y*(y<0?cut.y:base.height-cut.y));
    }
    ctx.stroke();
  }
  ctx.restore();
}

export function createSalon(images) {
  let key, base, painted, previous;
  return (ctx,p,look) => {
    const {hair,hairColor,ombre,length,strands}=look;
    if(!hair)return;
    const image=images[hair-1];
    if(!image.naturalWidth)return;
    const next=[hair,hairColor,ombre].join('/');
    if(key!==next) {
      base=recolor(image,look);
      previous=null;
      key=next;
    }
    const cut=patterns[hair];
    if(strands.length && previous!==strands) {
      if(!painted || painted.width!==base.width || painted.height!==base.height) {
        painted=canvas(base.width,base.height);
      }
      paintStrands(painted.getContext('2d'),base,cut,strands);
      previous=strands;
    }
    const wig=strands.length ? painted : base;
    const pose=fitHair(p);
    const left=-cut.x/wig.width*cut.width;
    ctx.save();
    ctx.translate(pose.x,pose.y);
    ctx.rotate(pose.tilt);
    ctx.scale(pose.width,pose.height);
    ctx.drawImage(wig,0,0,wig.width,cut.y,left,-cut.crown,cut.width,cut.crown);
    ctx.drawImage(wig,0,cut.y,wig.width,wig.height-cut.y,left,-.003,cut.width,cut.fall*length);
    ctx.restore();
  };
}
