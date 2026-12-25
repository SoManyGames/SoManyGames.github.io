import {Calibration,drive,edge,points,race} from './endless.js?v=tilt1';
import {driveWheel,wheelAngles,wheelInput} from './wheel.js?v=tilt2';
import {laneAngles,smoothTilt,steering} from '../head-control.js?v=1';
import {makeTracker,racingScanner,TiltFilter} from './tracking.js?v=2';
const $=id=>document.getElementById(id);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const params=new URLSearchParams(window.frameElement?parent.location.search:location.search);
const wheelMode=window.frameElement?.dataset.variant==='v2'||params.get('steering')==='wheel';
const storage=wheelMode?'smg-face-racing-wheel':'smg-face-racing';
const key=storage+'-best';
const scene=makeScene($('road'),wheelMode),sound=arcadeAudio($('sound'));
const calibration=new Calibration();
const video=$('video'),camera=racingScanner(video),filter=new TiltFilter();
let state='menu',stream=null,model,loader,token=0,painted=false,best=0;
let lastFrame=0,lastSeen=0,lastTick=0,zero=0,steer=0;
let countdown=0,shown=-1,noticeTimer,fromPause=false;
if(wheelMode){
 const chip=document.querySelector('#intro .chip:last-child');
 chip.innerHTML='<svg><use href="#wheelIcon"/></svg>Руль V2';
 document.querySelector('.instruction p').textContent='Держи наклон для поворота. Выпрямись, чтобы ехать прямо.';
 say('steeringHelp','Пока голова наклонена, машина продолжает смещаться в эту сторону. Чем сильнее наклон, тем быстрее смещение. Выпрями голову, чтобы ехать прямо на новом месте.');
}
try{best=Number(localStorage.getItem(key))||0}catch{}
const settings=$('settings'),sensitivity=$('sensitivity');
const adaptive=$('adaptive'),filterKey=storage+'-filter';
try{adaptive.checked=localStorage.getItem(filterKey)!=='classic'}catch{}
const variant=params.get('filter');
if(variant==='classic'||variant==='adaptive')adaptive.checked=variant==='adaptive';
adaptive.onchange=()=>{
 filter.reset();
 try{localStorage.setItem(filterKey,adaptive.checked?'adaptive':'classic')}catch{}
};
const sensitivityKey=storage+'-sensitivity';
const angles=wheelMode?wheelAngles:laneAngles;
try{
 const saved=Number(localStorage.getItem(sensitivityKey));
 if(Number.isInteger(saved)&&saved>=1&&saved<=angles.length)sensitivity.value=saved;
}catch{}
function updateSensitivity(){
 const level=sensitivity.valueAsNumber,angle=angles[level-1];
 say('level',level+' / '+angles.length);
 const hint=wheelMode?'Максимальная скорость смещения при наклоне головы на '+angle.toLocaleString('ru')+'°.':
  'Наклон на '+angle+'° перемещает машину из центра на соседнюю полосу.';
 say('turnHint',hint);
 sensitivity.setAttribute('aria-valuetext',level+' из '+angles.length);
}
sensitivity.oninput=()=>{
 updateSensitivity();
 try{localStorage.setItem(sensitivityKey,sensitivity.value)}catch{}
};
updateSensitivity();
let game=race(true);
function show(id,visible){$(id).hidden=!visible}
function say(id,t){if($(id).textContent!==String(t))$(id).textContent=t}
function label(t){say('notice',t)}
function button(id,icon,label){
 const el=$(id);el.innerHTML='<svg><use href="#'+icon+'"/></svg>';
 el.append(document.createTextNode(label));
}
function message(kicker,title,text){
 show('shade',true);say('kicker',kicker);say('title',title);say('subtitle',text);
}
function stopCamera(){
 token++;
 if(stream)stream.getTracks().forEach(t=>t.stop());
 video.srcObject=null;stream=null;camera.reset();show('preview',false);
 $('preview').classList.remove('large');
}
function menu(error){
 saveRecord();
 resetEffects();
 stopCamera();sound.run(false);sound.pause(false);
 state='menu';game=race(true);steer=0;
 show('intro',true);show('hud',false);show('shade',false);show('actions',true);
 show('driving',false);show('count',false);show('bonus',false);show('backToStart',false);
 button('start','play','Старт');
 say('best','Рекорд '+best.toLocaleString('ru-RU'));
 label(error||'');
 painted=false;
}
function resetEffects(){
 clearTimeout(noticeTimer);
 show('bonus',false);show('retry',false);show('calibration',false);
 $('road').parentNode.style.removeProperty('--impact');
}
function resetButtons(){
 resetEffects();
 show('restart',false);
 show('actions',false);show('driving',true);show('intro',false);
 $('pause').disabled=true;show('hud',false);show('count',false);show('bonus',false);
 label('');
 $('cursor').style.left='50%';
}
function align(resume){
 fromPause=resume;calibration.reset();filter.reset();steer=0;lastSeen=0;state='align';resetButtons();
 show('preview',true);$('preview').classList.add('large');
 message('Калибровка','Смотри прямо','Помести лицо в центр камеры');
 show('calibration',true);$('calibration').value=0;
 say('guide','Настройка руля');sound.run(false);
}
function showAlignment(result){
 $('calibration').value=result.progress;
 switch(result.phase){
  case 'missing':say('subtitle','Помести лицо в центр камеры');break;
  case 'prepare':say('subtitle','Устройся поудобнее · '+result.seconds+' с');break;
  case 'tilted':say('subtitle','Выпрями голову, чтобы начать');break;
  case 'hold':say('subtitle','Держи голову ровно · '+result.seconds+' с');break;
  case 'ready':zero=result.zero;begin(fromPause);break;
 }
}
async function startCamera(){
 if(!navigator.mediaDevices?.getUserMedia)return menu('Для камеры нужен браузер с HTTPS');
 stopCamera();sound.activate();sound.pause(false);game=race();const current=++token;
 resetButtons();state='loading';say('guide','Подключение камеры');
 message('Face Racing','Разреши камеру','Смотри прямо в объектив');
 try{
  const request=navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:960},height:{ideal:720},frameRate:{ideal:60}},audio:false});
  if(!loader)loader=import('../morgni/face-v1.js')
   .then(m=>makeTracker(m.engine,$('road').dataset.renderer==='webgl2'))
   .catch(()=>{loader=null;return null});
  const result=await request;
  if(current!==token){result.getTracks().forEach(t=>t.stop());return}
  stream=result;video.srcObject=result;show('preview',true);await video.play();
  if(current!==token)return;
  message('Face Racing','Настраиваем руль','Загружаем распознавание наклона');
  model=await loader;if(current!==token)return;
  if(!model)throw Error('model');
  stream.getVideoTracks()[0].addEventListener('ended',()=>{if(current===token)menu('Камера отключена')});
  align(false);
 }catch(e){
  if(current!==token)return;
  menu(e.name==='NotAllowedError'?'Разреши доступ к камере в браузере.':e.message==='model'?'Не загрузилась модель. Попробуй ещё раз.':'Камера недоступна. Проверь подключение.');
 }
}
// Optional local diagnostics. Only count frames in active play.
const stats=params.get('stats')==='1'?$('stats'):null;
let windowStart,frames=0,scans=0,scanMs=0;
function measureFrame(now,duration){
 if(windowStart===undefined){windowStart=now;return}
 frames++;
 if(duration!==undefined){scans++;scanMs+=duration}
 const elapsed=now-windowStart;
 if(elapsed<1000)return;
 const rate=count=>Math.round(count*1000/elapsed);
 stats.textContent='Игра  '+rate(frames)+' FPS\nНаклон  '+rate(scans)+'/с\nОбработка  '+(scans?Math.round(scanMs/scans)+' мс':'—');
 stats.hidden=false;
 windowStart=now;
 frames=scans=scanMs=0;
}
function begin(resume){
 if(stats){
  stats.hidden=true;
  windowStart=undefined;
  frames=scans=scanMs=0;
 }
 state='count';countdown=resume?2.4:3;shown=-1;
 show('calibration',false);show('retry',false);show('restart',true);
 $('preview').classList.remove('large');show('shade',false);show('hud',true);
 show('actions',false);show('driving',true);show('intro',false);show('count',true);
 $('pause').disabled=false;
 say('guide',wheelMode?'Поворот руля':'Наклон головы');
 label(wheelMode?'Выпрями голову, чтобы ехать прямо':'Выпрямись, чтобы вернуться в центр');
 button('pause','stop','');$('pause').setAttribute('aria-label','Пауза');
 sound.pause(false);updateHUD();painted=false;
}
function restart(){
 if(!['play','count','pause','lost'].includes(state))return;
 saveRecord();resetEffects();sound.run(false);sound.pause(false);
 game=race();steer=0;
 align(false);
}
function pause(){
 if(!['play','count','lost'].includes(state))return;
 state='pause';show('count',false);show('bonus',false);show('driving',false);show('actions',true);
 show('retry',true);
 message('Face Racing','Пауза','Пройдено '+distanceLabel());
 sound.pause(true);button('start','play','Продолжить');show('backToStart',true);
 label('Заезд приостановлен');
}
function distanceLabel(){
 const d=Math.floor(game.distance);
 return d<1000?d+' м':(d/1000).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' км';
}
function saveRecord(){
 if(state==='menu'||points(game)<=best)return false;
 best=points(game);
 try{localStorage.setItem(key,best)}catch{}
 return true;
}
function gameOver(){
 const record=saveRecord();
 state='end';stopCamera();sound.run(false);sound.effect('miss');
 show('actions',true);show('driving',false);show('hud',false);show('count',false);show('bonus',false);
 message(record?'Новый рекорд!':'Face Racing','Заезд окончен',
  Math.floor(game.distance).toLocaleString('ru-RU')+' м  ·  Молнии × '+game.energy+'  ·  Впритирку × '+game.closePasses+'  ·  Очки '+points(game));
 button('start','again','Ещё заезд');show('backToStart',true);
 label('Личный рекорд — '+best.toLocaleString('ru-RU'));
}
function updateHUD(){
 say('points',points(game));say('meters',distanceLabel());
 say('speed',Math.round(game.speed));
 if(+$('hearts').dataset.left!==game.hearts){
  $('hearts').dataset.left=game.hearts;
  $('hearts').setAttribute('aria-label','Жизни '+game.hearts);
  $('hearts').innerHTML=[0,1,2].map(n=>'<svg class="'+(n<game.hearts?'':'empty')+'"><use href="#heart"/></svg>').join('');
 }
}
function flash(text,isHit){
 clearTimeout(noticeTimer);show('bonus',true);say('bonus',text);
 $('bonus').style.color=isHit?'#ff8b99':'#d4ff52';
 $('bonus').animate([{opacity:0,translate:'0 10px'},{opacity:1,offset:.12},{opacity:1,offset:.74},{opacity:0,translate:'0 -16px'}],650);
 noticeTimer=setTimeout(()=>show('bonus',false),640);
}
function simulate(dt){
 const move=wheelMode?driveWheel:drive;
 const event=move(game,dt,steer,scene.carScale);
 sound.rev(game.speed);
 if(event==='crash'){sound.effect('crash');flash('−1 ♥',true)}
 if(event==='bonus'){sound.effect('bonus');flash('+100',false)}
 if(event==='close'){sound.effect('bonus');flash('Впритирку! +150',false)}
 updateHUD();
 if(game.hearts===0)gameOver();
}
function angleInput(angle,now){
 if(now-lastSeen>300)filter.reset();
 const dt=clamp((now-lastSeen)/1000,.008,.15);
 if(angle!==null)lastSeen=now;
 if(state==='align'){
  showAlignment(calibration.measure(angle,now));
  return;
 }
 if(angle===null){if(wheelMode)steer=0;return}
 if(state==='lost')begin(true);
 const degrees=angles[sensitivity.valueAsNumber-1];
 if(wheelMode){steer=wheelInput(angle-zero,degrees,adaptive.checked?filter:null,dt);return}
 steer=adaptive.checked?steering(filter.sample(angle-zero,dt),degrees):smoothTilt(steer,angle-zero,degrees,dt);
}
function scan(now){
 if(!stream)return;
 const measuring=stats&&state==='play'&&!settings.open;
 const start=measuring?performance.now():0;
 let angle;
 try{angle=camera.scan(model,now)}
 catch(error){
  loader=model=null;
  throw error;
 }
 if(measuring)measureFrame(now,angle===undefined?undefined:performance.now()-start);
 if(angle!==undefined)angleInput(angle,now);
}
function frame(now){
 requestAnimationFrame(frame);
 const dt=clamp((now-lastFrame)/1000,0,.068);lastFrame=now;
 if(document.hidden||!assetsReady||$('how').open)return;
 if(settings.open){
  if(stream&&!$('trial').hidden){
   try{scan(now)}catch{settings.close();menu('Распознавание остановилось. Попробуй ещё раз.');return}
   const seen=now-lastSeen<=300;
   $('trialCursor').style.left=(50+(seen?steer:0)*49/(wheelMode?1:edge))+'%';
   say('trialText',seen?'Наклони голову и проверь отклик':'Помести лицо в центр камеры');
  }
  return;
 }
 if(state==='menu'){
  if(!painted||(!matchMedia('(prefers-reduced-motion: reduce)').matches&&now-lastTick>50)){
   game.distance=1.2*Math.sin(now/1700);scene.draw(game,now,true);lastTick=now;painted=true;
  }
  return;
 }
 if(!['play','count','align','lost'].includes(state))return;
 try{scan(now)}catch{menu('Распознавание остановилось. Попробуй ещё раз.');return}
 if(now-lastSeen>300){
  if(state==='align'){showAlignment(calibration.measure(null,now));return}
  if(state!=='lost'){
   state='lost';sound.pause(true);show('count',false);
   message('Заезд на паузе','Лицо вне кадра','Вернись в кадр, чтобы продолжить');
  }
  return;
 }
 if(state==='count'){
  countdown-=dt;const n=Math.ceil(countdown);
  if(shown!==n){
   shown=n;say('count',n);sound.effect(n?'tap':'go');
   if(n<=0){state='play';show('count',false);sound.run(true)}
  }
 }
 if(state==='play')simulate(dt);
 const cursor=wheelMode?(state==='play'?game.turn:steer):steer/edge;
 $('cursor').style.left=(50+cursor*49)+'%';
 scene.draw(game,now,false);
}
$('start').onclick=()=>{
 if(state==='pause'){sound.activate();sound.pause(false);align(true)}
 else startCamera();
};
$('backToStart').onclick=()=>menu();
$('exit').onclick=()=>menu();$('pause').onclick=pause;
$('restart').onclick=$('retry').onclick=restart;
$('help').onclick=()=>{pause();$('how').showModal()};
$('close').onclick=()=>$('how').close();
$('tune').onclick=()=>{
 const driving=state==='play'||state==='count';
 if(driving)sound.pause(true);
 show('trial',!!stream&&(driving||state==='pause'));
 say('applyTune',driving?'Продолжить заезд':'Готово');
 settings.showModal();
};
$('applyTune').onclick=()=>settings.close();
settings.addEventListener('close',()=>{
 if(state==='align')calibration.reset();
 if(state==='play'||state==='count')begin(true);
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!$('how').open&&!settings.open)pause();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('pagehide',()=>menu());
let assetsReady=false;
menu();$('start').disabled=true;
scene.ready.then(()=>{
 assetsReady=true;$('start').disabled=false;
 const resize=()=>{
  scene.resize();
  scene.draw(game,performance.now(),state==='menu');
 };
 new ResizeObserver(resize).observe($('road'));
 resize();requestAnimationFrame(frame);
})
 .catch(()=>label('Не загрузилась трасса. Обнови страницу.'));
