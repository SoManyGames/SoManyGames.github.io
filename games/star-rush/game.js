import {Calibration,edge,laneAngles,smoothTilt,steering} from '../head-control.js?v=2';
import {faceScanner,faceTracker,filterSetting,TiltFilter} from '../tracking.js?v=1';
import {battle,moveShip,speedTilt,step} from './battle.js?v=3';
import {scene} from './view.js?v=3';

const $=id=>document.getElementById(id);
const show=(id,visible)=>$(id).hidden=!visible;
function say(id,value){
 if($(id).textContent!==String(value))$(id).textContent=value;
}
const speedMode=window.frameElement?.dataset.variant==='v2';
const storage=speedMode?'smg-star-rush-v2-':'smg-star-rush-';
if(speedMode){
 document.querySelector('.game-title').textContent=window.frameElement.title;
 $('lead').innerHTML='Наклоняй голову влево и вправо.<br>Сильнее наклон — выше скорость.';
 say('steeringHelp','Наклони голову к левому или правому плечу. Пока держишь наклон, корабль движется в эту сторону. Чем больше наклон, тем выше скорость. Выпрями голову, чтобы лететь прямо с текущей позиции.');
}
const fmt=n=>n.toLocaleString('ru-RU');
const stage=$('stage'),video=$('video'),camera=faceScanner(video);
const view=scene($('space')),sound=arcadeAudio($('sound'));
const calibration=new Calibration(),sensitivity=$('sensitivity');
const filter=new TiltFilter(),adaptive=$('adaptive');
filterSetting(adaptive,storage+'filter',()=>filter.reset());
const dialogs=[$('settings'),$('how')];
let game=battle(speedMode),state='menu',best=0;
let stream,model,loader,session=0,lastSeen=0,zero=0,steer=0;
let lastFrame=0,frameId,count=0,number=0;

function save(key,value){
 try{localStorage.setItem(storage+key,value)}catch{}
}
try{
 best=Number(localStorage.getItem(storage+'best'))||0;
 const level=localStorage.getItem(storage+'sensitivity')||(!speedMode&&localStorage.getItem('smg-face-racing-sensitivity'));
 if(level>=1&&level<=10)sensitivity.value=level;
}catch{}
function fullSpeedAngle(){
 return 24-sensitivity.valueAsNumber*2;
}
function tune(){
 const level=sensitivity.valueAsNumber,degrees=laneAngles[level-1]*edge;
 say('level',level+' / 10');
 say('hint',speedMode?'Для максимальной скорости наклони голову на '+fullSpeedAngle()+'°.':'Чтобы долететь из центра до края, наклони голову на '+degrees.toLocaleString('ru-RU')+'°.');
}
sensitivity.oninput=()=>{tune();save('sensitivity',sensitivity.value)};
tune();

function stopCamera(){
 session++;
 stream?.getTracks().forEach(track=>track.stop());
 stream=null;video.srcObject=null;video.hidden=true;
 camera.reset();
}
function saveRecord(){
 if(game.score<=best)return false;
 best=game.score;save('best',best);
 return true;
}
function hud(){
 say('score',fmt(game.score));
 say('combo',game.multiplier>1?'×'+game.multiplier:'');
 say('wave',(game.pattern===4?'Босс ':'Волна ')+game.wave);
 const power=[];
 if(game.shield)power.push('Щит');
 if(game.triple)power.push('Тройной огонь '+Math.ceil(game.triple)+' с');
 say('power',power.join('  ·  '));
 if(+$('hearts').dataset.left!==game.hearts){
  $('hearts').dataset.left=game.hearts;
  $('hearts').setAttribute('aria-label','Жизни '+game.hearts);
  [...$('hearts').children].forEach((el,i)=>el.classList.toggle('empty',i>=game.hearts));
 }
}
function resize(){
 view.resize();
 if(state!=='menu')view.draw(game);
}
new ResizeObserver(resize).observe(stage);

function screen(next,title='',subtitle='',kicker='Star Rush'){
 state=stage.dataset.state=next;
 const flying=['play','count','lost'].includes(state);
 const setup=['align','loading','lost'].includes(state);
 const results=state==='end',paused=state==='pause';
 show('intro',state==='menu');
 show('shade',setup||results||paused);
 show('pause',flying);
 show('calibration',state==='align');
 show('resume',paused);
 show('retry',paused||results);
 show('banner',state==='play'||state==='count');
 say('banner','');
 $('banner').classList.toggle('count',state==='count');
 if(setup||results||paused){
  say('title',title);say('subtitle',subtitle);say('kicker',kicker);
  $('retry').classList.toggle('primary',results);
  say('retry',results?'Ещё раз':'Заново');
 }
 const holder=setup?$('holder'):document.querySelector('.controls');
 if(video.parentNode!==holder)holder.prepend(video);
 video.hidden=!stream||paused;
 if(next!=='menu')resize();
}

function menu(error){
 saveRecord();stopCamera();sound.pause(true);
 game=battle(speedMode);view.reset();
 screen('menu');say('best',fmt(best));
 say('notice',error||'');
}
function align(){
 calibration.reset();filter.reset();lastSeen=0;steer=0;
 $('calibration').value=0;
 screen('align','Смотри прямо','Помести лицо в центр кадра','Калибровка');
}
function begin(resume=false){
 count=resume?2:3;number=0;
 hud();screen('count');sound.pause(false);
}
async function start(){
 stopCamera();game=battle(speedMode);view.reset();steer=0;hud();
 sound.activate();sound.pause(false);
 if(!navigator.mediaDevices?.getUserMedia)return menu('Камера недоступна. Проверь подключение.');
 const current=session;
 screen('loading','Разреши камеру','Смотри прямо в объектив');
 try{
  const request=navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:960},height:{ideal:720},frameRate:{ideal:60}},audio:false});
  loader??=faceTracker().catch(()=>{loader=null;return null});
  const result=await request;
  if(current!==session){result.getTracks().forEach(track=>track.stop());return}
  stream=result;
  stream.getVideoTracks()[0].addEventListener('ended',()=>{if(current===session)menu('Камера отключена')});
  video.srcObject=result;
  await video.play();
  if(current!==session)return;
  screen('loading','Готовим корабль','Настраиваем распознавание наклона');
  model=await loader;
  if(current!==session)return;
  if(!model)return menu('Не загрузилась модель. Попробуй ещё раз.');
  align();
 }catch(error){
  if(current===session)menu(error.name==='NotAllowedError'?'Разреши доступ к камере в браузере.':'Камера недоступна. Проверь подключение.');
 }
}

function scan(now){
 const angle=camera.scan(model,now);
 if(angle!==undefined){
  const dt=Math.max(.008,Math.min(.15,(now-lastSeen)/1000));
  if(angle===null||now-lastSeen>300)filter.reset();
  if(angle!==null)lastSeen=now;
  if(state==='align'){
   const result=calibration.measure(angle,now);
   $('calibration').value=result.progress;
   switch(result.phase){
    case 'missing':say('subtitle','Помести лицо в центр кадра');break;
    case 'prepare':say('subtitle','Устройся поудобнее · '+result.seconds+' с');break;
    case 'tilted':say('subtitle','Выпрями голову, чтобы начать');break;
    case 'hold':say('subtitle','Держи голову ровно · '+result.seconds+' с');break;
    case 'ready':zero=result.zero;begin();break;
   }
  }else if(angle!==null){
   if(state==='lost')begin(true);
   const tilt=angle-zero,degrees=laneAngles[sensitivity.valueAsNumber-1];
   if(speedMode)steer=speedTilt(steer,tilt,fullSpeedAngle(),dt,adaptive.checked?filter:null);
   else steer=adaptive.checked?steering(filter.sample(tilt,dt),degrees):smoothTilt(steer,tilt,degrees,dt);
  }else if(speedMode)steer=0;
 }
 if(!lastSeen||now-lastSeen>300){
  if(state==='align'){
   calibration.reset();$('calibration').value=0;
   say('subtitle','Помести лицо в центр кадра');
  }else if(state!=='lost'){
   sound.pause(true);
   screen('lost','Лицо вне кадра','Вернись в кадр, чтобы продолжить','Пауза');
  }
 }
}

function pause(){
 if(!['count','play','lost'].includes(state))return;
 sound.pause(true);
 screen('pause','Пауза','Волна '+game.wave+' · Очки '+fmt(game.score));
}
function resume(){
 sound.activate();
 align();
}
function finish(){
 const record=saveRecord();
 stopCamera();sound.effect('miss');
 screen('end','Полёт завершён','Волна '+game.wave+' · Очки '+fmt(game.score),
  record?'Новый рекорд!':'Рекорд '+fmt(best));
}
function play(dt){
 step(game,dt,steer);
 for(const event of game.events){
  if(!['laser','clear'].includes(event.kind))view.burst(event);
  switch(event.kind){
   case 'kill':sound.effect('burst');break;
   case 'hit':sound.effect('crash');break;
   case 'laser':sound.effect('laser');break;
   case 'shield':case 'triple':sound.effect('bonus');break;
   case 'clear':sound.effect('great');break;
  }
 }
 if(game.cleared){
  say('banner',game.time-game.cleared<1.3?(game.pattern===4?'Босс повержен!':'Волна отбита!'):
   game.pattern===3?'Внимание, босс!':'Волна '+(game.wave+1));
 }else say('banner','');
 hud();
 if(!game.hearts)finish();
}
function frame(now){
 frameId=requestAnimationFrame(frame);
 const dt=Math.min(.068,(now-lastFrame)/1000);lastFrame=now;
 if(document.hidden||dialogs.some(d=>d.open)||!['align','count','play','lost'].includes(state))return;
 try{scan(now)}catch{loader=model=null;menu('Распознавание остановилось. Попробуй ещё раз.');return}
 if(state==='lost'||state==='align')return;
 if(state==='count'){
  moveShip(game,dt,steer);
  count-=dt;
  const n=Math.ceil(count);
  if(number!==n){
   number=n;say('banner',n);
   sound.effect(n?'tap':'go');
   if(n<=0)screen('play');
  }
 }else if(state==='play')play(dt);
 view.draw(game);
}

$('start').onclick=start;
$('exit').onclick=()=>menu();
$('pause').onclick=pause;
$('resume').onclick=resume;
$('retry').onclick=()=>{
 saveRecord();
 if(!stream)return start();
 game=battle(speedMode);view.reset();hud();align();
};
function openDialog(dialog){
 sound.pause(true);
 dialog.showModal();
}
$('tune').onclick=()=>openDialog($('settings'));
$('help').onclick=()=>openDialog($('how'));
$('apply').onclick=()=>$('settings').close();
$('close').onclick=()=>$('how').close();
for(const dialog of dialogs)dialog.onclose=()=>{
 if(state==='align')align();
 if(state==='play'||state==='count')begin(true);
};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!dialogs.some(d=>d.open))pause();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('pagehide',()=>{cancelAnimationFrame(frameId);frameId=0;menu()});
window.addEventListener('pageshow',()=>{if(!frameId)frameId=requestAnimationFrame(frame)});
menu();
frameId=requestAnimationFrame(frame);
