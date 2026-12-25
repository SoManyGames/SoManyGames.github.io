'use strict';
function makeScene(canvas,wheelMode){
 const api={carScale:1};
 api.ready=(async()=>{
  try{
   if(!canvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'}))return fallback();
   const {makeDrive}=await import('./drive3d.js?v=flow1');
   const drive=makeDrive(canvas,wheelMode);
   Object.assign(api,drive);
   canvas.dataset.renderer='webgl2';
  }catch{
   return fallback();
  }
 })();
 function fallback(){
  // A canvas already bound to WebGL cannot be used for a 2D context.
  const replacement=canvas.cloneNode(false);
  canvas.replaceWith(replacement);canvas=replacement;
  const flat=makeFlatScene(canvas);
  canvas.dataset.renderer='canvas';
  api.draw=flat.draw;api.resize=flat.resize;
  return flat.ready;
 }
 return api;
}
function makeFlatScene(canvas){
 const c=canvas.getContext('2d',{alpha:false}),H=960,sky=new Image(),car=new Image();
 let W=720,mid=360,spread=1;
 // Use one scale for both axes. W is the visible horizontal field, not a crop
 // of the portrait bitmap. Bound the render cost on ultra-wide and HiDPI screens.
 function resize(){
  const {width,height}=canvas.getBoundingClientRect();
  if(!width||!height)return;
  const density=Math.min(window.devicePixelRatio||1,2,Math.sqrt(3000000/(width*height)));
  canvas.width=Math.round(width*density);canvas.height=Math.round(height*density);
  W=H*canvas.width/canvas.height;mid=W/2;
  spread=Math.min(W/720,(W/720)**.61,1.66);
  const scale=canvas.height/H;
  c.setTransform(scale,0,0,scale,0,0);
  c.imageSmoothingQuality='high';
 }
 sky.src='bay.webp';car.src='car.webp';
 function sprite(w,h,draw){
  const el=document.createElement('canvas');el.width=w;el.height=h;draw(el.getContext('2d'));return el;
 }
 const traffic=[];
 const ready=Promise.all([sky.decode(),car.decode()]).then(()=>{
  // Bake secondary paint colours once, keeping the realtime canvas free of filters.
  for(const angle of [180,249,42,316]){
   traffic.push(sprite(300,200,g=>{
    g.filter='hue-rotate('+angle+'deg)';g.drawImage(car,0,0,300,200);g.filter='none';
    g.fillStyle='#ff3b4e';g.fillRect(51,100,57,4);g.fillRect(192,100,57,4);
   }));
  }
 });
 const palm=sprite(350,525,g=>{
  g.fillStyle='#1e1138';g.beginPath();g.moveTo(117,525);g.quadraticCurveTo(189,277,151,154);g.lineTo(162,154);g.quadraticCurveTo(204,298,151,525);g.fill();
  g.translate(157,157);
  for(let n=0;n<12;n++){
   g.save();g.rotate(n*.52-.31);g.scale(.73+(n*7%5)*.064,.88);
   g.fillStyle=n%2?'#27104b':'#190e39';
   g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(62,-77,163,0);
   for(let j=12;j>=1;j--){
    let x=j*12,y=-3*Math.sin(x/158*Math.PI);
    g.lineTo(x,y);g.lineTo(x-15,y-16);g.lineTo(x-8,y);
   }
   g.fill();g.restore();
  }
 });
 const stripe=sprite(160,88,g=>{
  g.fillStyle='#181133';g.fillRect(0,0,160,88);g.strokeStyle='#ff5a9c';g.lineWidth=5;g.strokeRect(0,0,160,88);
  g.fillStyle='#ffec87';g.shadowColor='#ff6b39';g.shadowBlur=15;
  for(let x of [10,58,106]){g.beginPath();g.moveTo(x,12);g.lineTo(x+21,12);g.lineTo(x+43,44);g.lineTo(x+21,76);g.lineTo(x,76);g.lineTo(x+20,44);g.fill()}
 });
 const token=sprite(140,160,g=>{
  const glow=g.createRadialGradient(70,80,5,70,80,67);glow.addColorStop(0,'#fff78e');glow.addColorStop(1,'#ffb20000');
  g.fillStyle=glow;g.fillRect(0,0,140,160);
  const bolt=new Path2D('M77 20 L28 89 H60 L46 143 L115 62 H81 L101 20Z');
  g.lineJoin='round';g.lineWidth=10;g.strokeStyle='#8c4009';g.stroke(bolt);
  g.fillStyle='#ffda18';g.fill(bolt);g.strokeStyle='#fffbc0';g.lineWidth=5;g.stroke(bolt);
 });
 const ground=c.createLinearGradient(0,305,0,H);
 ground.addColorStop(0,'#85509a');ground.addColorStop(.28,'#413466');ground.addColorStop(1,'#171534');
 const sunset=c.createLinearGradient(0,274,0,450);
 sunset.addColorStop(0,'#ff966700');sunset.addColorStop(.33,'#ff898035');sunset.addColorStop(1,'#ffc4c200');
 const coast=c.createLinearGradient(0,325,0,547);
 coast.addColorStop(0,'#35164d00');coast.addColorStop(.55,'#201241');coast.addColorStop(1,'#100933');
 // Inverse depth keeps the lane markings, rails, pickups and cars in one coordinate system.
 let bend=0,pan=0;
 function project(z){
  const k=18/(18+z);
  return {x:mid+spread*(118*bend*(1-k)**2-38*pan*k),y:302+470*k,k,w:355*spread*k};
 }
 function band(a,b,from,to,color,level=0){
  c.fillStyle=color;c.beginPath();c.moveTo(a.x+a.w*from,a.y-level*a.k);
  c.lineTo(b.x+b.w*from,b.y-level*b.k);c.lineTo(b.x+b.w*to,b.y-level*b.k);
  c.lineTo(a.x+a.w*to,a.y-level*a.k);c.closePath();c.fill();
 }
 function wall(a,b,side,x,y1,y2,color){
  const ax=a.x+a.w*x*side,bx=b.x+b.w*x*side;
  c.fillStyle=color;c.beginPath();c.moveTo(ax,a.y-y1*a.k);c.lineTo(bx,b.y-y1*b.k);
  c.lineTo(bx,b.y-y2*b.k);c.lineTo(ax,a.y-y2*a.k);c.fill();
 }
 function road(distance){
  c.fillStyle=coast;c.fillRect(0,325,W,H-325);
  const off=distance%2,index=Math.floor(distance/2);
  // One continuous asphalt surface underneath the segmented markings.
  c.beginPath();
  const segments=[];
  for(let i=112;i>=-3;i--){
   const q=project(Math.max(-6,i*2-off));segments.push(q);c.lineTo(q.x-q.w*1.14,q.y);
  }
  for(let j=segments.length-1;j>=0;j--){const q=segments[j];c.lineTo(q.x+q.w*1.14,q.y)}
  c.closePath();c.fillStyle=ground;c.fill();
  for(let j=1;j<segments.length;j++){
   const a=segments[j-1],b=segments[j],n=index+112-j;
   if(n%2===0)band(a,b,-1,1,'#ffcbf906');
   if((n%6+6)%6<3)for(const x of [-1/3,1/3])band(a,b,x-.009,x+.009,'#f1e7ffdc');
   for(const side of [-1,1]){
    band(a,b,side*.965,side*.984,'#fdf6ff');
    band(a,b,side*.99,side*1.09,n%2?'#fe315a':'#ffe6d8');
    band(a,b,side*1.09,side*1.59,'#30244e');
    band(a,b,side*1.59,side*1.64,'#774586');
    band(a,b,side*1.64,side*2.36,'#25143c');
    band(a,b,side*2.36,side*2.39,'#d756ac');
    wall(a,b,side,1.22,0,45,'#221331');
    wall(a,b,side,1.22,8,19,n%4?'#38f0ff':'#168eae');
    wall(a,b,side,1.22,36,45,'#fe6a92');
    if(n%2===0)wall(a,b,side,1.22,20,31,'#412659');
    if(n%7===0){
     const x=b.x+side*b.w*1.25;
     c.save();c.translate(x,b.y-44*b.k);c.scale(side*b.k,b.k);
     c.fillStyle='#241643';c.fillRect(-6,-62,13,64);
     c.fillStyle='#feeec2';c.fillRect(-6,-58,13,24);c.restore();
    }
   }
   if(n%11===0){
    for(const side of [-1,1]){
     const p=project(18/b.k-18+(side===1?7:0));
     c.save();c.translate(p.x+side*p.w*1.53,p.y);c.scale(side*p.k,p.k);
     c.drawImage(palm,-179,-825,550,825);c.restore();
    }
   }
   if((n+3)%14===0){
    const side=bend>0?-1:1;
    c.save();c.translate(b.x+side*b.w*1.27,b.y-40*b.k);c.scale(-side*b.k,b.k);
    c.fillStyle='#180d34';c.fillRect(-8,-100,16,104);c.drawImage(stripe,-91,-174,182,100);c.restore();
   }
  }
  c.fillStyle=sunset;c.fillRect(0,274,W,176);
 }
 function shadow(x,y,w){
  c.beginPath();c.ellipse(x,y-6,w*.58,w*.103,0,0,Math.PI*2);c.fillStyle='#0a041d95';c.fill();
 }
 function vehicle(img,x,y,w,rotation=0){
  c.save();c.translate(x,y);c.rotate(rotation);shadow(0,0,w);
  c.drawImage(img,-w/2,-w*.66,w,w*2/3);c.restore();
 }
 function panorama(){
  // Extend the distant coastline, keeping a single round sun near the horizon.
  const w=Math.min(1080,Math.max(836,W+100)),h=w*2/3,y=298-h*.745;
  const x=mid-w*.5+Math.min(110,Math.max(0,(W-w)*.22))-29*bend-10*pan;
  c.drawImage(sky,x,y,w,h);
  for(const side of [-1,1]){
   const edge=side<0?x:x+w;
   const gap=side<0?edge:W-edge;
   if(gap<=0)continue;
   const part=side<0?.21:.44,len=w*part;
   // Tile just the outer mountains and buildings in alternating directions.
   for(let i=0;i*len<gap;i++){
    const reverse=i%2===0;
    c.save();
    c.translate(edge+side*(i*len+(reverse?len:0)),y);
    c.scale(reverse?-1:1,1);
    c.drawImage(sky,side<0?0:sky.width*(1-part),0,sky.width*part,sky.height,side<0?-len-1:-1,0,len+2,h);
    c.restore();
   }
  }
 }
 function draw(s,now,menu){
  const dist=s.distance;
  bend=menu?.38:Math.sin(dist*.012+.5)*.93;pan=s.x;
  panorama();
  road(dist);
  // Cars can overtake one another. Draw from far to near regardless of spawn order.
  const visible=[...s.traffic,...s.bolts].filter(item=>!item.crashed&&!item.taken&&
   item.at-dist<(menu?260:69)&&item.at-dist> -6).sort((a,b)=>b.at-a.at);
  for(const item of visible){
   const z=(item.at-dist)*.79,p=project(z),x=p.x+item.x*p.w*2/3;
   c.globalAlpha=Math.min(1,menu?(205-z)/70:(55-z)/3);
   if(item.type){
    const w=148*p.k*spread;
    vehicle(traffic[(item.type-1)%traffic.length],x,p.y,w,(item.turn||0)*.09);
    if(item.signal){
     c.save();
     c.translate(x+item.signal*w*.28,p.y-w*.33);
     c.scale(item.signal,1);
     c.lineCap=c.lineJoin='round';
     const r=Math.max(9,w*.09);
     c.beginPath();c.moveTo(-r*.45,-r*.7);c.lineTo(r*.45,0);c.lineTo(-r*.45,r*.7);
     c.shadowBlur=r*1.6;c.shadowColor='#ff8400';
     c.lineWidth=r*.94;c.strokeStyle='#ff8700';c.stroke();
     c.lineWidth=r*.55;c.strokeStyle='#ffffb4';c.stroke();
     c.restore();
    }
   }else{
    const y=p.y-(18+6*Math.sin(now*.006+item.at))*p.k,size=p.k*Math.sqrt(spread);
    shadow(x,p.y,70*size);
    c.drawImage(token,x-66*size,y-133*size,132*size,151*size);
   }
   c.globalAlpha=1;
  }
  const carX=mid+s.x*199*spread;
  const carY=menu?745:776;
  if(!menu&&s.speed>127){
   c.fillStyle='#72f8ff66';
   for(let j=0;j<16;j++){
    const u=((now*.0017+j*.213)%1),x=mid+(j%2?1:-1)*(mid*(.78+.26*u));
    c.fillRect(x,430+u*530,1.8,u*60);
   }
  }
  const width=menu?Math.min(383,304*spread):185*spread;
  const flame=c.createRadialGradient(carX,carY,0,carX,carY,width*.68);
  flame.addColorStop(0,'#ff4a8585');flame.addColorStop(1,'#ff223300');c.fillStyle=flame;
  c.fillRect(carX-width,carY-50,width*2,135);
  if(s.grace>0&&Math.floor(s.grace*10)%2)c.globalAlpha=.54;
  vehicle(car,carX,carY,width,s.turn*.068);c.globalAlpha=1;
  if(s.flash>0){
   const red=c.createRadialGradient(mid,480,145,mid,480,Math.hypot(mid,480)*.9);
   red.addColorStop(0,'#fa004300');red.addColorStop(1,'rgba(255,17,48,'+s.flash+')');
   c.fillStyle=red;c.fillRect(0,0,W,H);
  }
 }
 return {ready,draw,resize};
}
