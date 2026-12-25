// Compare 3D finger directions and reach. Neither handedness nor thumb pose matters.
const v=(a,b)=>[b.x-a.x,b.y-a.y,(b.z||0)-(a.z||0)];
const len=a=>Math.hypot(...a);
const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0)/Math.max(.0000001,len(a)*len(b));
const dist=(a,b)=>len(v(a,b));
export function classify(p) {
 const palm=dist(p[0],p[9]);
 const fingers=[5,9,13,17].map(i=>{
   const m=p[i], a=p[i+1], b=p[i+2], t=p[i+3];
   const straight=dot(v(m,a),v(a,t));
   const reach=(dist(p[0],t)-dist(p[0],a))/palm;
   const forward=dot(v(p[0],m),v(m,t));
   const ratio=dist(m,t)/(dist(m,a)+dist(a,b)+dist(b,t));
   const extended=straight>.36 && reach>.105 && forward>.12 && ratio>.74;
   const bent=straight<.13 || reach<-.025 || (reach<.095 && (forward<.27 || ratio<.79));
   return extended?1:bent?-1:0;
 });
 const [i,m,r,s]=fingers;
 return {fingers,fire:i===1&&s===1&&m===-1&&r===-1,open:m===1&&r===1};
}
export class Trigger {
 constructor(){this.reset()}
 reset(){this.locked=false;this.since=null;this.last=-Infinity;this.release=null;this.seen=-Infinity}
 step(pose,t) {
   if(!pose){this.since=this.release=null;return ''}
   if(t-this.seen>260)this.since=this.release=null;
   this.seen=t;
   if(this.locked){
     if(!pose.open){this.release=null;return ''}
     this.release??=t;
     if(t-this.release>=75){this.locked=false;this.release=null;return 'release'}
   }else if(pose.fire){
     this.since??=t;
     if(t-this.since>=55 && t-this.last>290){
       this.locked=true;this.last=t;this.since=null;return 'fire';
     }
   }else this.since=null;
   return '';
 }
}
