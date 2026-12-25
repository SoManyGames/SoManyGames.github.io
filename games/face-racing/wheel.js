import {advance,edge} from './endless.js?v=tilt1';

// Degrees of head roll for full lock.
export const wheelAngles=[25,20,16,13,10,8,7,6,4.5,3];
export function wheelInput(degrees,fullLock,filter,dt){
 // Ignore small movements around the calibrated neutral, then ease into steering.
 const neutral=.5;
 // Stop immediately at neutral, even if the filter still remembers a turn.
 if(Math.abs(degrees)<=neutral){
  filter?.reset();
  return 0;
 }
 if(filter){
  const smoothed=filter.sample(degrees,dt);
  if(smoothed*degrees<0){filter.reset();return 0}
  degrees=smoothed;
 }
 const x=Math.min(1,Math.max(0,(Math.abs(degrees)-neutral)/(fullLock-neutral)));
 return x===0?0:Math.sign(degrees)*x*(.55+.45*x);
}

export function driveWheel(g,dt,input,carScale){
 // The tilt sets lateral speed in lane widths per second. There is no target lane.
 // Integrate an exponential response over the frame, including at low frame rates.
 const previousX=g.x;
 const response=22,limit=3.2;
 const delta=(input-g.turn)*(1-Math.exp(-dt*response));
 g.turn+=delta;
 if(input===0)g.turn=0;
 else g.x=Math.max(-edge,Math.min(edge,g.x+limit*(dt*input-delta/response)));
 return advance(g,dt,carScale,previousX);
}
