import * as T from './vendor/three.module.min.js';
import {enamel,texture} from './geometry.js?v=coast1';
import {fleet} from './cars.js?v=wheel1';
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

// Bright outboard amber lamp with a directional core, legible at the top of the road.
function indicator(side){
 const map=texture(128,128,g=>{
  const glow=g.createRadialGradient(64,64,5,64,64,64);
  glow.addColorStop(0,'#ffec70');glow.addColorStop(.34,'#ff9900e8');
  glow.addColorStop(.58,'#ff630080');glow.addColorStop(1,'#ff710000');
  g.fillStyle=glow;g.fillRect(0,0,128,128);
  g.translate(64,64);g.scale(side,1);
  g.beginPath();g.moveTo(-11,-17);g.lineTo(10,0);g.lineTo(-11,17);
  g.lineJoin=g.lineCap='round';
  g.lineWidth=19;g.strokeStyle='#d95d00';g.stroke();
  g.lineWidth=11;g.strokeStyle='#ffffb4';g.stroke();
 });
 map.colorSpace=T.SRGBColorSpace;
 return new T.SpriteMaterial({map,transparent:true,depthWrite:false,fog:false});
}

export function makeDrive(canvas,wheelMode){
 const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(48,1,.2,280);
 scene.fog=new T.FogExp2(0xffc3ab,.0148);
 const material=enamel(),scroll=coastline(scene),moveBlocks=blocks(scene,material);
 const cars=fleet(material,wheelMode),player=cars[0];
 const bolt=pickup(),traffic=[],tokens=[];
 const used=new Uint8Array(cars.length);
 const lamps={'-1':indicator(-1),1:indicator(1)};
 // Grow each model pool only when that many cars are visible at once.
 for(let i=1;i<cars.length;i++)traffic[i]=[];
 scene.add(player);
 let aspect=1,scale=1,slow=0,last=0,short=false;
 const carScale=.75;
 let showroom,follow,approach;
 function frameView(menu){
  showroom=menu;
  const narrow=T.MathUtils.clamp((1.31-aspect)/.84,0,1);
  const overlay=aspect<1;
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
   const overlay=aspect<1;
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
  if(wheelMode)for(const tyre of player.frontWheels)tyre.rotation.y=-game.turn*.38;
  player.visible=game.grace<=0||Math.floor(game.grace*10)%2===0;
  used.fill(0);
  for(const set of traffic)if(set)for(const car of set)car.visible=false;
  for(const other of game.traffic){
   if(other.crashed)continue;
   // Traffic travels in our direction. The two bumpers meet at the physics threshold.
   const d=other.at-pos;
   if(!menu&&(d>72||d< -12))continue;
   const z=menu?-d*.52:d>3.5?-(d-3.5)*approach-3.35:-d*3.35/3.5;
   const type=other.type,index=used[type]++;
   let car=traffic[type][index];
   if(!car){
    car=cars[type].clone();
    car.scale.multiplyScalar(menu?1:carScale);
    car.blinker=new T.Sprite(lamps[1]);
    car.add(car.blinker);traffic[type].push(car);scene.add(car);
   }
   car.position.set(other.x*3.6,0,z);car.visible=true;
   car.rotation.y=-(other.turn||0)*.20;
   const lamp=car.blinker;
   lamp.visible=!!other.signal;
   if(lamp.visible){
    lamp.material=lamps[other.signal];
    lamp.position.set(.9*other.signal,type===2?1.18:1,2.44);
    lamp.scale.setScalar(1.38+Math.max(0,d)*.031);
   }
  }
  let count=0;
  for(const item of game.bolts){
   const d=item.at-pos;
   if(item.taken||d< -1.6||d>(menu?116:72))continue;
   if(count===tokens.length){
    const t=bolt.clone();tokens.push(t);scene.add(t);
   }
   const t=tokens[count++];t.visible=true;
   t.position.set(3.6*item.x,1.12+.106*Math.sin(now*.005+item.at),-d*(menu?.52:approach));
   t.scale.setScalar(menu?2.42:1.97);
  }
  for(;count<tokens.length;count++)tokens[count].visible=false;
  canvas.parentNode.style.setProperty('--impact',String(game.flash));
  renderer.render(scene,camera);
 }
 return {draw,resize,carScale};
}
