import {distanceAt,speedAt,updateTraffic} from './traffic.js?v=flow1';
export {speedAt,pilot} from './traffic.js?v=flow1';

import {follow} from '../head-control.js?v=1';
export {Calibration,edge,steering} from '../head-control.js?v=1';

export function race(menu=false,random=Math.random){
 const game={time:0,traffic:[],bolts:[],distance:0,speed:0,x:0,turn:0,energy:0,closePasses:0,
  hearts:3,grace:0,flash:0,random,route:[{exit:0,lane:0,x:0}],nextPass:2.5+random()*.42};
 if(menu){
  game.traffic=[{at:17,x:1,type:6},{at:32,x:-1,type:3},{at:56,x:0,type:5},{at:68,x:1,type:2}];
  game.bolts=[{at:17,x:0},{at:32,x:1},{at:56,x:-1}];
 }else updateTraffic(game);
 return game;
}

export function points(g){
 return Math.floor(g.distance)+100*g.energy+150*g.closePasses;
}

export function drive(g,dt,target,carScale){
 const previousX=g.x;
 follow(g,dt,target);
 return advance(g,dt,carScale,previousX);
}

// Minimum lateral distance during the part of the frame where the cars overlap.
function clearance(start,end,dx0,dx1,halfLength){
 if(end>halfLength||start< -halfLength)return Infinity;
 const span=start-end;
 if(span<=0)return Math.abs(dx1);
 const a=dx0+(dx1-dx0)*Math.max(0,(start-halfLength)/span);
 const b=dx0+(dx1-dx0)*Math.min(1,(start+halfLength)/span);
 return a*b<=0?0:Math.min(Math.abs(a),Math.abs(b));
}

// Both steering models share the road, scoring and collision rules.
export function advance(g,dt,carScale,previousX){
 const before=g.distance,width=.61*carScale;
 g.time+=dt;
 g.distance=distanceAt(g.time);
 g.speed=speedAt(g.distance);
 g.grace=Math.max(0,g.grace-dt);
 g.flash=Math.max(0,g.flash-3*dt);
 let event;
 for(const car of g.traffic){
  if(car.passed||car.crashed)continue;
  const start=car.at-before,end=car.at+car.velocity*dt-g.distance;
  if(end>3.5)continue;
  // All lane changes have ended well before bumper contact.
  const dx0=previousX-car.lane,dx1=g.x-car.lane;
  if(g.grace>0)car.ineligible=true;
  if(clearance(start,end,dx0,dx1,3.5)<width&&g.grace<=0){
   car.crashed=true;g.hearts--;g.grace=1.25;g.flash=.92;
   event='crash';
   continue;
  }
  if(g.speed>100&&clearance(start,end,dx0,dx1,1.65)<width+.29)car.close=true;
  if(end< -3.5){
   car.passed=true;
   if(car.close&&!car.ineligible&&g.grace<=0){
    g.closePasses++;
    event='close';
   }
  }
 }
 for(const bolt of g.bolts){
  if(bolt.taken||bolt.at>g.distance||bolt.at<before)continue;
  if(Math.abs(bolt.x-g.x)<.48&&event!=='crash'){
   g.energy++;bolt.taken=true;
   event??='bonus';
  }
 }
 updateTraffic(g);
 return event;
}
