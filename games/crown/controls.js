import {clamp} from './world.js?v=1';
const $=id=>document.getElementById(id);
const field=$('game'), keys=new Set(), held=new Set();
let drag=null,stick=null,tap={},stickX=0,stickZ=0,lastX=0,lastY=0;
const mobile=matchMedia('(pointer:coarse)');
const active=()=>!$('play').hidden && $('result').hidden && !$('guide').open;
export const aim={yaw:0,pitch:.16};
export function clear(){
  keys.clear();held.clear();tap={};drag=null;stick=null;stickX=stickZ=0;
  $('stick').firstChild.style.transform='';
}
export function unlock(){
  clear();
  if(document.pointerLockElement)document.exitPointerLock();
}
function look(x,y){
  aim.yaw+=x*.0039;
  aim.pitch=clamp(aim.pitch+y*.003,-.2,.82);
}
function lock(){
  if(!document.pointerLockElement && !mobile.matches)field.requestPointerLock?.()?.catch(()=>{});
}
function map(){
  $('radar').classList.toggle('big');
  $('radar').width=$('radar').height=$('radar').classList.contains('big')?900:320;
}
$('radar').onclick=map;
function press(key){
  tap[key]=true;
}
$('blade').onclick=()=>tap.slot=1;
$('arrows').onclick=()=>tap.slot=2;
$('potionBtn').onclick=()=>press('heal');
$('dash').onpointerdown=()=>press('dash');
for(const id of ['attack','guard']){
  $(id).onpointerdown=e=>{
    $(id).setPointerCapture(e.pointerId);
    held.add(id);press(id);
    if(id==='attack'){drag=e.pointerId;lastX=e.clientX;lastY=e.clientY}
  };
  $(id).onlostpointercapture=()=>held.delete(id);
}
$('stick').onpointerdown=e=>{
  stick=e.pointerId;
  $('stick').setPointerCapture(stick);
  joystick(e);
};
function joystick(e){
  const r=$('stick').getBoundingClientRect();
  const x=e.clientX-r.left-r.width/2,z=e.clientY-r.top-r.height/2;
  const d=Math.max(32,Math.hypot(x,z));
  stickX=x/d;stickZ=z/d;
  $('stick').firstChild.style.transform='translate('+stickX*30+'px,'+stickZ*30+'px)';
}
$('stick').onlostpointercapture=()=>{stick=null;stickX=stickZ=0;$('stick').firstChild.style.transform=''};
field.onpointerdown=e=>{
  if(!active())return;
  if($('radar').classList.contains('big')){map();return}
  if(e.pointerType==='mouse'){
    lock();
    if(e.button===0){held.add('attack');press('attack')}
    if(e.button===2)held.add('guard');
  }
  drag=e.pointerId;lastX=e.clientX;lastY=e.clientY;
  if(e.pointerType!=='mouse')field.setPointerCapture(e.pointerId);
};
$('play').oncontextmenu=e=>e.preventDefault();
document.addEventListener('pointermove',e=>{
  if(!active())return;
  if(stick===e.pointerId)joystick(e);
  if(!document.pointerLockElement && drag===e.pointerId){
    look((e.clientX-lastX)*1.45,(e.clientY-lastY)*1.45);
    lastX=e.clientX;lastY=e.clientY;
  }
});
document.addEventListener('mousemove',e=>{
  if(document.pointerLockElement===field && active())look(e.movementX,e.movementY);
});
for(const event of ['pointerup','pointercancel'])document.addEventListener(event,e=>{
  if(e.pointerType==='mouse')held.delete(e.button===2?'guard':'attack');
  if(e.pointerId===drag)drag=null;
});
document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement)clear()});
window.addEventListener('keydown',e=>{
  if(!active())return;
  if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
  if(e.repeat)return;
  keys.add(e.code);
  if(e.code==='KeyP')$('pause').click();
  if(e.code==='KeyM')map();
  if(e.code==='Space')press('dash');
  if(e.code==='KeyQ')press('swap');
  if(e.code==='KeyF')press('heal');
  if(e.code==='Digit1')tap.slot=1;
  if(e.code==='Digit2')tap.slot=2;
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',clear);
export function read(dt,send){
  const k=key=>Number(keys.has(key));
  aim.yaw+=(k('ArrowRight')-k('ArrowLeft'))*dt*2.7;
  const x=k('KeyD')-k('KeyA')+stickX, z=k('KeyS')+k('ArrowDown')-k('KeyW')-k('ArrowUp')+stickZ;
  const a=aim.yaw;
  const c={type:'input',...tap,x:x*Math.cos(a)-z*Math.sin(a),z:z*Math.cos(a)+x*Math.sin(a),a,
    sprint:!!(k('ShiftLeft')||k('ShiftRight')||Math.hypot(stickX,stickZ)>.88),
    attack:!!(held.has('attack')||tap.attack||k('KeyJ')),guard:!!(held.has('guard')||k('KeyK'))};
  if(send)tap={};
  return c;
}
