import {headRoll, TiltFilter, videoFrames} from '../tracking.js?v=1';
import {steering} from '../head-control.js?v=2';
import {pitch} from '../moto-line/pitch.js?v=2';

const degrees = 180/Math.PI;

// A mirrored frame makes positive yaw point to the player's right. Measure
// depth across both eyes and temples. Translation and screen roll cancel out.
export function angles(result,w,h,tilt=true) {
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
  constructor(continuous=false){
    this.continuous=continuous;
    this.reset();
  }
  reset(){
    this.samples=[];
    this.zero=null;
    this.clear();
  }
  clear(){
    this.last=0;
    this.side=this.nod=0;
    this.sideLatch=null;
    this.nodReady=false;
    this.centerSince=null;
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
      this.sideLatch=0;
      this.nodReady=true;
    }
    return progress;
  }
  read(pair,now,thresholds,smooth){
    if(!pair||!this.zero){this.clear();return []}
    if(now-this.last>300 && this.last)this.clear();
    const dt=Math.max(.008,Math.min(.15,(now-this.last)/1000));
    this.last=now;
    const commands=[];
    const [sideLimit,nodLimit]=thresholds;
    const side=pair[0]-this.zero[0], nod=pair[1]-this.zero[1];
    const dead=this.continuous?Math.min(.45,sideLimit*.1):sideLimit*.34;
    const horizontal=smooth?this.filters[0].direction(side,dt,dead):side;
    const vertical=smooth?this.filters[1].direction(nod,dt,nodLimit*.34):nod;
    this.side=Math.max(-1,Math.min(1,steering(horizontal,sideLimit)));
    this.nod=Math.max(-1,Math.min(1,vertical/nodLimit));
    if(!this.continuous){
      if(Math.abs(this.side)<.47)this.sideLatch=0;
      else if(this.sideLatch!==null && Math.abs(this.side)===1 && this.side!==this.sideLatch){
        this.sideLatch=this.side;
        commands.push(this.side>0?'right':'left');
      }
    }

    // Both vertical directions share a lock. A fast return can overshoot zero
    // or skip it entirely. Only fresh, settled neutral frames unlock a new nod.
    if(!this.nodReady){
      if(Math.abs(nod)>Math.min(3,nodLimit*.45))this.centerSince=null;
      else {
        this.centerSince??=now;
        if(now-this.centerSince>=150){
          this.nodReady=true;
          this.filters[1].reset();
        }
      }
    }else if(Math.abs(this.nod)===1){
      commands.push(this.nod>0?'up':'down');
      this.nodReady=false;
      this.centerSince=null;
    }
    return commands;
  }
}
