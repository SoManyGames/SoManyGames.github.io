import { preview, strandPoint } from './mirror.js?v=1';
import { bare, initial, challenges, shades, surprise } from './looks.js?v=1';
import { paintBrow } from './makeup.js?v=1';

const $=id=>document.getElementById(id);
const tabs={hair:'Волосы',brow:'Брови',lash:'Ресницы',lip:'Губы',skin:'Кожа'};
const styles={
  hair:['Свои','Локоны','Каре','Пучки','Кудри'],
  brow:['Свои','Мягкие','Прямые','Излом','Рисовать'],
  lash:['Свои','Лёгкие','Кошачьи','Объём']
};
const labels={
  hair:['Причёска','Цвет волос'],brow:['Форма бровей','Цвет бровей'],lash:['Ресницы','Цвет туши'],
  lip:['Финиш','Помада'],skin:['','Тон кожи']
};
const finishes={satin:'Сатин',gloss:'Блеск',matte:'Матовая'};
const history=[];
let tab='hair',look=initial,level=0,brushing=false,dye=shades.hairColor[6][1];
try {
  const saved=Number(localStorage.getItem('glam-awards'));
  if(Number.isInteger(saved) && saved>=0 && saved<=challenges.length)level=saved;
} catch {}

const svg=path=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
const none=svg('M6 6l12 12M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0');
const pen=svg('m4 16 12-12a2.8 2.8 0 0 1 4 4L8 20l-5 1zM14 6l4 4M4 16l4 4');
const trash=svg('M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15m-8 4v7m4-7v7');
const check=svg('m4 12 5 5L20 6');
const pressed=value=>'aria-pressed="'+Boolean(value)+'"';

function thumb(kind,i) {
  if(!i)return none;
  if(kind==='hair')return '<img src="wig'+i+'.webp" alt="">';
  if(kind==='brow')return i===4 ? pen : '<canvas width="150" height="50"></canvas>';
  let path='M8 32Q53 41 92 17';
  for(let n=0;n<9+i*5;n++) {
    const t=n/(8+i*5),x=8+84*t,y=32+18*t-33*t*t;
    const dx=(t-.45)*12+(i===2?12:2),dy=(10+i*2)*(.72+.5*t);
    path+='M'+x+' '+y+'q'+dx+' -3 '+dx+' '+(-dy)+'q2 11 '+(3-dx)+' '+dy;
  }
  return '<svg viewBox="0 0 110 46" class="lashes"><path d="'+path+'"/></svg>';
}

function range(key,name,min,max,value,unit='%') {
  return '<label class="meter"><span>'+name+'</span><output for="'+key+'">'+value+unit+'</output>'+
    '<input type="range" id="'+key+'" min="'+min+'" max="'+max+'" value="'+value+'" aria-label="'+name+
    '" style="--pct:'+100*(value-min)/(max-min)+'%"></label>';
}

function palette(key) {
  const colors=shades[key];
  const active=brushing ? dye : look[key];
  const chosen=colors.find(([,hex])=>active===hex);
  return '<section class="palette"><h2>'+(brushing?'Цвет пряди':labels[tab][1])+'<small>'+chosen[0]+'</small></h2><div class="colors">'+
    colors.map(([name,hex],i)=>'<button data-shade="'+i+'" title="'+name+'" aria-label="'+name+'" '+pressed(active===hex)+
    ' style="--shade:'+(hex||'white')+'"><i>'+(hex?'':none)+'</i></button>').join('')+'</div></section>';
}

function stylePicker() {
  const buttons=styles[tab].map((name,i)=>'<button data-'+tab+'="'+i+'" '+pressed(look[tab]===i)+
    ' aria-label="'+name+'"><span>'+thumb(tab,i)+'</span>'+name+'</button>');
  return '<section class="styles"><h2>'+labels[tab][0]+'</h2><div class="options">'+buttons.join('')+'</div></section>';
}

function controls() {
  if(tab==='hair')return stylePicker()+palette('hairColor')+
    '<div class="extras">'+range('length','Длина',65,140,Math.round(look.length*100))+
    '<button id="brush" '+pressed(brushing)+'>'+pen+'Пряди</button>'+
    '<button id="ombre" '+pressed(look.ombre)+'><i></i>Омбре</button></div>';
  if(tab==='lip')return palette('lip')+'<section class="finishes"><h2>Финиш</h2><div class="options">'+
    Object.entries(finishes).map(([k,name])=>'<button data-finish="'+k+'" '+pressed(look.finish===k)+'><i></i>'+name+'</button>').join('')+
    '</div></section>'+range('lipSize','Размер губ',-100,100,Math.round(look.lipSize*100));
  if(tab==='skin')return palette('skin')+range('skinAmount','Плотность',0,100,Math.round(look.skinAmount*100));
  if(tab==='lash')return stylePicker()+palette('lashColor');
  const pad=look.brow===4 ? '<div class="sketch"><canvas id="pad" width="600" height="200" aria-label="Нарисуй бровь"></canvas>'+
    '<button id="clear" aria-label="Стереть рисунок" title="Стереть рисунок">'+trash+'</button></div>' : '';
  return stylePicker()+pad+palette('browColor')+range('browSize','Толщина',50,150,Math.round(look.browSize*100));
}

function remember() {
  if(history.length>=50)history.shift();
  history.push(look);
  $('undo').disabled=false;
}

function apply(changes) {
  remember();
  look={...look,...changes};
  update();
}

function select(part) {
  tab=part;
  $('studio').scrollTop=0;
  update();
}

function update() {
  if(tab!=='hair' || !look.hair)brushing=false;
  $('hint').hidden=!brushing;
  $('view').classList.toggle('painting',brushing);
  $('undo').disabled=!history.length;
  for(const node of $('tabs').children)node.setAttribute('aria-pressed',String(node.dataset.tab===tab));
  const editor=$('editor');
  editor.dataset.tab=tab;
  editor.innerHTML=controls();
  if(tab==='brow') {
    editor.querySelectorAll('.options canvas').forEach((canvas,i)=>
      paintBrow(canvas.getContext('2d'),2,0,146,49,{...look,brow:i+1,browSize:1}));
    if($('pad'))setupPad($('pad'));
  }
  updateGoals();
  preview(look);
}

$('tabs').innerHTML=Object.entries(tabs).map(([key,title],i)=>
  '<button data-tab="'+key+'"><i style="background-position:'+i*25+'% center"></i>'+title+'</button>').join('');
function selectTab(e) {
  const button=e.target.closest('button');
  if(button && button.dataset.tab!==tab)select(button.dataset.tab);
}
// Chrome can suppress the click immediately following a touch drag.
$('tabs').onpointerup=e=>{
  if(e.pointerType==='touch' && e.isPrimary)selectTab(e);
};
$('tabs').onclick=selectTab;
$('editor').onclick=e=>{
  const button=e.target.closest('button');
  if(!button)return;
  const {shade,finish}=button.dataset;
  if(button.id==='clear')return apply({strokes:[]});
  if(button.id==='brush') {
    brushing=!brushing;
    if(!look.hair)return apply({hair:1});
    return update();
  }
  if(button.id==='ombre')return apply({ombre:!look.ombre,hair:look.hair||1});
  if(finish)return apply({finish,lip:look.lip||initial.lip});
  if(shade!==undefined) {
    const key=shades[tab] ? tab : tab+'Color';
    const hex=shades[key][Number(shade)][1];
    if(brushing) {
      dye=hex;
      return update();
    }
    if(key===tab)return apply({[key]:hex});
    return apply({[key]:hex,[tab]:look[tab]||1});
  }
  const style=Number(button.dataset[tab]);
  if(tab==='hair' && style!==look.hair)return apply({hair:style,strands:[]});
  if(button.dataset[tab]!==undefined)apply({[tab]:style});
};

const view=$('view');
view.onpointerdown=e=>{
  if(!brushing || !e.isPrimary || e.button!==0)return;
  const point=strandPoint(e);
  if(!point || Math.abs(point.x)>.55 || Math.abs(point.y)>1.05)return;
  view.setPointerCapture(e.pointerId);
  remember();
  const stroke={color:dye,points:[point,point]};
  look={...look,strands:[...look.strands.slice(-31),stroke]};
  $('hint').hidden=true;
  preview(look);
};
view.onpointermove=e=>{
  if(!view.hasPointerCapture(e.pointerId) || !brushing || !look.strands.length)return;
  const point=strandPoint(e);
  if(!point)return;
  const last=look.strands.at(-1);
  const next={color:last.color,points:[...last.points,point]};
  look={...look,strands:[...look.strands.slice(0,-1),next]};
  preview(look);
};

let sliding;
$('editor').oninput=e=>{
  const input=e.target;
  if(input.type!=='range')return;
  if(sliding!==input)remember();
  sliding=input;
  const value=Number(input.value);
  const changes={[input.id]:value/100};
  if(tab==='skin' && !look.skin)changes.skin=shades.skin[3][1];
  if(styles[tab] && !look[tab])changes[tab]=1;
  look={...look,...changes};
  input.style.setProperty('--pct',100*(value-input.min)/(input.max-input.min)+'%');
  input.previousElementSibling.textContent=value+'%';
  if($('pad'))redrawPad($('pad'));
  preview(look);
  updateGoals();
};
$('editor').onchange=()=>{
  const key=sliding?.id;
  sliding=null;
  if(key) {
    const focus=document.activeElement.id===key;
    update();
    if(focus)$(key)?.focus({preventScroll:true});
  }
};
$('undo').onclick=()=>{
  if(history.length)look=history.pop();
  update();
};
$('reset').onclick=()=>apply(bare);
$('random').onclick=()=>{
  brushing=false;
  apply(surprise());
};

function redrawPad(pad) {
  const ctx=pad.getContext('2d');
  ctx.clearRect(0,0,pad.width,pad.height);
  ctx.strokeStyle='#d3a9ba';
  ctx.setLineDash([9,8]);
  ctx.lineWidth=3;
  ctx.beginPath();
  ctx.moveTo(30,140);
  ctx.bezierCurveTo(270,35,435,35,570,138);
  ctx.stroke();
  ctx.setLineDash([]);
  if(!look.strokes.length) {
    ctx.fillStyle='#956178';
    ctx.font='700 36px Manrope, sans-serif';
    ctx.textAlign='center';
    ctx.fillText('Нарисуй бровь',300,143);
  }
  paintBrow(ctx,0,0,pad.width,pad.height,look);
}

function setupPad(pad) {
  let line;
  function paint(e) {
    const rect=pad.getBoundingClientRect();
    const clamp=n=>Math.min(1,Math.max(0,n));
    line.push({x:clamp((e.clientX-rect.x)/rect.width),y:clamp((e.clientY-rect.y)/rect.height)});
    redrawPad(pad);
    preview(look);
    updateGoals();
  }
  pad.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0)return;
    remember();
    line=[];
    look={...look,strokes:[...look.strokes,line]};
    pad.setPointerCapture(e.pointerId);
    paint(e);
  };
  pad.onpointermove=e=>{if(pad.hasPointerCapture(e.pointerId))paint(e)};
  redrawPad(pad);
}

function updateGoals() {
  $('score').textContent=level+'/'+challenges.length;
  const mission=challenges[level];
  const reward=$('reward');
  $('theme').textContent=mission ? mission[0] : 'Все образы собраны!';
  $('goals').replaceChildren();
  if(!mission) {
    reward.hidden=false;
    reward.textContent='Сыграть заново';
    return;
  }
  let ready=true;
  for(const [part,title,test] of mission[1]) {
    const done=Boolean(test(look));
    const goal=document.createElement('button');
    goal.innerHTML='<i>'+(done?check:'')+'</i>'+title;
    goal.classList.toggle('done',done);
    goal.onclick=()=>select(part);
    $('goals').append(goal);
    if(!done)ready=false;
  }
  reward.hidden=!ready;
  reward.textContent='Забрать звезду';
}
$('quests').onclick=()=>{
  $('mission').hidden=!$('mission').hidden;
  $('quests').setAttribute('aria-expanded',String(!$('mission').hidden));
};
$('reward').onclick=()=>{
  level=level===challenges.length ? 0 : level+1;
  try {localStorage.setItem('glam-awards',String(level))} catch {}
  updateGoals();
  $('quests').animate?.([{transform:'scale(1)'},{transform:'scale(1.13)'},{transform:'scale(1)'}],{duration:420});
};
update();
