// Sample a small patch before drawing the skeleton. Look for two edges of
// the arm, using the wrist itself as a colour reference in this frame.
export class Forearm {
  constructor(canvas) {
    canvas.width = canvas.height = 96;
    this.ctx = canvas.getContext('2d',{alpha:false,willReadFrequently:true});
  }

  reset() {
    this.ctx.clearRect(0,0,96,96);
  }

  read(frame,points) {
    if (!points?.[17]) return null;
    const {width:w,height:h}=frame;
    const x=points[0].x*w, y=points[0].y*h;
    let dx=0, dy=0, radius=0;
    for (const k of [5,9,13,17]) {
      const u=x-points[k].x*w, v=y-points[k].y*h;
      dx+=u;
      dy+=v;
      radius=Math.max(radius,Math.hypot(u,v));
    }
    if (!(radius>12)) return null;
    // 32 pixels from the wrist to the outer knuckle, independent of resolution.
    const r=radius*1.5;
    this.reset();
    this.ctx.drawImage(frame,x-r,y-r,2*r,2*r,0,0,96,96);
    return armAxis(this.ctx.getImageData(0,0,96,96).data,Math.atan2(dy,dx));
  }
}

export function armAxis(data,angle) {
  const offset=(x,y)=>(Math.round(y+48)*96+Math.round(x+48))*4;
  const center=offset(Math.cos(angle)*6,Math.sin(angle)*6);
  const distance=(i,j)=>Math.max(Math.abs(data[i]-data[j]),
    Math.abs(data[i+1]-data[j+1]),Math.abs(data[i+2]-data[j+2]));
  let best=0, axis=null;
  // Search around the line from knuckles to wrist. Ignore incomplete
  // cross-sections, low-contrast backgrounds and edges of the camera frame.
  for(let k=-12;k<=12;k++) {
    const a=angle+k*Math.PI/30, u=Math.cos(a), v=Math.sin(a);
    let sum=0, drift=0, length=0, count=0;
    for(const t of [10,17,24,31]) {
      const sample=s=>offset(t*u-v*s,t*v+u*s);
      const mid=sample(0);
      if(!data[mid+3] || distance(center,mid)>58) break;
      const edge=sign=>{
        for(let s=2;s<=28;s++) {
          const outside=sample(s*sign);
          if(!data[outside+3]) return 0;
          if(distance(outside,mid)>44 && distance(outside,sample((s-2)*sign))>20) return s;
        }
        return 0;
      };
      const left=edge(-1), right=edge(1);
      const width=left+right;
      if(!left || !right || width<13 || width>48) continue;
      const shift=(right-left)*.5;
      sum+=1-Math.abs(shift)/width;
      drift+=shift*t;
      length+=t*t;
      count++;
    }
    const score=sum-.012*k*k;
    if(count>=2 && score>best) {
      best=score;
      const fitted=a+Math.atan2(drift,length);
      axis={x:Math.cos(fitted),y:-Math.sin(fitted)};
    }
  }
  return axis;
}
