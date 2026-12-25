import * as T from './vendor/three.module.min.js';
import {enamel,texture,batch} from './geometry.js?v=coast1';
import {fleet} from './cars.js?v=coast1';
import {coastline,blocks} from './coast.js?v=coast1';

function pickup(){
 const icon=texture(256,256,(g,w,h)=>{
  const aura=g.createRadialGradient(128,128,26,128,128,128);
  aura.addColorStop(0,'#ffb515df');aura.addColorStop(.54,'#ffae2166');aura.addColorStop(1,'#ffbc1100');
  g.fillStyle=aura;g.fillRect(0,0,w,h);
  g.lineJoin='round';g.beginPath();g.moveTo(143,37);g.lineTo(63,142);
  g.lineTo(117,142);g.lineTo(102,219);g.lineTo(193,103);g.lineTo(139,103);g.closePath();
  g.lineWidth=22;g.strokeStyle='#844322';g.stroke();g.lineWidth=12;g.strokeStyle='#fffbd6';g.stroke();
  g.fillStyle='#ffdb10';g.fill();
 });
 icon.colorSpace=T.SRGBColorSpace;
 const sprite=new T.Sprite(new T.SpriteMaterial({map:icon,transparent:true,depthWrite:false}));
 sprite.scale.setScalar(2.42);return sprite;
}
function finishLine(material){
 const b=batch();
 for(let i=0;i<24;i++)for(let j=0;j<3;j++)
  b.box((i-11.5)*.5,.008,(j-1)*.5,.5,.009,.5,(i+j)%2?0x19142f:0xfaf1ee);
 return b.mesh(material);
}

export function makeDrive(canvas,length){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.2,280);
 scene.fog=new T.FogExp2(0xffc3ab,.0148);
 const material=enamel(),scroll=coastline(scene),moveBlocks=blocks(scene,material);
 const cars=fleet(material),player=cars[0],finish=finishLine(material);
 const bolt=pickup(),traffic=[],tokens=[];
 const used=new Uint8Array(cars.length);
 // Each car type recurs every six rows, or sooner on rows with two cars.
 for(let i=1;i<cars.length;i++){
  traffic[i]=Array.from({length:3},()=>cars[i].clone());
  scene.add(...traffic[i]);
 }
 for(let i=0;i<6;i++){
  const token=bolt.clone();token.material=bolt.material.clone();tokens.push(token);
 }
 scene.add(player,finish,...tokens);
 let aspect=1,scale=1,slow=0,last=0,short=false;
 const carScale=.75;
 let showroom,follow,approach;
 function frameView(menu){
  showroom=menu;
  const narrow=T.MathUtils.clamp((1.31-aspect)/.84,0,1);
  const overlay=document.documentElement.classList.contains('expanded')&&aspect<1;
  camera.fov=menu?44:50.5;
  camera.updateProjectionMatrix();
  const modelScale=menu?1:carScale;
  player.scale.setScalar(modelScale);
  for(let i=1;i<traffic.length;i++){
   for(const car of traffic[i])car.scale.copy(cars[i].scale).multiplyScalar(modelScale);
  }
  if(menu)return;
  // At 16:9 the rails span 14% of the top and 89% of the bottom.
  // The car spans roughly 61% to 90% of the frame height, with no visible horizon.
  const k=1+.73*narrow;
  const pitch=.578+.048*narrow+(short ? .052 : 0)+(overlay ? .047 : 0);
  follow=.67*narrow;
  camera.position.set(0,7.8*k,7.35*k);
  camera.rotation.set(-pitch,0,0);
  // A bumper crosses the top of the screen about 64 race metres before contact.
  // Compensate for small screens by measuring where the top camera ray hits the road.
  const farRoad=camera.position.y/Math.tan(pitch-T.MathUtils.degToRad(camera.fov/2))-camera.position.z;
  approach=(farRoad-3.35)/64;
 }
 function resize(){
  const {width:w,height:h}=canvas.getBoundingClientRect();
  if(!w||!h)return;
  aspect=w/h;camera.aspect=aspect;short=h<480;
  const dpr=scale*Math.min(devicePixelRatio||1,2,Math.sqrt(2350000/(w*h)));
  renderer.setSize(Math.round(w*dpr),Math.round(h*dpr),false);
  showroom=undefined;
 }
 function draw(game,now,menu){
  const pos=game.distance,x=game.x*3.6;
  if(!menu&&game.speed>0&&now>last){
   // Share the GPU with face tracking on slower devices.
   slow=Math.max(0,slow+(now-last>39?1:-.5));
   if(slow>=23&&scale>.67){scale*=.81;slow=0;resize()}
  }
  last=now;
  if(menu!==showroom)frameView(menu);
  if(menu){
   const narrow=T.MathUtils.clamp((1.16-aspect)/.67,0,1);
   const overlay=document.documentElement.classList.contains('expanded')&&aspect<1;
   const compact=short&&aspect>1;
   camera.position.set(-2.24*(1-.88*narrow)+.14*Math.sin(now*.00036),
    3.67+2.26*narrow,7.86+5.51*narrow+(compact?1:0));
   camera.lookAt(.09,compact ? .69 : 1.26+(overlay ? -.15 : .6)*narrow,0);
  }else{
   camera.position.x=x*follow;
  }
  scroll(pos,camera);moveBlocks(pos);
  player.position.set(x,.004,0);
  player.rotation.set(0,-game.turn*.159,game.turn*.029);
  player.visible=game.grace<=0||Math.floor(game.grace*10)%2===0;
  finish.position.z=pos-length;finish.visible=finish.position.z> -110;
  used.fill(0);
  for(const set of traffic)if(set)for(const car of set)car.visible=false;
  let count=0;
  for(let i=0;i<game.rows.length;i++){
   const r=game.rows[i];
   // Traffic travels in our direction. The two bumpers meet at the physics threshold.
   const z=menu?(pos-r.at)*.52:(pos-r.at+3.5)*approach-3.35;
   if(z< -116||z>10)continue;
   for(const lane of r.cars){
    if(r.crashed===lane)continue;
    const type=1+(i-lane+6)%6,car=traffic[type][used[type]++];
    if(!car)continue;
    car.position.set(lane*3.6,0,z);car.visible=true;
   }
   if(!r.taken&&z<1.6&&count<tokens.length){
    const t=tokens[count++];t.visible=true;
    t.position.set(3.6*r.energy,1.12+.106*Math.sin(now*.005+r.at),z+(menu?0:1.32));
    t.scale.setScalar(menu?2.42:1.97);
    t.material.opacity=T.MathUtils.clamp((z+110)/44,0,1);
   }
  }
  for(;count<tokens.length;count++)tokens[count].visible=false;
  canvas.parentNode.style.setProperty('--impact',String(game.flash));
  renderer.render(scene,camera);
 }
 return {draw,resize,carScale};
}
