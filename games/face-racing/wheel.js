import {advance,edge} from './endless.js?v=wheel1';

// Degrees of head roll for full lock. A phone has more room to turn.
export const wheelAngles=[25,20,16,13,10,8,7,6,4.5,3];
export function wheelInput(degrees,fullLock){
 // Ignore small movements around the calibrated neutral, then ease into steering.
 const neutral=.5;
 const x=Math.min(1,Math.max(0,(Math.abs(degrees)-neutral)/(fullLock-neutral)));
 return x===0?0:Math.sign(degrees)*x*(.55+.45*x);
}

export function driveWheel(g,dt,input,carScale){
 // The tilt sets lateral speed in lane widths per second. There is no target lane.
 // Integrate an exponential response over the frame, including at low frame rates.
 const response=22,limit=3.2;
 const delta=(input-g.turn)*(1-Math.exp(-dt*response));
 g.turn+=delta;
 if(input===0)g.turn=0;
 else g.x=Math.max(-edge,Math.min(edge,g.x+limit*(dt*input-delta/response)));
 return advance(g,dt,carScale);
}

// Project gravity onto the screen's horizontal axis. Positive means right edge down.
// This stays continuous even near a vertical phone, where gamma alone can flip.
export function phoneRoll(beta,gamma,orientation){
 if(!Number.isFinite(beta)||!Number.isFinite(gamma))return null;
 const rad=Math.PI/180,a=orientation*rad,b=beta*rad;
 const down=Math.cos(a)*Math.cos(b)*Math.sin(gamma*rad)+Math.sin(a)*Math.sin(b);
 return Math.asin(Math.max(-1,Math.min(1,down)))/rad;
}
