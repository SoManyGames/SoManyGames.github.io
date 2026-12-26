// Absolute head roll, in degrees, to move from the middle to an outer lane.
export const laneAngles=[20,16,13,10,8,6,5,4,3,2];
// Positions use lane widths. The outer lane centres are ±1 and the rails lie beyond them.
export const edge=1.25;
export function steering(roll,tiltPerLane){
 return Math.max(-edge,Math.min(edge,roll/tiltPerLane));
}

export function follow(g,dt,target){
 const dx=target-g.x;
 g.turn+=(Math.max(-1,Math.min(1,dx*3))-g.turn)*(1-Math.exp(-dt*13));
 g.x+=Math.max(-dt*5,Math.min(dt*5,dx*(1-Math.exp(-dt*16))));
}

export function smoothTilt(steer,angle,degrees,dt){
 const target=steering(angle,degrees);
 return steer+(target-steer)*(1-Math.exp(-dt*20));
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

// Also used by cached versions of Star Rush and Moto Line.
export {roll,faceScanner} from './tracking.js?v=1';
