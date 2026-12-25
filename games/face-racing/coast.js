import * as T from './vendor/three.module.min.js';
import {batch,texture,mist,random} from './geometry.js?v=coast1';

function boulevard(){
 const rand=random(87);
 const map=texture(1024,2048,(g,w,h)=>{
  const data=g.createImageData(w,h);
  const xgrain=Array.from({length:w},()=>rand()*5);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const k=(y*w+x)*4,t=(x/w-.5)*24,side=Math.abs(t);
   const p=(Math.abs(t+5.4)%3.6)-1.8;
   const dark=13*Math.exp(-(((Math.abs(p)-.82)/.32)**2));
   const n=(rand()+rand()-1)*28+xgrain[x]+2*Math.sin(x*.71+y*.09)+2*Math.cos(x*.167+y*.084);
   const m=side>6.11?107+n*1.25:58-dark+n-20*Math.max(0,side-5.31);
   data.data[k]=m+6;data.data[k+1]=m+6;data.data[k+2]=m+23;data.data[k+3]=255;
  }
  g.putImageData(data,0,0);
  g.scale(w/24,h/48);g.translate(12,0);
  function stripe(x,y,w,d,c){g.fillStyle=c;g.fillRect(x-w/2,y,w,d)}
  for(const s of [-1,1]){
   stripe(s*5.52,0,.137,48,'#ede6d7');stripe(s*5.78,0,.084,48,'#ffb341');
   stripe(s*6.084,0,.18,48,'#19152b77');
   for(let i=0;i<6;i++){
    stripe(s*1.8,i*8, .14,3.8,'#edece8');
    stripe(s*1.8,i*8+4.3,.12,.19,'#fff2b0');
   }
   for(let j=0;j<20;j++)stripe(s*(6.33+j*.5),0,.017,48,'#3b2b4a88');
   for(let j=0;j<48;j++)stripe(s*9.1,j,5.86,.023,'#2c224075');
   for(let i=0;i<46;i++){
    g.beginPath();let x=rand()*5.6*s,y=rand()*48;g.moveTo(x,y);
    for(let n=0;n<11;n++){x+=(rand()-.5)*.24;y+=rand()*.21;g.lineTo(x,y)}
    g.lineWidth=.014;g.strokeStyle='#19162672';g.stroke();
   }
   for(let n=0;n<28;n++){
    const x=(rand()*.94+.36)*s+(rand()>.52?3.6*s:0),y=rand()*47;
    stripe(x,y,.018+rand()*.08,.37+rand()*2.9,'#1715232a');
   }
  }
  // Strong side light leaves long, broken palm shadows across the promenade and asphalt.
  for(let y=-6;y<=54;y+=12){
   g.save();g.translate(-7.73,y);g.rotate(.53);
   g.fillStyle='rgba(20,14,42,.37)';g.fillRect(0,-.12,6.65,.24);
   g.translate(6.6,0);g.scale(.97,.74);
   for(let i=0;i<12;i++){
    g.rotate(Math.PI/6);g.beginPath();g.moveTo(0,0);
    for(let j=0;j<14;j++){g.lineTo(.18*j,.21*Math.sin(j/4));g.lineTo(.18*j+.28,.08)}
    g.quadraticCurveTo(1,-.38,0,0);g.fill();
   }
   g.restore();
  }
  for(let j=0;j<48;j+=3){
   stripe(-6.04,j,.77,.1,'#24183155');
   stripe(6.01,j,.37,.09,'#24183155');
  }
 });
 map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=4;
 return map;
}

export function coastline(scene){
 const offset={value:0},asphalt=boulevard();
 const material=new T.ShaderMaterial({
  uniforms:{offset,asphalt:{value:asphalt}},
  vertexShader:`
   varying vec3 v;
   void main(){
    v=(modelMatrix*vec4(position,1.)).xyz;
    gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
   }`,
  fragmentShader:mist+`
   varying vec3 v;
   uniform sampler2D asphalt;
   uniform float offset;
   void main(){
    vec2 p=vec2(v.x,v.z-offset);
    vec3 col;
    if(v.x< -10.7){
     float flicker=sin(p.y*19.+p.x*1.1+sin(p.x*3.1)+cos(p.y*7.));
     flicker+=.47*sin(p.x*4.+p.y*7.+cos(p.x*2.7+p.y*.5));
     col=mix(vec3(.09,.43,.65),vec3(.30,.72,.81),.42+.2*flicker);
     float sun=pow(max(0.,dot(normalize(v-cameraPosition),normalize(vec3(-.44,-.05,-1.)))),52.);
     col+=sun*vec3(.94,.39,.18)*(.68+.32*flicker);
     col+=vec3(.31,.34,.33)*smoothstep(1.19,1.46,flicker);
    }else{
     col=texture2D(asphalt,vec2(p.x/24.+.5,.5-p.y/48.)).rgb;
     float scatter=col.r-.23;
     col+=vec3(.27,.118,.053)*exp(-.42*abs(p.x+5.+.021*v.z))*(.77+scatter);
     col+=vec3(.028,.114,.216)*exp(-.64*abs(p.x-5.7))*(.96+scatter*2.);
     col+=vec3(.26,.108,.069)*smoothstep(3.,29.,-v.z)*(.71+scatter*2.);
     col*=1.-.37*smoothstep(5.71,6.21,abs(v.x))+.37*smoothstep(6.32,7.44,abs(v.x));
    }
    gl_FragColor=vec4(haze(col,max(0.,-v.z)),1.);
   }`
 });
 const floor=new T.Mesh(new T.PlaneGeometry(460,220),material);
 floor.rotation.x=-Math.PI/2;floor.position.z=-86;scene.add(floor);
 const sky=texture(1024,512,(g,w,h)=>{
  const grad=g.createLinearGradient(0,0,0,h*.31);
  grad.addColorStop(0,'#5b64b5');grad.addColorStop(.4,'#e0859e');
  grad.addColorStop(.73,'#ffbf90');grad.addColorStop(1,'#ffc3ab');
  g.fillStyle=grad;g.fillRect(0,0,w,h);
  const rnd=random(825);
  for(let i=0;i<72;i++){
   const x=rnd()*w,y=rnd()*110;
   g.fillStyle='rgba(255,215,172,'+rnd()*.18+')';
   g.beginPath();g.ellipse(x,y,10+rnd()*65,.35+rnd()*1.5,-.02,0,Math.PI*2);g.fill();
  }
  const sun=g.createRadialGradient(375,91,5,375,91,148);
  sun.addColorStop(0,'#fffcd6');sun.addColorStop(.11,'#fffad0');
  sun.addColorStop(.13,'#fff0aa90');sun.addColorStop(.43,'#ffbb6866');sun.addColorStop(1,'#ff8b4500');
  g.fillStyle=sun;g.fillRect(0,0,w,h);
  for(let j=0;j<2;j++){
   g.fillStyle=j?'#cb7e902e':'#99559535';g.beginPath();g.moveTo(0,135);
   for(let x=0;x<w;x+=5){
    const height=10+8*Math.sin(.033*x+j*1.7)+4*Math.cos(x*.071)+rnd()*3;
    g.lineTo(x,124-height*Math.min(1,Math.abs(x-398)/180));
   }
   g.lineTo(w,144);g.lineTo(0,144);g.fill();
  }
 });
 sky.colorSpace=T.SRGBColorSpace;scene.background=sky;
 const dir=new T.Vector3();
 return (distance,camera)=>{
  offset.value=distance;
  camera.getWorldDirection(dir);
  const pitch=Math.asin(-dir.y);
  const horizon=.5-Math.tan(pitch)/(2*Math.tan(camera.fov*Math.PI/360));
  sky.repeat.x=camera.aspect*.5;
  sky.offset.set(375/1024-sky.repeat.x*.365,horizon-.205);
 };
}

function palm(b,x,z,h,seed){
 const rand=random(seed),lean=(rand()-.5)*1.31;
 const p=t=>[x+lean*t*t,h*t,z+.27*t];
 for(let i=0;i<6;i++)b.beam(p(i/6),p((i+1)/6),.26-i*.019,i%2?0x674245:0x84554a);
 const tint=[0x22615b,0x337560,0x165555,0x477f53,0x699556];
 for(let i=0;i<15;i++){
  const a=i*2.4,L=1.79+rand()*.91,rise=.48+rand()*.81,drop=.58+rand()*1.14;
  function leaf(t,w,d=0){
   const f=w*.42*Math.sin(Math.PI*t),l=L*t;
   return [x+lean+l*Math.cos(a)-f*Math.sin(a),h+rise*Math.sin(t*2.71)-drop*t*t-d,
    z+.27+l*Math.sin(a)+f*Math.cos(a)];
  }
  for(let j=0;j<7;j++){
   const t=j/7,u=(j+1)/7;
   for(const s of [-1,1])b.quad(leaf(t,0),leaf(u,0),leaf(u+.02,s,.15),leaf(t+.085,s,.13),tint[(i+(s+1)/2)%5]);
  }
 }
}
function hotel(b,x,z,w,h,rand){
 const glass=rand()>.5?0x365374:0x554576,wall=rand()>.5?0xaf7a71:0xb99891;
 b.box(x+5,h/2,z,10,h,w,wall);
 b.box(x+4,h+.21,z,8.5,.48,w-.5,0x805f60);
 for(let y=1.55;y<h-.9;y+=3){
  b.box(x-.08,y,z,.19,2.4,w-.38,glass,.22);
  b.box(x-.3,y-1.17,z,.92,.19,w+.24,0xbab3ae);
  for(let i=1.1;i<w;i+=2.05){
   const dz=z-w/2+i;
   const c=rand()<.16?0xffbe72:rand()>.55?0x587ca1:0x2a435f;
   b.quad([x-.19,y-.78,dz-.73],[x-.19,y-.78,dz+.72],[x-.19,y+.78,dz+.72],[x-.19,y+.78,dz-.73],c,c===0xffbe72?-1:.32);
  }
  for(let j=0;j<4;j++)b.box(x+1.23+j*2.21,y,z+w*.5,.99,1.56,.024,glass,.46);
 }
 const sign=rand()>.5?0x39e6fd:0xff6383;
 b.box(x-.66,3.16,z,1.72,.35,w+.25,0x393457);
 b.box(x-1.54,3.26,z,.045,.086,w+.25,sign,-1);
 b.box(x-.88,3.24,z+w*.5+.15,1.43,.094,.035,sign,-1);
}

function sign(index){
 const map=texture(512,144,(g,w,h)=>{
  const accent=['#ff5586','#39e9e9','#ff9d38','#d0ff46'][index];
  g.fillStyle='#24203f';g.fillRect(0,0,w,h);
  g.strokeStyle=accent;g.lineWidth=7;g.strokeRect(4,4,w-8,h-8);
  g.fillStyle=accent;
  for(let n=0;n<3;n++){
   const x=28+32*n;
   g.beginPath();g.moveTo(x,38);g.lineTo(x+24,38);g.lineTo(x+52,72);
   g.lineTo(x+24,106);g.lineTo(x,106);g.lineTo(x+28,72);g.fill();
  }
  g.fillStyle='#fff9ed';g.font='italic 900 68px Arial';g.textAlign='center';g.textBaseline='middle';
  g.fillText(['RIVIERA','MARINA','PALMS','PIT STOP'][index],316,78,308);
 });
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
 const billboard=new T.Mesh(new T.PlaneGeometry(3.92,1.1),new T.MeshBasicMaterial({map}));
 billboard.rotation.y=-.79;
 billboard.position.set(10.21,3.98,-12.1);
 return billboard;
}

function terrace(b,z,rand){
 // Small canopy, tables and a planter in the shade of each hotel.
 const x=10.42;
 b.box(x,.25,z,.97,.5,4.22,0x645372);
 b.box(x,.49,z,1.06,.08,4.34,0xd4c09f);
 for(let i=0;i<9;i++){
  const height=.36+rand()*.29;
  b.box(x,.5+height/2,z+i*.45-1.8,.89,height,.506,i%2?0x2d6955:0x326c64);
 }
 const tint=rand()>.5?0xcb576a:0x288e9c;
 b.box(x,1.16,z-4,.053,2.32,.053,0x3f354f);
 b.box(x,.73,z-4,.83,.08,.83,0xc0ad97);
 for(let i=0;i<10;i++){
  const p=j=>[x+1.27*Math.cos(j*.62832),2.02,z-4+1.27*Math.sin(j*.62832)];
  b.quad([x,2.61,z-4],p(i),p(i+1),p(i+1),i%2?tint:0xffe6c6);
 }
}

export function blocks(scene,material){
 // Recycle 48 m districts. No mesh allocation during a frame.
 const parts=[];
 for(let index=0;index<4;index++){
  const b=batch(),rand=random(304+index);
  for(const s of [-1,1]){
   b.box(6.21*s,.125,0,.29,.25,48,0xb2a19c);
   b.box(6.31*s,.51,0,.16,.29,48,0x717891,.36);
   b.box(6.29*s,.7,0,.19,.075,48,0xe1e6e2,.32);
   b.box(6.27*s,.46,0,.22,.07,48,0xa2afc2,.24);
   for(let z=-24;z<24;z+=3){
    b.box(s*6.36,.41,z,.119,.82,.127,0x4d4a65);
    b.box(s*6.175,.565,z,.042,.101,.26,s<0?0xffac43:0x8cfcff,-1);
   }
   for(let z=-18;z<24;z+=12){
    const x=s<0?-7.73:9.11;
    b.box(x,.104,z,1.47,.226,1.57,0xa6998c);
    b.box(x,.223,z,1.28,.04,1.4,0x373d40);
    palm(b,x,z,5.45+rand()*1.6,index*448+z*2+s);
   }
  }
  for(let z=-24;z<24;z+=24){
   const s=(z<0?1:-1);
   b.box(6.71*s,3.67,z,.106,7.34,.113,0x544e67);
   b.box(6.71*s,.52,z,.255,1.05,.26,0x444454);
   b.beam([6.71*s,7.24,z],[5.61*s,7.84,z],.119,0x5e6076);
   b.box(5.14*s,7.81,z,.994,.136,.208,0x434361);
   b.box(5.14*s,7.729,z,.964,.053,.212,0xffddb1,-1);
  }
  b.box(-10.56,.22,0,.4,.46,48,0xa97f78);
  b.box(-10.5,.967,0,.097,.083,48,0xffc198);
  for(let z=-24;z<24;z+=2)b.box(-10.5,.68,z,.06,.612,.06,0x684d5e);
  // A boardwalk on the bay and a different mix of terraces and towers inland.
  for(let j=0;j<3;j++){
   const z=j*16-16;
   hotel(b,12.5+rand()*2.6,z,12+rand()*3,6+Math.floor(rand()*5)*3,rand);
   terrace(b,z+1,rand);
   if(rand()>.36){
    const x=-13-rand()*12;
    b.box(x,.224,z,1.38,.47,4.14,0xf6e2c5);
    b.box(x,.64,z-.34,.89,.61,1.82,0x60718b);
    b.box(x,2.55,z,.057,4.5,.061,0x514561);
    b.quad([x,4.73,z],[x+.09,.987,z-2.14],[x+.09,.987,z],[x+.09,.987,z],0xffcb97,-1);
    b.quad([x-.02,4.22,z+.12],[x,.98,z+.13],[x,.98,z+1.57],[x,.98,z+1.57],0xfff0ce,-1);
   }
  }
  b.box(10.21,1.72,-12.1,.14,3.44,.14,0x443f5a);
  const block=b.mesh(material);block.add(sign(index));parts.push(block);scene.add(block);
 }
 return distance=>{
  parts.forEach((b,i)=>{b.position.z=((distance-i*48+160)%192+192)%192-160});
 };
}
