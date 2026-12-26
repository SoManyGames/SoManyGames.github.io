// Measure in a small copy of the complete camera image. Angles, radii and
// positions are returned in the input canvas coordinate system (+Y down).
const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x));
// Ignore the outer few pixels when fitting the direction. A dark camera
// border can join the wrist to unrelated objects across the whole screen.
const margin=5;
const palm = [0,2,5,6,9,10,13,14,17,18];
const arc = Array.from({length:21},(_,i) => {
  const phase=(i-10)*Math.PI/16;
  return [Math.sin(phase),-Math.cos(phase)];
});
const palmArc=arc.slice(1,-1);
const median = values => values.sort((a,b)=>a-b)[values.length>>1];

// Local chroma tends to change less than brightness when fingers fold.
// Sample an interior patch to avoid assuming a particular skin tone.
function sample(data,w,h,x,y,r) {
  const colors=[];
  for(let i=-5;i<=5;i++) for(let j=-5;j<=5;j++) {
    const u=Math.round(x+j*r*.15),v=Math.round(y+i*r*.15);
    if(u<0 || v<0 || u>=w || v>=h) continue;
    const k=4*(u+v*w), l=data[k+1];
    colors.push([l,data[k]-l,data[k+2]-l]);
  }
  if(colors.length<18) return null;
  const core=colors.sort((u,v)=>v[0]-u[0]).slice(0,Math.ceil(colors.length*.45));
  return [core[core.length>>1][0],median(core.map(p=>p[1])),median(core.map(p=>p[2]))];
}

// Least squares fit to the support of the silhouette, excluding the arc
// that faces the elbow. This can span gaps between curled fingers.
function disk(xs,ys,n,cx,cy,r,ux,uy,angles,passes) {
  for(let pass=0;pass<passes;pass++) {
    const limit=(pass ? 2.25 : 4.8)*r*r;
    let v=0,d=0,k=0,vv=0,dd=0,offset=0;
    for(const [across,along] of angles) {
      const dx=uy*across+ux*along,dy=-ux*across+uy*along;
      let max=-Infinity;
      for(let j=0;j<n;j++) {
        const x=xs[j]-cx,y=ys[j]-cy;
        if(x*x+y*y<limit) max=Math.max(max,x*dx+y*dy);
      }
      if(!Number.isFinite(max)) return null;
      v+=max*across;
      d+=max*along;
      vv+=across*across;
      dd+=along*along;
      k+=max;
      offset+=along;
    }
    const a=v/vv, b=(d-k*offset/angles.length)/(dd-offset*offset/angles.length);
    cx+=uy*a+ux*b;
    cy+=uy*b-ux*a;
    r=(k-offset*b)/angles.length;
  }
  return [cx,cy,r];
}

// Prefer an observed edge to a line through the centre of a clipped arm.
// Near the elbow the silhouette normally widens by about 1/8 on each side.
function tangent(xs,ys,n,w,h,x,y,ux,uy,r) {
  let total=0,weight=0;
  for(const sign of [-1,1]) {
    let end=0;
    for(let i=0;i<n;i++) {
      if(xs[i]<=margin || xs[i]>=w-margin-1 || ys[i]<=margin || ys[i]>=h-margin-1) continue;
      const a=xs[i]-x,b=ys[i]-y;
      if(sign*(a*uy-b*ux)<0) continue;
      end=Math.max(end,a*ux+b*uy);
    }
    if(end<r*1.52) continue;
    const start=Math.max(r*.88,end-Math.min(r*1.95,end*.54));
    let offset=0,slope=0,support=0;
    for(let pass=0;pass<3;pass++) {
      let u=0,v=0,uv=0,uu=0,ww=0;
      for(let i=0;i<n;i++) {
        if(xs[i]<=margin || xs[i]>=w-margin-1 || ys[i]<=margin || ys[i]>=h-margin-1) continue;
        const a=xs[i]-x,b=ys[i]-y;
        const t=a*ux+b*uy,d=a*uy-b*ux;
        if(t<start || d*sign<0) continue;
        const k=pass ? 1/(1+((d-offset-t*slope)/3)**2) : 1;
        u+=t*k; v+=d*k; uv+=t*d*k; uu+=t*t*k; ww+=k;
      }
      if(ww<7) break;
      slope=(uv-u*v/ww)/Math.max(1,uu-u*u/ww);
      offset=(v-slope*u)/ww;
      support=ww;
    }
    const trust=Math.min(1,support/(end-start))*(end-start)**2;
    total+=trust*(Math.atan(slope)-sign*.123);
    weight+=trust;
  }
  const theta=total/(weight+r*r*.48);
  return [ux*Math.cos(theta)+uy*Math.sin(theta),uy*Math.cos(theta)-ux*Math.sin(theta)];
}

export class Outline {
  constructor(canvas=document.createElement('canvas')) {
    this.ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    this.mask=new Uint8Array(320*320);
    this.raw=new Uint8Array(this.mask.length);
    this.queue=new Int32Array(this.mask.length);
    this.xs=new Int16Array(this.mask.length);
    this.ys=new Int16Array(this.mask.length);
  }

  reset() {
    this.last=null;
  }

  read(frame,points,handle) {
    const scale=320/Math.max(frame.width,frame.height);
    const w=Math.round(frame.width*scale),h=Math.round(frame.height*scale);
    const {ctx,mask,queue,xs,ys}=this;
    if(ctx.canvas.width!==w || ctx.canvas.height!==h) {
      ctx.canvas.width=w;
      ctx.canvas.height=h;
      this.reset();
    }
    const previous=this.last;
    let x,y,r;
    if(points?.[18]) {
      x=y=r=0;
      for(const i of palm) {
        x+=points[i].x*w;
        y+=points[i].y*h;
      }
      x/=palm.length; y/=palm.length;
      for(const i of palm) r=Math.max(r,Math.hypot(points[i].x*w-x,points[i].y*h-y));
      if(previous && Math.hypot(x-previous.x,y-previous.y)<1.18*previous.r) {
        x=.32*x+.68*previous.x;
        y=.32*y+.68*previous.y;
        r=previous.r;
      }
    } else if(previous) ({x,y,r}=previous);
    else if(handle) {
      r=handle.width*scale*1.6;
      x=handle.x*scale-r*.65*Math.sin(handle.angle);
      y=handle.y*scale+r*.65*Math.cos(handle.angle);
    } else return null;
    if(!(r>4 && x>=0 && x<w && y>=0 && y<h)) return null;
    ctx.drawImage(frame,0,0,w,h);
    const data=ctx.getImageData(0,0,w,h).data;
    const color=sample(data,w,h,x,y,r);
    if(!color) return null;
    if(previous && (points || handle) && Math.hypot(previous.x-x,previous.y-y)<r*.7) {
      for(let i=0;i<3;i++) color[i]=Math.round(color[i]*.32+previous.color[i]*.68);
    }
    const [l,a,b]=color;
    if(previous && !points && !handle &&
      (Math.abs(l-previous.color[0])>46 || Math.abs(a-previous.color[1])+Math.abs(b-previous.color[2])>18)) return null;
    // Saturation falls in bright areas. Allow a larger change in the red
    // channel on the shaded fingers, but reject warm background colours.
    const light=l>165 && a<32 && b>=-7 && b<=12;
    const raw=this.raw;
    const minBlue=clamp(b-5,-8,-3);
    let first=-1,near=Infinity;
    for(let i=0;i<w*h;i++) {
      const g=data[i*4+1],dr=data[i*4]-g-a,db=data[i*4+2]-g-b;
      const good=light ?
        (g>l*.22 || dr>9) && g<l+70 && dr>-19 && dr<65 && db<22 &&
        b+db> (g>l*.86 ? -9 : dr>8 ? -11 : minBlue) && (g>l*.79 || a+dr>=0 || b+db>1) &&
        (g>l*.62 || a+dr>2) && (b>=0 || a+dr+b+db>1 || (g>l*.94 && dr+a>=0)) :
        g>l*.39 && g<l+68 && dr>-13 && dr<36 &&
        db>-(g>l*.85 ? 9 : 5) && db<17 && dr+db> -16;
      raw[i]=good ? 1:0;
    }
    // A majority pass removes isolated compression blocks and narrow bridges.
    mask.fill(0,0,w*h);
    for(let v=margin;v<h-margin;v++) {
      const row=v*w;
      for(let u=margin;u<w-margin;u++) {
        const i=row+u;
        const votes=raw[i-1]+raw[i+1]+raw[i-w]+raw[i+w]+
          raw[i-w-1]+raw[i-w+1]+raw[i+w-1]+raw[i+w+1];
        mask[i]=votes+raw[i]>=5 ? 1:0;
        if(mask[i] && near>1) {
          const d=(u-x)**2+(v-y)**2;
          if(d<near) {first=i;near=d;}
        }
      }
    }
    if(first<0 || near>r*r*.32) return null;

    // Follow only the component containing the hand. Its intersection
    // with the image border usually gives a better axis than the knuckles.
    let count=0,n=0,bx=0,by=0,edge=0;
    queue[count++]=first; mask[first]=2;
    for(let i=0;i<count;i++) {
      const p=queue[i];
      const left=mask[p-1],right=mask[p+1],up=mask[p-w],down=mask[p+w];
      if(left===1) {mask[p-1]=2;queue[count++]=p-1;}
      if(right===1) {mask[p+1]=2;queue[count++]=p+1;}
      if(up===1) {mask[p-w]=2;queue[count++]=p-w;}
      if(down===1) {mask[p+w]=2;queue[count++]=p+w;}
      if(left && right && up && down) continue;
      const u=p%w,v=Math.floor(p/w);
      if(u<=margin || v<=margin || u>=w-margin-1 || v>=h-margin-1) {
        bx+=u; by+=v; edge++;
      }
      xs[n]=u;ys[n++]=v;
    }
    if(count<w*h*.004 || count>w*h*.51 || n<28 || n>count*.54) return null;
    let dx=0,dy=0;
    if(edge>6) {
      dx=bx/edge-x;
      dy=by/edge-y;
    } else if(points?.[0]) {
      dx=points[0].x*w-x;
      dy=points[0].y*h-y;
    } else return null;
    const distance=Math.hypot(dx,dy);
    if(distance<.45*r) return null;
    const candidate=disk(xs,ys,n,x,y,r,dx/distance,dy/distance,arc,2);
    if(!candidate) return null;
    let [ux,uy]=tangent(xs,ys,n,w,h,candidate[0],candidate[1],dx/distance,dy/distance,candidate[2]);
    const short=clamp(2.82-distance/candidate[2],0,1)*(handle ? .08:1);
    ux+=short*(dx/distance-ux);
    uy+=short*(dy/distance-uy);
    if(points?.[0] && short) {
      let vx=0,vy=0;
      for(const i of palm) {
        vx+=(points[0].x-points[i].x)*w;
        vy+=(points[0].y-points[i].y)*h;
      }
      const len=Math.hypot(vx,vy);
      if(vx*ux+vy*uy>.63*len) {
        const blend=.24*short;
        ux+=blend*(vx/len-ux);
        uy+=blend*(vy/len-uy);
      }
    }
    const length=Math.hypot(ux,uy);
    ux/=length;uy/=length;
    const fit=disk(xs,ys,n,x,y,r,ux,uy,handle ? arc:palmArc,4);
    if(!fit) return null;
    const [cx,cy,radius]=fit;
    if(radius<6 || radius>Math.min(w,h)*.47 || Math.hypot(cx-x,cy-y)>radius*1.4) return null;
    const sections=[];
    let width=2*radius;
    const step=radius*.1;
    for(let j=0;j<=60;j++) {
      const t=j*step;
      let left=Infinity,right=-Infinity,leftCut=false,rightCut=false;
      for(let i=0;i<n;i++) {
        const rx=xs[i]-cx,ry=ys[i]-cy;
        if(Math.abs(rx*ux+ry*uy-t)>step*.73) continue;
        const v=rx*uy-ry*ux;
        const cut=xs[i]<=margin || xs[i]>=w-margin-1 || ys[i]<=margin || ys[i]>=h-margin-1;
        if(v<left) {left=v;leftCut=cut;}
        if(v>right) {right=v;rightCut=cut;}
      }
      if(right<=left || leftCut&&rightCut) continue;
      if(rightCut) right=Math.max(right,left+width+step*.18);
      if(leftCut) left=Math.min(left,right-width-step*.18);
      width=right-left;
      if(width<radius*.56 || width>radius*3.1) continue;
      const middle=.5*(right+left);
      sections.push([(cx+t*ux+middle*uy+.5)/scale,(cy+t*uy-middle*ux+.5)/scale,width/(2*scale)]);
    }
    if(sections.length<7) return null;
    // Reattach the visible pieces at the border without growing sideways.
    // The mask is a scratch buffer valid until the next call.
    mask.fill(0,0,w*h);
    for(let i=0;i<count;i++) mask[queue[i]]=1;
    for(let i=0;i<n;i++) {
      const u=xs[i],v=ys[i];
      if(u!==margin && v!==margin && u!==w-margin-1 && v!==h-margin-1) continue;
      const dir=u===margin ? -1 : u===w-margin-1 ? 1 : v===margin ? -w : w;
      for(let j=1;j<=margin;j++) {
        const pos=u+w*v+j*dir;
        if(!raw[pos]) break;
        mask[pos]=1;
      }
    }
    this.last={x:cx,y:cy,r:radius,color};
    return {center:[(cx+.5)/scale,(cy+.5)/scale],radius:radius/scale,axis:[ux,uy],
      mask:{rgba:data,data:mask.subarray(0,w*h),width:w,height:h},sections,confidence:clamp(sections.length/18,0,1)};
  }
}
