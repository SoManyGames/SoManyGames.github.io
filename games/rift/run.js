import {encounter,stats,reward,stages} from './campaign.js?v=2';

export const gifts=[
  {name:'Сердце огня',desc:'+12 к урону'},
  {name:'Роза льда',desc:'+30 к запасу здоровья'},
  {name:'Пески времени',chargeOnly:true,desc:'Заряд на 25% быстрее'},
  {name:'Зеркало душ',desc:'+70% к урону отражения'},
  {name:'Крыло ночи',desc:'Удар лечит на 4 здоровья'},
  {name:'Глаз льва',desc:'+50% золота за победу'}
];
const places={
  forest:['Туманный лес','Королевская чаща'],
  crypt:['','Звериный лаз','Зал усопших','Костяной склеп'],
  abbey:['','','Зал обетов','Чёрный неф','Алтарь разлома']
};

export function begin(h){
  const round=Math.floor(h.cleared/stages.length);
  return {n:round*stages.length,place:'forest',gifts:[],risk:false,bag:0,wounds:0};
}

export function opponent(run){
  const e=encounter(run.n);
  e.place=run.place;
  e.area=places[run.place][e.index];
  if(run.risk){
    e.dmg=Math.ceil(e.dmg*1.35);
    e.prize=Math.ceil(e.prize*1.6);
  }
  if(run.gifts.includes(5))e.prize=Math.ceil(e.prize*1.5);
  return e;
}

export function build(h,run){
  const b=stats(h),has=id=>run.gifts.includes(id);
  if(has(0))b.damage+=12;
  if(has(1))b.hp+=30;
  if(has(2))b.spell={...b.spell,delay:b.spell.delay*.75};
  if(has(3))b.reflect=1.7;
  if(has(4))b.drain=4;
  b.current=Math.max(1,b.hp-run.wounds);
  return b;
}

export function loot(h,run,d){
  const prize=reward(h,d.enemy);
  // Experience and unique finds are permanent. Gold remains at risk between rooms.
  h.gold-=prize.gold;
  run.bag+=prize.gold;
  run.wounds=d.hero.hp-d.hp;
  return prize;
}

export function paths(run,random=Math.random){
  const n=run.n+1,index=n%stages.length;
  const pool=gifts.map((_,i)=>i).filter(i=>!gifts[i].chargeOnly&&!run.gifts.includes(i));
  const options=[[],['crypt','forest'],['crypt','crypt'],['abbey','crypt'],['abbey','abbey']][index];
  return options.map((place,i)=>{
    const id=pool.splice(Math.floor(random()*pool.length),1)[0];
    return {...run,gifts:[...run.gifts,id],n,place,risk:i===1};
  });
}

export function bank(h,run,lost=false){
  const amount=lost?Math.floor(run.bag/2):run.bag;
  h.gold+=amount;run.bag=0;
  return amount;
}
