// A dark straight object emerging from a fist is a second, independent
// measurement of the grip. All geometry below uses the un-stretched image.
const clip = (v, min=0, max=1) => Math.min(max, Math.max(min, v));
const distance = (x,y) => Math.sqrt(x*x+y*y);

// Close small bright gaps between the remote's keys without blurring its sides.
function horizontal(src,dst,w,h,threshold) {
  for (let offset=0; offset<h*w; offset+=w) {
    let n=src[offset]+src[offset+1];
    for (let x=0;x<w;x++) {
      if(x+2<w)n+=src[offset+x+2];
      if(x>2)n-=src[offset+x-3];
      dst[offset+x]=n>=threshold;
    }
  }
}

function vertical(src,dst,w,h,threshold) {
  for (let x=0;x<w;x++) {
    let n=src[x]+src[x+w];
    for (let y=0;y<h;y++) {
      const i=x+y*w;
      if(y+2<h)n+=src[i+2*w];
      if(y>2)n-=src[i-3*w];
      dst[i]=n>=threshold;
    }
  }
}

// Robust line fit. Ignore highlights, fingers and the bevel near the tip.
function edge(samples,count) {
  if(count<9)return null;
  let m=0,c=0;
  for(let eps=16;eps>=1;eps*=.5) {
    let w=0,t=0,y=0,tt=0,ty=0;
    for(let i=0;i<count*2;i+=2){
      const u=samples[i],v=samples[i+1];
      const e=(v-m*u-c)/eps,k=1/(1+e*e);
      w+=k; t+=k*u; y+=k*v; tt+=k*u*u; ty+=k*u*v;
    }
    m=(ty*w-y*t)/Math.max(1,tt*w-t*t);
    c=(y-m*t)/w;
  }
  let support=0;
  for(let i=0;i<count*2;i+=2){
    if(Math.abs(samples[i+1]-m*samples[i]-c)<1.7)support++;
  }
  return {m,c,support};
}

export class Handle {
  constructor() {
    this.canvas=document.createElement('canvas');
    this.ctx=this.canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    this.left=new Float32Array(1024);
    this.right=new Float32Array(1024);
    this.reset();
  }

  reset() {
    this.last=null;
    this.misses=0;
  }

  read(frame,points) {
    const s=360/Math.max(frame.width,frame.height);
    const w=Math.round(frame.width*s),h=Math.round(frame.height*s);
    if(w<32 || h<32)return null;
    if(this.w!==w || this.h!==h) {
      this.reset();
      this.canvas.width=this.w=w;
      this.canvas.height=this.h=h;
      this.mask=new Uint8Array(w*h);
      this.temp=new Uint8Array(w*h);
      this.queue=new Int32Array(w*h);
    }
    this.ctx.drawImage(frame,0,0,w,h);
    const {data}=this.ctx.getImageData(0,0,w,h);
    this.rgb=data;
    const {temp,mask,queue}=this;
    for(let i=0,j=0;i<mask.length;i++,j+=4){
      const r=data[j],g=data[j+1],b=data[j+2];
      mask[i]=(b>r+7 && r<188 || b>r+1 && r<40 || r<22) && b<225 && g<190;
    }
    horizontal(mask,temp,w,h,1);
    vertical(temp,mask,w,h,1);
    horizontal(mask,temp,w,h,5);
    vertical(temp,mask,w,h,5);

    let hand=null;
    if(points?.[18]){
      let x=0,y=0;
      const ids=[0,1,2,5,6,9,10,13,14,17,18];
      for(const i of ids){x+=points[i].x*w;y+=points[i].y*h}
      x/=ids.length;y/=ids.length;
      let radius=0;
      for(const i of ids)radius=Math.max(radius,distance(points[i].x*w-x,points[i].y*h-y));
      hand={x,y,radius};
    }
    this.hand=hand;
    let best=null;
    for(let i=0;i<mask.length;i++){
      if(mask[i]!==1)continue;
      let size=1,x=0,y=0,xx=0,xy=0,yy=0;
      queue[0]=i;mask[i]=2;
      for(let j=0;j<size;j++){
        const a=queue[j],u=a%w,v=(a/w)|0;
        x+=u;y+=v;xx+=u*u;xy+=u*v;yy+=v*v;
        if(mask[a-1]===1){mask[a-1]=2;queue[size++]=a-1}
        if(mask[a+1]===1){mask[a+1]=2;queue[size++]=a+1}
        if(mask[a-w]===1){mask[a-w]=2;queue[size++]=a-w}
        if(mask[a+w]===1){mask[a+w]=2;queue[size++]=a+w}
      }
      if(size<260)continue;
      x/=size;y/=size;
      xx=xx/size-x*x;xy=xy/size-x*y;yy=yy/size-y*y;
      const angle=Math.atan2(-2*xy,yy-xx)*.5;
      const length=Math.sqrt(6*(xx+yy+distance(2*xy,xx-yy)));
      if(length<35 || length>300)continue;
      let result=this.fit(x,y,angle,length);
      // A dark background can merge with the far end of the handle.
      // Retry the near half alone, keeping both complete side edges.
      if(!result && !this.last && !best && length>107 && size>1500){
        for(const sign of [1,-1]){
          const d=sign*length*.24;
          result=this.fit(x+d*Math.sin(angle),y-d*Math.cos(angle),angle,.56*length);
          if(result)break;
        }
      }
      if(result && (!best || result.score>best.score))best=result;
    }
    if(this.last && (!best || best.confidence<.67 || distance(best.x-this.last.x,best.y-this.last.y)>32)){
      const line=this.last;
      for(const len of [104,78,56]){
        const prev=this.fit(line.x+.5*len*Math.sin(line.angle),line.y-.5*len*Math.cos(line.angle),line.angle,len);
        if(prev && (!best || prev.score>best.score*.8))best=prev;
        if(prev?.confidence>.7)break;
      }
    }
    if(!best) {
      if(++this.misses>3)this.reset();
      return null;
    }
    best.roll=this.twist(best,s);
    this.last=best;
    this.misses=0;
    const {x,y,angle,width,confidence,tilt,roll}=best;
    return {x:x*frame.width/w,y:y*frame.height/h,angle,width:width/s,confidence,tilt,roll};
  }

  // The key side has many small highlights along the shaft. Once the broad
  // face is visible, retain its side until the remote turns edge-on again.
  twist({x,y,angle,width,length,tilt},scale) {
    const {w,h,rgb,last}=this;
    const dx=Math.sin(angle),dy=-Math.cos(angle);
    const step=4*(Math.round(dx*2)+Math.round(dy*2)*w);
    // Upscaling a small camera frame attenuates the key highlights.
    const threshold=36*clip(.5/scale,.62,1);
    let peaks=0,count=0;
    for(let t=7;t<Math.min(70,length*.87);t+=2){
      for(let j=-6;j<=6;j++){
        const u=Math.round(x-dy*j*width*.06+dx*t),v=Math.round(y+dx*j*width*.06+dy*t);
        if(u<2 || v<2 || u>=w-2 || v>=h-2)continue;
        const i=(u+w*v)*4;
        const peak=rgb[i]-.5*(rgb[i+step]+rgb[i-step]);
        if(peak>threshold)peaks++;
        count++;
      }
    }
    const strong=peaks/Math.max(1,count);
    let back=last ? last.roll>Math.PI*.5 : strong<.017;
    if(width<14 && strong<.009)back=true;
    if(width<22 && strong>.018)back=false;
    const broad=Math.max(width*1.02,36.5,37.9+(tilt-.61)*24);
    const roll=Math.acos(clip((width/broad-.3)/.72));
    return back ? Math.PI-roll : roll;
  }

  fit(x,y,angle,length) {
    const {w,h,mask,left,right}=this;
    let support,width,slope;
    for(let pass=0;pass<2;pass++){
      const dx=Math.sin(angle),dy=-Math.cos(angle);
      let n=0,m=0;
      const span=Math.round((pass && Math.abs(slope)>.13 ? .30 : .43)*length);
      for(let t=-span;t<=span;t++){
        const cx=x+t*dx,cy=y+t*dy;
        if(cx<3 || cy<3 || cx>=w-3 || cy>=h-3 || !mask[Math.round(cx)+w*Math.round(cy)])continue;
        for(let sign=-1;sign<=1;sign+=2){
          for(let j=1;j<=65;j++){
            const offset=j*sign;
            const u=Math.round(cx-dy*offset),v=Math.round(cy+dx*offset);
            if(u<3 || v<3 || u>=w-3 || v>=h-3)break;
            if(!mask[u+v*w]){
              if(sign<0){left[n++]=t;left[n++]=offset+.5}
              else {right[m++]=t;right[m++]=offset-.5}
              break;
            }
          }
        }
      }
      const a=edge(left,n/2),b=edge(right,m/2);
      if(!a || !b)return null;
      support=Math.min(a.support,b.support);
      width=b.c-a.c;
      slope=b.m-a.m;
      if(width<6 || width>80 || Math.abs(slope)>.52 || support<10)return null;
      x-=dy*(a.c+b.c)*.5;
      y+=dx*(a.c+b.c)*.5;
      angle+=Math.atan((a.m+b.m)*.5);
    }
    if(support<.27*length || length<width*1.35)return null;
    const first=this.contact(x,y,angle,width,length,support,slope);
    const second=this.contact(x,y,angle+Math.PI,width,length,support,-slope);
    return !second || (first && first.score>second.score) ? first : second;
  }

  contact(x,y,angle,width,length,support,slope) {
    const {w,h,rgb,hand,last}=this;
    const dx=Math.sin(angle),dy=-Math.cos(angle);
    // Search along the shaft for the strongest persistent dark-to-skin transition.
    const n=Math.max(6,Math.round(.1*length));
    let best=0,t0=0;
    const span=Math.round(length*.8);
    let total=0;
    const samples=this.left;
    for(let t=0;t<span+n;t++){
      const cx=x-t*dx,cy=y-t*dy;
      for(let j=-2;j<=2;j++){
        const u=Math.round(cx-dy*j*width*.09),v=Math.round(cy+dx*j*width*.09);
        if(u<0 || v<0 || u>=w || v>=h) continue;
        const i=(u+w*v)*4,r=rgb[i],g=rgb[i+1],b=rgb[i+2];
        if(r>102 && r>b-16 && r>g-6 || r>180 && b<r+25)total++;
      }
      samples[t]=total;
      if(t<2*n)continue;
      const score=(total-2*samples[t-n]+samples[t-2*n])/(n*5);
      if(score>best){best=score;t0=t-n+.5}
    }
    if(best<.60 || t0<length*.21)return null;
    x-=dx*t0;y-=dy*t0;
    const proximity=hand ? distance(hand.x-x,hand.y-y)/Math.max(12,hand.radius) : 0;
    const delta=last ? distance(last.x-x,last.y-y) : 0;
    if(proximity>1.8 && (!last || delta>28))return null;
    if(!hand && !last && (length<82 || Math.abs(slope)>.27))return null;
    if(length<46 || delta>52 || length<68 && width<11 && width<hand?.radius*.42)return null;
    // When the fist detector drops out, distinguish the two ends from
    // the colour behind each end. A straight dark line alone is ambiguous.
    let contrast=1;
    if(!hand && !last){
      let skin=0,warm=0;
      for(let t=6;t<=28;t+=4)for(let j=-3;j<=3;j++){
        const u=Math.round(x-dx*t-dy*j*4),v=Math.round(y-dy*t+dx*j*4);
        if(u<0 || u>=w || v<0 || v>=h)continue;
        const i=(u+w*v)*4,r=rgb[i],g=rgb[i+1],b=rgb[i+2];
        warm+=r;
        if(r>85 && r-g>3 && r>b-8 && b>=g-22)skin++;
      }
      if(skin<14)return null;
      contrast=.6+.4*warm/(42*255);
    }
    const confidence=best*clip(support/(length*.55));
    const score=confidence*contrast*Math.sqrt(length)/(1+Math.min(proximity,1)*.3+Math.min(delta/40,2));
    return {x,y,length,angle:Math.atan2(dx,-dy),width,confidence,score,tilt:Math.atan(275*slope/width),roll:0};
  }
}
