import {makeScene} from './scene.js?v=2';
import {Duel} from './duel.js?v=2';
import {makeAudio} from './audio.js?v=2';
import {createHands} from './hands.js?v=2';
import {profile,saveKey,stats} from './campaign.js?v=1';
import {makeCamp,fork} from './camp.js?v=1';
import {begin,build,opponent,loot,paths,bank,gifts} from './run.js?v=1';

const $=id=>document.getElementById(id);
const arena=$('arena'),video=$('feed'),dialog=document.querySelector('dialog'),filter=$('smooth');
const audio=makeAudio($('sound'));
let camera=true,mode='lobby',generation=0,raf,previous,hero,tracker,pendingTracker,scene,duel;
let lastHand,finishAt,plannedLesson,run,prize,pan,lines,cut,returnMode,helpPaused;
const held=new Map();
try{
  hero=profile(JSON.parse(localStorage.getItem(saveKey)));
  camera=localStorage.getItem('rift-input')!=='manual';
  filter.checked=localStorage.getItem('rift-filter-v1')!=='classic';
}catch{hero=profile()}

// A closed tab returns the hero to camp. An interrupted fight counts as a retreat.
function save(){
  const carried=run?.bag||0;
  const kept=duel?.life===0?carried:Math.floor(carried/2);
  try{
    localStorage.setItem(saveKey,JSON.stringify({...hero,gold:hero.gold+kept}));
    localStorage.setItem('rift-input',camera?'camera':'manual');
  }catch{$('noSave').hidden=false}
}
const camp=makeCamp(hero,save,embark,select);
function select(useCamera){
  camera=useCamera;
  $('camera').setAttribute('aria-pressed',String(camera));
  $('manual').setAttribute('aria-pressed',String(!camera));
  $('subtitle').textContent=hero.intro?'Рен  ·  Уровень '+stats(hero).level+'  ·  Вернуться в лагерь':
    camera?'Колдуй одной рукой перед камерой':'Колдуй мышью, клавишами или касанием';
  const tips=camera?[
    'Оставь руку в удобном месте. Сожми кулак и дождись полного заряда.',
    'Раскрой ладонь. Заклинание само найдёт цель.',
    'Подними большой палец, когда шар летит к тебе. Своевременный щит вернёт удар. Ранний щит отобьёт его в сторону.'
  ]:[
    'Удерживай левую кнопку мыши или пробел. На телефоне прижми палец к полю боя.',
    'Отпусти для выстрела. Целиться не нужно.',
    'Когда шар летит к тебе, удерживай Shift, правую кнопку мыши или «Щит». Ранний щит отобьёт шар в сторону.'
  ];
  document.querySelectorAll('li span').forEach((el,i)=>el.textContent=tips[i]);
  filter.closest('label').hidden=!camera;
}
$('camera').onclick=()=>select(true);
$('manual').onclick=()=>select(false);
select(camera);
function size(){
  const {width,height}=$('stage').getBoundingClientRect();
  if(width&&height)scene?.size(width,height);
}
new ResizeObserver(size).observe($('stage'));
function release(){
  cancelAnimationFrame(raf);
  generation++;
  tracker?.reset();
  if(video.srcObject){
    for(const track of video.srcObject.getTracks())track.stop();
    video.srcObject=null;
  }
  held.clear();
}
function menu(next){
  release();audio.stop();camp.close();
  mode=next;
  for(const id of ['arena','fork','lobby','panel'])$(id).hidden=true;
  $('notice').replaceChildren();
}
function home(message=''){
  if(run?.bag){
    const paid=bank(hero,run,!!duel?.life);
    message='В лагерь доставлено монет · '+paid;
  }
  save();menu('camp');
  run=duel=null;
  camp.show(camera,message);
}
function lobby(){
  menu('lobby');
  run=duel=null;select(camera);
  $('lobby').hidden=false;
}
function show(next,title,message,action,callback,back='В лагерь',exit=()=>home()){
  mode=next;$('panel').hidden=false;
  $('heading').textContent=title;
  $('message').textContent=message;
  $('again').hidden=!action;
  $('again').textContent=action;
  $('again').onclick=callback;
  $('results').hidden=next!=='over';
  $('back').textContent=back;
  $('back').onclick=exit;
}
function fail(error,graphics){
  console.warn('Rift',error);
  release();audio.stop();
  if(graphics){
    show('error','Ошибка 3D','Для игры нужен WebGL 2. Проверь аппаратное ускорение браузера.','Повторить',start,'К началу',lobby);
    return;
  }
  const msg={
    NotAllowedError:'Дай сайту доступ к камере или выбери управление мышью.',
    NotFoundError:'Подключи веб-камеру или управляй мышью.',
    NotReadableError:'Проверь, свободна ли камера. Можно сыграть мышью или касанием.'
  }[error.name]||'Не удалось распознать руку. Можно сыграть мышью или касанием.';
  show('error','Камера недоступна',msg,'Играть без камеры',()=>{select(false);start()},hero.intro?'В лагерь':'К началу',hero.intro?()=>home():lobby);
}
async function connect(token){
  if(!navigator.mediaDevices?.getUserMedia)throw new DOMException('No camera','NotFoundError');
  const stream=await navigator.mediaDevices.getUserMedia({video:{
    facingMode:'user',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:60}
  },audio:false});
  if(generation!==token){stream.getTracks().forEach(t=>t.stop());return}
  video.srcObject=stream;
  stream.getVideoTracks()[0].onended=()=>{if(token===generation)fail(new DOMException('Ended','NotReadableError'))};
  $('message').textContent='Настраиваем распознавание рук…';
  pendingTracker??=createHands(video,filter).catch(e=>{pendingTracker=null;throw e});
  const [model]=await Promise.all([pendingTracker,video.play()]);
  if(generation!==token)return;
  tracker=model;tracker.reset();
  $('feedBox').style.aspectRatio=video.videoWidth+'/'+video.videoHeight;
}
function embark(tutorial=false){
  run=begin(hero);plannedLesson=tutorial||!hero.learned;
  start();
}
$('start').onclick=()=>hero.intro?home():embark();
async function start(){
  menu('loading');
  const token=generation;
  audio.activate();
  show('loading','Открываем разлом',camera?'Разреши камеру и покажи руку в кадре.':'Готовим зал…',null,null,'Отмена',hero.intro?()=>home():lobby);
  if(camera){
    try{await connect(token)}catch(error){if(token===generation)fail(error);return}
    if(token!==generation)return;
  }
  const enemy=opponent(run);
  try{
    scene??=makeScene($('world'));
    duel=new Duel(onEvent,enemy,build(hero,run),plannedLesson);
    size();await scene.prepare(duel);
    if(token!==generation)return;
  }catch(error){if(token===generation)fail(error,true);return}
  prize=null;finishAt=Infinity;
  $('feedBox').hidden=!camera;
  $('block').hidden=camera;
  $('pose').textContent='Рука вне кадра';$('dot').hidden=true;
  $('location').textContent=(enemy.index+1)+' / 5   ·   '+enemy.area+(run.risk?'  ·  Угроза':'');
  $('player').querySelector('b').textContent='Рен  ·  '+duel.hero.spell.name;
  $('combat').hidden=true;
  $('chapter').textContent=enemy.area;
  const opening=!hero.intro||plannedLesson;
  lines=opening?[
    'Ты — Рен, последний маг Дозора. Твой наставник Вейр расколол печать под аббатством.',
    'Пройди пять залов и закрой разлом. Звери уже вышли из подземелья.'
  ]:[enemy.story];
  pan=0;cut=opening?3.7:2.9;
  audio.play('start');
  arena.hidden=false;
  mode='story';
  $('story').hidden=false;
  $('line').textContent=lines[0];
  $('panel').hidden=true;
  previous=performance.now();raf=requestAnimationFrame(loop);
}
function play(){
  mode='playing';hero.intro=true;save();
  $('story').hidden=true;
  $('combat').hidden=false;
  lastHand=duel.time;hud();
}
$('skipStory').onclick=play;
$('skipLesson').onclick=()=>{
  duel.skipLesson();hero.learned=true;save();
};
function notice(text,kind){
  const n=document.createElement('span');
  n.textContent=text;n.className=kind;
  n.onanimationend=()=>n.remove();
  $('notice').append(n);
}
function onEvent(type,point){
  audio.play(type);
  scene.event(type,point,duel);
  if(type==='hit')notice('−'+point.damage,point.reflected?'reflected':'damage');
  if(type==='hurt')notice('−'+point.damage,'pain');
  if(type==='parry')notice('Отражение','success');
  if(type==='block')notice('Блок','success');
  if(type==='break')notice('Броня разбита','success');
  if(type==='learned'){hero.learned=true;save()}
  if(type==='lose'||type==='win'){
    finishAt=duel.time+1.16;
    if(type==='win'){
      prize=loot(hero,run,duel);
      hero.learned=true;
    }else prize={paid:bank(hero,run,true)};
    save();
  }
}
function finish(){
  release();
  $('combat').hidden=true;
  const win=!duel.life;
  if(win&&duel.enemy.index<4){
    mode='fork';
    fork(run,paths(run),prize,build(hero,run).current,next=>{
      plannedLesson=false;
      run=next;start();
    },()=>home());
    return;
  }
  const paid=win?bank(hero,run):prize.paid;
  save();
  $('results').textContent='Золото  +'+paid+'   ·   Уровень '+stats(hero).level+(prize.drop?'   ·   '+prize.drop.name:'');
  show('over',win?'Разлом запечатан':'Ты пал',win?
    'Вейр исчез. У ног Рена гаснет последняя руна. В лагере открыт следующий круг, где враги сильнее.':
    duel.enemy.tip+' Ты сохранил опыт, находки и половину добычи.',
    'В лагерь',()=>home(),'Новый поход',()=>embark());
}
function resume(){
  $('panel').hidden=true;
  mode=returnMode;
  previous=performance.now();
  lastHand=duel.time;
  audio.pause(false);
  raf=requestAnimationFrame(loop);
}
function pause(){
  if(!['playing','story'].includes(mode)||duel.ended)return;
  returnMode=mode;
  cancelAnimationFrame(raf);
  audio.pause(true);held.clear();
  tracker?.reset();duel.resetHands();
  const effects=run.gifts.map(id=>gifts[id].name).join(' · ');
  const warning=run.bag?' При отступлении останется половина золота.':'';
  show('paused','Пауза',duel.enemy.tip+warning,'Продолжить',resume);
  $('results').hidden=!effects;
  $('results').textContent=effects;
}
$('pause').onclick=pause;
$('guide').onclick=$('help').onclick=()=>{
  if(mode==='loading'||mode==='playing'&&duel.ended)return;
  helpPaused=['playing','story'].includes(mode);
  if(helpPaused)pause();
  dialog.showModal();
};
$('ok').onclick=()=>dialog.close();
dialog.onclose=()=>{if(helpPaused&&mode==='paused'&&!document.hidden)resume()};
window.addEventListener('pagehide',lobby);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});

document.addEventListener('keydown',e=>{
  if(dialog.open||e.repeat)return;
  if(e.code==='KeyP'){if(mode==='paused')resume();else pause();return}
  if(mode==='story'&&e.code==='Space'){e.preventDefault();play();return}
  if(camera||mode!=='playing')return;
  if(e.code==='Space'||e.key==='Shift'){
    e.preventDefault();held.set(e.code,e.code==='Space'?'fist':'thumb');
  }
});
document.addEventListener('keyup',e=>held.delete(e.code));
window.addEventListener('blur',()=>held.clear());
arena.onpointerdown=e=>{
  if(camera||mode!=='playing')return;
  const target=e.target.closest('button');
  if(target&&target!==$('block'))return;
  if(![0,2].includes(e.button))return;
  e.preventDefault();arena.setPointerCapture(e.pointerId);
  held.set(e.pointerId,e.button===2||target?'thumb':'fist');
};
arena.onpointerup=arena.onpointercancel=arena.onlostpointercapture=e=>held.delete(e.pointerId);
arena.oncontextmenu=e=>e.preventDefault();

function cue(icon,text,label=''){
  const node=$('cue');
  node.hidden=!text;
  if(!text)return;
  const strong=node.querySelector('strong'),small=node.querySelector('small');
  if(strong.textContent===text&&small.textContent===label)return;
  node.querySelector('use').setAttribute('href','#'+icon);
  strong.textContent=text;small.textContent=label;
}
function hud(){
  for(const [id,n,max] of [['enemy',duel.life,duel.enemy.hp],['player',duel.hp,duel.hero.hp]]){
    const node=$(id),label=n+' / '+max;
    if(node.querySelector('span').textContent!==label){
      node.querySelector('span').textContent=label;
      node.style.setProperty('--hp',100*n/max+'%');
    }
  }
  const b=$('enemy').querySelector('b');
  const name=duel.enemy.name+(duel.armor?' · Броня':duel.rage?' · Ярость':'');
  if(b.textContent!==name)b.textContent=name;
  $('power').style.setProperty('--hp',100*duel.power+'%');
  arena.style.setProperty('--hurt',duel.hurt);
  if(camera){
    const label=duel.time-lastHand>.42?'Рука вне кадра':({fist:'Кулак',open:'Ладонь',thumb:'Щит'})[duel.pose]||'Покажи жест';
    if($('pose').textContent!==label)$('pose').textContent=label;
  }
  const lesson=duel.lesson;
  $('skipLesson').hidden=!lesson||duel.ended;
  if(duel.ended)return cue();
  const touch=matchMedia('(pointer:coarse)').matches;
  const hold=camera?'Сожми кулак и удерживай':touch?'Удерживай палец на поле':'Зажми пробел или кнопку мыши';
  const open=camera?'Раскрой ладонь':'Отпусти для выстрела';
  const defend=camera?'Подними большой палец':touch?'Удерживай «Щит»':'Удерживай Shift или «Щит»';
  if(lesson==='charge')return cue('fist',hold,'1 / 3  ·  Заряд');
  if(lesson==='release')return cue('palm',open,'2 / 3  ·  Выстрел');
  if(lesson==='guard')return cue('thumb',duel.shield?'Держи щит до удара':defend,'3 / 3  ·  Отражение');
  if(lesson==='return')return cue('shield','Шар летит обратно!');
  if(camera&&duel.time-lastHand>.68)return cue('palm','Покажи руку в кадре');
  if(duel.progress>.01){
    const ready=duel.incoming.duration*(1-duel.progress)<duel.parryWindow;
    if(duel.shield)return cue('shield','Держи щит');
    if(ready)return cue('thumb',defend);
  }
  if(!duel.casts)return cue(duel.power>.8?'palm':'fist',duel.power>.8?open:hold);
  return cue();
}
function loop(now){
  const dt=Math.max(.001,Math.min(.08,(now-previous)/1000));
  previous=now;
  if(mode==='story'){
    pan+=dt;
    const line=lines[Math.min(lines.length-1,Math.floor(pan/cut))];
    if($('line').textContent!==line)$('line').textContent=line;
    const p=Math.min(1,pan/(cut*lines.length));
    scene.render(duel,dt,1-p*p*(3-2*p));
    if(p===1)play();
  }else if(mode==='playing'){
    let hands;
    if(!duel.ended){
      if(camera){
        try{hands=tracker.scan(now,video.videoWidth,video.videoHeight)}
        catch(error){fail(error);return}
        if(hands?.length)lastHand=duel.time;
        if(hands){
          const dot=$('dot');
          dot.hidden=!hands.length;
          if(hands.length){dot.style.left=hands[0].x*100+'%';dot.style.top=hands[0].y*100+'%'}
        }
        if(duel.casts&&duel.time-lastHand>2.5){pause();return}
      }else hands=held.size?[...held.values()].map(pose=>({pose})):[{pose:'open'}];
    }
    duel.update(dt,hands);
    scene.render(duel,dt);hud();
    if(duel.time>=finishAt){finish();return}
  }else return;
  raf=requestAnimationFrame(loop);
}
