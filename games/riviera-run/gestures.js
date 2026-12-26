import {headRoll, TiltFilter, videoFrames} from '../tracking.js?v=1';
import {pitch} from '../moto-line/pitch.js?v=2';

const degrees = 180/Math.PI;
const unit=value=>Math.max(-1,Math.min(1,value));

// A mirrored frame makes positive yaw point to the player's right. Measure
// depth across both eyes and temples. Translation and screen roll cancel out.
function headYaw(p,w,h) {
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
  return samples[samples.length>>1];
}

export function angles(result,w,h,mode='both') {
  const p=result.faceLandmarks[0];
  const up=pitch(p,w,h);
  if(up===null)return null;
  const roll=mode==='yaw'?0:headRoll(result,w,h);
  const yaw=mode==='roll'?0:headYaw(p,w,h);
  return Number.isFinite(roll)&&Number.isFinite(yaw)?[roll,up,yaw]:null;
}

// Compare fractions of the two thresholds, never add two weak movements.
// Near a tie in opposite directions keep the active swipe until one wins.
function lateral(roll,yaw,latch) {
  const difference=Math.abs(roll)-Math.abs(yaw);
  if(roll*yaw<0 && Math.abs(difference)<.25 && Math.min(Math.abs(roll),Math.abs(yaw))>=1){
    if(!latch)return 0;
    return Math.sign(roll)===latch?roll:yaw;
  }
  return difference>=0?roll:yaw;
}

export function scanner(video) {
  const frames=videoFrames(video,'Голова');
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{alpha:false});
  return {
    reset(){ frames.reset();canvas.width=0 },
    scan(model,now,mode){
      return frames.scan(now,()=>{
        const scale=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));
        const w=Math.round(video.videoWidth*scale), h=Math.round(video.videoHeight*scale);
        if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
        ctx.setTransform(-1,0,0,1,w,0);
        ctx.drawImage(video,0,0,w,h);
        const result=model.detectForVideo(canvas,now);
        if(result)return angles(result,w,h,mode);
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
    this.previousPose=null;
    this.side=this.nod=0;
    this.sideLatch=null;
    this.nodReady=false;
    this.lastNod=0;
    this.peak=0;
    this.motion=[];
    this.rest=null;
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
      this.last=now;
      this.previousPose=this.zero;
      this.motion.push({angle:0,time:now});
      this.sideLatch=0;
      this.nodReady=true;
    }
    return progress;
  }
  // Measure the stroke from a recent pose, even if it is already far from
  // the calibrated centre. The final side of centre decides the action.
  stroke(angle,now,limit){
    // A held pose can start another flick in the same direction. Only a
    // tracking gap needs a steady reference before accepting either direction.
    if(!this.nodReady || this.lastNod){
      if(!this.rest||Math.abs(angle-this.rest.angle)>1.8){
        this.rest={angle,time:now,frames:1};
      }else if(++this.rest.frames>=3 && now-this.rest.time>=110){
        this.nodReady=true;
        this.lastNod=0;
        this.motion.length=0;
      }
      if(!this.nodReady)return;
    }

    while(this.motion.length && now-this.motion[0].time>170)this.motion.shift();
    const direction=Math.sign(angle);
    const travel=Math.max(2.8,limit*.62);
    const speed=24+limit*1.25; // degrees per second
    // A reversal must clearly pass neutral. Returning to centre alone does
    // nothing, even when it is faster than the preceding outward stroke.
    const crossing=this.lastNod ? direction!==this.lastNod :
      this.motion.some(p=>p.angle*direction < -travel);
    const endZone=crossing?Math.max(4.5,limit*.8):travel;
    const previous=this.motion.at(-1);
    if(previous && Math.abs(angle)>=endZone && (angle-previous.angle)*direction>0){
      for(const start of this.motion){
        const distance=(angle-start.angle)*direction;
        const elapsed=(now-start.time)/1000;
        if(distance<travel||distance<speed*elapsed)continue;
        // Repeating the same flick needs a fresh wind-up, not follow-through.
        if(direction===this.lastNod && this.peak-start.angle*direction<travel*.8)continue;
        this.lastNod=direction;
        this.peak=Math.abs(angle);
        this.rest={angle,time:now,frames:1};
        this.motion=[{angle,time:now}];
        return direction>0?'up':'down';
      }
    }
    if(this.lastNod && angle*this.lastNod>this.peak){
      this.peak=angle*this.lastNod;
      this.motion.length=0;
    }
    this.motion.push({angle,time:now});
  }
  read(pair,now,thresholds,smooth){
    if(!pair||!this.zero){this.clear();return []}
    if(now-this.last>300 && this.last)this.clear();
    const dt=Math.max(.008,Math.min(.15,(now-this.last)/1000));
    this.last=now;
    const commands=[];
    const [sideLimit,nodLimit,yawLimit]=thresholds;
    const roll=(pair[0]-this.zero[0])/sideLimit;
    const nod=pair[1]-this.zero[1];
    const yaw=yawLimit?(pair[2]-this.zero[2])/yawLimit:0;
    const side=lateral(roll,yaw,this.sideLatch);
    // On a whip across both axes the face mesh can briefly pitch by 5–6°
    // near neutral. Keep the prior reference for the next measurement.
    const prev=this.previousPose;
    this.previousPose=pair;
    const uncertain=yawLimit && prev && dt<.1 && Math.abs(nod)<6.5 &&
      Math.abs(pair[0]-prev[0])>10 && Math.abs(pair[2]-prev[2])>8;
    const horizontal=smooth?this.filters[0].direction(side*sideLimit,dt,sideLimit*.34)/sideLimit:side;
    // Test the threshold on the captured frame. The smoothed gauge can
    // otherwise miss the tip of a short left-right flick entirely.
    const swipe=Math.abs(side)>=1?Math.sign(side):0;
    this.side=swipe || unit(horizontal);
    // Both gestures share one latch, including when a turn trails a tilt.
    if(Math.max(Math.abs(roll),Math.abs(yaw))<.47)this.sideLatch=0;
    else if(swipe && this.sideLatch!==null && swipe!==this.sideLatch){
      this.sideLatch=swipe;
      commands.push(swipe>0?'right':'left');
    }

    // Keep the gauge smooth without adding filter latency to short flicks.
    if(uncertain)return commands;
    const vertical=smooth?this.filters[1].sample(nod,dt):nod;
    this.nod=unit(vertical/Math.max(12,nodLimit));
    const command=this.stroke(nod,now,nodLimit);
    if(command)commands.push(command);
    return commands;
  }
}
