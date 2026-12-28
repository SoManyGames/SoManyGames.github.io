// Work in fractions of the drawn path. Sampling by arc length gives a slow
// corner and a quick sweep the same weight on a mouse or a tracking camera.
const N = 64;
const dist = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const cross = (a,b,c) => (b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x);
const dot = (a,b,c,d) => (b.x-a.x)*(d.x-c.x) + (b.y-a.y)*(d.y-c.y);
const bend = (a,b,c) => dot(a,b,b,c)/(dist(a,b)*dist(b,c) || 1);

function sample(points,closed) {
  const path = closed ? [...points,points[0]] : points;
  const s = [0];
  for (let i=1;i<path.length;i++) s.push(s[i-1]+dist(path[i-1],path[i]));
  const p = [];
  let k=1;
  for (let i=0;i<N;i++) {
    const target=s.at(-1)*i/N;
    while (s[k]<target) k++;
    const a=path[k-1], b=path[k], f=(target-s[k-1])/(s[k]-s[k-1] || 1);
    p.push({x:a.x+(b.x-a.x)*f, y:a.y+(b.y-a.y)*f});
  }
  if (!closed) p.push(path.at(-1));
  return p.map((b,i)=>{
    if (!closed && (i===0 || i===N)) return b;
    const a=p[(i+N-1)%N], c=p[i+1] ?? p[0];
    return {x:(a.x+2*b.x+c.x)/4, y:(a.y+2*b.y+c.y)/4};
  });
}

// Find the largest perpendicular departure from the line through two samples.
function corner(p,i,j) {
  let index=i, deviation=0;
  const chord=dist(p[i],p[j]);
  for (let k=i+1;k<j;k++) {
    const d=chord ? Math.abs(cross(p[i],p[j],p[k]))/chord : dist(p[i],p[k]);
    if (d>deviation) { index=k; deviation=d; }
  }
  return {index,deviation};
}

function zigzag(p,length) {
  const m=corner(p,0,N).index;
  const left=corner(p,0,m), right=corner(p,m,N);
  const [i,j]=left.deviation>right.deviation ? [left.index,m] : [m,right.index];
  if (i<5 || j-i<5 || j>N-5) return false;
  const a=p[0], b=p[i], c=p[j], d=p[N];
  const first=dist(a,b), middle=dist(b,c), last=dist(c,d);
  if (Math.min(first,last)<.15*length || middle<.095*length) return false;
  if (first+middle+last<.93*length || dot(a,b,c,d)<.49*first*last) return false;
  // Two opposite sharp turns. The lower bound excludes retracing a line.
  const u=cross(a,b,c)/(first*middle), v=cross(b,c,d)/(middle*last);
  if (u*v>=0 || Math.min(Math.abs(u),Math.abs(v))<.26) return false;
  // A smooth S-curve can have the same endpoints but lacks two local elbows.
  if (bend(a,b,c)>.23 || bend(b,c,d)>.23) return false;
  if (bend(p[i-5],b,p[i+5])>.43 || bend(p[j-5],c,p[j+5])>.43) return false;
  return Math.max(corner(p,0,i).deviation,corner(p,i,j).deviation,
    corner(p,j,N).deviation)<length*.037;
}

function loop(path) {
  // Remove a short overlap if the pen continued past its starting point.
  let start=0, end=N, gap=dist(path[0],path[N]);
  for (let i=0;i<=8;i++) for (let j=N-8+i;j<=N;j++) {
    const d=dist(path[i],path[j]);
    if (d<gap) { gap=d; start=i; end=j; }
  }
  const p=sample(path.slice(start,end+1),true);
  let area=0, length=0, diameter=0, a=0, b=0;
  for (let i=0;i<N;i++) {
    const next=p[(i+1)%N];
    area+=cross(p[0],p[i],next);
    length+=dist(p[i],next);
    for (let j=i+1;j<N;j++) {
      const d=dist(p[i],p[j]);
      if (d>diameter) { diameter=d; a=i; b=j; }
    }
  }
  // Area is twice the signed area. A square and repeated loops enclose
  // too little area for their perimeter, even after smoothing.
  const roundness=2*Math.PI*Math.abs(area)/(length*length);
  if (roundness>.9) {
    // Even rounded squares concentrate their turns at four short corners.
    const turns=p.map((v,i)=>bend(p[(i+N-6)%N],v,p[(i+6)%N]));
    const step=N/4;
    for (let i=0;i<step;i++) {
      if (turns[i]+turns[i+step]+turns[i+2*step]+turns[i+3*step]<2.2) return null;
    }
    return 'ward';
  }
  if (roundness<.29 || roundness>.82) return null;
  // A triangle's diameter joins two vertices. Fit the third corner on
  // either arc, so the first sample need not coincide with a vertex.
  const ring=[...p,...p];
  const front=corner(ring,a,b), back=corner(ring,b,a+N);
  const c=(front.deviation>back.deviation ? front.index : back.index)%N;
  const x=p[a], y=p[b], z=p[c];
  const sides=[diameter,dist(y,z),dist(z,x)];
  if (Math.min(...sides)<.15*length || sides[0]+sides[1]+sides[2]<.86*length) return null;
  const coverage=Math.abs(cross(x,y,z)/area);
  if (coverage<.65 || coverage>1.17) return null;
  const [i,j,k]=[a,b,c].sort((u,v)=>u-v);
  const error=Math.max(corner(ring,i,j).deviation,corner(ring,j,k).deviation,corner(ring,k,i+N).deviation);
  return error<.058*length ? 'fire' : null;
}

export function recognize(points) {
  if (!points || points.length<4) return null;
  let span=0;
  for (const p of points) {
    if (!Number.isFinite(p?.x) || !Number.isFinite(p.y)) return null;
    span=Math.max(span,dist(points[0],p));
  }
  if (!span || !Number.isFinite(span)) return null;
  const clean=[points[0]];
  let length=0;
  for (const p of points) {
    const d=dist(clean.at(-1),p);
    if (d<span*.033) continue;
    clean.push(p);
    length+=d;
  }
  if (clean.length<4 || length>span*5) return null;
  const p=sample(clean,false), gap=dist(p[0],p[N]);
  const smoothed=p.reduce((s,v,i)=>i ? s+dist(p[i-1],v) : 0,0);
  if (gap<smoothed*.157) return loop(p);
  return gap>smoothed*.28 && zigzag(p,smoothed) ? 'bolt' : null;
}
