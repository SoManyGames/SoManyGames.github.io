// Both measurements use the mirrored frame. The line between the outer eye corners
// cancels head translation; the measured neutral roll also accommodates a tilted phone.
export function roll(p,w,h){
 if(!p||!p[263]||!p[33])return null;
 const a=p[33],b=p[263],dx=(b.x-a.x)*w,dy=(b.y-a.y)*h;
 if(dx<Math.min(w,h)*.093||[a,b].some(q=>q.x<.01||q.x>.99||q.y<.01||q.y>.99))return null;
 return Math.atan2(dy,dx)*180/Math.PI;
}

// Mirror before inference. MediaPipe's 3D Y axis points up, canvas Y points down.
// The median keeps a single misplaced landmark from changing the measured angle.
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
 // Velocity and slope controls must stop immediately at neutral, without filter drift.
 direction(angle,dt,deadZone){
  if(Math.abs(angle)<=deadZone){this.reset();return 0}
  if(angle*this.previous<0)this.reset();
  return this.sample(angle,dt);
 }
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

// Track screen positions in units proportional to the viewport, independent of resolution.
export class PointFilter{
 x=new TiltFilter();
 y=new TiltFilter();
 reset(){this.x.reset();this.y.reset();this.time=undefined}
 sample(point,now,extent){
  if(this.time===undefined||now-this.time>250||extent!==this.extent)this.reset();
  const dt=Math.max(.008,(now-(this.time??now))/1000);
  this.time=now;this.extent=extent;
  const scale=24/Math.max(1,extent);
  return {...point,x:this.x.sample(point.x*scale,dt)/scale,y:this.y.sample(point.y*scale,dt)/scale};
 }
}

export function filterSetting(control,key,reset){
 try{control.checked=localStorage.getItem(key)!=='classic'}catch{control.checked=true}
 const mode=new URLSearchParams(window.frameElement?parent.location.search:location.search).get('filter');
 if(mode==='classic'||mode==='adaptive')control.checked=mode==='adaptive';
 control.onchange=()=>{
  reset();
  try{localStorage.setItem(key,control.checked?'adaptive':'classic')}catch{}
 };
}

export async function faceTracker(options){
 const {engine}=await import('./morgni/face-v1.js');
 return makeTracker(engine,typeof WebGL2RenderingContext!=='undefined',options);
}

export function makeTracker(engine,gpu,{expressions=false,pose=true}={}){
 return withFallback(async delegate=>{
  const model=await engine();
  try{
   await model.setOptions({outputFaceBlendshapes:expressions,outputFacialTransformationMatrixes:pose,baseOptions:{delegate}});
   return model;
  }catch(error){
   model.close();
   throw error;
  }
 },gpu);
}

export async function withFallback(open,gpu=typeof WebGL2RenderingContext!=='undefined'){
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

function diagnostics(label){
 if(!label||typeof window==='undefined')return;
 const query=window.frameElement?parent.location.search:location.search;
 if(new URLSearchParams(query).get('stats')!=='1')return;
 const panel=document.createElement('div');
 panel.id='tracking-stats';
 panel.style.cssText='position:fixed;pointer-events:none;z-index:100;right:10px;top:calc(var(--game-bar) + 60px);padding:6px 10px;border-radius:12px;background:#110d28da;color:white;font:600 12px/1.5 system-ui;text-align:right;white-space:pre-line;font-variant-numeric:tabular-nums';
 let since,last,frames,scans,total;
 const reset=()=>{panel.remove();since=undefined;frames=scans=total=0};
 reset();
 return {
  reset,
  tick(now){
   if(now-last>350)reset();
   last=now;
   since??=now;
   const elapsed=now-since;
   if(elapsed>=1000){
    const rate=n=>Math.round(n*1000/elapsed);
    panel.textContent='Игра  '+rate(frames)+' FPS\n'+label+'  '+rate(scans)+'/с\nОбработка  '+(scans?Math.round(total/scans)+' мс':'—');
    if(!panel.isConnected)document.body.append(panel);
    since=now;frames=scans=total=0;
   }
   frames++;
  },
  record(ms){scans++;total+=ms}
 };
}

// One detection per fresh camera frame. A missing result during GPU recovery is not a lost face.
export function videoFrames(video,label){
 const stats=diagnostics(label);
 let callback,frame=-1,lastFrame=-1,lastScan=-Infinity,cost=0;
 const onFrame=(_,meta)=>{
  frame=meta.mediaTime;
  callback=video.requestVideoFrameCallback(onFrame);
 };
 return {
  reset(){
   if(callback!==undefined)video.cancelVideoFrameCallback(callback);
   callback=undefined;frame=lastFrame=-1;lastScan=-Infinity;cost=0;
   stats?.reset();
  },
  scan(now,detect){
   stats?.tick(now);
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
   const result=detect();
   if(result===undefined)return;
   const ms=performance.now()-start;
   cost+=.15*(Math.min(50,ms)-cost);
   stats?.record(ms);
   return result;
  }
 };
}

export function faceScanner(video,label='Наклон'){
 const frames=videoFrames(video,label);
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
 return {
  reset(){
   frames.reset();
   ctx.clearRect(0,0,canvas.width,canvas.height);
  },
  scan(model,now){
   return frames.scan(now,()=>{
    const k=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));
    const w=Math.round(video.videoWidth*k),h=Math.round(video.videoHeight*k);
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
    ctx.setTransform(-1,0,0,1,w,0);ctx.drawImage(video,0,0,w,h);
    const result=model.detectForVideo(canvas,now);
    if(result)return headRoll(result,w,h);
   });
  }
 };
}
