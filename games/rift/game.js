import {makeScene} from './scene.js?v=1';
import {Duel, MAX_LIFE} from './duel.js?v=1';
import {makeEffects} from './effects.js?v=1';
import {makeAudio} from './audio.js?v=1';
import {createHands} from './hands.js?v=1';

const $ = id => document.getElementById(id);
const arena=$('arena'), video=$('feed'), stage=$('stage'), panel=$('panel');
const dialog=document.querySelector('dialog'), filter=$('smooth');
const audio=makeAudio($('sound'));
let camera=true, mode='lobby', generation=0, raf, previous, w, h;
let tracker, pendingTracker, scene, fx, duel, pointer, down, lastHand, finishAt;
let resumeAfterHelp=false;

function select(useCamera) {
  camera=useCamera;
  $('camera').setAttribute('aria-pressed',String(camera));
  $('manual').setAttribute('aria-pressed',String(!camera));
  $('subtitle').textContent=camera ? 'Магическая дуэль в твоей комнате' : 'Управляй мышью или касанием';
  const tips=camera ? [
    'Покажи кулак в кадре. Подержи его до заполнения кольца для сильного удара.',
    'Раскрой ладонь. Заряд сам полетит в Стража. Можно колдовать обеими руками.',
    'Накрой огненную метку открытой ладонью и жди удара. Отражение сразу разбивает броню.'
  ] : [
    'Зажми кнопку мыши или коснись экрана. Подожди, пока кольцо заполнится.',
    'Отпусти для выстрела. Заряд сам полетит в Стража.',
    'Оставь курсор на огненной метке без нажатия. На телефоне коснись её и отпусти. Щит отразит удар и разобьёт броню.'
  ];
  document.querySelectorAll('li span').forEach((el,i)=>el.textContent=tips[i]);
  filter.closest('label').hidden=!camera;
}
$('camera').onclick=()=>select(true);
$('manual').onclick=()=>select(false);
select(true);
try { filter.checked=localStorage.getItem('rift-filter-v1')!=='classic' } catch {}
filter.onchange=()=>{
  try { localStorage.setItem('rift-filter-v1',filter.checked?'adaptive':'classic') } catch {}
};

function size(){
  const rect=stage.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  w=rect.width;h=rect.height;
  scene?.size(w,h);fx?.size(w,h);
}
new ResizeObserver(size).observe(stage);
function release(){
  cancelAnimationFrame(raf);
  generation++;
  tracker?.reset();
  if(video.srcObject) {
    for(const track of video.srcObject.getTracks()) track.stop();
    video.srcObject=null;
  }
  video.hidden=true;
  down=pointer=null;
}
function lobby(){
  release();
  audio.stop();
  mode='lobby';
  arena.hidden=panel.hidden=true;
  $('lobby').hidden=false;
  duel=fx=null;
}
function show(next,title,message,action,callback) {
  mode=next;
  panel.hidden=false;
  $('heading').textContent=title;
  $('message').textContent=message;
  $('again').hidden=!action;
  $('again').textContent=action;
  $('again').onclick=callback;
  $('results').hidden=mode!=='over';
  $('back').textContent=mode==='loading'?'Отмена':'К выбору режима';
}
$('back').onclick=lobby;
function fail(error){
  console.warn('Rift',error);
  release(); audio.stop();
  arena.hidden=true;
  $('lobby').hidden=false;
  if (!scene) {
    show('error','Нет WebGL 2','Для трёхмерного боя включи аппаратное ускорение в браузере.','Повторить',start);
    return;
  }
  const msg={
    NotAllowedError:'Разреши доступ к камере в настройках сайта или попробуй бой без неё.',
    NotFoundError:'Подключи веб-камеру или попробуй бой без неё.',
    NotReadableError:'Проверь, свободна ли камера. Можно сыграть мышью или касанием.'
  }[error.name] || 'Не удалось запустить распознавание рук. Можно сыграть мышью или касанием.';
  show('error','Камера недоступна',msg,'Играть без камеры',()=>{select(false);start()});
}
async function start(){
  release();
  const token=generation;
  audio.activate();
  $('lobby').hidden=false;arena.hidden=true;
  show('loading','Открываем разлом',camera?'Разреши камеру и покажи руку в кадре.':'Страж готовится к бою.');
  try {
    scene??=makeScene($('world'));
    if(camera) {
      if(!navigator.mediaDevices?.getUserMedia) throw new DOMException('No camera','NotFoundError');
      const stream=await navigator.mediaDevices.getUserMedia({video:{
        facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:60}
      },audio:false});
      if(generation!==token){stream.getTracks().forEach(t=>t.stop());return}
      video.srcObject=stream;
      video.hidden=false;
      stream.getVideoTracks()[0].onended=()=>{if(token===generation) fail(new DOMException('Ended','NotReadableError'))};
      $('message').textContent='Настраиваем распознавание рук…';
      pendingTracker??=createHands(video,filter).catch(e=>{pendingTracker=null;throw e});
      const [model]=await Promise.all([pendingTracker,video.play()]);
      if(generation!==token) return;
      tracker=model;
      tracker.reset();
    }
  } catch(error) {
    if(generation===token) fail(error);
    return;
  }
  arena.classList.toggle('live',camera);
  arena.hidden=false;
  $('lobby').hidden=panel.hidden=true;
  mode='playing';
  fx=makeEffects($('fx'));
  duel=new Duel(onEvent);
  finishAt=Infinity;
  size();
  lastHand=0;
  if(!camera) pointer={x:.25,y:.57,id:0,pose:'open'};
  audio.play('start');
  previous=performance.now();
  raf=requestAnimationFrame(loop);
}
$('start').onclick=start;

function onEvent(type,point){
  audio.play(type);
  fx.event(type,point);
  if(type==='lose'||type==='win') finishAt=duel.time+1.23;
}
function finish(){
  release();
  const win=!duel.life;
  $('time').textContent=Math.round(duel.elapsed)+' с';
  $('casts').textContent=duel.casts;
  $('saves').textContent=duel.saves;
  show('over',win?'Победа':'Поражение',win?'Страж повержен. Разлом закрыт.':'Отражай огонь в Стража, чтобы разбить его броню.', 'Ещё бой',start);
}
function resume(){
  panel.hidden=true;
  mode='playing';
  previous=performance.now();
  lastHand=duel.time;
  audio.pause(false);
  raf=requestAnimationFrame(loop);
}
function pause(){
  if(mode!=='playing'||duel.ended) return;
  cancelAnimationFrame(raf);
  audio.pause(true);
  down=null;
  if(pointer) pointer.pose='open';
  tracker?.reset();
  duel.resetHands();
  show('paused','Пауза','Бой приостановлен.','Продолжить',resume);
}
$('pause').onclick=pause;
$('guide').onclick=$('help').onclick=()=>{
  if(mode==='loading'||mode==='playing'&&duel.ended) return;
  resumeAfterHelp=mode==='playing';
  if(resumeAfterHelp) pause();
  dialog.showModal();
};
$('ok').onclick=()=>dialog.close();
dialog.onclose=()=>{if(resumeAfterHelp && mode==='paused' && !document.hidden) resume()};
document.addEventListener('keydown',e=>{
  if(dialog.open || e.repeat || e.code!=='KeyP') return;
  if(mode==='paused') resume(); else pause();
});
window.addEventListener('pagehide',lobby);
document.addEventListener('visibilitychange',()=>{if(document.hidden) pause()});

function move(e){
  const r=stage.getBoundingClientRect();
  pointer={id:0,x:(e.clientX-r.left)/r.width,y:(e.clientY-r.top)/r.height,pose:down===null?'open':'fist'};
}
arena.onpointerdown=e=>{
  if (camera || mode!=='playing'||e.target.closest('button')||e.button!==0||!e.isPrimary) return;
  arena.setPointerCapture(e.pointerId);
  down=e.pointerId;
  move(e);
};
arena.onpointermove=e=>{
  if (!camera && mode==='playing' && e.isPrimary) move(e);
};
arena.onpointerup=e=>{
  if (down!==e.pointerId) return;
  down=null; move(e);
};
arena.onpointercancel=()=>{down=null;pointer=null};
arena.oncontextmenu=e=>e.preventDefault();

function cue(icon,text,alert=false){
  const node=$('cue');
  node.hidden=!text;
  if(!text || node.lastElementChild.textContent===text) return;
  node.classList.toggle('alert',alert);
  node.querySelector('use').setAttribute('href','#'+icon);
  node.lastElementChild.textContent=text;
}
function hud(){
  for(const [id,n,max] of [['enemy',duel.life,MAX_LIFE],['player',duel.hp,100]]) {
    const node=$(id), label=n+' / '+max;
    if(node.querySelector('span').textContent!==label){
      node.querySelector('span').textContent=label;
      node.style.setProperty('--hp',(100*n/max)+'%');
    }
  }
  const name=duel.armor?'Страж · броня':'Страж';
  if($('enemy').querySelector('b').textContent!==name) $('enemy').querySelector('b').textContent=name;
  if(duel.ended) return cue();
  if(camera && duel.time-lastHand>.65) return cue('palm','Покажи руку в кадре');
  const held=[...duel.hands.values()].some(p=>p.power>=.16);
  if(duel.incoming && duel.guard(w/h)) return cue('shield','Держи щит до удара');
  if(duel.incoming) return cue('shield',camera?'Накрой метку огня ладонью': 'Отпусти и наведи щит на метку',true);
  if(held) return cue('palm',camera?'Раскрой ладонь для выстрела':'Отпусти для выстрела');
  if(duel.armor) return cue('shield','Отрази огонь, чтобы разбить броню',true);
  if(duel.casts<2) return cue('fist',camera?'Сожми кулак и удерживай':'Зажми и удерживай для заряда');
  return cue();
}
function loop(now){
  if (mode!=='playing') return;
  const dt=Math.max(.001,Math.min(.08,(now-previous)/1000));
  previous=now;
  let hands;
  if (!duel.ended) {
    if(camera){
      try { hands=tracker.scan(now,w,h) } catch(error) {fail(error);return}
      if(hands?.length) lastHand=duel.time;
      if(duel.casts && duel.time-lastHand>2.5){pause();return}
    } else hands=pointer?[pointer]:[];
  }
  duel.update(dt,hands,w/h);
  fx.draw(duel,scene.render(duel));
  hud();
  if(duel.time>=finishAt){finish();return}
  raf=requestAnimationFrame(loop);
}
