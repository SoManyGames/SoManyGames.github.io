import {roll} from '../head-control.js?v=1';

// Mirror before inference. MediaPipe's 3D Y axis points up, canvas Y points down.
// The median keeps a single misplaced landmark from steering the car.
const pairs=[[54,284],[127,356],[234,454],[93,323]];
export function headRoll(result,w,h){
 const p=result.faceLandmarks[0];
 if(!p)return null;
 const eyes=roll(p,w,h);
 const angles=Number.isFinite(eyes)?[eyes]:[];
 for(const [left,right] of pairs){
  const a=p[left],b=p[right];
  if(!a||!b||[a,b].some(q=>!(q.x>.01&&q.x<.99&&q.y>.01&&q.y<.99)))continue;
  const dx=(b.x-a.x)*w;
  if(dx<Math.min(w,h)*.12)continue;
  angles.push(Math.atan2((b.y-a.y)*h,dx)*180/Math.PI);
 }
 if(angles.length<3)return Number.isFinite(eyes)?eyes:null;
 angles.sort((a,b)=>a-b);
 const mid=angles.length>>1;
 const median=(angles[mid]+angles[(angles.length-1)>>1])/2;
 const m=result.facialTransformationMatrixes?.[0]?.data;
 if(!m||!(Math.hypot(m[0],m[1])>.5))return median;
 const pose=Math.atan2(-m[1],m[0])*180/Math.PI;
 return Math.abs(pose-median)<4?pose*.6+median*.4:median;
}

// One Euro filter in degrees, independent of steering sensitivity.
// https://gery.casiez.net/1euro/
function alpha(hz,dt){return 1/(1+1/(2*Math.PI*hz*dt))}
export class TiltFilter{
 reset(){this.previous=undefined}
 sample(angle,dt){
  if(this.previous===undefined){
   this.previous=this.value=angle;
   this.speed=0;
   return angle;
  }
  const speed=(angle-this.previous)/dt;
  this.previous=angle;
  this.speed+=(speed-this.speed)*alpha(2.4,dt);
  const cutoff=1.4+.22*Math.abs(this.speed);
  this.value+=(angle-this.value)*alpha(cutoff,dt);
  return this.value;
 }
}

const options={outputFaceBlendshapes:false,outputFacialTransformationMatrixes:true};
export async function makeTracker(engine,gpu){
 async function open(delegate){
  const model=await engine();
  try{
   await model.setOptions({...options,baseOptions:{delegate}});
   return model;
  }catch(error){
   model.close();
   throw error;
  }
 }
 let model;
 if(gpu){
  try{model=await open('GPU')}catch{gpu=false}
 }
 if(!gpu)model=await open('CPU');
 let failure;
 return {
  detectForVideo(image,time){
   if(failure)throw failure;
   if(!model)return;
   try{return model.detectForVideo(image,time)}
   catch(error){
    const failed=model;
    model=null;
    try{failed.close()}catch{}
    if(!gpu)throw error;
    // Some GPU drivers fail only when running the first frame.
    gpu=false;
    open('CPU').then(next=>{model=next},err=>{failure=err});
   }
  }
 };
}

export function racingScanner(video){
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 let callback,frame=-1,lastFrame=-1,lastScan=-Infinity,cost=0;
 const onFrame=(_,meta)=>{
  frame=meta.mediaTime;
  callback=video.requestVideoFrameCallback(onFrame);
 };
 return {
  reset(){
   if(callback!==undefined)video.cancelVideoFrameCallback(callback);
   callback=undefined;frame=lastFrame=-1;lastScan=-Infinity;cost=0;
   ctx.clearRect(0,0,canvas.width,canvas.height);
  },
  scan(model,now){
   if(video.readyState<2)return;
   if(video.requestVideoFrameCallback&&callback===undefined){
    callback=video.requestVideoFrameCallback(onFrame);
   }
   const current=callback===undefined?video.currentTime:frame;
   // A 60 Hz camera on a 144 Hz display can deliver two frames just 13.9 ms apart.
   // Trust video frame callbacks. Only pace polling or slow inference by wall time.
   if(current===lastFrame)return;
   const interval=cost>14?32:callback===undefined?16:0;
   if(now-lastScan<interval)return;
   lastFrame=current;lastScan=now;
   const start=performance.now();
   const k=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));
   const w=Math.round(video.videoWidth*k),h=Math.round(video.videoHeight*k);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   ctx.setTransform(-1,0,0,1,w,0);ctx.drawImage(video,0,0,w,h);
   const result=model.detectForVideo(canvas,now);
   if(!result)return;
   cost+=.15*(Math.min(50,performance.now()-start)-cost);
   return headRoll(result,w,h);
  }
 };
}
