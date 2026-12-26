import {faceTracker,filterSetting} from '../tracking.js?v=1';
import {laneAngles} from '../head-control.js?v=2';
import {newRun,advance,command,score} from './run.js?v=2';
import {Gestures,scanner} from './gestures.js?v=2';
import {gameScene} from './scene.js?v=2';
import {sounds} from './audio.js?v=1';

const $=id=>document.getElementById(id);
const show=(id,visible)=>$(id).hidden=!visible;
const text=(id,value)=>{if($(id).textContent!==String(value))$(id).textContent=value};
const stage=$('stage'), video=$('video'), audio=sounds($('sound'));
const continuous=window.frameElement?.dataset.variant==='v2';
const camera=scanner(video), gestures=new Gestures(continuous);
if(continuous)document.querySelector('.game-title').textContent='Riviera Run V2';
const tilt=()=>$('turn').value==='roll';
const storage=continuous?'riviera-run-v2-':'riviera-run-';
const read=(key,fallback)=>{try{return localStorage.getItem(storage+key)??fallback}catch{return fallback}};
const save=(key,value)=>{try{localStorage.setItem(storage+key,value)}catch{}};
let g=newRun(), best=Number(read('best',0))||0, useHead=true, state='menu';
let scene, model, opening, stream, session=0, last=0, seen=0, frame, touch;
let limits;
function settings(){
  const level=$('side').valueAsNumber;
  const full=continuous&&tilt()?laneAngles[level-1]:(tilt()?14:16)-1.25*level;
  limits=[full,14-1.2*$('nod').valueAsNumber];
  text('sideLabel',tilt()?'Чувствительность наклона':'Чувствительность поворота');
  for(const key of ['side','nod'])text(key+'Value',$(key).value);
  $('head').setAttribute('aria-pressed',String(useHead));
  $('hands').setAttribute('aria-pressed',String(!useHead));
  const move=tilt()?'Наклоняй голову к плечу':'Поворачивай голову влево и вправо';
  text('guide',useHead?move+'\nПодбородок вверх — прыжок, вниз — подкат':'Свайпы или стрелки для смены полосы\nВверх — прыжок, вниз — подкат');
  text('directions',continuous
    ? move+'. Чем сильнее движение, тем дальше смещается героиня. Выпрямись, чтобы вернуться в центр.'
    : move+', чтобы сменить полосу. Один жест — одна полоса.');
}
for(const key of ['side','nod','turn']){
  // The old 'turn' key was saved even when the player never chose yaw.
  const pref=key==='turn'?'axis':key;
  $(key).value=read(pref,$(key).value);
  $(key).oninput=()=>{save(pref,$(key).value);settings()};
}
filterSetting($('adaptive'),storage+'filter',()=>gestures.clear());
$('head').onclick=()=>{useHead=true;settings()};
$('hands').onclick=()=>{useHead=false;settings()};
settings();

function stopCamera(){
  session++;
  stream?.getTracks().forEach(track=>track.stop());
  stream=null;
  video.srcObject=null;
  camera.reset();gestures.reset();
}
function record(){
  if(score(g)>best){best=score(g);save('best',best)}
  text('best',best.toLocaleString('ru'));
}
function meter(id,value){
  const el=$(id), percent=Math.round(value*100);
  if(el.getAttribute('aria-valuenow')===String(percent))return;
  el.setAttribute('aria-valuenow',percent);
  el.style.setProperty('--pos',(50+percent*.5)+'%');
}
function hud(){
  text('score',String(score(g)).padStart(6,'0'));
  text('coins',g.coins);
  Array.from($('lives').children).forEach((el,i)=>el.classList.toggle('lost',i>=g.hearts));
  $('flash').style.opacity=g.shake*2.7;
  if(useHead){
    meter('sideMeter',gestures.side);
    meter('nodMeter',gestures.nod);
    $('nodMeter').classList.toggle('locked',!gestures.nodReady);
  }
  const d=g.distance;
  const hints=useHead?['Подбородок вверх','Подбородок вниз',tilt()?'Наклони голову вбок':'Поверни голову']:
    ['Вверх — прыжок','Вниз — подкат','Уйди в сторону'];
  const hint=d>8 && d<24?hints[0]:d>31 && d<46?hints[1]:d>51 && d<67?hints[2]:'';
  text('hint',hint);
  show('hint',hint);
}
function change(next,title='',subtitle=''){
  touch=null;
  state=stage.dataset.state=next;
  const play=next==='play', menu=next==='menu', align=next==='align', pause=next==='pause', over=next==='over';
  show('intro',menu);show('hud',play);show('shade',!menu&&!play);
  show('gauges',play&&useHead);
  show('retry',pause||over);
  show('resume',pause);
  show('fallback',['align','error','lost','loading'].includes(next)||pause&&useHead);
  show('exit',!play&&!menu);
  show('calibration',align);
  $('retry').classList.toggle('primary',over);
  text('retry',over?'Ещё забег':'Заново');
  text('title',title);
  text('subtitle',subtitle);
  if(!play)$('flash').style.opacity=0;
  if(align)$('calibration').value=0;
  const holder=play?stage:$('preview');
  if(video.parentNode!==holder)holder.append(video);
  show('video',stream&&(play||align||next==='lost'));
  if(play){
    hud();last=seen=performance.now();audio.pause(false);
    window.focus();
  }else if(!over)audio.pause(true);
}
function menu(){
  record();
  stopCamera();
  g=newRun();
  change('menu');
}
function calibrate(){
  gestures.reset();
  change('align','Смотри прямо','Держи голову ровно пару секунд');
}
function fail(){
  stopCamera();
  change('error','Камера недоступна','Проверь доступ к камере в браузере или продолжи без неё.');
}
async function start(reset=true){
  if(reset){record();g=newRun()}
  if(!scene){
    try{
      scene=gameScene($('view'));
      scene.draw(g,0,[]);
    }catch(error){
      console.error(error);
      change('unsupported','Нужен WebGL 2','Включи аппаратное ускорение в браузере или открой игру на другом устройстве.');
      return;
    }
  }
  audio.pause(false);
  if(!useHead){stopCamera();change('play');return}
  if(stream?.active){calibrate();return}
  stopCamera();
  const id=session;
  change('loading','Подключаем камеру','Разреши доступ к камере для управления головой.');
  try {
    const source=await navigator.mediaDevices.getUserMedia({video:{
      facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:60}
    },audio:false});
    if(id!==session){source.getTracks().forEach(track=>track.stop());return}
    stream=source;
    video.srcObject=source;
    await video.play();
    if(id!==session)return;
    text('subtitle','Загружаем распознавание лица…');
    opening??=faceTracker({pose:true}).catch(e=>{opening=null;throw e});
    model=await opening;
    if(id!==session)return;
    calibrate();
  } catch {if(id===session)fail()}
}
function scan(now){
  const pair=camera.scan(model,now,tilt());
  if(state==='align'){
    if(pair===undefined)return;
    const value=gestures.calibrate(pair,now);
    $('calibration').value=value;
    text('subtitle',pair?'Держи голову ровно пару секунд':'Расположи лицо в центре кадра');
    if(value===1)change('play');
  } else if(state==='lost'){
    if(pair)calibrate();
  } else {
    if(pair)seen=now;
    if(now-seen>670){
      gestures.reset();
      change('lost','Не вижу лицо','Вернись в кадр, чтобы продолжить.');
    }else if(pair!==undefined) {
      for(const key of gestures.read(pair,now,limits,$('adaptive').checked))command(g,key);
    }
  }
}
function tick(now){
  frame=requestAnimationFrame(tick);
  if(document.hidden||$('settings').open||$('how').open)return;
  if(useHead&&stream&&['play','align','lost'].includes(state)){
    try{scan(now)}catch{opening=null;fail()}
  }
  if(state!=='play')return;
  const dt=Math.max(0,Math.min(.1,(now-last)/1000));
  last=now;
  advance(g,dt,continuous&&useHead?gestures.side:null);
  for(const event of g.events)audio.play(event);
  scene.draw(g,dt,g.events);
  g.events.length=0;
  hud();
  if(!g.hearts) {
    const personal=score(g)>best;
    record();stopCamera();
    change('over',personal?'Новый рекорд!':'Финиш',score(g)+' очков · '+Math.floor(g.distance)+' м\nМонеты — '+g.coins+' · Рекорд — '+best);
  }
}
function pause(){
  if(state!=='play')return;
  change('pause','Пауза',Math.floor(g.distance)+' м · '+score(g)+' очков');
}
function resume(){
  if(useHead)calibrate();
  else change('play');
}
$('start').onclick=()=>start();
$('exit').onclick=menu;
$('retry').onclick=()=>start();
$('fallback').onclick=()=>{useHead=false;settings();start(false)};
$('pause').onclick=pause;
$('resume').onclick=resume;
for(const [id,panel] of [['tune','settings'],['help','how']]){
  $(id).onclick=()=>{pause();$(panel).showModal()};
  $(panel).onclose=()=>{if(state==='align')calibrate()};
}
function manual(action){
  if(continuous&&useHead&&(action==='left'||action==='right'))return;
  command(g,action);
}
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]'))return;
  if(e.code==='Space'&&(state==='play'||state==='pause')){
    e.preventDefault();
    if(!e.repeat)state==='play'?pause():resume();
    return;
  }
  const action={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',
    KeyW:'up',KeyS:'down',KeyA:'left',KeyD:'right'}[e.code];
  if(action&&state==='play'){
    e.preventDefault();
    if(!e.repeat)manual(action);
  }
});
stage.addEventListener('pointerdown',e=>{
  if(state!=='play'||!e.isPrimary||e.target.closest('button'))return;
  stage.setPointerCapture(e.pointerId);
  touch={id:e.pointerId,x:e.clientX,y:e.clientY};
});
function swipe(e){
  if(!touch||e.pointerId!==touch.id)return;
  const dx=e.clientX-touch.x, dy=e.clientY-touch.y;
  if(Math.max(Math.abs(dx),Math.abs(dy))<18)return;
  manual(Math.abs(dx)>Math.abs(dy)?(dx>0?'right':'left'):(dy>0?'down':'up'));
  touch=null;
}
stage.addEventListener('pointermove',swipe);
stage.addEventListener('pointerup',e=>{swipe(e);touch=null});
stage.addEventListener('pointercancel',()=>touch=null);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
new ResizeObserver(()=>{scene?.size();if(scene&&state==='pause')scene.draw(g,0,[])}).observe(stage);
window.addEventListener('pagehide',()=>{
  cancelAnimationFrame(frame);stopCamera();audio.close();scene?.dispose();scene=null;
});
window.addEventListener('pageshow',e=>{if(e.persisted){menu();frame=requestAnimationFrame(tick)}});
menu();
frame=requestAnimationFrame(tick);
