import {edge,follow} from '../head-control.js?v=2';

// X uses Face Racing steering units. Y is a fraction of the field below the HUD.
export const shipY=.88;
const clamp=x=>Math.max(-edge,Math.min(edge,x));
const {sin,cos,abs}=Math;

// V2 measures steering as a fraction of top speed. A full tilt crosses the field in one second.
const deadZone=1.5;
export function speedTilt(previous,angle,fullAngle,dt,filter){
 if(filter)angle=filter.direction(angle,dt,deadZone);
 if(abs(angle)<=deadZone)return 0;
 const target=Math.sign(angle)*Math.min(1,(abs(angle)-deadZone)/(fullAngle-deadZone));
 if(filter)return target;
 if(previous*target<0)previous=0;
 return previous+(target-previous)*(1-Math.exp(-dt*20));
}

export function moveShip(g,dt,steer){
 if(!g.speedMode)return follow(g,dt,clamp(steer));
 const x=clamp(g.x+steer*2*edge*dt);
 const bank=x===g.x?0:steer;
 g.turn+=(bank-g.turn)*(1-Math.exp(-dt*13));
 g.x=x;
}

export function battle(speedMode=false){
 const g={speedMode,time:0,wave:0,score:0,streak:0,multiplier:1,hearts:3,shield:false,triple:0,
  x:0,turn:0,grace:0,cooldown:0,shots:[],bolts:[],drops:[],events:[]};
 deploy(g);
 return g;
}

function deploy(g){
 g.wave++;
 g.pattern=(g.wave-1)%5;
 g.age=0;
 g.cleared=0;
 g.defeated=0;
 g.enemies=[];
 g.attack=0;
 g.shots=[];
 g.nextShot=g.wave===1?3.7:2.1;
 g.nextDive=g.pattern===0?8:4.5;
 g.difficulty=Math.min(10,g.wave-1);
 if(g.pattern===4){
  const hp=25+g.difficulty*2;
  g.enemies.push({kind:'boss',x:0,y:-.18,hp,max:hp,hit:0});
  return;
 }
 // Front rows arrive first so the rows don't cross during entry.
 const rows=[2,3,2,3][g.pattern],columns=[5,5,7,6][g.pattern];
 for(let row=0;row<rows;row++){
  for(let col=0;col<columns;col++){
   const u=col/(columns-1)*2-1;
   const kind=row===0&&g.pattern>=2?'tank':(row+g.pattern)%2?'bug':'wing';
   g.enemies.push({kind,hp:kind==='tank'?2:1,hit:0,u,row,x:0,y:-.1,
    delay:.08*abs(col-(columns-1)/2)+(rows-1-row)*.16});
  }
 }
}

function fly(g,e,dt){
 e.hit=Math.max(0,e.hit-dt);
 const t=g.age;
 if(e.kind==='boss'){
  e.x=.82*sin(t*1.03)*Math.min(1,t/2);
  e.y=.22+.055*sin(t*1.8)-.44*Math.max(0,1-t/1.5)**2;
  return;
 }
 if(e.dive){
  const d=e.dive;
  d.t+=dt;
  const p=d.t/d.duration;
  e.y=d.y+(1.1-d.y)*p;
  e.x=d.x+(d.target-d.x)*Math.min(1,1.3*p)+.14*sin(p*2*Math.PI);
  if(p>=1){e.dive=null;e.delay=t}
  return;
 }
 const a=t-e.delay,u=e.u,r=e.row;
 const entry=(1-Math.min(1,Math.max(0,a)/1.15))**2;
 const drift=.22*sin(Math.max(0,t-(g.wave===1?1.15:0))*(.98+g.difficulty*.05));
 e.x=.94*u+drift;
 e.y=.14+.117*r+.035*cos(t*1.85+u*2);
 switch(g.pattern){
  case 1:
   e.y+=.16*(1-abs(u));
   e.x-=Math.sign(u)*.35*entry;
   break;
  case 2:
   e.x+=.09*sin(t*2+r*3+u*2);
   e.y+=.09+.085*sin(t*1.65+u*3);
   break;
  case 3:
   e.x=u*(.82+.16*cos(t*2))+drift;
   e.y+=.1+.095*sin(t*2+u*3);
   break;
 }
 e.y-=.8*entry;
}

function attack(g){
 const boss=g.pattern===4;
 if(g.age>=g.nextDive&&!boss){
  const candidates=g.enemies.filter(e=>!e.dive&&e.y>.1&&e.kind!=='tank');
  if(candidates.length){
   const e=candidates[(g.attack*3)%candidates.length];
   e.dive={x:e.x,y:e.y,target:g.x,t:0,duration:2.4-.065*g.difficulty};
  }
  g.nextDive+=4.2-.17*g.difficulty;
 }
 if(g.age<g.nextShot)return;
 const active=g.enemies.filter(e=>e.y>.065&&!e.dive);
 if(!active.length)return;
 const e=active[(g.attack*5+Math.floor(g.attack/2))%active.length];
 const speed=.365+g.difficulty*.017;
 const aim=(g.x-e.x)*speed/(shipY-e.y);
 const vx=Math.max(-.62,Math.min(.62,aim));
 const count=boss?(g.attack%3===0?5:3):1;
 for(let i=0;i<count;i++){
  const spread=i-(count-1)/2;
  g.bolts.push({x:e.x,y:e.y+(boss?.065:.025),vy:speed,
   vx:(boss||g.attack%2===0?vx:0)+spread*.235});
 }
 g.attack++;
 g.nextShot=g.age+(boss?1.55:1.75)-g.difficulty*.083;
}

function damage(g){
 if(g.grace>0)return;
 if(g.shield)g.shield=false;
 else{
  g.hearts--;
  g.multiplier=1;g.streak=0;
 }
 g.grace=1.6;
 g.events.push({kind:'hit',x:g.x,y:shipY});
}

function destroy(g,e){
 const boss=e.kind==='boss';
 const points=(boss?1500:e.kind==='tank'?200:100)*g.multiplier;
 g.score+=points;
 g.streak++;
 g.multiplier=Math.min(5,1+Math.floor(g.streak/5));
 g.events.push({kind:'kill',x:e.x,y:e.y,enemy:e.kind,points});
 g.defeated++;
 if(boss){
  g.hearts=Math.min(3,g.hearts+1);
 }else if(g.defeated===3||g.defeated===9){
  const triple=(g.defeated===3)===(g.wave%2===1);
  g.drops.push({x:e.x,y:e.y,kind:triple?'triple':'shield'});
 }
}

function tick(g,dt,target){
 g.time+=dt;
 g.age+=dt;
 moveShip(g,dt,target);
 g.grace=Math.max(0,g.grace-dt);
 g.triple=Math.max(0,g.triple-dt);
 g.cooldown-=dt;
 if(g.cleared){
  if(g.time-g.cleared>2.65)deploy(g);
 }else{
  for(const e of g.enemies)fly(g,e,dt);
  attack(g);
  if(g.cooldown<=0){
   g.cooldown=.17;
   g.events.push({kind:'laser'});
   for(const vx of g.triple?[-.55,0,.55]:[0])g.shots.push({x:g.x,y:shipY-.025,vx});
  }
 }
 for(const s of g.shots){
  s.y-=dt*1.53;
  s.x+=dt*s.vx;
  for(const e of g.enemies){
   if(e.hp<=0||e.y<.03)continue;
   const boss=e.kind==='boss';
   if(abs(e.y-s.y)>(boss?.065:.034)||abs(e.x-s.x)>(boss?.33:.109))continue;
   s.y=-1;
   e.hit=.095;
   if(--e.hp===0)destroy(g,e);
   else g.events.push({kind:'spark',x:s.x,y:e.y});
   break;
  }
 }
 g.shots=g.shots.filter(s=>s.y>0&&abs(s.x)<1.45);
 for(const d of g.drops){
  d.y+=dt*.32;
  if(abs(d.y-shipY)<.052&&abs(g.x-d.x)<.17){
   if(d.kind==='shield')g.shield=true;
   else g.triple=8;
   g.events.push({kind:d.kind,x:g.x,y:shipY});
   d.y=2;
  }
 }
 g.drops=g.drops.filter(d=>d.y<1.1);
 for(const b of g.bolts){
  b.x+=dt*b.vx;b.y+=dt*b.vy;
  if(abs(b.y-shipY)<.032&&abs(g.x-b.x)<.066){
   b.y=2;damage(g);
  }
 }
 g.bolts=g.bolts.filter(b=>b.y<1.05&&abs(b.x)<1.45);
 for(const e of g.enemies){
  if(e.hp>0&&e.dive&&abs(e.y-shipY)<.04&&abs(g.x-e.x)<.12){
   damage(g);
   e.dive=null;e.delay=g.age;e.y=-.1;
  }
 }
 g.enemies=g.enemies.filter(e=>e.hp>0);
 if(!g.enemies.length&&!g.cleared){
  g.cleared=g.time;
  g.bolts=[];g.shots=[];
  g.events.push({kind:'clear'});
 }
}

// Bound the collision interval even when face tracking costs a frame.
export function step(g,dt,target){
 g.events.length=0;
 const n=Math.ceil(dt*120);
 for(let i=0;i<n&&g.hearts;i++)tick(g,dt/n,target);
}

export function pilot(g){
 const drop=g.drops.find(d=>d.y>.39&&d.y<shipY+.025);
 let goal=drop?.x;
 if(goal===undefined){
  let cost=Infinity;
  for(const e of g.enemies){
   const c=abs(e.x-g.x)-.24*e.y;
   if(c<cost){cost=c;goal=e.x}
  }
 }
 goal??=0;
 // Avoid predicted enemy fire at ship height.
 for(const b of g.bolts){
  const t=(shipY-b.y)/b.vy;
  if(t<-.09||t>.48)continue;
  const x=b.x+b.vx*t;
  if(abs(goal-x)<.18)goal=x+(x>0?-.24:.24);
 }
 return clamp(goal);
}
