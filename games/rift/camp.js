import {items,stages,stats,equip,forgeCost,forge,balance,rate,collect} from './campaign.js?v=2';
import {gifts,opponent} from './run.js?v=2';

const $=id=>document.getElementById(id);
const icon=id=>'<i class="art" style="background-position:'+id%4*100/3+'% '+Math.floor(id/4)*100/3+'%"></i>';
const coin=n=>'<strong class="gold">'+icon(11)+n+'</strong>';
const sections=['Поход','Снаряжение','Заклинания'];
const roman=['I','II','III','IV','V'];
export function makeCamp(h,save,embark,switchCamera){
  const node=$('camp');
  let tab=0,timer,camera;
  const refresh=()=>{
    if(tab!==0||node.hidden)return;
    const gold=Math.floor(balance(h));
    $('collect').disabled=!gold;
    $('collect').innerHTML=gold?'Забрать '+coin(gold):'Пусто';
  };
  function inventory(spells){
    const row=entry=>{
      const active=h[entry.slot]===entry.id,owned=h.owned.includes(entry.id);
      const locked=!owned&&entry.drop!=null;
      const label=entry.chargeOnly?(owned?'В коллекции':'Закрыто'):active?'Выбрано':owned?'Выбрать':locked?stages[entry.drop].name:coin(entry.price);
      const disabled=entry.chargeOnly||active||locked||(!owned&&h.gold<entry.price);
      const desc=entry.chargeOnly?'Временно недоступно для рун':entry.desc;
      return '<button class="item'+(active?' active':'')+'" data-buy="'+entry.id+'" '+(disabled?'disabled':'')+'>'+
        icon(entry.id)+'<span><b>'+entry.name+'</b><small>'+desc+'</small></span><em>'+label+'</em></button>';
    };
    return '<div class="store">'+items.filter(e=>(e.slot==='spell')===spells).map(row).join('')+'</div>';
  }
  function home(){
    return '<div class="expedition"><small>Круг '+(Math.floor(h.cleared/5)+1)+' · Пять залов</small>'+
      '<h2>Подземелья Вейра</h2><p>Побеждай чудовищ и собирай дары. Уйди с золотом вовремя или рискни добраться до алтаря.</p>'+
      '<div class="rooms">'+roman.map((n,i)=>'<span class="'+(i<h.cleared%5?'done':'')+'">'+n+'</span>').join('')+'</div>'+
      '<button class="primary" data-go>В поход</button></div>'+
      '<div class="chest">'+icon(10)+'<div><b>Сундук дозора</b><small>'+(h.cleared?rate(h)+' монет в час · до 8 ч':'Откроется после первой победы')+'</small></div><button id="collect" data-collect></button></div>';
  }
  function draw(msg=''){
    const b=stats(h),top=node.querySelector('.store')?.scrollTop||0;
    node.innerHTML='<div class="book"><header><div><small>Лагерь дозора</small><h2>Рен <span>· Ур. '+b.level+'</span></h2></div>'+
      coin(h.gold)+'</header><div class="attributes"><span>'+b.hp+' здоровья</span><span>'+b.damage+' урона</span><span>'+h.xp%100+' / 100 опыта</span></div>'+
      '<div class="tabs">'+sections.map((text,i)=>'<button data-tab="'+i+'" aria-pressed="'+(i===tab)+'">'+text+'</button>').join('')+'</div>'+
      (tab===0?home():inventory(tab===2))+
      (tab===1?'<button class="forge" data-forge '+(h.gold<forgeCost(h)?'disabled':'')+'>Кузница · +4 к урону '+coin(forgeCost(h))+'</button>':'')+
      '<output role="status">'+msg+'</output><footer>'+
      '<button data-mode>'+(camera?'Камера':'Без камеры')+' ⇄</button><button data-lesson>Пройти обучение</button></footer></div>';
    if(tab)node.querySelector('.store').scrollTop=top;
    refresh();
  }
  function close(){clearInterval(timer);node.hidden=true}
  node.onclick=e=>{
    const button=e.target.closest('button');
    if(!button||button.disabled)return;
    const action=button.dataset;
    if('go' in action||'lesson' in action){
      close();embark('lesson' in action);return;
    }
    let text='';
    if('tab' in action)tab=Number(action.tab);
    if('mode' in action){camera=!camera;switchCamera(camera)}
    if('buy' in action&&equip(h,Number(action.buy))){
      const entry=items.find(a=>a.id===Number(action.buy));
      text='Выбрано · '+entry.name;
    }
    if('forge' in action&&forge(h))text='Урон всех посохов вырос на 4';
    if('collect' in action)text='Получено монет · '+collect(h);
    save();draw(text);
  };
  return {close,show(useCamera,msg){
    close();node.hidden=false;camera=useCamera;tab=0;
    draw(msg);timer=setInterval(refresh,2000);
  }};
}

export function fork(run,options,prize,hp,choose,leave){
  $('floor').textContent='Зал '+roman[run.n%5]+' / V   ·   Победа';
  $('purse').innerHTML=coin(run.bag)+'<span>+'+prize.xp+' опыта</span><span>'+hp+' здоровья</span>'+
    (prize.drop?'<span>Найдено · '+prize.drop.name+'</span>':'');
  $('paths').innerHTML=options.map((next,i)=>{
    const id=next.gifts.at(-1),gift=gifts[id],foe=opponent(next);
    return '<button class="relic" data-choice="'+i+'"><i style="background-position:'+id%3*50+'% '+Math.floor(id/3)*100+
      '%"></i><b>'+gift.name+'</b><strong>'+gift.desc+'</strong><span>'+foe.area+'</span><small>'+
      (next.risk?'+35% урона врага · +60% золота':'Обычный путь')+'</small></button>';
  }).join('');
  $('paths').onclick=e=>{
    const card=e.target.closest('button');
    if(card)choose(options[Number(card.dataset.choice)]);
  };
  $('leave').innerHTML='В лагерь с добычей '+coin(run.bag);
  $('leave').onclick=leave;
  $('fork').hidden=false;
}
