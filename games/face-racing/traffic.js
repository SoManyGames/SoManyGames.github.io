// Time the encounters against the same acceleration curve as the player's car.
// Inverting the integral of 3.6 / speedAt(d) keeps the plan independent of FPS.
const initialSpeed=99,topSpeed=240,halfDistance=1400;
const offset=halfDistance*initialSpeed/topSpeed;

export function speedAt(metres){
 // Keep accelerating, leaving about one second to react even on a long run.
 return initialSpeed+(topSpeed-initialSpeed)*metres/(metres+halfDistance);
}

export function distanceAt(seconds){
 const free=seconds*topSpeed/3.6;
 let d=free;
 for(let i=0;i<5;i++){
  const error=d+(halfDistance-offset)*Math.log1p(d/offset)-free;
  d-=error*(d+offset)/(d+halfDistance);
 }
 return d;
}

const lanes=[-1,0,1],horizon=7,warning=.86,change=.76,readAhead=1.08;
const smooth=t=>t*t*(3-2*t);
const pick=(array,random)=>array[Math.floor(random()*array.length)];
const position=(car,time)=>car.meetAt+car.velocity*(time-car.pass);

// A merging car occupies both lanes for the entire sweep. Relative longitudinal
// motion is linear, so checking both ends also catches faster cars cutting through.
function separated(a,b){
 for(const left of a.occupancy)for(const right of b.occupancy){
  if(left.lane!==right.lane)continue;
  const start=Math.max(left.start,right.start),end=Math.min(left.end,right.end);
  if(start>end)continue;
  const gap=position(a,start)-position(b,start);
  if(Math.abs(gap)<10||Math.sign(gap)*(position(a,end)-position(b,end))<10)return false;
 }
 return true;
}

function planCar(g,pass,lane,level,first){
 const random=g.random;
 const meetAt=distanceAt(pass),speed=speedAt(meetAt)/3.6;
 const merge=random()<.23+.14*level;
 const from=merge?pick(lanes.filter(x=>Math.abs(x-lane)===1),random):lane;
 // Keep merging cars in view for the full warning and lane change.
 const slow=13+level*3.5,fast=merge?23:19+level*21;
 const closing=slow+random()*(fast-slow);
 const velocity=speed-closing;
 const finish=pass-Math.max(.63,10/closing),start=finish-change;
 const visible=Math.max(0,first-horizon),end=pass+1;
 const occupancy=merge?[{lane:from,start:visible,end:finish},{lane,start,end}]:[{lane,start:visible,end}];
 const car={pass,meetAt,velocity,lane,from,start,finish,occupancy};
 if(g.traffic.some(other=>!separated(car,other)))return;
 // Reserve more than a car length on either side of the passing instant.
 car.guard=6/closing+.04;
 car.type=pick(closing>17+level*13?[2,2,4,5,6]:[1,3,4,5,6],random);
 return car;
}

// Sample individual passes. When several follow too quickly to steer between
// them, preserve a common escape lane. A longer break allows crossing two lanes.
function extend(g){
 const random=g.random;
 while(g.nextPass<g.time+horizon){
  const first=g.nextPass,distance=distanceAt(first),level=distance/(distance+1150);
  const last=g.route.at(-1),blocked=new Set();
  const roll=random(),count=roll<.1+.18*level?3:roll<.48+.32*level?2:1;
  let pass=first,enter=Infinity,exit=0,open;
  for(let i=0;i<count;i++){
   if(i)pass+=.28+random()*(i===1?.54:.32);
   for(let tries=0;tries<16;tries++){
    const lane=pick(lanes,random);
    const car=planCar(g,pass,lane,level,first);
    if(!car)continue;
    const begin=Math.min(enter,pass-car.guard);
    // Reveal each new blocked lane before the player must commit. The top
    // of the camera is ~64 m away. Allow room for the whole car and its lamp.
    if(!blocked.has(lane)){
     const decision=begin-readAhead;
     if(position(car,decision)-distanceAt(decision)>53)continue;
     if(car.from!==lane&&decision<car.start-warning+.20)continue;
    }
    const reachable=lanes.filter(x=>x!==lane&&!blocked.has(x)&&
     begin-last.exit>=(Math.abs(x-last.lane)===2?1.16:.82));
    if(!reachable.length)continue;
    blocked.add(lane);
    g.traffic.push(car);
    enter=begin;exit=Math.max(exit,pass+car.guard);open=reachable;
    break;
   }
   if(!open)break;
  }
  if(!open){g.nextPass+=.24;continue}
  const lane=pick(open,random);
  const adjacent=[...blocked].filter(x=>Math.abs(x-lane)===1);
  // Let the demo show an occasional close pass. The player always steers freely.
  const x=adjacent.length&&random()<.34?lane+.3*(pick(adjacent,random)-lane):lane;
  g.route.push({enter,exit,lane,x});
  if(x===lane&&random()<.72){
   g.bolts.push({at:distanceAt(first),x:lane});
  }
  g.nextPass=exit+1.35-.32*level+random()*(.99-.38*level)+(random()<.1?.7:0);
 }
}

export function pilot(g){
 const [last,next]=g.route;
 const start=Math.max(last.exit,next.enter-readAhead);
 const t=Math.max(0,Math.min(1,(g.time-start)/(next.enter-start)));
 return last.x+(next.x-last.x)*smooth(t);
}

export function updateTraffic(g){
 // Keep each vehicle and its model until it leaves the view.
 while(g.traffic.length&&g.traffic[0].pass+1<g.time)g.traffic.shift();
 while(g.bolts.length&&g.bolts[0].at<g.distance-12)g.bolts.shift();
 while(g.route.length>1&&g.route[1].enter<=g.time)g.route.shift();
 extend(g);
 for(const car of g.traffic){
  car.at=position(car,g.time);
  const direction=car.lane-car.from;
  const t=Math.max(0,Math.min(1,(g.time-car.start)/change));
  car.x=car.from+direction*smooth(t);
  car.turn=direction*4*t*(1-t);
  const elapsed=g.time-car.start+warning;
  car.signal=elapsed>=0&&g.time<car.finish&&elapsed%.43<.27?direction:0;
 }
}
