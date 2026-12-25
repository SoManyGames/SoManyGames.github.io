export function random(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
}
export function room(c,w,h){
 const rand=random(45102), portrait=w<h*.9, u=Math.min(w,h), top=h*(portrait?.182:.16), bottom=h*(portrait?.76:.84);
 const box=(x,y,a,b,col)=>{c.fillStyle=col;c.fillRect(x,y,a,b)};
 const path=(p,col,l=0)=>{c.beginPath();for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1]);if(l){c.strokeStyle=col;c.lineWidth=l;c.stroke()}else{c.fillStyle=col;c.fill()}};
 const disk=(x,y,r,col,l=0)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);if(!l){c.fillStyle=col;c.fill()}else{c.lineWidth=l;c.strokeStyle=col;c.stroke()}};
 const grad=(x,y,X,Y,...colors)=>{let g=c.createLinearGradient(x,y,X,Y);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g};
 const light=(x,y,r,col)=>{let g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,col);g.addColorStop(1,'#73bcfc00');box(x-r,y-r,2*r,2*r,g)};
 const band=(y,t,col)=>{box(0,y,w,t,col)};
 const step=u*.322,side=portrait?w*.028:w*.077;
 box(0,0,w,h,'#14283a');
 for(let i=0;i<w;i+=u*.15)path([w*.5+(i-w*.5)*1.6,0,i,top], '#0a1620',10);
 for(let i=0;i<4;i++)band(top*(.08+i*.26),.009*h,'#4e6979');
 // Cast concrete panels, tie holes, pours and water marks.
 for(let j=0;j<3;j++){
   let H=(bottom-top)/3,y=top+j*H;
   for(let i=-1;i<w/step+1;i++){
    let x=i*step+u*.06;
    let v=Math.floor(rand()*16);
    box(x,y,step,H,'rgb('+(52+v)+','+(75+v)+','+(92+v)+')');
    box(x,y,step,H,grad(0,y,0,y+H,'#01132455','#45647c05','#9fbdcb1a'));
    box(x,y,step,2,'#0b2534bb');box(x,y+2,step,1,'#a4cad658');
    box(x,y,2,H,'#0c2435ac');box(x+2,y,1,H,'#bfd7dd38');
    for(let k=0;k<4;k++){
     let X=x+step*(k%2?.92:.08),Y=y+H*(k>1?.88:.12);
     disk(X,Y+1,u*.004,'#87a0ac70');disk(X,Y,u*.0039,'#122733ce');
     box(X-1,Y,2,rand()*H*.6,'#00121d15');
    }
    for(let k=0;k<60;k++) box(x+rand()*step,y+1,rand()*9,rand()**3*H*.65,'#091c2912');
   }
 }
 const stripe=(x,y,b,d)=>{
   box(x,y,b,d,'#0e1b25');
   c.save();c.beginPath();c.rect(x,y,b,d);c.clip();
   for(let i=x-d;i<x+b+d;i+=d*2.35)path([i,y,i+d,y,i,y+d,i-d,y+d],'#e87236');
   c.restore();
 };
 band(bottom-u*.092,u*.017,'#df6529bf');band(bottom-u*.067,2,'#ffb0669c');
 stripe(0,bottom-u*.036,w,u*.023);
 if(!portrait){
   c.save();c.translate(w*.113,top+u*.143);c.transform(1,0,-.08,1,0,0);c.fillStyle='#cedddc77';
   c.font='700 '+u*.119+'px oswald';c.fillText('07',0,0);
   box(0,u*.015,u*.106,u*.005,'#e76830af'); c.restore();
 }
 for(let i=0;i<Math.floor(w*h/210);i++){
   const x=w*rand(),y=top+(bottom-top)*rand(),b=rand()**4*5+1;
   box(x,y,b,rand()*2.2,rand()<.6?'#182e3e3a':'#9bb2b32c');
 }
 band(top,u*.085,grad(0,top,0,top+u*.085,'#071625dc','#01122b00'));
 band(top-u*.036,u*.05,grad(0,top-u*.04,0,top+u*.01,'#03111b','#294659','#05141e'));
 for(let i=0;i<2;i++){
  c.save();if(i){c.translate(w,0);c.scale(-1,1)}
  box(side,top,.09*w,bottom-top,grad(side,0,side+.09*w,0,'#051121dd','#12223500'));
  box(0,0,side,h,'#091c29');
  for(let k=0;k<3;k++){
   let x=side*(.04+k*.32),b=side*.19;
   box(x,0,b,h,grad(x,0,x+b,0,'#0b2031','#486070','#0c1e2b'));
   for(let j=0;j<6;j++)box(x-2,h*(.05+j*.18),b+4,.013*h,'#0b171f');
  }
  box(side*.83,0,side*.26,h,'#13232f');box(side*.83,0,side*.07,h,'#658294');
  box(side*.92,top+.036*u,side*.05,.095*h,'#ff773a');
  path([side,top+10,side+.067*u,top+10,side,top+u*.115],'#132430');
  c.restore();
 }
 // Floor in perspective.
 band(bottom,h-bottom,grad(0,bottom,0,h,'#071825','#384f62','#152432'));
 for(let x=-w;x<2*w;x+=step*.66)path([x,bottom,w*.5+1.6*(x-w*.5),h],'#111f28',2);
 for(let i=1;i<=5;i++)band(bottom+(h-bottom)*(i/5)**2,1.8,'#0d1924');
 for(const k of [.26,.74])path([w*k,bottom,w*.5+1.6*(w*k-w*.5),h],'#e17240',u*.009);
 // Overhead work lights.
 for(const k of [.22,.5,.78]){
   let x=w*k, b=Math.min(.17*w,u*.25);
   path([x-b*.5,top,x+b*.5,top,x+b*1.65,bottom,x-b*1.65,bottom],grad(0,top,0,bottom,'#bdeaff29','#94d2f800'));
   box(x-b*.55,top-u*.017,b*1.1,u*.034,'#081622');
   light(x,top,u*.39,'#87dfff48');
   c.shadowColor='#69dfff';c.shadowBlur=22;
   box(x-b*.5,top-.004*u,b,u*.009,'#d7faff');c.shadowBlur=0;
 }
 // Coarse grain combined with fine speckle.
 let stamp=document.createElement('canvas');stamp.width=stamp.height=240;
 let z=stamp.getContext('2d'),im=z.createImageData(240,240);
 for(let i=0;i<im.data.length;i+=4){let v=rand()<.5?0:255;im.data.set([v,v,v,Math.floor(rand()*23)],i)}
 z.putImageData(im,0,0);box(0,0,w,h,c.createPattern(stamp,'repeat'));
 let vg=c.createRadialGradient(w*.5,h*.43,u*.08,w*.5,h*.46,Math.hypot(w,h)*.54);
 vg.addColorStop(0,'#00152200');vg.addColorStop(.64,'#03102035');vg.addColorStop(1,'#000812bc');
 box(0,0,w,h,vg);
 const targets=portrait?[[.5,.319,.121],[.207,.505,.087],[.797,.46,.075]]:[[.466,.395,.107],[.214,.574,.074],[.771,.45,.085]];
 for(let [X,Y,R] of targets){
   let x=X*w,y=Y*h,r=R*u;
   c.save();c.translate(x,y);c.scale(r/100,r/100);
   c.shadowColor='#000d';c.shadowBlur=r*.27;c.shadowOffsetY=r*.14;
   disk(0,6,104,'#0b1c28');c.shadowBlur=c.shadowOffsetY=0;
   disk(0,0,104,'#030f19');disk(0,-2,101,grad(-50,-80,60,78,'#b4c6ce','#3c5a6c','#1d374a'));
   disk(0,0,96,'#12222d');disk(0,0,88,'#243945');disk(0,0,86,'#0d202f');
   disk(0,0,77,'#f16a2d',4);disk(0,0,55,'#acbbc0',3);disk(0,0,35,'#f87336',6);
   disk(0,0,18,'#ff6e2b');disk(0,0,7,'#ffd3aa');light(0,0,44,'#ff762b77');
   for(let j=0;j<36;j++){c.rotate(Math.PI/18);box(-.85,-91,1.7,j%3?4:8,'#b0c1c6')}
   for(let j=0;j<4;j++){c.rotate(Math.PI/2);box(-4,-96,8,19,'#ff7839');box(-1,-68,2,22,'#dcedeec0');}
   c.restore();
 }
 return targets.map(([x,y,r])=>({x:x*w,y:y*h,r:r*u}));
}
