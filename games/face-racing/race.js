'use strict';
const $=id=>document.getElementById(id);
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const lengthM=1500, key='smg-face-racing-best';
const scene=makeScene($('road'),lengthM),sound=arcadeAudio($('sound'));
const video=$('video'),camera=document.createElement('canvas'),feed=camera.getContext('2d',{alpha:false});
let state='menu',stream=null,model,loader,token=0,painted=false,demo=false,best=0;
let lastFrame=0,lastSeen=0,lastVideo=-1,lastScan=0,lastTick=0,zero=0,steer=0;
let samples=[],countdown=0,shown=-1,noticeTimer,fromPause=false;
try{best=Number(localStorage.getItem(key))||0}catch{}
const settings=$('settings'),sensitivity=$('sensitivity');
const sensitivityKey='smg-face-racing-sensitivity';
// Absolute head roll, in degrees, to move from the middle to an outer lane.
const laneAngles=[20,16,13,10,8,6,5,4,3,2];
try{
 const saved=Number(localStorage.getItem(sensitivityKey));
 if(Number.isInteger(saved)&&saved>=1&&saved<=laneAngles.length)sensitivity.value=saved;
}catch{}
function updateSensitivity(){
 const level=sensitivity.valueAsNumber,angle=laneAngles[level-1];
 say('level',level+' / '+laneAngles.length);
 say('turnHint','Наклон на '+angle+'° перемещает машину из центра на соседнюю полосу.');
 sensitivity.setAttribute('aria-valuetext',level+' из '+laneAngles.length+', наклон '+angle+'°');
}
sensitivity.oninput=()=>{
 updateSensitivity();
 try{localStorage.setItem(sensitivityKey,sensitivity.value)}catch{}
};
updateSensitivity();
function row(at,energy,cars,paint){
 return {at,energy,cars,paint,done:false,taken:false};
}
function race(menu=false){
 const rows=[];
 if(menu)rows.push(row(17,0,[1],0),row(32,1,[-1],1),row(56,-1,[0,1],2),row(95,0,[-1],3));
 else{
  let target=1;
  for(let at=91,n=0;at<lengthM-24;at+=Math.max(58,78-n*.93),n++){
   const lanes=[-1,0,1];
   const options=lanes.filter(l=>l!==target&&Math.abs(l-target)<=1);
   target=n?options[Math.floor(Math.random()*options.length)]:1;
   const blocked=lanes.filter(l=>l!==target);
   const cars=n>3&&n%3===1?blocked:[n===0?0:blocked[Math.floor(Math.random()*2)]];
   rows.push(row(at,target,cars,n%4));
  }
 }
 return {rows,distance:0,speed:0,x:0,turn:0,energy:0,hearts:3,grace:0,flash:0};
}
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
 video.srcObject=null;stream=null;lastVideo=-1;show('preview',false);
 $('preview').classList.remove('large');
 feed.clearRect(0,0,camera.width,camera.height);
}
function menu(error){
 stopCamera();sound.run(false);sound.pause(false);
 state='menu';demo=false;game=race(true);steer=0;
 show('intro',true);show('hud',false);show('shade',false);show('actions',true);
 show('driving',false);show('count',false);show('bonus',false);show('demo',true);
 button('start','camera','Старт с камерой');button('demo','play','Демо');
 say('best','Рекорд '+best.toLocaleString('ru-RU'));
 label(error||'Камера работает только на устройстве');
 painted=false;
}
function resetButtons(){
 show('actions',false);show('driving',true);show('intro',false);
 $('pause').disabled=true;show('hud',false);show('count',false);show('bonus',false);
 label('Видео остаётся на устройстве');
 $('cursor').style.left='50%';
}
function align(resume){
 fromPause=resume;samples=[];steer=0;lastSeen=0;state='align';resetButtons();
 show('preview',true);$('preview').classList.add('large');
 message('Калибровка','Смотри прямо','Держи голову ровно одну секунду');
 say('guide','Настройка управления');sound.run(false);
}
async function startCamera(){
 if(!navigator.mediaDevices?.getUserMedia)return menu('Для камеры нужен браузер с HTTPS');
 stopCamera();sound.activate();sound.pause(false);demo=false;game=race();const current=++token;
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
 $('preview').classList.remove('large');show('shade',false);show('hud',true);show('auto',demo);
 show('actions',false);show('driving',true);show('intro',false);show('count',true);
 $('pause').disabled=false;
 say('guide',demo?'Автопилот':'Наклон головы');
 label(demo?'Демо без камеры · Рекорд не сохраняется':'Выпрямись, чтобы вернуться в центр');
 button('pause','stop','');$('pause').setAttribute('aria-label','Пауза');
 sound.pause(false);updateHUD();painted=false;
}
function autopilot(){
 stopCamera();sound.activate();game=race();demo=true;steer=0;begin(false);
}
function pause(){
 if(!['play','count','lost'].includes(state))return;
 state='pause';show('count',false);show('bonus',false);show('driving',false);show('actions',true);
 message('Face Racing','Пауза','Пройдено '+Math.floor(game.distance)+' из 1 500 м');
 sound.pause(true);button('start','play','Продолжить');button('demo','back','К старту');
 label('Заезд приостановлен');
}
function points(){return Math.floor(game.distance)+100*game.energy}
function finish(won){
 const score=points(),record=!demo&&score>best;
 state='end';stopCamera();sound.run(false);sound.effect(won?'win':'miss');
 if(record){best=score;try{localStorage.setItem(key,best)}catch{}}
 show('actions',true);show('driving',false);show('hud',false);show('count',false);
 message(record?'Новый рекорд!':demo?'Демо завершено':'Face Racing',won?'Финиш!':'Заезд окончен',
  Math.floor(game.distance)+' м  ·  Молнии × '+game.energy+'  ·  Очки '+score);
 button('start','camera',demo?'С камерой':'Ещё заезд');button('demo','back','К старту');
 label(demo?'Автопилот · Рекорд не сохраняется':'Личный рекорд — '+best.toLocaleString('ru-RU'));
}
function updateHUD(){
 say('points',points());say('meters',Math.ceil(lengthM-game.distance).toLocaleString('ru-RU')+' м');
 say('speed',Math.round(game.speed));$('fill').style.transform='scaleX('+game.distance/lengthM+')';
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
 const g=game;
 g.speed=99+78*g.distance/lengthM;
 g.distance=Math.min(lengthM,g.distance+dt*g.speed/3.6);
 g.grace=Math.max(0,g.grace-dt);g.flash=Math.max(0,g.flash-3*dt);
 sound.rev(g.speed);
 if(demo){
  const next=g.rows.find(r=>!r.done);
  steer=next&&next.at-g.distance<47?next.energy:next?steer:0;
 }
 const dx=steer-g.x;
 g.turn+=(clamp(dx*3,-1,1)-g.turn)*(1-Math.exp(-dt*13));
 g.x+=clamp(dx*(1-Math.exp(-dt*12)),-dt*4.65,dt*4.65);
 for(const r of g.rows){
  if(r.done||r.at-g.distance>3.5)continue;
  const hit=r.cars.find(l=>Math.abs(l-g.x)<.61*scene.carScale);
  if(hit!==undefined&&g.grace<=0){
   r.crashed=hit;g.hearts--;g.grace=1.25;g.flash=.92;sound.effect('crash');flash('−1 ♥',true);
  }else if(Math.abs(r.energy-g.x)<.48){
   g.energy++;r.taken=true;sound.effect('bonus');flash('+100',false);
  }
  r.done=true;
 }
 updateHUD();
 if(g.hearts===0||g.distance>=lengthM)finish(g.hearts>0);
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
 if(angle===null){samples=[];return}
 const dt=clamp((now-lastSeen)/1000,.008,.15);
 lastSeen=now;
 if(state==='align'){
  if(Math.abs(angle)>22){samples=[];say('subtitle','Выпрями голову и смотри в камеру');return}
  if(samples.length&&Math.abs(samples[0].angle-angle)>4)samples=[];
  samples.push({angle,now});
  const fraction=Math.min(1,(now-samples[0].now)/950);
  say('subtitle','Держи голову ровно · '+Math.floor(fraction*100)+'%');
  if(fraction>=1&&samples.length>=6){
   const values=samples.map(s=>s.angle).sort((a,b)=>a-b);
   zero=values[values.length>>1];samples=[];begin(fromPause);
  }
  return;
 }
 if(state==='lost'){begin(true)}
 const delta=angle-zero,fullTilt=laneAngles[sensitivity.valueAsNumber-1];
 // Shrink the neutral zone with the requested tilt. Level 3 keeps the old 2°–13° range.
 const dead=Math.min(2,fullTilt*2/13);
 const target=Math.sign(delta)*clamp((Math.abs(delta)-dead)/(fullTilt-dead),0,1);
 steer+=(target-steer)*(1-Math.exp(-dt*23));
}
function scan(now){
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
  if(stream&&!$('trial').hidden){
   try{scan(now)}catch{settings.close();menu('Распознавание остановилось. Попробуй ещё раз.');return}
   const seen=now-lastSeen<=300;
   $('trialCursor').style.left=(50+(seen?steer:0)*49)+'%';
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
 if(!demo){
  try{scan(now)}catch{menu('Распознавание остановилось. Попробуй ещё раз.');return}
  if(now-lastSeen>300){
   if(state==='align'){say('subtitle','Помести лицо в центр камеры');return}
   if(state!=='lost'){
    state='lost';sound.pause(true);show('count',false);
    message('Заезд на паузе','Лицо вне кадра','Вернись в кадр, чтобы продолжить');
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
 $('cursor').style.left=(50+steer*49)+'%';
 scene.draw(game,now,false);
}
$('start').onclick=()=>{
 if(state==='pause'){sound.activate();sound.pause(false);if(demo)begin(true);else align(true)}
 else startCamera();
};
$('demo').onclick=()=>state==='menu'?autopilot():menu();
$('exit').onclick=()=>menu();$('pause').onclick=pause;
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
 if(state==='align')samples=[];
 if(state==='play'||state==='count')begin(true);
});
// Keep the game and its controls together. On mobile browsers without the
// Fullscreen API the same button expands the game to the available viewport.
const root=document.documentElement;
const full=$('fullscreen');
const fullscreenElement=()=>document.fullscreenElement||document.webkitFullscreenElement;
function setExpanded(on){
 root.classList.toggle('expanded',on);
 const label=on?'Выйти из полноэкранного режима':'На весь экран';
 full.title=label;full.setAttribute('aria-label',label);
 full.setAttribute('aria-pressed',String(on));
 full.querySelector('use').setAttribute('href',on?'#collapse':'#expand');
}
async function toggleScreen(){
 if(fullscreenElement()){
  const exit=document.exitFullscreen||document.webkitExitFullscreen;
  try{await exit.call(document)}catch{setExpanded(!!fullscreenElement())}
  return;
 }
 if(root.classList.contains('expanded')){setExpanded(false);return}
 const request=root.requestFullscreen||root.webkitRequestFullscreen;
 setExpanded(true);
 if(request){
  try{await request.call(root)}catch{/* Keep the viewport-sized layout. */}
 }
}
full.addEventListener('click',toggleScreen);
for(const name of ['fullscreenchange','webkitfullscreenchange']){
 document.addEventListener(name,()=>setExpanded(!!fullscreenElement()));
}
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||$('how').open||settings.open)return;
 if(root.classList.contains('expanded'))toggleScreen();
 else pause();
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
window.addEventListener('pagehide',()=>menu());
let assetsReady=false;
menu();$('start').disabled=$('demo').disabled=true;
scene.ready.then(()=>{
 assetsReady=true;$('start').disabled=$('demo').disabled=false;
 const resize=()=>{
  scene.resize();
  scene.draw(game,performance.now(),state==='menu');
 };
 new ResizeObserver(resize).observe($('road'));
 resize();requestAnimationFrame(frame);
})
 .catch(()=>label('Не загрузилась трасса. Обнови страницу.'));
