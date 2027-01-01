import {Battle,CAP,DT,FALL,circle,cleanName,items,nearest,input} from './battle.js?v=1';
import {build,clamp,dist,bearing,TAU,wrap,move} from './world.js?v=1';
import {Chart} from './map.js?v=1';
import {View} from './view.js?v=1';
import {aim,read,unlock,clear} from './controls.js?v=1';
import * as sound from './audio.js?v=1';

const $=id=>document.getElementById(id);
const labels=$('labels').getContext('2d');
const endpoint='wss://smg-crown.k-akulin-official.workers.dev/v1/';
let phase='home',socket,ping,timeout,timer,deadline,animation,offline=false;
let code='',id,host,people,mode,seed,chart,game,view,me,watch,lastPacket=0;
let messageUntil=0,damageUntil=0,hurtUntil=0,lastStep=0,lastTick=0,stopped=false,deathTime,attackDirection=0;
let restart='quick',oldRing=0;
const clock=()=>performance.now();
const set=(key,text)=>{if($(key).textContent!==String(text))$(key).textContent=text};
const team=()=>mode==='team';
const owns=()=>id===host;
const invited=/^#room=([A-F0-9]{6})$/i.exec(parent.location.hash)?.[1]?.toUpperCase();
try{$('name').value=localStorage.getItem('crown-name')||''}catch{}
if(!$('name').value)$('name').value=['Дозорный','Пилигрим','Север','Ястреб','Охотник'][Math.floor(Math.random()*5)]+Math.floor(10+Math.random()*90);
function username(){
  const n=cleanName($('name').value);
  $('name').value=n;
  try{localStorage.setItem('crown-name',n)}catch{}
  return n;
}
for(let i=0;i<34;i++){
  const spark=document.createElement('i');
  spark.style.left=Math.random()*96+'%';
  spark.style.animationDuration=6+Math.random()*11+'s';
  spark.style.animationDelay=-Math.random()*17+'s';
  spark.style.scale=.25+Math.random()*.54;
  $('ash').append(spark);
}
function show(next){
  phase=next;
  for(const key of ['room','landing','busy','play'])$(key).hidden=key!==next;
  $('home').hidden=next==='play';
  $('result').hidden=true;
}
function reset(){
  unlock();cancelAnimationFrame(animation);
  clearInterval(timer);clearInterval(ping);clearTimeout(timeout);
  if(socket){const s=socket;socket=null;s.close()}
  view?.dispose();view=null;game=null;chart=null;me=null;watch=null;
  code='';stopped=false;oldRing=0;messageUntil=damageUntil=hurtUntil=0;
  $('guide').close();$('party').close();
  $('radar').classList.remove('big');$('radar').width=$('radar').height=320;
  $('url').hidden=true;
  $('log').replaceChildren();set('message','');set('damage','');
  $('spectate').hidden=true;$('touch').hidden=false;
  $('vignette').className='';
  $('cross').className='';
}
function home(){
  reset();show('home');
  if(parent.location.hash.startsWith('#room='))parent.history.replaceState(null,'',parent.location.pathname+parent.location.search);
}
function error(title,text){
  reset();show('busy');
  $('busy').querySelector('h2').textContent=title;
  $('busy').querySelector('p').textContent=text;
}
function help(){
  unlock();
  $('quit').hidden=phase!=='play';
  $('live').hidden=phase!=='play'||!!game?.done;
  set('resume',phase==='play'?'Продолжить':'Понятно');
  $('guide').showModal();
}
$('pause').onclick=$('help').onclick=help;
$('resume').onclick=()=>$('guide').close();
$('sound').onclick=()=>{
  sound.enable();
  const off=sound.mute(),label=off?'Включить звук':'Выключить звук';
  $('waves').setAttribute('d',off?'M16 9l6 6m0-6-6 6':'M16 8q4 4 0 8m3-11q7 7 0 14');
  $('sound').title=label;$('sound').setAttribute('aria-label',label);
  sound.cue('pick');
};
document.querySelectorAll('.leave').forEach(button=>button.onclick=home);
document.querySelectorAll('.x').forEach(button=>button.onclick=()=>button.closest('dialog').close());
$('friends').onclick=()=>{
  $('guest').hidden=true;$('create').hidden=false;
  set('partyTitle','С друзьями');
  set('partyHint','Создай комнату и отправь друзьям ссылку. Выбери союз или бой друг против друга.');
  set('codeError','');$('party').showModal();sound.enable();
};
if(invited){
  $('code').value=invited;
  $('guest').hidden=false;$('create').hidden=true;
  $('guest').value=$('name').value;
  set('partyTitle','Приглашение');
  set('partyHint','Тебя зовут в бой. Выбери имя и войди в комнату друга.');
  $('party').showModal();
  $('join').focus();
}
$('start').onclick=()=>connect('quick');
$('create').onclick=()=>connect('new');
$('practice').onclick=()=>{parent.smgPlayer?.start();practice()};
$('join').onclick=()=>{
  if(!$('guest').hidden)$('name').value=$('guest').value;
  const key=$('code').value.trim().toUpperCase();
  if(!/^[A-F0-9]{6}$/.test(key))return set('codeError','Введи шесть символов кода.');
  connect(key);
};
$('guest').onkeydown=$('code').onkeydown=e=>{if(e.key==='Enter')$('join').click()};
$('launch').onclick=()=>send({type:'start'});
$('mode').onchange=()=>send({type:'mode',mode:$('mode').value});
$('copy').onclick=async()=>{
  const link=new URL('./',location.href);
  link.hash='room='+code;
  try{
    await navigator.clipboard.writeText(link.href);
    set('copy','Ссылка скопирована');
    setTimeout(()=>set('copy','Скопировать ссылку'),1900);
  }catch{
    $('url').hidden=false;$('url').value=link.href;$('url').select();
  }
};
function send(m){if(socket?.readyState===1)socket.send(JSON.stringify(m))}
function connect(key){
  reset();sound.enable();offline=false;restart=key;
  show('busy');
  $('busy').querySelector('h2').textContent='Сбор бойцов…';
  $('busy').querySelector('p').textContent='Подключение к серверу';
  const s=socket=new WebSocket(endpoint+key+'?name='+encodeURIComponent(username()));
  function failed(reason){
    if(socket!==s)return;
    const notice={expired:'Комната закрыта. Проверь код или создай новую.',running:'Бой уже начался. Дождись следующего раунда.',full:'В комнате все 50 мест заняты.'};
    error('Нет соединения',notice[reason]||'Сервер недоступен. Проверь сеть. Тренировка с ботами работает без сервера.');
  }
  timeout=setTimeout(()=>failed(),10000);
  s.onclose=e=>{
    if(socket!==s)return;
    if(game?.done){
      socket=null;clearInterval(ping);code='';restart='quick';results();return;
    }
    failed(e.reason);
  };
  s.onmessage=e=>{
    if(socket!==s)return;
    lastPacket=clock();
    const m=JSON.parse(e.data);
    if(m.type==='hello'){
      clearTimeout(timeout);id=m.id;code=m.code;
      ping=setInterval(()=>{
        if(clock()-lastPacket>25000)return failed();
        send({type:'ping',ts:Date.now()});
      },8000);
    }
    if(m.type==='host'){host=m.id;if(!$('result').hidden)results()}
    if(m.type==='roster'){
      mode=m.mode;people=m.people;host=people[0].id;
      if(m.phase==='lobby')room();
      else select(m.seed,m.left);
    }
    if(m.type==='begin'){people=m.people;begin()}
    if(m.type==='frame' && game)receive(m);
  };
}
function room(){
  if(phase==='play'){
    unlock();clearInterval(timer);cancelAnimationFrame(animation);
    view?.dispose();view=null;game=null;me=null;watch=null;
    $('spectate').hidden=true;$('touch').hidden=false;$('log').replaceChildren();
    $('radar').classList.remove('big');
  }
  show('room');
  set('roomCode',code);set('count',people.length+' / '+CAP);
  set('host',owns()?'Ты ведущий':'Ведущий · '+people[0].name);
  $('list').replaceChildren(...people.map(p=>{
    const span=document.createElement('span');span.textContent=p.name+(p.id===id?' · ты':'');return span;
  }));
  $('mode').value=mode;$('mode').disabled=!owns();
  const need=mode==='duel' && people.length<2;
  const full=team() && people.length===CAP;
  set('fill',need?'Ждём ещё одного участника':full?'Для союза оставь место боту.':mode==='duel'?'Малый круг · без ботов':'Ботов в бою · '+(CAP-people.length));
  $('launch').disabled=!owns()||need||full;
  set('launch',owns()?'Начать бой':'Ждём ведущего');
}
function practice(){
  reset();sound.enable();offline=true;restart='practice';id=host=1;mode='free';
  people=[{name:username(),x:4,z:9,id}];
  select(Math.floor(Math.random()*1e8),6000);
}
function select(value,left){
  deadline=clock()+left;
  if(phase!=='landing'){
    show('landing');seed=value;
    chart=new Chart(build(seed));
    timer=setInterval(countdown,100);
  }
  const user=people.find(p=>p.id===id);
  chart.draw($('island'),team()?people:[],user,mode==='duel'?circle(seed,0,true):null,true);
  set('population',mode==='duel'?'Малый круг · '+people.length+' в бою':'Игроки '+people.length+' · Боты '+(CAP-people.length));
  countdown();
}
function countdown(){
  const left=Math.max(0,Math.ceil((deadline-clock())/1000));
  set('landingHint','До высадки · '+left+' с');
  if(!left && offline)begin();
}
$('island').onclick=e=>{
  const r=$('island').getBoundingClientRect();
  const x=((e.clientX-r.left)/r.width-.5)*333,z=((e.clientY-r.top)/r.height-.5)*333;
  const f=Math.max(1,Math.hypot(x,z)/(mode==='duel'?33:150));
  if(offline){Object.assign(people[0],{x:x/f,z:z/f});select(seed,deadline-clock())}
  else send({type:'land',x:x/f,z:z/f});
};
function size(){
  if(!view)return;
  const r=$('play').getBoundingClientRect();
  labels.canvas.width=r.width;labels.canvas.height=r.height;
  view.resize();
}
new ResizeObserver(size).observe($('stage'));
function begin(){
  clearInterval(timer);show('play');clear();
  $('guide').close();$('party').close();
  game=new Battle(seed,people,mode);
  me=game.players[people.findIndex(p=>p.id===id)];watch=me;
  aim.yaw=me.a;aim.pitch=.16;
  try{view=new View($('game'),game.world,seed)}
  catch(e){console.error(e);error('Не удалось открыть 3D','Для игры нужен WebGL 2. Проверь аппаратное ускорение браузера.');return}
  size();
  deathTime=null;stopped=false;oldRing=0;
  $('spectate').hidden=true;$('touch').hidden=false;
  lastTick=clock();lastInput=0;lastDraw=lastTick;mapTime=0;
  sound.cue('land');note('Направляй крылья к добыче',3400);
  loop();
}
function receive(m){
  const b=game;
  b.clock=m.t/100;b.alive=m.alive;b.done=!!m.done;b.ring=circle(seed,b.clock,mode==='duel');
  for(const [i,x,z,a,hp,armor,weapon,guard,dash,kills,place,ammo,pots,blade,energy,heal,cool] of m.actors){
    const p=b.players[i];
    if(p===me && !dash && Math.hypot(x/100-p.x,z/100-p.z)<2.4){
      p.x+=(x/100-p.x)*.36;p.z+=(z/100-p.z)*.36;
    }else{p.x=x/100;p.z=z/100}
    Object.assign(p,{a:a/1000,hp,armor,weapon,guard,dash,kills,place,ammo,pots,blade,energy,heal:heal/100,cool:cool/100,bow:ammo>0});
  }
  events(m.events);
  updateStatus();
}
function note(text,ms=1550){set('message',text);messageUntil=clock()+ms}
function events(list){
  for(const [kind,i,n,v,flag] of list){
    const p=game.players[i],q=game.players[n];
    const d=dist(watch,p), volume=1-Math.min(1,d/22);
    if(kind==='pick'){
      game.loot[n]=null;
      if(p===me){note('Подобрано · '+items[v]+(v===1?'   [2]':''));sound.cue('pick')}
    }else if(kind==='heal' && p===me){note('Здоровье восстановлено');sound.cue('pick')}
    else if(kind==='swing' && d<62){
      view.swing(p,n,game.players[v]);
      if(volume)sound.cue(n===1?'bow':'sword',volume);
    }else if(kind==='hit'){
      if(d<48)view.hit(p,flag);
      if(volume || q===me)sound.cue(flag?'clang':'hit',q===me?1:volume);
      if(q===me){set('damage',flag?'Блок':'−'+v);damageUntil=clock()+300}
      if(p===me){hurtUntil=clock()+260;attackDirection=bearing(p,q)}
    }else if(kind==='death'){
      game.loot[v.id]=v;
      const line=document.createElement('div');
      line.textContent=(q?q.name:'Кольцо')+'  ⚔  '+p.name;
      $('log').prepend(line);
      while($('log').children.length>4)$('log').lastChild.remove();
      setTimeout(()=>line.remove(),4800);
      if(q===me)note('Побеждён · '+p.name);
      if(p===me){deathTime=game.clock;unlock()}
    }
  }
}
function updateStatus(){
  if(!me.hp && watch===me && !game.done){
    results();
  }else if(game.done && !stopped){
    stopped=true;results();
  }
  if(!watch.hp && watch!==me && !game.done)next();
}
function results(){
  const ready=game.done || !game.players.some(p=>!p.bot && p.hp);
  if(!$('result').hidden && !game.done && !ready)return;
  if($('result').hidden){unlock();$('guide').close()}
  const win=me.place===1 || (game.done && team() && game.players.some(p=>!p.bot && p.hp));
  set('title',win?'Корона твоя':me.hp?'Бой окончен':'Ты пал в бою');
  set('rank',win && team()?'Победа отряда':me.place+' место из '+game.players.length);
  const t=Math.floor(deathTime??game.clock);
  set('score','Побеждено · '+me.kills+'　 Время · '+Math.floor(t/60)+':'+String(t%60).padStart(2,'0'));
  $('watch').hidden=game.done;
  $('again').hidden=false;
  $('again').disabled=!!code && (!ready || !owns());
  set('again',!code?'Ещё бой':ready?owns()?'Снова в комнату':'Ждём ведущего':'Бой продолжается');
  $('result').hidden=false;
}
$('again').onclick=()=>{if(code)send({type:'again'});else if(restart==='practice')practice();else connect('quick')};
function next(){
  const alive=game.players.filter(p=>p.hp);
  if(!alive.length)return;
  watch=alive[(alive.indexOf(watch)+1)%alive.length];
  aim.yaw=watch.a;
  note('Наблюдение · '+watch.name);
}
$('watch').onclick=()=>{
  $('result').hidden=true;$('spectate').hidden=false;$('touch').hidden=true;
  next();
};
$('nextCam').onclick=next;
let lastDraw,lastInput,mapTime;
function loop(){
  if(!game || phase!=='play')return;
  const now=clock(),dt=clamp((now-lastDraw)/1000,0,.1);
  lastDraw=now;
  const transmit=now-lastInput>=46;
  const c=read(dt,transmit);
  if(transmit){
    lastInput=now;
    if(me.hp && !game.done){
      if(offline)me.control=input(c);
      else send(c);
    }
  }
  if(offline){
    lastTick=Math.max(now-250,lastTick);
    while(now-lastTick>=DT*1000 && !game.done){
      lastTick+=DT*1000;game.tick();
    }
    events(game.events.splice(0));updateStatus();
  }else if(me.hp && !game.done){
    const speed=game.clock<FALL?7:me.guard?2.65:c.sprint&&me.energy>0?7.9:5.25;
    const f=speed*dt/Math.max(1,Math.hypot(c.x,c.z));
    move(game.world,me,c.x*f,c.z*f);
  }
  if(me.hp && game.clock>FALL && (c.x||c.z) && now-lastStep>(c.sprint?260:390)){
    sound.cue('step');lastStep=now;
  }
  if(watch!==me)aim.yaw+=wrap(watch.a-aim.yaw)*Math.min(1,dt*6);
  if(watch.hp && $('result').hidden){
    view.render(game,watch,aim.yaw,aim.pitch,dt,watch.weapon===1 && c.guard,labels);
    hud(now);
  }
  if(!game.done)animation=requestAnimationFrame(loop);
}
function hud(now){
  const p=watch,r=game.ring, outside=dist(p,r)>r.r;
  set('alive','В живых '+game.alive);
  set('kills','⚔ '+p.kills);
  set('zone',(r.closing?'Сжатие':'Кольцо')+' · '+r.left+' с');
  if(r.phase!==oldRing && game.clock>=FALL){
    if(oldRing)note('Следующий круг отмечен на карте');
    else{sound.cue('land');note('Добыча подбирается автоматически',2600)}
    oldRing=r.phase;
  }
  if(now>mapTime){
    const radar=$('radar'),big=radar.classList.contains('big');
    chart.draw(radar,team()?game.players.filter(a=>a!==p&&!a.bot):[],{...p,a:aim.yaw},r,false,!big);
    mapTime=now+100;
  }
  const degrees=((Math.round(aim.yaw/TAU*360)%360)+360)%360;
  set('heading',['С','СВ','В','ЮВ','Ю','ЮЗ','З','СЗ','С'][Math.round(degrees/45)]+'　'+degrees+'°');
  if(now>messageUntil)set('message','');
  if(now>damageUntil)set('damage','');
  $('cross').classList.toggle('hit',now<damageUntil);
  $('incoming').hidden=watch!==me || !hurtUntil || now>hurtUntil+480;
  $('incoming').style.rotate=wrap(attackDirection-aim.yaw)+'rad';
  $('vignette').className=now<hurtUntil?'hurt':outside?'burning':'';
  const l=nearest(game.loot,p,6.6);
  const angle=wrap(bearing(p,r)-aim.yaw);
  set('prompt',game.clock<FALL?'Высадка · '+Math.ceil(FALL-game.clock):
    outside?'В круг '+(Math.abs(angle)<.45?'↑':angle>0?'→':'←')+' '+Math.ceil(dist(p,r)-r.r)+' м':
    p.heal?'Лечение…':l?items[l.kind]+' · '+Math.ceil(dist(p,l))+' м':p.guard?p.weapon===1?'Прицел':'Блок':'');
  $('armor').style.width=p.armor/75*100+'%';$('hp').style.width=p.hp+'%';$('energy').style.width=p.energy+'%';
  set('life',Math.ceil(p.hp));set('ap',p.armor);
  $('blade').classList.toggle('active',p.weapon!==1);
  $('arrows').classList.toggle('active',p.weapon===1);
  $('arrows').disabled=!p.ammo;$('potionBtn').disabled=!p.pots;
  $('blade').querySelector('b').textContent=p.blade===6?'Королевский':items[p.blade];
  $('arrows').querySelector('b').textContent='Лук · '+p.ammo;
  $('potionBtn').querySelector('b').textContent='Зелье · '+p.pots;
}
window.addEventListener('pagehide',()=>{reset();sound.close()});
window.addEventListener('pageshow',e=>{if(e.persisted)home()});
