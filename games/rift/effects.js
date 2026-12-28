const {PI,sin,cos,random} = Math, tau=PI*2;
const ice='#56f8ff',hot='#ff781b',gold='#ffdb76';

export function makeEffects(canvas) {
  const c=canvas.getContext('2d');
  let w,h,unit,time=0,enemy;
  let sparks=[],words=[],waves=[];
  const trails=new WeakMap();
  function size(width,height){
    const ratio=Math.min(1.6,devicePixelRatio);
    w=width; h=height;
    unit=Math.min(h,w/.72);
    canvas.width=w*ratio;
    canvas.height=h*ratio;
    c.setTransform(ratio,0,0,ratio,0,0);
  }
  function line(color,width) {
    c.strokeStyle=color; c.lineWidth=width; c.stroke();
  }
  function arc(radius,color,width,a=0,b=tau){
    c.beginPath(); c.arc(0,0,radius,a,b); line(color,width);
  }
  function glow(x,y,r,color) {
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color+'ee');g.addColorStop(.28,color+'88');g.addColorStop(1,color+'00');
    c.fillStyle=g; c.fillRect(x-r,y-r,r*2,r*2);
  }
  function orb(p){
    const x=p.x*w,y=p.y*h,r=p.r,color=p.hot ? hot : ice;
    c.save();
    if (p.id && p.id.progress) {
      const trail=trails.get(p.id) || [];
      trail.push({x,y,t:time});
      while (trail.length>1 && trail[0].t < time-.19) trail.shift();
      trails.set(p.id,trail);
      c.lineCap='round';
      for(let j=0;j<3;j++){
        for(let i=1;i<trail.length;i++){
          const a=trail[i-1],b=trail[i],f=i/trail.length;
          c.globalAlpha=f*(j===0?.34:.95);
          c.beginPath();
          const wave=v=>j ? r*.5*sin(v.t*40+j*PI)*(1-f) : 0;
          c.moveTo(a.x,a.y+wave(a));c.lineTo(b.x,b.y+wave(b));
          line(!j?color:j===1?'#ffffdd':p.reflected?hot:color,r*f*(j?.15:1.04));
        }
      }
      c.globalAlpha=1;
    }
    c.translate(x,y);
    glow(0,0,r*2.9,color);
    c.globalCompositeOperation='lighter';
    glow(0,0,r*1.1,p.hot ? '#ffb943' : '#6daaff');
    for(let i=0;i<8;i++){
      const a=i*2.39+time*(2+i%4)*(i%2?1:-1);
      const size=r*(.72+.35*sin(i+time*5));
      arc(size,i%2 ? color : '#fff3d4',r*(.035+i*.011),a,a+1.6);
    }
    for(let i=0;i<18;i++){
      const a=i*2.4+time, k=(time*1.8+i*.371)%1, s=r*(1-k)*.14;
      c.fillStyle=i%3?color:'#fffde8';
      c.fillRect(cos(a)*r*(.9+k),sin(a)*r*(.9+k)-k*r*.6,s,s);
    }
    c.restore();
  }
  function marker(p,d){
    const r=unit*.093;
    const ready=d.guard(w/h);
    c.save();c.translate(p.x*w,p.y*h);
    glow(0,0,r*1.42,ready?'#00bad4':'#d33a0b');
    arc(r,ready?'#006678bc':'#421912ab',7);
    arc(r,ready?ice:'#ffb56d',2);
    arc(r,'#fff5ce',5,-PI/2,-PI/2+tau*(1-Math.min(1,d.progress)));
    c.rotate(time*.65);
    for(let i=0;i<4;i++){
      c.rotate(PI/2);
      c.beginPath();
      c.moveTo(0,r*.8); c.lineTo(-r*.11,r*1.19);c.lineTo(r*.11,r*1.19);c.closePath();
      c.fillStyle=ready?ice:'#ffdc96';c.fill();line(ready?'#057ba1':'#a2360b',1.25);
    }
    c.restore();
    if(ready) return;
    c.save();c.translate(p.x*w,p.y*h);c.scale(r/24,r/24);
    c.beginPath();c.moveTo(0,17);c.bezierCurveTo(-20,6,-3,-5,-5,-19);
    c.quadraticCurveTo(5,-13,5,-4);c.lineTo(9,-9);c.quadraticCurveTo(19,11,0,17);
    c.fillStyle='#ffebba';c.fill(); line('#c64e1e',1);
    c.restore();
  }
  function hand(p) {
    const r=unit*(p.pose==='open' ? .136 : .085);
    c.save();c.translate(p.x*w,p.y*h);
    if(p.pose==='other' && !p.power) {
      arc(r*.35,'#ffffffaa',2);
    } else if (p.pose==='open') {
      c.rotate(-time*.42);
      for(let i=0;i<6;i++) {
        c.rotate(PI/3);
        arc(r*.92,'#c7ffffbd',1.5,.09,.96);
        c.beginPath();c.moveTo(0,-r*1.06); c.lineTo(r*.034,-r*.977);
        c.lineTo(0,-r*.89);c.lineTo(-r*.034,-r*.977);c.closePath();
        c.fillStyle='#ebffff';c.fill();
      }
    } else {
      arc(r,'#06212eb3',6);
      arc(r,p.power>=1 ? '#fff3b1' : ice,4,-PI/2,-PI/2+tau*p.power);
      for(let i=0;i<16;i++){
        const a=tau*i/16+time;
        c.fillStyle=ice;c.fillRect(cos(a)*r*1.11,sin(a)*r*1.11,2,2);
      }
    }
    c.restore();
  }
  function burst(p,color,label,strength=1) {
    if(!p) return;
    if(label) words.push({x:p.x,y:p.y,t:time,label,color});
    waves.push({x:p.x,y:p.y,t:time,color,strength});
    for(let i=0;i<28*strength;i++) {
      const a=random()*tau, v=(.09+.42*random())*strength;
      sparks.push({x:p.x,y:p.y,t:time,vx:cos(a)*v,vy:sin(a)*v,life:.27+random()*.46,color:i%3 ? color : '#fff6db'});
    }
  }
  function event(type,p) {
    if(type==='hit') burst(enemy,p.reflected ? gold : ice,'−'+p.damage,p.reflected?1.5:1);
    if(type==='parry') burst(p,gold,'Отражение!',1.45);
    if(type==='hurt') burst(p,hot,'−20',1.6);
    if(type==='armor') burst(enemy,gold,'Броня',1.6);
    if(type==='break') burst(enemy,ice,'Броня разбита',1.9);
    if(type==='win') burst(enemy,gold,'',2.4);
  }
  function draw(d,frame) {
    time=d.time;enemy=frame.enemy;
    c.clearRect(0,0,w,h);
    if(d.hurt>0){
      const g=c.createRadialGradient(w/2,h/2,unit*.29,w/2,h/2,Math.max(w,h)*.61);
      g.addColorStop(0,'#ff2a0000');g.addColorStop(1,'#ff3500');
      c.fillStyle=g;c.globalAlpha=d.hurt;c.fillRect(0,0,w,h);c.globalAlpha=1;
    }
    if(d.incoming) marker(d.target(w/h),d);
    for(const p of d.hands.values()) hand(p);
    for(const p of frame.orbs) orb(p);
    waves=waves.filter(p=>time-p.t<.32);
    sparks=sparks.filter(p=>time-p.t<p.life);
    words=words.filter(p=>time-p.t<.83);
    for(const p of waves){
      const k=(time-p.t)/.32;
      c.save();c.translate(p.x*w,p.y*h);c.globalAlpha=1-k;
      glow(0,0,unit*.15*p.strength,p.color);
      arc((.03+.16*k)*unit*p.strength,p.color,3-2*k);
      c.restore();
    }
    for(const p of sparks){
      const t=time-p.t;
      const x=p.x*w+unit*p.vx*t,y=p.y*h+unit*(p.vy*t+.42*t*t);
      c.globalAlpha=1-t/p.life;
      c.beginPath();c.moveTo(x,y);c.lineTo(x-p.vx*unit*.029,y-(p.vy+.84*t)*unit*.029);
      line(p.color,2.4);
    }
    c.save();
    c.textAlign='center';c.lineJoin='round';
    for (const p of words){
      const t=time-p.t, title=p.label[0]!=='−';
      const x=Math.max(.17*w,Math.min(.83*w,p.x*w)),y=p.y*h-(.07+.15*t+(title?.11:0))*unit;
      c.globalAlpha=Math.min(1,3*(.83-t));
      c.font='800 '+Math.max(16,unit*(title?.037:.046))+'px Manrope, sans-serif';
      c.strokeStyle='#07111be0';c.lineWidth=5;c.strokeText(p.label,x,y);
      c.fillStyle=p.color;c.fillText(p.label,x,y);
    }
    c.restore();c.globalAlpha=1;
  }
  return {size,draw,event};
}
