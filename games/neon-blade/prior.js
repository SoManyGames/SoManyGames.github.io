// Compact convolutional pose prior, distilled from fitted right-hand poses.
// Only weights and a low-rank rig are stored. No frames or pose sequences.
// The 32x32 input contains the silhouette and *relative* surface brightness.
// Rotate into forearm coordinates so the same grip works at any screen angle.
export function patch(outline,w,h,input) {
  const {mask,center,radius,axis:[u,v]}=outline;
  const {width,height,rgba,data}=mask;
  let mean=0,count=0;
  for(let j=0,k=0;j<32;j++) for(let i=0;i<32;i++,k++) {
    const x=(i-15.5)*radius*.09, y=(j-15.5)*radius*.09;
    const a=Math.floor((center[0]+x*v+y*u)*width/w);
    const b=Math.floor((center[1]-x*u+y*v)*height/h);
    const index=b*width+a;
    const ok=a>=0 && a<width && b>=0 && b<height && data[index];
    input[k]=ok ? 1:0;
    const p=index*4;
    const l=ok ? (rgba[p]+2*rgba[p+1]+rgba[p+2])/1020 : 0;
    input[k+1024]=l;
    mean+=l;
    count+=input[k];
  }
  if(count<230 || count>800) return false;
  mean/=count;
  for(let i=1024;i<2048;i++) {
    if(input[i-1024]) input[i]=Math.max(-1.6,Math.min(.7,(input[i]-mean)*5));
  }
  return true;
}

const activate=x=>x/(1+Math.exp(-x));
function layer(reader,channels,filters,n=0) {
  const stride=channels*(n ? 9:1);
  const bias=reader.floats(filters),scale=reader.floats(filters);
  const weights=Float32Array.from(reader.bytes(filters*stride),(x,i)=>x*scale[Math.floor(i/stride)]);
  const out=new Float32Array(filters*(n ? n*n/4:1));
  if(!n) return src=>{
    for(let i=0,k=0;i<filters;i++) {
      let sum=bias[i];
      for(let j=0;j<channels;j++) sum+=src[j]*weights[k++];
      out[i]=filters===17 ? sum:activate(sum);
    }
    return out;
  };
  return src=>{
    let ix=0;
    for(let i=0;i<filters;i++) for(let y=0;y<n;y+=2) for(let x=0;x<n;x+=2) {
      let sum=bias[i], k=i*stride;
      for(let j=0;j<channels;j++) {
        const a=(j*n+y)*n+x;
        for(let dy=-1;dy<=1;dy++,k+=3) {
          if(y+dy<0) continue;
          const p=a+dy*n;
          if(x) sum+=weights[k]*src[p-1];
          sum+=weights[k+1]*src[p]+weights[k+2]*src[p+1];
        }
      }
      out[ix++]=activate(sum);
    }
    return out;
  };
}

export class GraspPrior {
  constructor(buffer) {
    let pos=0;
    const reader={
      floats(n){const data=new Float32Array(buffer,pos,n);pos+=4*n;return data},
      bytes(n){const data=new Int8Array(buffer,pos,n);pos+=n;return data}
    };
    this.basis=reader.floats(9*63);
    this.input=new Float32Array(2048);
    this.layers=[layer(reader,2,8,32),layer(reader,8,12,16),layer(reader,12,16,8),
      layer(reader,16,24,4),layer(reader,96,48),layer(reader,48,17)];
    if(pos!==buffer.byteLength) throw Error('Invalid hand weights');
  }

  predict(outline,w,h) {
    if(!outline?.mask?.rgba || !patch(outline,w,h,this.input)) return null;
    const p=this.layers.reduce((x,run)=>run(x),this.input);
    // Relative heading and twist are circular. Keep the two axes independent.
    const [u,v]=outline.axis;
    const angle=Math.atan2(p[0],p[1])-Math.atan2(u,v);
    const twist=Math.atan2(p[3],p[4]);
    return {angle,tilt:p[2],twist,right:p[5],up:p[6],range:54+18*p[7],
      seat:34+25*p[8],shape:p.slice(9),confidence:Math.min(1,Math.hypot(p[0],p[1]))};
  }
}

export async function loadPrior() {
  const response=await fetch(new URL('./grasp.bin?v=1',import.meta.url));
  if(!response.ok) throw Error('Hand weights unavailable');
  return new GraspPrior(await response.arrayBuffer());
}
