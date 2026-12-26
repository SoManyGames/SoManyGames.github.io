import {edge} from '../head-control.js?v=2';
import {shipY} from './battle.js?v=2';
import {sprites} from './sprites.js?v=1';

const colors={bug:'#7dff5a',wing:'#ff3094',tank:'#ac69ff',boss:'#ff3285',
 ship:'#469bff',triple:'#ffb525',shield:'#37ecff',hit:'#ff3640',spark:'#ffbf31'};
const lights={};
function light(color){
 if(lights[color])return lights[color];
 const c=document.createElement('canvas');
 c.width=c.height=96;
 const p=c.getContext('2d'),g=p.createRadialGradient(48,48,0,48,48,48);
 g.addColorStop(0,color);g.addColorStop(.45,color+'55');g.addColorStop(1,color+'00');
 p.fillStyle=g;p.fillRect(0,0,96,96);
 return lights[color]=c;
}

export function scene(canvas){
 const ctx=canvas.getContext('2d');
 const stars=Array.from({length:220},()=>({x:Math.random(),y:Math.random(),z:Math.random()}));
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let w,h,top,span,unit,last=0;
 let particles=[],scores=[];
 const X=x=>w/2+x*span;
 const Y=y=>top+y*(h-top);
 function resize(){
  const box=canvas.getBoundingClientRect();
  const scale=Math.min(2,devicePixelRatio);
  w=box.width;h=box.height;
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  ctx.setTransform(scale,0,0,scale,0,0);
  top=document.getElementById('hud').getBoundingClientRect().height;
  unit=Math.min(w*.098,(h-top)*.12);
  span=(Math.min(w,(h-top)*2.12)-unit*1.35)/(edge*2);
  ctx.imageSmoothingEnabled=false;
 }
 function glow(x,y,size,color,alpha=1){
  ctx.globalAlpha=alpha;
  ctx.drawImage(light(color),x-size/2,y-size/2,size,size);
  ctx.globalAlpha=1;
 }
 function pixel(x,y,size,color,height=size){
  ctx.fillStyle=color;
  ctx.fillRect(Math.round(x-size/2),Math.round(y-height/2),size,height);
 }
 function drawSprite(kind,x,y,width,tilt=0,flash=false){
  const img=sprites[kind],height=width*img.height/img.width;
  ctx.save();
  ctx.translate(Math.round(x),Math.round(y));
  if(tilt)ctx.rotate(tilt);
  if(flash&&!reduced.matches)ctx.filter='brightness(1.35)';
  ctx.drawImage(img,-width/2,-height/2,width,height);
  ctx.restore();
 }
 function burst(event){
  const {kind,x,y,enemy,points}=event;
  const boss=enemy==='boss',count=kind==='spark'?5:boss?65:19;
  if(points)scores.push({points,x,y,life:.65});
  for(let i=0;i<count;i++){
   const a=Math.random()*Math.PI*2,speed=(.2+Math.random())*(boss?4:1.55);
   particles.push({x,y,vx:Math.cos(a)*speed,vy:Math.sin(a)*speed,
    color:i%4===0?'#ffffff':i%4===1?'#ffb03d':colors[enemy||kind],age:0,
    duration:(.22+Math.random()*.37)*(boss?1.8:1)});
  }
 }
 function effects(dt){
  for(const p of particles){
   p.age+=dt;
   const f=p.age/p.duration;
   if(f>=1)continue;
   const speed=unit*(1-(1-f)**3);
   const x=X(p.x)+p.vx*speed,y=Y(p.y)+p.vy*speed;
   glow(x,y,unit*.35,p.color,.6*(1-f));
   pixel(x,y,Math.ceil(unit*.11*(1-f)),p.color);
  }
  particles=particles.filter(p=>p.age<p.duration);
  ctx.textAlign='center';
  ctx.font='800 '+Math.max(12,unit*.27)+'px Unbounded, sans-serif';
  ctx.lineWidth=3;ctx.strokeStyle='#120d2f';ctx.fillStyle='#fff7bd';
  for(const s of scores){
   s.life-=dt;
   const x=Math.min(w-32,Math.max(32,X(s.x))),y=Math.max(top+12,Y(s.y)-unit*(.85-s.life));
   ctx.globalAlpha=Math.max(0,Math.min(1,s.life*4));
   ctx.strokeText('+'+s.points,x,y);ctx.fillText('+'+s.points,x,y);
  }
  ctx.globalAlpha=1;
  scores=scores.filter(s=>s.life>0);
 }
 function player(g,t){
  const x=X(g.x),y=Y(shipY);
  if(g.shield||g.grace>0){
   const color=g.shield?colors.shield:colors.hit;
   glow(x,y,unit*1.96,color,.44);
   ctx.strokeStyle=color;ctx.lineWidth=unit*.04;
   ctx.beginPath();ctx.arc(x,y,unit*.65,0,2*Math.PI);ctx.stroke();
  }
  glow(x,y,unit*1.95,colors.ship,g.grace>0?.52+.36*Math.sin(t*12):.44);
  const tilt=g.turn*.14;
  for(const side of [-1,1]){
   const px=x+unit*(side*.175-tilt*.46),py=y+unit*.435;
   glow(px,py,unit*.65,'#ff630c',.85);
   const length=unit*(.16+.065*Math.sin(t*46));
   pixel(px,py+length*.4,unit*.115,'#ff5b17',length);
   pixel(px,py+length*.18,unit*.064,'#ffef9f',length*.83);
  }
  drawSprite('ship',x,y,unit,tilt);
 }
 function draw(g){
  const time=g.time,dt=Math.max(0,time-last);
  last=time;
  const t=reduced.matches?0:time;
  ctx.clearRect(0,0,w,h);
  for(const s of stars){
   const x=w*s.x,y=(h*s.y+t*(12+60*s.z))%h,size=Math.ceil(s.z*1.55);
   ctx.globalAlpha=.22+s.z*.46;
   if(s.z>.964){
    pixel(x,y,1,'#80b7ff',7);
    pixel(x,y,6,'#80b7ff',1);
   }
   pixel(x,y,size,s.z>.7?'#c6ebff':'#8c81f7');
  }
  ctx.globalAlpha=1;
  ctx.save();
  ctx.beginPath();ctx.rect(0,top,w,h-top);ctx.clip();
  for(const s of g.shots){
   const x=X(s.x),y=Y(s.y);
   glow(x,y,unit*.7,'#00cbff',.85);
   pixel(x,y,unit*.085,'#08e9ff',unit*.34);
   pixel(x,y,unit*.045,'#fff',unit*.26);
  }
  for(const e of g.enemies){
   if(e.y<-.17)continue;
   const boss=e.kind==='boss',x=X(e.x),y=Y(e.y);
   const size=unit*(boss?3.5:e.kind==='tank'?.94:.8);
   const flap=Math.sin(t*14+e.x*4)>0&&sprites[e.kind+'2'];
   glow(x,y,size*1.7,colors[e.kind],e.dive?.66:.34);
   drawSprite(e.kind+(flap?'2':''),x,y,size,e.dive?Math.sin(t*10)*.18:0,e.hit>0);
   if(boss){
    const l=Math.min(.52*w,275);
    ctx.fillStyle='#3b224a';ctx.fillRect((w-l)/2,1+top,l,6);
    ctx.fillStyle='#ff4187';ctx.fillRect((w-l)/2,1+top,l*e.hp/e.max,6);
   }
  }
  for(const b of g.bolts){
   const x=X(b.x),y=Y(b.y);
   glow(x,y,unit*.89,'#ff273c');
   pixel(x,y,unit*.19,'#ff4825',unit*.24);
   pixel(x,y,unit*.1,'#fff4a8',unit*.16);
  }
  for(const d of g.drops){
   const x=X(d.x),y=Y(d.y),s=unit*.69;
   glow(x,y,s*2.35,colors[d.kind],.82);
   ctx.fillStyle='#120b30';ctx.strokeStyle=colors[d.kind];ctx.lineWidth=Math.max(2,s*.065);
   ctx.beginPath();ctx.arc(x,y,s*.49,0,Math.PI*2);ctx.fill();ctx.stroke();
   drawSprite(d.kind,x,y,s*.53);
  }
  player(g,t);
  effects(dt);
  ctx.restore();
 }
 return {resize,draw,burst,reset(){particles=[];scores=[];last=0}};
}
