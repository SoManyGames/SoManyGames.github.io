import {Forearm} from './forearm.js?v=1';

// MediaPipe indices, including the perimeter of the palm between the knuckles.
const chains = [
  [0,1,2,3,4], [0,5,6,7,8], [5,9,10,11,12],
  [9,13,14,15,16], [13,17,18,19,20], [17,0]
];

export function markHand(canvas, points) {
  if (points?.length !== 21) return;
  const {width:w, height:h} = canvas;
  const ctx = canvas.getContext('2d');
  const unit = Math.min(w,h)/120;
  // The tracking input already includes the front camera reflection.
  ctx.setTransform(1,0,0,1,0,0);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  for (const chain of chains) {
    const start = points[chain[0]];
    ctx.moveTo(start.x*w,start.y*h);
    for (let i=1;i<chain.length;i++) {
      const p = points[chain[i]];
      ctx.lineTo(p.x*w,p.y*h);
    }
  }
  ctx.strokeStyle = '#091524cc';
  ctx.lineWidth = 2.8*unit;
  ctx.stroke();
  ctx.strokeStyle = '#55ffe1';
  ctx.lineWidth = 1.4*unit;
  ctx.stroke();

  ctx.strokeStyle = '#0c1826';
  ctx.lineWidth = .85*unit;
  points.forEach(({x,y},i) => {
    const joint = i===0 || i%4===1;
    ctx.beginPath();
    ctx.arc(x*w,y*h,(joint ? 2.35 : 1.9)*unit,0,Math.PI*2);
    ctx.fillStyle = joint ? '#ffcc51' : '#ffffff';
    ctx.fill();
    ctx.stroke();
  });
}

// Find translation in the previous hand patch, independently of the landmark
// labels. A low residual after translation is evidence against a sudden flip.
export function matchPatch(before,after,side,width,height) {
  let best=Infinity, dx=0, dy=0;
  for(let y=-4;y<=4;y++) for(let x=-4;x<=4;x++) {
    let sum=0;
    for(let j=4;j<28;j+=2) for(let i=4;i<28;i+=2) {
      const a=4*(j*32+i), b=a+4*(y*32+x);
      sum+=Math.abs(before[a+1]-after[b+1]);
    }
    const error=sum/144+.35*Math.hypot(x,y);
    if(error<best) { best=error; dx=x; dy=y; }
  }
  return {x:dx*side/(32*width),y:dy*side/(32*height),error:best};
}

// A closed fist can wash out against a darker room. On missed frames retry
// different exposure ranges, one per camera frame. Keep the successful range
// until tracking is lost. Never change the pixels shown to the player.
export class HandScan {
  exposure = 0;
  hits = 0;

  constructor(canvas = () => document.createElement('canvas')) {
    this.forearm = new Forearm(canvas());
    this.buffer = canvas();
    this.patch = canvas();
    this.patch.width = this.patch.height = 32;
    this.ctx = this.patch.getContext('2d',{alpha:false,willReadFrequently:true});
  }

  reset() {
    this.forearm.reset();
    this.arm = null;
    this.previous = this.motion = null;
    this.hits = 0;
    this.held = null;
    this.ctx.clearRect(0,0,32,32);
    this.exposure = 0;
    this.buffer.width = 0;
  }

  // Feedback from the previous palm crop can make a still fist drift or
  // even switch handedness. Compare with the last *accepted* camera image,
  // so slow physical motion accumulates and a fast turn is never angle-limited.
  pixels(frame,points) {
    const xs=points.map(p=>p.x*frame.width), ys=points.map(p=>p.y*frame.height);
    const x=Math.min(...xs), y=Math.min(...ys);
    const w=Math.max(...xs)-x, h=Math.max(...ys)-y;
    const side=Math.max(8,w,h)*1.3;
    this.ctx.clearRect(0,0,32,32);
    this.ctx.drawImage(frame,x+(w-side)/2,y+(h-side)/2,side,side,0,0,32,32);
    return {pixels:this.ctx.getImageData(0,0,32,32).data,side};
  }

  detect(detector, frame, now) {
    this.motion = null;
    if (this.previous && now-this.previous.time>160) {
      this.held = this.previous = null;
      this.hits = 0;
    }
    if (this.previous) {
      const {pixels,result,side} = this.previous;
      const {pixels:current} = this.pixels(frame,result.landmarks[0]);
      let sum = 0;
      for (let i=0;i<current.length;i+=4) {
        const diff = (current[i]-pixels[i]+2*(current[i+1]-pixels[i+1])+current[i+2]-pixels[i+2])/4;
        sum += diff*diff;
      }
      if (this.held && sum < 32*32*2**2) {
        this.previous.time = now;
        return result;
      }
      this.motion = matchPatch(pixels,current,side,frame.width,frame.height);
    }
    if(this.held) this.hits=0;
    this.held = null;
    let source = frame, crop;
    if (this.exposure===3) {
      // Last resort after full-frame retries: a larger view of the central
      // working area. Keep the camera preview and overlay in full coordinates.
      const {width:w,height:h}=frame;
      const size=Math.round(Math.max(w,h)*.7);
      crop={x:Math.round((w-size)/2),y:Math.round((h-size)*.8),size};
      const b=this.buffer;
      if (b.width!==size || b.height!==size) b.width=b.height=size;
      const ctx=b.getContext('2d',{alpha:false,willReadFrequently:true});
      ctx.clearRect(0,0,size,size);
      ctx.drawImage(frame,-crop.x,-crop.y);
      source=b;
    } else if (this.exposure) {
      const {width,height} = frame;
      const buffer = this.buffer;
      if (buffer.width !== width || buffer.height !== height) {
        buffer.width = width;
        buffer.height = height;
      }
      const ctx = buffer.getContext('2d',{alpha:false,willReadFrequently:true});
      ctx.drawImage(frame,0,0);
      const pixels = ctx.getImageData(0,0,width,height);
      const low = this.exposure===1 ? 120 : 195;
      const contrast = this.exposure===1 ? 2 : 4.6;
      const data = pixels.data;
      for (let i=0;i<data.length;i+=4) {
        data[i] = (data[i]-low)*contrast;
        data[i+1] = (data[i+1]-low)*contrast;
        data[i+2] = (data[i+2]-low)*contrast;
      }
      ctx.putImageData(pixels,0,0);
      source = buffer;
    }
    const result = detector.detectForVideo(source,now);
    if (!result) return;
    if (crop && result.landmarks[0]) {
      const points=result.landmarks[0];
      if (points.some(p=>p.x<.05 || p.x>.95 || p.y<.05 || p.y>.95)) this.exposure=0;
      result.landmarks[0]=points.map(p=>({...p,
        x:(crop.x+crop.size*p.x)/frame.width,
        y:(crop.y+crop.size*p.y)/frame.height,
        z:p.z*crop.size/frame.width
      }));
    }
    this.arm = this.forearm.read(frame,result.landmarks[0]);
    if (!result.landmarks[0]) {
      // Keep the last clear patch through the same brief dropout tolerated
      // by the camera controls, then reacquire with an empty history.
      this.hits = 0;
      this.exposure = (this.exposure+1)%4;
    } else {
      this.previous = {...this.pixels(frame,result.landmarks[0]),result,time:now};
      if (++this.hits >= 5) this.held = this.previous;
    }
    return result;
  }
}
