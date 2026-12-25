import {classify,Trigger} from './gesture.js';
import {Surface,makeTracker} from './vision.js';
import {room} from './wall.js';
import {sight,createShot,drawShot} from './web.js';
const el=id=>document.getElementById(id);
const feed=el('feed'),wall=el('wall'),fx=el('fx'),ctx=fx.getContext('2d'),arm=el('arm');
const trigger=new Trigger(),surface=new Surface();
const clamp=(v,l,h)=>Math.max(l,Math.min(v,h));
const touch=matchMedia('(pointer:coarse)').matches;
let w,h,u,targets=[],pivot,armSize,now=performance.now(),shots=[],total=0;
let hand={x:0,y:0},aim={x:0,y:0},pointer=null,lastMove=0,held=null,auto=true,releaseDemo=Infinity;
let busy=false,live=false,front=!touch,stream=null,tracker=null,videoTime=-1,lastDetect=0,lastTrack=-1e6;
let lastSurface=-1e6,notifyTimer=0,camId='',handPose=null,tracked=false;
const demoTitle='Согни два пальца',demoBody='Средний и безымянный. Указательный и мизинец выпрями.';
function tell(txt,ms=4500){
 clearTimeout(notifyTimer);el('notice').textContent=txt;
 if(ms)notifyTimer=setTimeout(()=>el('notice').textContent='',ms);
}
function help(title,body){
 if(el('hint').textContent!==title)el('hint').textContent=title;
 if(el('details').textContent!==body)el('details').textContent=body;
}
function showPose(pose){
 handPose=pose;
 const pattern=[1,-1,-1,1];
 document.querySelectorAll('#fingers i').forEach((b,i)=>b.classList.toggle('ok',!!pose&&pose.fingers[i]===pattern[i]));
 if(!pose)help('Покажи ладонь','Держи всю кисть в кадре. Наводи прицел наклоном кисти.');
 else if(trigger.locked)help('Паутина закреплена','Разогни пальцы для следующего выстрела.');
 else help(demoTitle,demoBody);
}
function setScore(v){total=v;el('count').textContent=String(v).padStart(2,'0')}
function cut(t){
 if(held){held.from={...hand};held.release=Math.max(held.time+held.flight+40,t);held=null}
}
function clear(){
 shots=[];held=null;auto=false;releaseDemo=Infinity;setScore(0);
}
function fire(to,t){
 cut(t);
 const r=live?u*.146:Math.max(52,u*.142);
 const obj=createShot(hand,to,t,r,live?surface.patch(to.x,to.y):null);
 shots.push(obj);if(shots.length>8)shots.shift();
 held=obj;setScore(total+1);
 if(live)navigator.vibrate?.(23);
}
function setup(){
 w=innerWidth;h=innerHeight;u=Math.min(w,h);
 let dpr=Math.min(devicePixelRatio||1,2,Math.max(1,2100/Math.max(w,h)));
 for(let c of [wall,fx]){c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);c.getContext('2d').setTransform(dpr,0,0,dpr,0,0)}
 const tall=w<h*.9;
 armSize=tall?Math.min(w*.94,h*.52):Math.min(h*.75,w*.64);
 pivot={x:w*(tall?.655:.689),y:h*(tall?.661:.734)};
 arm.style.width=armSize+'px';arm.style.left=pivot.x-.49*armSize+'px';arm.style.top=pivot.y-.53*armSize+'px';
 hand={...pivot};pointer=null;
 const intro=auto;clear();
 if(!live){
  targets=room(wall.getContext('2d'),w,h);aim={...targets[0]};
  if(intro){auto=true;fire(aim,performance.now()+90)}
 }else{tracked=false;trigger.reset();showPose(null);surface.y=null}
}
function demoMove(e){
 if(live)return;
 pointer={x:e.clientX,y:e.clientY};lastMove=performance.now();
}
el('stage').onpointermove=demoMove;
el('stage').onpointerdown=e=>{
 if(live||e.button!==0)return;
 e.preventDefault();demoMove(e);auto=false;fire(pointer,performance.now());releaseDemo=Infinity;
};
function releasePointer(){if(!live&&!auto&&held)releaseDemo=performance.now()+1300}
window.addEventListener('pointerup',releasePointer);
window.addEventListener('pointercancel',releasePointer);
window.addEventListener('keydown',e=>{
 if(e.code==='Escape'&&live)stop();
 if(e.code==='Space'&&!live&&e.target===document.body&&!e.repeat){
   e.preventDefault();auto=false;fire(pointer||aim,performance.now());releasePointer();
 }
});
el('clear').onclick=()=>{clear();tell('',0)};
el('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{tell('Полноэкранный режим недоступен.')}};
if(!document.fullscreenEnabled)el('full').hidden=true,el('full').style.display='none';
function stopStream(){
 if(stream)stream.getTracks().forEach(t=>t.stop());
 stream=null;feed.srcObject=null;camId='';
}
function stop(message=''){
 stopStream();live=false;document.body.classList.remove('live');
 el('mode').textContent='ДЕМО';trigger.reset();tracked=false;auto=true;
 setup();help(demoTitle,demoBody);tell(message,6500);
}
let token=0;
el('exit').onclick=()=>{token++;stop()};
function setBusy(on){
 busy=on;el('start').disabled=on;el('flip').disabled=on;
 el('start').querySelector('span').textContent=on?'Запуск…':'Включить камеру';
}
async function start(flip=false){
 if(busy)return;
 if(!navigator.mediaDevices?.getUserMedia){
  tell('Камера недоступна. Открой ссылку по HTTPS в Chrome или Safari.');return;
 }
 const mark=++token;
 setBusy(true);tell('Запускаю камеру…',0);
 try{
  let id='',desired=flip?!front:front;
  if(flip){
    const cams=(await navigator.mediaDevices.enumerateDevices()).filter(a=>a.kind==='videoinput');
    if(cams.length<2){tell('Доступна только одна камера.');return}
    const matches=desired?/front|user|передн|фронт/i:/rear|back|environment|задн|основн/i;
    id=cams.find(c=>c.deviceId!==camId&&matches.test(c.label))?.deviceId||cams[(cams.findIndex(c=>c.deviceId===camId)+1)%cams.length].deviceId;
  }
  if(mark!==token)return;
  stopStream();
  let active=await navigator.mediaDevices.getUserMedia({video:{
   ...(id?{deviceId:{exact:id}}:{facingMode:{ideal:desired?'user':'environment'}}),
   width:{ideal:960},height:{ideal:720},frameRate:{ideal:30,max:60}},audio:false});
  if(mark!==token||document.hidden){active.getTracks().forEach(t=>t.stop());tell('');return}
  stream=active;
  const track=stream.getVideoTracks()[0],settings=track.getSettings();
  camId=settings.deviceId||id;
  front=settings.facingMode?settings.facingMode==='user':desired;
  track.onended=()=>{if(stream===active){token++;stop('Камера отключена.')}};
  feed.style.transform=front?'scaleX(-1)':'none';feed.srcObject=stream;
  await feed.play();
  tell('Загружаю распознавание жестов…\nВидео остаётся на устройстве.',0);
  if(!tracker)tracker=await makeTracker();
  if(mark!==token||document.hidden){if(mark===token)stop();return}
  live=true;document.body.classList.add('live');
  videoTime=-1;lastTrack=-1e6;lastSurface=-1e6;
  el('mode').textContent='КАМЕРА';setup();tell('');
 }catch(e){
   console.error(e);
   if(mark===token)stop(e.name==='NotAllowedError'?'Нет доступа к камере. Разреши его в настройках и попробуй снова.':
   e.name==='NotFoundError'?'Камера не найдена. Можно стрелять нажатием по стене.':
   e.name==='NotReadableError'?'Камера занята. Закрой другие приложения с камерой.':
   'Не удалось включить распознавание. Проверь подключение и обнови браузер.\n'+e.message.slice(0,100));
 }finally{setBusy(false)}
}
el('start').onclick=()=>start();el('flip').onclick=()=>start(true);
window.addEventListener('pagehide',()=>{token++;stopStream()});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&live&&!busy){token++;stop('Камера выключена при сворачивании.')}
});
function trackHand(result,t){
 const p=result.landmarks[0];
 if(!p){
  trigger.step(null,t);
  if(t-lastTrack>280){if(tracked)showPose(null);tracked=false;cut(t)}
  return;
 }
 const crop=Math.max(w/feed.videoWidth,h/feed.videoHeight);
 const map=({x,y})=>({x:w*.5+(front?-1:1)*(x-.5)*feed.videoWidth*crop,y:h*.5+(y-.5)*feed.videoHeight*crop});
 const wrist=map(p[0]),middle=map(p[9]),a=map(p[5]),b=map(p[17]);
 const dx=(middle.x*2+a.x+b.x)*.25-wrist.x,dy=(middle.y*2+a.y+b.y)*.25-wrist.y;
 const length=Math.hypot(dx,dy);
 const from={x:wrist.x+dx*.055,y:wrist.y+dy*.055};
 if(from.x<0||from.x>w||from.y<0||from.y>h||length<10){trackHand({landmarks:[]},t);return}
 const reach=clamp(length*2.7,u*.27,u*.58);
 const target={x:clamp(from.x+reach*dx/length,26,w-26),y:clamp(from.y+reach*dy/length,30,h-34)};
 const smooth=(pt,goal,lambda)=>{
   const f=tracked?1-Math.exp(-(t-lastTrack)/lambda):1;
   return {x:pt.x+(goal.x-pt.x)*f,y:pt.y+(goal.y-pt.y)*f};
 };
 hand=smooth(hand,from,23);aim=smooth(aim,target,57);
 lastTrack=t;tracked=true;
 const pose=classify(result.worldLandmarks?.[0]||p);
 const event=trigger.step(pose,t);
 if(event==='fire')fire(aim,t);
 if(event==='release')cut(t);
 showPose(pose);
}
function updateCamera(t){
 if(feed.readyState<2||feed.videoWidth===0||videoTime===feed.currentTime||t-lastDetect<30)return;
 lastDetect=t;videoTime=feed.currentTime;
 if(t-lastSurface>=55){
  surface.sample(feed,w,h,front);lastSurface=t;
  for(let shot of shots)surface.move(shot.anchor);
 }
 trackHand(tracker.detectForVideo(feed,t),t);
}
function frame(t){
 now=t;
 if(live){
  try{updateCamera(t)}catch(e){console.error(e);stop('Ошибка распознавания. Попробуй включить камеру ещё раз.')}
 }else{
   if(t>releaseDemo){cut(t);releaseDemo=Infinity}
   aim=pointer||targets[0];
   let x=(aim.x-w*.5)*.084,y=(aim.y-h*.45)*.054+Math.sin(t*.002)*u*.004;
   hand.x+=(pivot.x+x-hand.x)*.16;hand.y+=(pivot.y+y-hand.y)*.16;
   let rot=clamp((aim.x/w-.45)*45,-14,22);
   arm.style.transform='translate('+(hand.x-pivot.x)+'px,'+(hand.y-pivot.y)+'px) rotate('+rot+'deg)';
 }
 ctx.clearRect(0,0,w,h);
 shots=shots.filter(s=>t-s.release<8300);
 for(const shot of shots)drawShot(ctx,shot,t,hand,shot===held,u);
 if(live&&tracked){
  if(!held){
   ctx.save();ctx.strokeStyle='#c9faff90';ctx.lineWidth=1.5;ctx.setLineDash([3,8]);ctx.beginPath();
   ctx.moveTo(hand.x,hand.y);ctx.lineTo(aim.x,aim.y);ctx.stroke();ctx.restore();
   sight(ctx,aim.x,aim.y,handPose?.fire,trigger.since!=null?clamp((t-trigger.since)/55,0,1):0);
  }
  ctx.beginPath();ctx.arc(hand.x,hand.y,9,0,Math.PI*2);ctx.strokeStyle='#72f8ff';ctx.lineWidth=2;ctx.stroke();
 }else if(!live&&pointer&&t-lastMove<2500&&!touch){
   sight(ctx,aim.x,aim.y,targets.some(o=>Math.hypot(aim.x-o.x,aim.y-o.y)<o.r));
 }
 requestAnimationFrame(frame);
}
let resizeT;
window.addEventListener('resize',()=>{clearTimeout(resizeT);resizeT=setTimeout(setup,75)});
setup();document.fonts.ready.then(()=>{if(!live)targets=room(wall.getContext('2d'),w,h)});
requestAnimationFrame(frame);
