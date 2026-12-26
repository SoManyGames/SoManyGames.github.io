import {withFallback} from '../tracking.js?v=1';
import {HandLandmarker} from './lib/mediapipe.js';

function bytes(id) {
 const b=atob(document.getElementById(id).textContent), a=new Uint8Array(b.length);
 for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);
 return a;
}
export function makeTracker(numHands=1){
 return withFallback(delegate=>openHands(numHands,delegate));
}
async function openHands(numHands,delegate){
 const embedded=!!document.getElementById('loader');
 const url=(id,type,file)=>embedded?URL.createObjectURL(new Blob([bytes(id)],{type})):new URL('lib/'+file,import.meta.url).href;
 const wasmLoaderPath=url('loader','text/javascript','vision_wasm_internal.js');
 const wasmBinaryPath=url('wasm','application/wasm','vision_wasm_internal.wasm');
 const baseOptions=embedded?{modelAssetBuffer:bytes('model')}:{modelAssetPath:new URL('lib/hand_landmarker.task',import.meta.url).href};
 try{
  return await HandLandmarker.createFromOptions({wasmLoaderPath,wasmBinaryPath},{
    baseOptions:{...baseOptions,delegate},
    numHands,runningMode:'VIDEO',minHandDetectionConfidence:.46,
    minTrackingConfidence:.45,minHandPresenceConfidence:.46
  });
 }finally{
  if(embedded){URL.revokeObjectURL(wasmLoaderPath); URL.revokeObjectURL(wasmBinaryPath)}
 }
}
// Local, 2D image anchors. No depth assumption or camera frames sent off-device.
export class Surface {
 constructor(){
  this.c=document.createElement('canvas');
  this.ctx=this.c.getContext('2d',{willReadFrequently:true,alpha:false});
 }
 sample(video,w,h,mirror){
   let W=Math.round(w*248/Math.max(w,h)),H=Math.round(h*248/Math.max(w,h));
   if(this.c.width!==W||this.c.height!==H){this.c.width=W;this.c.height=H}
   const sc=Math.max(W/video.videoWidth,H/video.videoHeight),dw=sc*video.videoWidth,dh=sc*video.videoHeight;
   this.ctx.setTransform(mirror?-1:1,0,0,1,mirror?W:0,0);
   this.ctx.drawImage(video,(W-dw)/2,(H-dh)/2,dw,dh);
   const rgba=this.ctx.getImageData(0,0,W,H).data;
   let y=new Uint8Array(W*H);
   for(let p=0;p<y.length;p++)y[p]=(rgba[4*p]+2*rgba[4*p+1]+rgba[4*p+2])>>2;
   this.y=y;this.sx=W/w;this.sy=H/h;this.W=W;this.H=H;
 }
 patch(x,y){
   if(!this.y)return null;
   let X=Math.round(x*this.sx),Y=Math.round(y*this.sy);
   if(X<6||Y<6||X>=this.W-6||Y>=this.H-6)return null;
   let pixels=[],low=255,hi=0;
   for(let j=-6;j<=6;j+=2)for(let i=-6;i<=6;i+=2){
    let b=this.y[(Y+j)*this.W+X+i];pixels.push(b);low=Math.min(low,b);hi=Math.max(hi,b);
   }
   if(hi-low<21)return null;
   return {X,Y,pixels,dx:0,dy:0};
 }
 move(anchor){
   if(!anchor||!this.y)return;
   const {X,Y,pixels}=anchor, {W,H,y}=this;
   let best=Infinity, bx=X,by=Y;
   const cost=(x,z)=>{
    if(x<6||z<6||x>=W-6||z>=H-6)return;
    let err=(Math.abs(x-X)+Math.abs(z-Y))*6,k=0;
    for(let j=-6;j<=6;j+=2){
     let start=(z+j)*W+x;
     for(let i=-6;i<=6;i+=2)err+=Math.abs(y[start+i]-pixels[k++]);
     if(err>=best)return;
    }
    if(err<best){best=err;bx=x;by=z}
   };
   cost(X,Y);
   if(best>49*4){
    for(let j=-10;j<=10;j+=2)for(let i=-10;i<=10;i+=2)cost(X+i,Y+j);
    let xx=bx,yy=by;
    for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)cost(xx+i,yy+j);
   }
   if(best<49*19){
    anchor.dx+=(bx-X)/this.sx;anchor.dy+=(by-Y)/this.sy;anchor.X=bx;anchor.Y=by;
   }
 }
}
