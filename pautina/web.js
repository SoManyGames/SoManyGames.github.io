import {random} from './wall.js';
const TAU=Math.PI*2;
const clamp=t=>Math.max(0,Math.min(1,t));
function ink(c,width,color){
 c.strokeStyle=color;c.lineWidth=width;c.stroke();
}
export function sight(c,x,y,hot,progress=0){
 c.save();c.translate(x,y);
 const col=hot?'#ff7338':'#efffff';
 c.shadowColor='#001325';c.shadowBlur=4;c.globalAlpha=.95;
 for(let j=0;j<4;j++){
  c.rotate(TAU/4);c.beginPath();c.arc(0,0,18,.25,1.32);ink(c,2.1,col);
  c.beginPath();c.moveTo(12,0);c.lineTo(24,0);ink(c,2,col);
 }
 c.beginPath();c.arc(0,0,2.5,0,TAU);c.fillStyle=col;c.fill();
 if(progress){c.beginPath();c.arc(0,0,24,0,TAU*progress);ink(c,3,'#68ffce')}
 c.restore();
}
export function createShot(from,to,time,r,anchor){
 const rng=random(Math.floor(time*100+810)), nodes=[],rings=[],spokes=[],particles=[];
 const n=14,offset=rng()*TAU;
 for(let i=0;i<n;i++){
   let a=(i+rng()*.49)*TAU/n+offset,R=r*(.74+rng()*.44);
   let X=Math.cos(a)*R,Y=Math.sin(a)*R*.87;
   nodes.push([X,Y]);spokes.push([X,Y,(rng()-.5)*.11*r,(rng()-.5)*.11*r]);
   particles.push([a,r*(1+rng()*.65),.9+rng()*1.9]);
 }
 for(let k=0;k<5;k++){
  let p=[];
  for(let i=0;i<n;i++){
    let f=(k+.9+rng()*.55)/6.7;
    p.push([nodes[i][0]*f,nodes[i][1]*f,rng()]);
  }
  rings.push(p);
 }
 const flight=130+Math.min(100,Math.hypot(from.x-to.x,from.y-to.y)*.105);
 return {from:{...from},to:{...to},time,r,anchor,flight,spokes,rings,particles,release:Infinity};
}
export function drawShot(c,obj,t,hand,held,u){
 const {time,flight,r,anchor,spokes,rings,particles}=obj,dt=t-time, age=dt-flight;
 const life=clamp(1-(t-obj.release-6500)/1800);
 if(!life||dt<0)return;
 const x=obj.to.x+(anchor?.dx||0),y=obj.to.y+(anchor?.dy||0);
 const start=held?hand:obj.from;
 const phase=clamp(dt/flight),release=clamp((t-obj.release)/460);
 const dx=x-start.x,dy=y-start.y,dist=Math.hypot(dx,dy)||1;
 const tipX=start.x+dx*phase,tipY=start.y+dy*phase;
 c.save();c.lineCap='round';c.lineJoin='round';
 if(release<1){
   const f=release*release,ex=start.x+dx*f,ey=start.y+dy*f+Math.sin(release*Math.PI)*u*.064;
   const amp=(1-phase)*u*.051+Math.exp(-Math.max(0,age)/370)*u*.026;
   const bend=u*(.013+.011*Math.sin(dt*.004))*(1-release);
   const rope=(k,width,col)=>{
    c.beginPath();
    for(let i=0;i<=64;i++){
      const s=i/64, envelope=Math.sin(s*Math.PI);
      const tilt=(Math.sin(s*13-dt*.032)*amp+Math.sin(s*21-dt*.004+k*2)*u*.0035*k)*envelope;
      const X=ex+(tipX-ex)*s-dy/dist*tilt;
      const Y=ey+(tipY-ey)*s+dx/dist*tilt+bend*envelope*(1+.75*k);
      c.lineTo(X,Y);
    }
    ink(c,width,col);
   };
   const fSize=Math.max(.85,u/700);
   c.globalAlpha=life;
   rope(0,6*fSize,'rgba(1,24,42,.48)');rope(0,4*fSize,'#b7eeffe6');rope(0,2.5*fSize,'white');
   rope(1,1.55*fSize,'#f1ffff');rope(2,1.05*fSize,'#cff2ff');rope(3,.95*fSize,'#ffffffc0');
   const flash=clamp(1-dt/330);
   c.save();c.translate(ex,ey);
   let gl=c.createRadialGradient(0,0,0,0,0,17+flash*48);
   gl.addColorStop(0,'white');gl.addColorStop(.18,'#9bfcffcf');gl.addColorStop(1,'#52dfff00');
   c.fillStyle=gl;c.fillRect(-75,-75,150,150);c.restore();
   if(phase<1){c.beginPath();c.arc(tipX,tipY,6*fSize,0,TAU);c.fillStyle='#edffff';c.fill()}
 }
 if(age>=0){
   c.translate(x,y);
   const b=clamp(age/240),sc=1-(1-b)**3+Math.sin(b*Math.PI)*.17;
   if(sc>0){
    c.scale(sc,sc);c.globalAlpha=life;
    const px=Math.max(.92,u/750);
    c.beginPath();
    for(const [X,Y,ox,oy] of spokes){
      c.moveTo(0,0);c.quadraticCurveTo(X*.55+ox,Y*.56+oy,X,Y);
      c.moveTo(X*.74,Y*.74);c.lineTo(X*.95+ox*1.7,Y*.95+oy*1.7);
    }
    for(const ring of rings){
     for(let i=0;i<ring.length;i++){
      let [a,e,f]=ring[i],[g,h]=ring[(i+1)%ring.length];
      if(f<.08)continue;
      c.moveTo(a,e);c.quadraticCurveTo((a+g)*.39,(e+h)*.39,g,h);
     }
    }
    ink(c,3.8*px,'rgba(8,28,40,.35)');ink(c,1.6*px,'#f0fcff');
    c.beginPath();for(const [X,Y] of spokes){c.moveTo(0,0);c.lineTo(X*.29,Y*.29)}ink(c,2.8*px,'white');
    c.beginPath();c.arc(0,0,r*.063,0,TAU);c.fillStyle='#fff';c.fill();
   }
   if(age<430){
     const f=age/430;
     c.globalAlpha=(1-f)**2;c.beginPath();c.arc(0,0,r*(.4+f*1.28),0,TAU);ink(c,4,'#c7ffff');
     for(let [a,R,W] of particles){
       c.beginPath();const X=Math.cos(a)*R,Y=Math.sin(a)*R;
       c.moveTo(X*f,Y*f);c.lineTo(X*(f+.18),Y*(f+.18));ink(c,W,'#ffffff');
     }
   }
 }
 c.restore();
}
