import {PointFilter} from '../tracking.js?v=1';
import {recognize} from './runes.js?v=1';

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);

// Measure the raw opening relative to the palm, before filtering the pen position.
// A tucked index finger can lie against the thumb in a fist, well below a true pinch.
export function nib(hand,w,h){
  const p=hand.points;
  const d=(i,j)=>Math.hypot((p[i].x-p[j].x)*w,(p[i].y-p[j].y)*h);
  const palm=Math.max(d(0,9),d(5,17));
  const reach=d(0,8)/palm,extension=d(5,8)/palm;
  const gap=d(4,8)/palm;
  return {id:hand.id,x:(p[4].x+p[8].x)/2,y:(p[4].y+p[8].y)/2,
    ready:reach>1.02&&extension>.32&&gap<.93,
    closed:reach>1.04&&extension>.34&&gap<.24,
    open:gap>.39||reach<.87||extension<.23};
}

export class Pen {
  filter=new PointFilter();
  constructor(onCast,onBegin){
    this.onCast=onCast;
    this.onBegin=onBegin;
    this.reset();
  }
  reset(){
    this.filter.reset();
    this.tip=this.current=this.after=this.candidate=this.touch=null;
    this.lastSeen=this.lastUser=-Infinity;
    this.lift=0;
  }
  size(w,h){
    if(w===this.w&&h===this.h)return;
    this.reset();this.w=w;this.h=h;this.unit=Math.min(w,h);
  }
  start(p,id){
    this.onBegin();
    this.after=null;
    this.current={id,points:[p],x0:p.x,y0:p.y,x1:p.x,y1:p.y};
    this.tip=p;
    this.lift=0;
  }
  move(p){
    this.tip=p;
    const c=this.current;
    if(!c||dist(c.points.at(-1),p)<Math.max(1.7,this.unit*.0035))return;
    if(c.points.length>=640)c.points=c.points.filter((_,i)=>!(i%2));
    c.points.push(p);
    c.x0=Math.min(c.x0,p.x);c.x1=Math.max(c.x1,p.x);
    c.y0=Math.min(c.y0,p.y);c.y1=Math.max(c.y1,p.y);
  }
  finish(){
    const c=this.current;
    this.current=this.tip=null;this.lift=0;
    if(!c)return;
    const span=Math.max(c.x1-c.x0,c.y1-c.y0);
    const center={x:(c.x0+c.x1)/2,y:(c.y0+c.y1)/2};
    const small=span<Math.max(24,.075*this.unit);
    const rune=small?null:recognize(c.points);
    this.after={...c,rune,age:0,center};
    if(span>this.unit*.022)this.onCast(rune,{x:center.x/this.w,y:center.y/this.h},small);
  }
  tick(dt){
    if(this.after&&(this.after.age+=dt)>.72)this.after=null;
  }
  // Manual play keeps a stationary hold for the equipped staff. Only a drag draws.
  down(p,id){if(!this.touch)this.touch={p,id}}
  drag(p,id){
    if(this.touch?.id!==id)return;
    if(!this.current&&dist(p,this.touch.p)>Math.max(9,.016*this.unit))this.start(this.touch.p,id);
    if(this.current)this.move(p);
  }
  up(p,id,cancel){
    if(this.touch?.id!==id)return;
    if(cancel){this.reset();return}
    this.drag(p,id);this.finish();this.touch=null;
  }
  scan(hands,now,w,h,smooth){
    // No new inference is distinct from seeing open fingers. Abandon a lost
    // stroke without casting it or connecting it to a different hand.
    if(now-this.lastSeen>230&&(this.current||this.tip||this.candidate))this.reset();
    if(hands===undefined)return;
    const tips=hands.map(hand=>nib(hand,w,h));
    const owner=this.current?.id??this.candidate?.id;
    const point=owner!=null?tips.find(p=>p.id===owner):tips.find(p=>p.closed)??tips.find(p=>p.ready);
    if(!point){
      this.candidate=null;
      if(!this.current)this.tip=null;
      return;
    }
    this.lastSeen=now;
    const extent=Math.min(this.w/w,this.h/h);
    const pos={x:this.w/2+(point.x-.5)*extent*w,y:this.h/2+(point.y-.5)*extent*h};
    if(this.current){
      if(point.open){
        if(++this.lift>=2){this.finish();this.lastUser=now;this.filter.reset()}
        return;
      }
      this.lift=0;
      const next=smooth?this.filter.sample(pos,now,this.unit*.44):pos;
      if(dist(this.tip,next)>this.unit*.38){this.reset();return}
      this.move(next);
      return;
    }
    if(!point.closed){
      this.candidate=null;
      this.tip=point.ready?pos:null;
      return;
    }
    if(!this.candidate){this.candidate={id:point.id,p:pos,now};return}
    const first=this.candidate;
    this.candidate=null;
    this.filter.reset();
    this.filter.sample(first.p,first.now,this.unit*.44);
    this.start(first.p,point.id);
    this.move(smooth?this.filter.sample(pos,now,this.unit*.44):pos);
  }
  suppress(now){return !!(this.current||this.candidate)||now-this.lastUser<160}
}
