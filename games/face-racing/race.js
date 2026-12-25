import {Calibration,drive,edge,pilot,race,steering} from './endless.js?v=wheel1';
import {driveWheel,phoneRoll,wheelAngles,wheelInput} from './wheel.js?v=wheel1';
const $=id=>document.getElementById(id);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const params=new URLSearchParams(window.frameElement?parent.location.search:location.search);
const wheelMode=(params.get('steering')??'wheel')==='wheel';
const canPhone=wheelMode&&navigator.maxTouchPoints>0&&!!window.DeviceOrientationEvent;
const storage=wheelMode?'smg-face-racing-wheel':'smg-face-racing';
const key=storage+'-best';
const scene=makeScene($('road'),wheelMode),sound=arcadeAudio($('sound'));
const calibration=new Calibration();
const video=$('video'),camera=document.createElement('canvas'),feed=camera.getContext('2d',{alpha:false});
let state='menu',stream=null,model,loader,token=0,painted=false,demo=false,best=0;
let lastFrame=0,lastSeen=0,lastVideo=-1,lastScan=0,lastTick=0,zero=0,steer=0;
let countdown=0,shown=-1,noticeTimer,fromPause=false;
let usingPhone=false,phoneAngle=null,waitingSince=null,orientation;
if(wheelMode){
 const chip=document.querySelector('#intro .chip:last-child');
 chip.innerHTML='<svg><use href="#wheelIcon"/></svg>Новый руль';
 document.querySelector('.instruction h2').textContent=canPhone?'Чем рулить?':'Наклоняй голову';
 document.querySelector('.instruction p').textContent='Держи наклон, чтобы поворачивать';
 say('steeringHelp','Пока держишь наклон, машина уходит в сторону. Чем сильнее наклон, тем быстрее поворот. Выровняй руль, чтобы ехать прямо на новом месте.');
 show('phoneHelp',canPhone);
}
try{best=Number(localStorage.getItem(key))||0}catch{}
const settings=$('settings'),sensitivity=$('sensitivity');
const sensitivityKey=storage+'-sensitivity';
// Absolute head roll, in degrees, to move from the middle to an outer lane.
const laneAngles=[20,16,13,10,8,6,5,4,3,2];
const angles=wheelMode?wheelAngles:laneAngles;
try{
 const saved=Number(localStorage.getItem(sensitivityKey));
 if(Number.isInteger(saved)&&saved>=1&&saved<=angles.length)sensitivity.value=saved;
}catch{}
function updateSensitivity(){
 const level=sensitivity.valueAsNumber,angle=angles[level-1];
 say('level',level+' / '+angles.length);
 const hint=wheelMode?'Полный поворот при наклоне головы на '+angle.toLocaleString('ru')+'°'+
  (canPhone?' или телефона на '+(angle*1.5).toLocaleString('ru')+'°':'')+'.':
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
function stopInput(){
 token++;
 window.removeEventListener('deviceorientation',readPhone);
 usingPhone=false;phoneAngle=null;
 if(stream)stream.getTracks().forEach(t=>t.stop());
 video.srcObject=null;stream=null;lastVideo=-1;show('preview',false);
 $('preview').classList.remove('large');
 feed.clearRect(0,0,camera.width,camera.height);
}
function menu(error){
 saveRecord();
 resetEffects();
 stopInput();sound.run(false);sound.pause(false);
 state='menu';demo=false;game=race(true);steer=0;
 show('intro',true);show('hud',false);show('shade',false);show('actions',true);
 show('driving',false);show('count',false);show('bonus',false);show('demo',true);
 show('phone',canPhone);
 button('start','camera',canPhone?'Головой':'Старт с камерой');button('demo','play','Демо');
 say('best','Рекорд '+best.toLocaleString('ru-RU'));
 label(error||(canPhone?'Для наклона телефона камера не нужна':'Камера работает только на устройстве'));
 painted=false;
}
function resetEffects(){
 clearTimeout(noticeTimer);
 show('bonus',false);show('retry',false);show('calibration',false);
 $('road').parentNode.style.removeProperty('--impact');
}
function resetButtons(){
 resetEffects();
 show('phone',false);
 show('restart',false);
 show('actions',false);show('driving',true);show('intro',false);
 $('pause').disabled=true;show('hud',false);show('count',false);show('bonus',false);
 label(usingPhone?'Управление без камеры':'Видео остаётся на устройстве');
 $('cursor').style.left='50%';
}
function align(resume){
 fromPause=resume;calibration.reset();steer=0;lastSeen=0;state='align';resetButtons();
 if(usingPhone){
  waitingSince=null;
  message('Калибровка','Держи телефон ровно','Ждём данные датчика');
 }else{
  show('preview',true);$('preview').classList.add('large');
  message('Калибровка','Смотри прямо','Помести лицо в центр камеры');
 }
 show('calibration',true);$('calibration').value=0;
 say('guide','Настройка руля');sound.run(false);
}
function showAlignment(result){
 $('calibration').value=result.progress;
 switch(result.phase){
  case 'missing':say('subtitle',usingPhone?'Ждём данные датчика':'Помести лицо в центр камеры');break;
  case 'prepare':say('subtitle','Устройся поудобнее · '+result.seconds+' с');break;
  case 'tilted':say('subtitle',usingPhone?'Выровняй левый и правый края':'Выпрями голову, чтобы начать');break;
  case 'hold':say('subtitle',(usingPhone?'Не двигай телефон':'Держи голову ровно')+' · '+result.seconds+' с');break;
  case 'ready':zero=result.zero;begin(fromPause);break;
 }
}
function screenAngle(){return screen.orientation?.angle??window.orientation??0}
function readPhone(event){
 const next=screenAngle();
 if(next!==orientation){
  orientation=next;
  if(state==='play'||state==='count'||state==='lost')align(true);
  else calibration.reset();
 }
 phoneAngle=phoneRoll(event.beta,event.gamma,next);
}
async function startPhone(){
 stopInput();sound.activate();sound.pause(false);demo=false;game=race();
 const current=token;
 state='loading';resetButtons();say('guide','Подключение руля');
 message('Face Racing','Разреши наклон','Для руля нужен датчик движения телефона');
 try{
  if(DeviceOrientationEvent.requestPermission&&await DeviceOrientationEvent.requestPermission()!=='granted')throw Error();
 }catch{
  if(current===token)menu('Нет доступа к наклону. Попробуй камеру.');
  return;
 }
 if(current!==token)return;
 usingPhone=true;orientation=screenAngle();align(false);
 window.addEventListener('deviceorientation',readPhone);
}
async function startCamera(){
 if(!navigator.mediaDevices?.getUserMedia)return menu('Для камеры нужен браузер с HTTPS');
 stopInput();sound.activate();sound.pause(false);demo=false;game=race();const current=++token;
 resetButtons();state='loading';say('guide','Подключение камеры');
 message('Face Racing','Разреши камеру','Видео обрабатывается на устройстве');
 try{
  const request=navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:960},height:{ideal:720}},audio:false});
  if(!loader)loader=import('../morgni/face-v1.js').then(m=>m.engine()).catch(()=>{loader=null;return null});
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
  menu(e.name==='NotAllowedError'?'Нет доступа к камере. Попробуй демо.':e.message==='model'?'Не загрузилась модель. Попробуй ещё раз.':'Камера недоступна. Попробуй демо.');
 }
}
function begin(resume){
 state='count';countdown=resume?2.4:3;shown=-1;
 show('calibration',false);show('retry',false);show('restart',true);
 $('preview').classList.remove('large');show('shade',false);show('hud',true);show('auto',demo);
 show('actions',false);show('driving',true);show('intro',false);show('count',true);
 $('pause').disabled=false;
 say('guide',demo?'Автопилот':wheelMode?'Поворот руля':'Наклон головы');
 label(demo?'Демо без камеры · Рекорд не сохраняется':wheelMode?'Выровняй руль, чтобы ехать прямо':'Выпрямись, чтобы вернуться в центр');
 button('pause','stop','');$('pause').setAttribute('aria-label','Пауза');
 sound.pause(false);updateHUD();painted=false;
}
function autopilot(){
 stopInput();sound.activate();game=race();demo=true;steer=0;begin(false);
 show('phone',false);
}
function restart(){
 if(!['play','count','pause','lost'].includes(state))return;
 saveRecord();resetEffects();sound.run(false);sound.pause(false);
 game=race();steer=0;
 if(demo)begin(false);
 else align(false);
}
function pause(){
 if(!['play','count','lost'].includes(state))return;
 state='pause';show('count',false);show('bonus',false);show('driving',false);show('actions',true);
 show('retry',true);
 message('Face Racing','Пауза','Пройдено '+distanceLabel());
 sound.pause(true);button('start','play','Продолжить');button('demo','back','К старту');
 label('Заезд приостановлен');
}
function points(){return Math.floor(game.distance)+100*game.energy}
function distanceLabel(){
 const d=Math.floor(game.distance);
 return d<1000?d+' м':(d/1000).toLocaleString('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2})+' км';
}
function saveRecord(){
 if(demo||state==='menu'||points()<=best)return false;
 best=points();
 try{localStorage.setItem(key,best)}catch{}
 return true;
}
function gameOver(){
 const record=saveRecord();
 const phoneRun=usingPhone;
 state='end';stopInput();sound.run(false);sound.effect('miss');
 $('start').dataset.input=phoneRun?'phone':'camera';
 show('actions',true);show('driving',false);show('hud',false);show('count',false);show('bonus',false);
 message(record?'Новый рекорд!':'Face Racing','Заезд окончен',
  Math.floor(game.distance).toLocaleString('ru-RU')+' м  ·  Молнии × '+game.energy+'  ·  Очки '+points());
 button('start','again','Ещё заезд');button('demo','back','К старту');
 label('Личный рекорд — '+best.toLocaleString('ru-RU'));
}
function updateHUD(){
 say('points',points());say('meters',distanceLabel());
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
 if(demo)steer=pilot(game);
 const move=wheelMode&&!demo?driveWheel:drive;
 const event=move(game,dt,steer,scene.carScale);
 sound.rev(game.speed);
 if(event==='crash'){sound.effect('crash');flash('−1 ♥',true)}
 if(event==='bonus'){sound.effect('bonus');flash('+100',false)}
 updateHUD();
 if(game.hearts===0)gameOver();
}
// Both measurements use the mirrored frame. The line between the outer eye corners
// cancels head translation; the measured neutral roll also accommodates a tilted phone.
function roll(p,w,h){
 if(!p||!p[263]||!p[33])return null;
 const a=p[33],b=p[263],dx=(b.x-a.x)*w,dy=(b.y-a.y)*h;
 if(dx<Math.min(w,h)*.093||[a,b].some(q=>q.x<.01||q.x>.99||q.y<.01||q.y>.99))return null;
 return Math.atan2(dy,dx)*180/Math.PI;
}
function angleInput(angle,now){
 const dt=clamp((now-lastSeen)/1000,.008,.15);
 if(angle!==null)lastSeen=now;
 if(state==='align'){
  showAlignment(calibration.measure(angle,now));
  return;
 }
 if(angle===null){if(wheelMode)steer=0;return}
 if(state==='lost')begin(true);
 const degrees=angles[sensitivity.valueAsNumber-1];
 if(wheelMode){steer=wheelInput(angle-zero,degrees*(usingPhone?1.5:1));return}
 const target=steering(angle-zero,degrees);
 steer+=(target-steer)*(1-Math.exp(-dt*20));
}
function scan(now){
 // Orientation events can stop while the phone is held still.
 if(usingPhone){
  // A browser may send null even after its first valid sample.
  if(phoneAngle!==null)waitingSince=null;
  else if(state==='align'){
   waitingSince??=now;
   if(now-waitingSince>3500){menu('Нет данных наклона. Попробуй камеру.');return}
  }
  angleInput(phoneAngle,now);return;
 }
 if(!stream||video.readyState<2||video.currentTime===lastVideo||now-lastScan<32)return;
 lastVideo=video.currentTime;lastScan=now;
 const k=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));
 const w=Math.round(video.videoWidth*k),h=Math.round(video.videoHeight*k);
 if(camera.width!==w||camera.height!==h){camera.width=w;camera.height=h}
 feed.setTransform(-1,0,0,1,w,0);feed.drawImage(video,0,0,w,h);
 angleInput(roll(model.detectForVideo(camera,now).faceLandmarks[0],w,h),now);
}
function frame(now){
 requestAnimationFrame(frame);
 const dt=clamp((now-lastFrame)/1000,0,.068);lastFrame=now;
 if(document.hidden||!assetsReady||$('how').open)return;
 if(settings.open){
  if((stream||usingPhone)&&!$('trial').hidden){
   try{scan(now)}catch{settings.close();menu('Распознавание остановилось. Попробуй ещё раз.');return}
   const seen=now-lastSeen<=300;
   $('trialCursor').style.left=(50+(seen?steer:0)*49/(wheelMode?1:edge))+'%';
   say('trialText',usingPhone?'Наклони телефон и проверь отклик':seen?'Наклони голову и проверь отклик':'Помести лицо в центр камеры');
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
 if(!demo){
  try{scan(now)}catch{menu('Распознавание остановилось. Попробуй ещё раз.');return}
  if(state==='menu')return;
  if(now-lastSeen>300){
   if(state==='align'){showAlignment(calibration.measure(null,now));return}
   if(state!=='lost'){
    state='lost';sound.pause(true);show('count',false);
    steer=0;
    if(usingPhone)message('Заезд на паузе','Нет данных наклона','Проверь датчик движения');
    else message('Заезд на паузе','Лицо вне кадра','Вернись в кадр, чтобы продолжить');
   }
   return;
  }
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
 if(state==='pause'){sound.activate();sound.pause(false);if(demo)begin(true);else align(true)}
 else if(state==='end'&&$('start').dataset.input==='phone')startPhone();
 else startCamera();
};
$('phone').onclick=startPhone;
$('demo').onclick=()=>state==='menu'?autopilot():menu();
$('exit').onclick=()=>menu();$('pause').onclick=pause;
$('restart').onclick=$('retry').onclick=restart;
$('help').onclick=()=>{pause();$('how').showModal()};
$('close').onclick=()=>$('how').close();
$('tune').onclick=()=>{
 const driving=state==='play'||state==='count';
 if(driving)sound.pause(true);
 show('trial',(!!stream||usingPhone)&&(driving||state==='pause'));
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
menu();$('start').disabled=$('phone').disabled=$('demo').disabled=true;
scene.ready.then(()=>{
 assetsReady=true;$('start').disabled=$('phone').disabled=$('demo').disabled=false;
 const resize=()=>{
  scene.resize();
  scene.draw(game,performance.now(),state==='menu');
 };
 new ResizeObserver(resize).observe($('road'));
 resize();requestAnimationFrame(frame);
})
 .catch(()=>label('Не загрузилась трасса. Обнови страницу.'));
