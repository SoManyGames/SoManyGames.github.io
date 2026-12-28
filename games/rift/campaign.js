// IDs match the icon atlas. Slots stay separate so a spell can be changed without replacing the staff.
export const items = [
  {id:0,slot:'staff',name:'Посох дозора',desc:'Кристалл твоего наставника',price:0},
  {id:1,slot:'staff',name:'Янтарный шип',desc:'+8 к урону',damage:8,price:55},
  {id:2,slot:'staff',name:'Глас бездны',desc:'+16 к урону',damage:16,price:155},
  {id:3,slot:'staff',name:'Светоч',desc:'+25 к урону',damage:25,price:320},
  {id:4,slot:'coat',name:'Плащ дозора',desc:'Твой походный плащ',price:0},
  {id:5,slot:'coat',name:'Латы аббатства',desc:'+45 к здоровью',hp:45,price:75},
  {id:6,slot:'coat',name:'Багряный доспех',desc:'+65 к здоровью, +6 к урону',hp:65,damage:6,price:230},
  {id:7,slot:'ring',name:'Рубин крови',desc:'Возвращает 6 здоровья за отражение',price:100},
  {id:8,slot:'ring',name:'Кольцо зимы',desc:'На 0,4 с больше для отражения',drop:1},
  {id:9,slot:'ring',name:'Знак Вейра',desc:'+50% к урону отражения',drop:4},
  {id:12,slot:'spell',name:'Искра',desc:'Базовый кристалл посоха',delay:.7,color:0x1ce8ec,price:0},
  {id:13,slot:'spell',name:'Копьё льда',desc:'Замедляет снаряды врага на 30%',delay:.8,color:0x6bbaff,price:50},
  {id:14,slot:'spell',name:'Разряд',chargeOnly:true,desc:'Пробивает броню. +20% к урону',delay:.77,color:0xc780ff,price:115},
  {id:15,slot:'spell',name:'Метеор',chargeOnly:true,desc:'Полный заряд за 1,1 с. Двойной урон',delay:1.1,color:0xff7c26,price:185}
];
export const item = id => items.find(entry=>entry.id===id);
export const stages = [
  {name:'Чумная крыса',kind:'rat',area:'Туманный лес',hp:145,dmg:17,fly:1.76,wait:1.56,prize:65,
   story:'По следу пепла Рен вышел к опушке. Первый зверь уже почуял его.',
   tip:'Когда шар полетит к тебе, нарисуй круг. Щит вернёт его врагу.'},
  {name:'Крысиный король',kind:'rat',elite:true,area:'Королевская чаща',hp:245,dmg:21,fly:1.47,wait:1.25,prize:90,
   story:'Под короной зверя блестит кольцо. Такие носили ученики Вейра.',
   tip:'Второй плевок летит быстрее. Следи за огненным следом.'},
  {name:'Полый рыцарь',kind:'knight',area:'Зал обетов',hp:370,dmg:24,fly:1.37,wait:1.22,prize:115,
   story:'Доспехи твоих братьев пусты. Их держит на ногах магия Вейра.',
   tip:'Отражение разбивает броню. Молния проходит сквозь неё.'},
  {name:'Капитан пепла',kind:'knight',elite:true,area:'Чёрный неф',hp:530,dmg:31,fly:1.25,wait:1.03,prize:160,
   story:'Капитан поклялся не пропускать живых. Даже после смерти он верен приказу.',
   tip:'После потери половины здоровья капитан снова поднимает броню.'},
  {name:'Вейр',kind:'warden',area:'Алтарь разлома',hp:790,dmg:36,fly:1.14,wait:1.02,prize:250,
   story:'«Ты пришёл за светом, Рен? Тогда попробуй удержать его». Вейр поднимает руку.',
   tip:'Вейр чередует шары и быстрые алые копья. В ярости он колдует чаще.'}
];
export const slots = ['staff','coat','ring','spell'];
export const saveKey='smg-rift-hero-v1';
export function profile(data,now=Date.now()){
  const hero={gold:0,xp:0,cleared:0,rank:0,owned:[0,4,12],staff:0,coat:4,ring:null,spell:12,
    intro:false,learned:false,chest:0,since:now};
  if(!data || typeof data!=='object')return hero;
  for(const key of ['gold','xp','cleared','rank','since']){
    if(Number.isSafeInteger(data[key]) && data[key]>=0)hero[key]=data[key];
  }
  hero.since=Math.min(hero.since,now);
  if(Number.isFinite(data.chest)&&data.chest>=0)hero.chest=data.chest;
  for(const entry of items) {
    if(Array.isArray(data.owned)&&data.owned.includes(entry.id)&&!hero.owned.includes(entry.id))hero.owned.push(entry.id);
    if(data[entry.slot]===entry.id&&hero.owned.includes(entry.id))hero[entry.slot]=entry.id;
  }
  hero.intro=!!data.intro; hero.learned=!!data.learned;
  return hero;
}
export function stats(h){
  const level=1+Math.floor(h.xp/100);
  const equipment=slots.map(key=>item(h[key]));
  const bonus=key=>equipment.reduce((sum,p)=>sum+(p?.[key]||0),0);
  return {level,damage:20+(level-1)*3+bonus('damage')+h.rank*4,
    hp:100+8*(level-1)+bonus('hp'),spell:item(h.spell),ring:h.ring,staff:h.staff};
}
export function encounter(n){
  const round=Math.floor(n/stages.length), index=n%stages.length, base=stages[index];
  return {...base,round,index,n,hp:Math.round(base.hp*(1+round*.43)+round*290),
    dmg:base.dmg+8*round,prize:base.prize+round*42};
}
export function equip(h,id){
  const entry=item(id);
  if(!entry)return false;
  if(!h.owned.includes(id)){
    if(entry.price===undefined || h.gold<entry.price)return false;
    h.gold-=entry.price;
    h.owned.push(id);
  }
  h[entry.slot]=id;
  return true;
}
export const forgeCost=h=>35+20*h.rank;
export function forge(h){
  if(h.gold<forgeCost(h))return false;
  h.gold-=forgeCost(h);h.rank++;
  return true;
}
// The camp gathers coins at the old rate until a new stage has been cleared.
export const rate=h=>h.cleared ? 36+24*h.cleared : 0;
export function balance(h,now=Date.now()){
  const hourly=rate(h);
  return Math.min(hourly*8,h.chest+Math.max(0,now-h.since)*hourly/3600000);
}
export function collect(h,now=Date.now()){
  const coins=balance(h,now),whole=Math.floor(coins);
  h.gold+=whole; h.chest=coins-whole; h.since=now;
  return whole;
}
export function reward(h,enemy,now=Date.now()){
  const first=enemy.n===h.cleared;
  const gold=first?enemy.prize:Math.ceil(enemy.prize*.45);
  const xp=first?100:30;
  if(first){
    h.chest=balance(h,now);
    h.since=now;
    h.cleared++;
  }
  const drop=items.find(entry=>entry.drop===enemy.n&&!h.owned.includes(entry.id));
  if(drop){h.owned.push(drop.id);if(h.ring===null)h.ring=drop.id}
  h.gold+=gold;h.xp+=xp;
  return {first,gold,xp,drop};
}
