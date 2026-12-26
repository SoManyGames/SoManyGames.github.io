import {headRoll, TiltFilter, videoFrames} from '../tracking.js?v=1';
import {pitch} from '../moto-line/pitch.js?v=2';

const degrees = 180/Math.PI;

// A mirrored frame makes positive yaw point to the player's right. Measure
// depth across both eyes and temples. Translation and screen roll cancel out.
export function angles(result,w,h,tilt=false) {
  const p=result.faceLandmarks[0];
  const up=pitch(p,w,h);
  if(up===null)return null;
  let turn;
  if(tilt)turn=headRoll(result,w,h);
  else {
    const samples=[];
    for (const [i,j] of [[33,263],[127,356],[234,454]]) {
      const a=p[i], b=p[j];
      if(!a || !b || a.x<.01 || b.x>.99)continue;
      const span=Math.hypot((b.x-a.x)*w,(b.y-a.y)*h);
      if(span<.09*Math.min(w,h))continue;
      const yaw=Math.atan2((b.z-a.z)*w,span)*degrees;
      if(Number.isFinite(yaw))samples.push(yaw);
    }
    samples.sort((a,b)=>a-b);
    turn=samples[samples.length>>1];
  }
  return Number.isFinite(turn)?[turn,up]:null;
}

export function scanner(video) {
  const frames=videoFrames(video,'Голова');
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{alpha:false});
  return {
    reset(){ frames.reset();canvas.width=0 },
    scan(model,now,tilt){
      return frames.scan(now,()=>{
        const scale=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));
        const w=Math.round(video.videoWidth*scale), h=Math.round(video.videoHeight*scale);
        if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
        ctx.setTransform(-1,0,0,1,w,0);
        ctx.drawImage(video,0,0,w,h);
        const result=model.detectForVideo(canvas,now);
        if(result)return angles(result,w,h,tilt);
      });
    }
  };
}

export class Gestures {
  filters=[new TiltFilter(), new TiltFilter()];
  constructor(){this.reset()}
  reset(){
    this.samples=[];
    this.zero=null;
    this.clear();
  }
  clear(){
    this.last=0;
    this.latch=[null,null];
    this.filters.forEach(f=>f.reset());
  }
  calibrate(pair,now){
    if(!pair || now-this.last>300 || this.samples.some(s=>pair.some((x,i)=>Math.abs(x-s[i])>3)))this.reset();
    if(!pair)return 0;
    this.last=now;
    if(!this.samples.length)this.since=now;
    this.samples.push(pair);
    const progress=Math.min(1,(now-this.since)/1250,this.samples.length/10);
    if(progress===1) {
      this.zero=pair.map((_,i)=>this.samples.map(s=>s[i]).sort((a,b)=>a-b)[this.samples.length>>1]);
      this.clear();
      this.latch=[0,0];
    }
    return progress;
  }
  read(pair,now,thresholds,smooth){
    if(!pair||!this.zero){this.clear();return []}
    if(now-this.last>300 && this.last)this.clear();
    const dt=Math.max(.008,Math.min(.15,(now-this.last)/1000));
    this.last=now;
    const commands=[];
    pair.forEach((value,i)=>{
      const raw=value-this.zero[i], threshold=thresholds[i];
      const angle=smooth?this.filters[i].direction(raw,dt,threshold*.34):raw;
      // Return to neutral to re-arm. Reversals can fire without a neutral frame.
      if(Math.abs(angle)<threshold*.47)this.latch[i]=0;
      else if(this.latch[i]!==null && Math.abs(angle)>=threshold && Math.sign(angle)!==this.latch[i]){
        this.latch[i]=Math.sign(angle);
        commands.push(i===0?(angle>0?'right':'left'):(angle>0?'up':'down'));
      }
    });
    return commands;
  }
}
