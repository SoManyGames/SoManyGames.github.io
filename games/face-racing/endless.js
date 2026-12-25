// Positions use lane widths. The outer lane centres are ±1 and the rails lie beyond them.
export const edge=1.25;
export function steering(roll,tiltPerLane){
 return Math.max(-edge,Math.min(edge,roll/tiltPerLane));
}

export function speedAt(metres){
 // Keep accelerating, leaving about one second to react even on a long run.
 return 99+141*metres/(metres+1400);
}

function row(id,at,energy,cars){
 return {id,at,energy,cars,paint:id%4,done:false,taken:false};
}

export function race(menu=false){
 const game={rows:[],distance:0,speed:0,x:0,turn:0,energy:0,hearts:3,grace:0,flash:0,
  nextAt:91,nextId:0,target:0,passedAt:0,passedLane:0};
 if(menu)game.rows.push(row(0,17,0,[1]),row(1,32,1,[-1]),row(2,56,-1,[0,1]),row(3,95,0,[-1]));
 else extendRoad(game);
 return game;
}

function extendRoad(g){
 // Keep passed cars until they have left the view, with stable IDs for their models.
 while(g.rows.length&&g.rows[0].at<g.distance-46)g.rows.shift();
 while(g.nextAt<=g.distance+320){
  const n=g.nextId++;
  // Every pickup can be reached from the previous one with a single lane change.
  g.target=n===0?1:g.target!==0?0:Math.random()<.5?-1:1;
  const blocked=[-1,0,1].filter(lane=>lane!==g.target);
  const cars=n>3&&n%3===1?blocked:[n===0?0:blocked[Math.floor(Math.random()*2)]];
  g.rows.push(row(n,g.nextAt,g.target,cars));
  g.nextAt+=Math.max(58,78-n*.93);
 }
}

export function pilot(g){
 const next=g.rows.find(r=>!r.done);
 const t=Math.max(0,Math.min(1,(g.distance-g.passedAt)/(next.at-g.passedAt)));
 return g.passedLane+(next.energy-g.passedLane)*t*t*(3-2*t);
}

export function drive(g,dt,target,carScale){
 const dx=target-g.x;
 g.turn+=(Math.max(-1,Math.min(1,dx*3))-g.turn)*(1-Math.exp(-dt*13));
 g.x+=Math.max(-dt*5,Math.min(dt*5,dx*(1-Math.exp(-dt*16))));
 return advance(g,dt,carScale);
}

// Both steering models share the road, scoring and collision rules.
export function advance(g,dt,carScale){
 g.speed=speedAt(g.distance);
 g.distance+=dt*g.speed/3.6;
 g.grace=Math.max(0,g.grace-dt);
 g.flash=Math.max(0,g.flash-3*dt);
 extendRoad(g);
 for(const r of g.rows){
  if(r.done)continue;
  if(r.at-g.distance>3.5)break;
  r.done=true;
  g.passedAt=r.at;
  g.passedLane=r.energy;
  const hit=r.cars.find(lane=>Math.abs(lane-g.x)<.61*carScale);
  if(hit!==undefined&&g.grace<=0){
   r.crashed=hit;g.hearts--;g.grace=1.25;g.flash=.92;
   return 'crash';
  }
  if(Math.abs(r.energy-g.x)<.48){
   g.energy++;r.taken=true;
   return 'bonus';
  }
 }
}

// Let the player settle before measuring. A long gap cannot count as a steady pose.
const settleMs=2000,holdMs=2000;
export class Calibration{
 constructor(){this.reset()}
 reset(){
  this.first=null;this.last=null;this.samples=[];
 }
 measure(angle,now){
  if(angle===null){this.reset();return {phase:'missing',progress:0}}
  if(this.last!==null&&now-this.last>300)this.reset();
  this.first??=now;
  this.last=now;
  const elapsed=now-this.first;
  if(elapsed<settleMs)return {phase:'prepare',seconds:Math.ceil((settleMs-elapsed)/1000),progress:0};
  if(Math.abs(angle)>4){
   this.samples=[];
   return {phase:'tilted',progress:0};
  }
  if(this.samples.some(s=>Math.abs(s.angle-angle)>2.2))this.samples=[];
  this.samples.push({angle,now});
  const held=now-this.samples[0].now;
  if(held>=holdMs&&this.samples.length>=12){
   const sorted=this.samples.map(s=>s.angle).sort((a,b)=>a-b);
   return {phase:'ready',zero:sorted[sorted.length>>1],progress:1};
  }
  return {phase:'hold',seconds:Math.max(1,Math.ceil((holdMs-held)/1000)),progress:Math.min(1,held/holdMs)};
 }
}
