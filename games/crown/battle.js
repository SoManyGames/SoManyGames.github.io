import {build, clamp, random, TAU, dist, bearing, wrap, move, clearShot, sites} from './world.js?v=1';

export const CAP=50, DT=.05, FALL=4;
export const items=['Меч','Лук','Латы','Зелье','Секира','Стрелы','Клинок короля'];
export const modes={free:'Каждый за себя',team:'Вместе против ботов',duel:'Только игроки'};
const names='Ворон Орин Тис Тристан Дуб Рагнар Флинт Гроза Стриж Бран Роза Аларик Мира Руна Клык Леон Вальд Ивар Артур Кай Сова Зола Вьюга Линн Ада Бьёрн Волк Гарольд Утёс Торн Сокол Эйра Лис Йорик Лёд Лорд Буря Коршун Ночь Олаф Рольф Нокс Остин Ярл Тень Рыцарь Седой Стрела Барон Клин'.split(' ');
export const empty=()=>({x:0,z:0,a:0});
export const cleanName=n=>String(n||'').replace(/[^\p{L}\p{N} _-]/gu,'').trim().slice(0,14)||'Странник';
export function input(data){
  const axis=n=>Number.isFinite(n)?clamp(n,-1,1):0;
  return {x:axis(data.x),z:axis(data.z),a:Number.isFinite(data.a)?wrap(data.a):0,
    attack:!!data.attack,guard:!!data.guard,sprint:!!data.sprint,dash:!!data.dash,
    heal:!!data.heal,swap:!!data.swap,slot:data.slot===1||data.slot===2?data.slot:0};
}
export function circle(seed,time,duel=false){
  const rng=random(seed+710);
  let x=0,z=0,r=duel?37:161, t=Math.max(0,time-FALL),phase=0;
  for(const [rest,span,radius] of (duel?[[12,21,19],[8,22,6],[9,16,0]]:
    [[24,35,111],[12,28,69],[10,25,34],[8,19,13],[6,16,0]])){
    const a=TAU*rng(), d=(r-radius)*.68*rng();
    const nx=x+d*Math.sin(a),nz=z+d*Math.cos(a);
    phase++;
    if(t<rest+span){
      const f=clamp((t-rest)/span,0,1);
      return {x:x+(nx-x)*f,z:z+(nz-z)*f,r:r+(radius-r)*f,nx,nz,radius,phase,closing:t>=rest,
        left:Math.ceil(t<rest?rest-t:rest+span-t)};
    }
    t-=rest+span; x=nx;z=nz;r=radius;
  }
  return {x,z,r:0,nx:x,nz:z,radius:0,phase,closing:true,left:0};
}
export function steer(world,p,c,dt,falling=false,others=[]){
  const speed=falling?7:p.dash>0?16:p.guard?2.65:c.sprint&&p.energy>0?7.9:5.25;
  const f=speed*dt/Math.max(1,Math.hypot(c.x,c.z));
  const dx=p.dash>0?p.dx*speed*dt:c.x*f, dz=p.dash>0?p.dz*speed*dt:c.z*f;
  move(world,p,dx,dz);
  if(falling)return;
  for(const other of others){
    if(other===p || !other.hp || Math.abs(other.x-p.x)>=1.48 || Math.abs(other.z-p.z)>=1.48)continue;
    const gap=dist(p,other);
    if(gap>=1.48)continue;
    const away=gap?bearing(other,p):p.id*2.4;
    move(world,p,Math.sin(away)*(1.48-gap),-Math.cos(away)*(1.48-gap));
  }
}
export function useful(p,k){
  return [false,p.ammo<24,p.armor<70,p.pots<4,p.blade===0,p.bow&&p.ammo<30,p.blade!==6][k];
}
export function nearest(loot,p,range){
  let target;
  for(const l of loot){
    if(!l || Math.abs(l.x-p.x)>range || Math.abs(l.z-p.z)>range || !useful(p,l.kind)) continue;
    const d=dist(l,p);
    if(d<range){range=d;target=l;}
  }
  return target;
}
export class Battle{
  constructor(seed,humans,mode='free'){
    this.seed=seed;
    this.mode=mode;
    this.world=build(seed);
    this.rng=random(seed+871);
    this.loot=this.world.loot.map((l,id)=>({...l,id}));
    this.events=[];
    this.clock=0;
    this.alive=mode==='duel'?humans.length:CAP;
    this.ring=circle(seed,0,mode==='duel');
    const occupied=[];
    this.players=Array.from({length:this.alive},(_,id)=>{
      const human=humans[id], a=id*2.4+seed%10,d=18+127*Math.sqrt(id/CAP);
      let spot=human?this.world.open(human.x,human.z):this.world.open(Math.cos(a)*d,Math.sin(a)*d);
      // Separate overlapping markers. Keep bots away from the initial human landing sites.
      for(let j=1;j<=96 && occupied.some((q,i)=>dist(q,spot)<(human?1.8:i<humans.length?18:12));j++){
        const angle=a+j*2.4;
        const r=human?2.36*Math.sqrt(j):d;
        spot=this.world.open((human?.x??0)+r*Math.sin(angle),(human?.z??0)+r*Math.cos(angle));
      }
      occupied.push(spot);
      return {id,...spot,name:human?cleanName(human.name):names[id],bot:!human,
        a:bearing(spot,{x:0,z:0}),hp:100,energy:100,armor:0,kills:0,bow:mode==='duel',ammo:mode==='duel'?12:0,
        weapon:0,blade:0,pots:1,cool:0,dash:0,dashCD:0,heal:0,guard:false,place:0,
        think:this.rng()*.25,delay:this.rng()*2,walk:0,turn:id%2?1:-1,control:empty()};
    });
  }
  ally(a,b){return this.mode==='team'&&!a.bot&&!b.bot}
  pick(p,l){
    const k=l.kind;
    if(k===1 || k===5){p.bow=true;p.ammo=Math.min(30,p.ammo+(k===1?12:8))}
    if(k===2) p.armor=75;
    if(k===3) p.pots++;
    if(k===4 || k===6){p.blade=k;if(p.weapon!==1)p.weapon=k}
    this.loot[l.id]=null;
    this.events.push(['pick',p.id,l.id,k]);
  }
  damage(p,attacker,amount){
    if(!p.hp) return;
    if(attacker){
      if(p.dash>.04) return;
      const blocked=p.guard && p.weapon!==1 && Math.abs(wrap(bearing(p,attacker)-p.a))<1.38;
      if(blocked){p.energy=Math.max(0,p.energy-19);amount*=.12}
      const absorb=Math.min(p.armor,Math.ceil(amount*.52));
      p.armor-=absorb;
      amount=Math.ceil(amount)-absorb;
      this.events.push(['hit',p.id,attacker.id,amount,blocked]);
      p.heal=0;
    }
    p.hp=Math.max(0,p.hp-amount);
    if(p.hp) return;
    p.place=this.alive--;
    if(attacker) attacker.kills++;
    const kind=p.blade || (p.bow?1:3);
    const l={x:p.x,z:p.z,kind,id:this.loot.length};
    this.loot.push(l);
    this.events.push(['death',p.id,attacker?.id??-1,l]);
  }
  strike(p){
    const bow=p.weapon===1;
    if(bow && !p.ammo){p.weapon=p.blade;return}
    const heavy=p.weapon===4;
    p.cool=(bow?.89:heavy?.95:.63)+(p.bot?.34:0);
    if(bow)p.ammo--;
    let target, score=Infinity;
    for(const other of this.players){
      if(!other.hp || p===other || this.ally(p,other)) continue;
      const d=dist(p,other);
      if(d>(bow?59:heavy?3.9:3.55)) continue;
      const angle=Math.abs(wrap(bearing(p,other)-p.a));
      if(angle>(bow?.022+Math.atan(.89/Math.max(1,d)):1.12)) continue;
      const cost=bow?d+angle*70:d+angle;
      if(cost<score && clearShot(this.world,p,other)){score=cost;target=other}
    }
    this.events.push(['swing',p.id,p.weapon,target?.id??-1]);
    if(target) this.damage(target,p,Math.round((bow?39:heavy?49:p.weapon===6?47:32)*(p.bot?.67:1)));
    if(bow && !p.ammo) p.weapon=p.blade;
  }
  brain(p){
    const c=p.control, ring=this.ring, danger=dist(p,ring)>ring.r-3;
    let enemy, distance=this.clock<70?19:31;
    for(const q of this.players){
      if(!q.hp || p===q || Math.abs(q.x-p.x)>distance || Math.abs(q.z-p.z)>distance)continue;
      const d=dist(p,q);
      if(d<distance){distance=d;enemy=q}
    }
    let goal=ring;
    c.sprint=danger;
    c.guard=c.attack=false;
    if(p.hp<53 && p.pots && distance>9)c.heal=true;
    if(enemy && (!danger || distance<4)){
      goal=enemy;
      const ranged=p.ammo>0 && distance>5;
      p.weapon=ranged?1:p.blade;
      if(this.clock>FALL+1+p.delay && (ranged || distance<3.2)){
        c.guard=!ranged && p.cool>.2 && this.rng()<.45;
        c.attack=!c.guard && (!ranged || this.rng()<.46);
      }
    }else if(!danger){
      if(!p.route || dist(p,p.route)<3 || this.clock>p.route.until){
        const [x,z]=sites[Math.floor(this.rng()*sites.length)];
        p.route={x,z,until:this.clock+12};
      }
      goal=nearest(this.loot,p,17) || (this.ring.r>55?p.route:ring);
    }
    const a=bearing(p,goal);
    c.a=a+(c.attack&&p.weapon===1?(this.rng()-.5)*.24:0);
    if(goal===enemy && distance<2.1){c.x=0;c.z=0;return}
    if(!p.detour || this.clock>p.detour){
      const ahead={x:p.x+2*Math.sin(a),z:p.z-2*Math.cos(a)};
      if(!this.world.clear(ahead.x,ahead.z,.52)){
        p.detour=this.clock+.62;
        p.side=a+p.turn*1.35;
      }
    }
    const heading=p.detour>this.clock?p.side:a;
    c.x=Math.sin(heading);c.z=-Math.cos(heading);
  }
  tick(){
    if(this.done)return;
    const dt=DT;
    this.clock+=dt;
    this.ring=circle(this.seed,this.clock,this.mode==='duel');
    for(const p of this.players){
      if(!p.hp)continue;
      const c=p.control;
      if(this.clock<FALL){
        if(!p.bot){steer(this.world,p,c,dt,true);p.a=c.a}
        continue;
      }
      if(p.bot && (p.think-=dt)<=0){p.think=.18+this.rng()*.14;this.brain(p)}
      p.a=c.a;
      p.cool=Math.max(0,p.cool-dt);
      p.dash=Math.max(0,p.dash-dt);
      p.dashCD=Math.max(0,p.dashCD-dt);
      if(c.swap || c.slot){
        if(p.ammo)p.weapon=c.slot===1?p.blade:c.slot===2?1:p.weapon===1?p.blade:1;
        c.swap=false;c.slot=0;
      }
      if(c.dash && p.energy>=30 && !p.dashCD){
        const d=Math.hypot(c.x,c.z);
        p.dx=d?c.x/d:Math.sin(p.a);p.dz=d?c.z/d:-Math.cos(p.a);
        p.energy-=30;p.dash=.25;p.dashCD=.86;p.heal=0;
      }
      c.dash=false;
      p.guard=c.guard && p.energy>=3 && !p.dash && !p.heal;
      const running=c.sprint && !p.guard && (c.x||c.z);
      p.energy=clamp(p.energy+dt*(p.guard?(p.weapon===1?4:-6):running?-11:15),0,100);
      steer(this.world,p,c,dt,false,this.players);
      if(c.heal && p.pots && p.hp<100 && !p.heal)p.heal=1.25;
      c.heal=false;
      if(p.heal){
        p.heal=Math.max(0,p.heal-dt);
        if(!p.heal){p.pots--;p.hp=Math.min(100,p.hp+48);this.events.push(['heal',p.id])}
      }
      if(c.attack && !p.cool && !p.heal && !p.dash && (!p.guard || p.weapon===1))this.strike(p);
      if((Math.round(this.clock/DT)+p.id)%4===0){
        const l=nearest(this.loot,p,2.25);
        if(l && clearShot(this.world,p,l))this.pick(p,l);
      }
      if(this.alive>1 && (dist(p,this.ring)>this.ring.r || this.ring.r===0))
        this.damage(p,null,dt*(this.ring.r===0?32:2+this.ring.phase*2.35));
    }
    const living=this.players.filter(p=>p.hp);
    if(living.length<=1 || (this.mode==='team' && living.every(p=>!p.bot))){
      this.done=true;
      for(const p of living)p.place=1;
    }
  }
  frame(){
    return {type:'frame',t:Math.round(this.clock*100),alive:this.alive,done:this.done,
      events:this.events.splice(0),
      // Send each dead fighter once. The roster and scenery stay on the client.
      actors:this.players.filter(p=>!p.reported).map(p=>{
        if(!p.hp)p.reported=true;
        return [p.id,Math.round(p.x*100),Math.round(p.z*100),Math.round(p.a*1000),Math.ceil(p.hp),
          p.armor,p.weapon,p.guard?1:0,p.dash?1:0,p.kills,p.place,p.ammo,p.pots,p.blade,
          Math.ceil(p.energy),Math.ceil(p.heal*100),Math.round(p.cool*100)];
      })};
  }
}
