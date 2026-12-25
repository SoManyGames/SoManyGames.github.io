import {Calibration,edge,faceScanner,follow,laneAngles,smoothTilt} from '../head-control.js?v=1';
import {battle,pilot,step} from './battle.js?v=1';
import {scene} from './view.js?v=1';

const $=id=>document.getElementById(id);
const show=(id,visible)=>$(id).hidden=!visible;
function say(id,value){
 if($(id).textContent!==String(value))$(id).textContent=value;
}
const fmt=n=>n.toLocaleString('ru-RU');
const stage=$('stage'),video=$('video'),camera=faceScanner(video);
const view=scene($('space')),sound=arcadeAudio($('sound'));
const calibration=new Calibration(),sensitivity=$('sensitivity');
const dialogs=[$('settings'),$('how')];
let game=battle(),state='menu',demo=false,best=0;
let stream,model,loader,session=0,lastSeen=0,zero=0,steer=0;
let lastFrame=0,frameId,count=0,number=0;

function save(key,value){
 try{localStorage.setItem('smg-star-rush-'+key,value)}catch{}
}
try{
 best=Number(localStorage.getItem('smg-star-rush-best'))||0;
 const level=localStorage.getItem('smg-star-rush-sensitivity')||localStorage.getItem('smg-face-racing-sensitivity');
 if(level>=1&&level<=10)sensitivity.value=level;
}catch{}
function tune(){
 const level=sensitivity.valueAsNumber,degrees=laneAngles[level-1]*edge;
 say('level',level+' / 10');
 say('hint','Чтобы долететь из центра до края, наклони голову на '+degrees.toLocaleString('ru-RU')+'°.');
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
 if(demo||game.score<=best)return false;
 best=game.score;save('best',best);
 return true;
}
function hud(){
 say('score',fmt(game.score));
 say('combo',game.multiplier>1?'×'+game.multiplier:'');
 say('wave',(game.pattern===4?'Босс ':'Волна ')+game.wave);
 say('mode',demo?'Демо':'');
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
 game=battle();view.reset();demo=false;
 screen('menu');say('best',fmt(best));
 say('notice',error||'Видео остаётся на устройстве');
 $('notice').parentNode.classList.toggle('error',!!error);
}
function align(){
 calibration.reset();lastSeen=0;steer=0;
 $('calibration').value=0;
 screen('align','Смотри прямо','Помести лицо в центр кадра','Калибровка');
}
function begin(resume=false){
 count=resume?2:3;number=0;
 hud();screen('count');sound.pause(false);
}
async function start(withoutCamera){
 stopCamera();demo=withoutCamera;game=battle();view.reset();steer=0;hud();
 sound.activate();sound.pause(false);
 if(demo)return begin();
 if(!navigator.mediaDevices?.getUserMedia)return menu('Камера недоступна. Попробуй демо.');
 const current=session;
 screen('loading','Разреши камеру','Видео обрабатывается на устройстве');
 try{
  const request=navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:960},height:{ideal:720}},audio:false});
  loader??=import('../morgni/face-v1.js').then(m=>m.engine()).catch(()=>{loader=null;return null});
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
  if(current===session)menu(error.name==='NotAllowedError'?'Нет доступа к камере. Попробуй демо.':'Камера недоступна. Попробуй демо.');
 }
}

function scan(now){
 const angle=camera.scan(model,now);
 if(angle!==undefined){
  const dt=Math.max(.008,Math.min(.15,(now-lastSeen)/1000));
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
   steer=smoothTilt(steer,angle-zero,laneAngles[sensitivity.valueAsNumber-1],dt);
  }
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
 if(demo)begin(true);
 else align();
}
function finish(){
 const record=saveRecord();
 stopCamera();sound.effect('miss');
 screen('end','Полёт завершён','Волна '+game.wave+' · Очки '+fmt(game.score),
  demo?'Демо':record?'Новый рекорд!':'Рекорд '+fmt(best));
}
function play(dt){
 step(game,dt,demo?pilot(game):steer);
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
 if(!demo){
  try{scan(now)}catch{menu('Распознавание остановилось. Попробуй ещё раз.');return}
  if(state==='lost'||state==='align')return;
 }
 if(state==='count'){
  if(!demo)follow(game,dt,steer);
  count-=dt;
  const n=Math.ceil(count);
  if(number!==n){
   number=n;say('banner',n);
   sound.effect(n?'tap':'go');
   if(n<=0)screen('play');
  }
 }
 if(state==='play')play(dt);
 view.draw(game);
}

$('start').onclick=()=>start(false);
$('demo').onclick=()=>start(true);
$('exit').onclick=()=>menu();
$('pause').onclick=pause;
$('resume').onclick=resume;
$('retry').onclick=()=>{
 saveRecord();
 if(demo||!stream)return start(demo);
 game=battle();view.reset();hud();align();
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
