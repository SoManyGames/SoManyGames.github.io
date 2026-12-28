// Both the camera and the moving sphere use metres. Travel ends on physical contact.
export const EYE_Z=6, RADIUS=.162, WARD_Z=5.63;
export const nearShield=WARD_Z-RADIUS;
export const contact=EYE_Z-RADIUS;
export const flightZ=(start,progress)=>start+(contact-start)*Math.min(1,progress);

export class Duel {
  constructor(emit,enemy,hero,tutorial=false){
    this.emit=emit;this.enemy=enemy;this.hero=hero;
    this.hp=hero.current??hero.hp;this.life=enemy.hp;
    this.lesson=tutorial?'charge':'';
    this.armor=enemy.kind==='knight'?3:0;
    this.rage=false;
    this.shots=[];
    this.time=this.elapsed=this.casts=this.saves=this.blocks=this.attack=0;
    this.cast=this.hit=this.hurt=this.dead=this.recoil=this.flash=0;
    this.next=.8;
    this.wardLeft=0;
    this.drawingTime=0;
    this.resetHands();
  }
  get ended(){return !this.hp||!this.life}
  get parryWindow(){return 1.28+(this.hero.ring===8?.4:0)}
  get progress(){return this.incoming?.progress||0}
  get charge(){return this.incoming?.charge||0}
  get power(){return this.held/this.hero.spell.delay}
  resetHands(){
    this.pose='other';
    this.held=this.guard=0;
    this.lastFist=this.seen=this.lastThumb=-1;
    this.shield=this.wardLeft>0;
    this.guard=this.shield?1:0;
  }
  skipLesson(){
    this.lesson='';
    if(this.incoming)this.incoming.training=false;
  }
  putDown(){
    this.pose='other';
    this.lastFist=this.seen=this.lastThumb=-1;
    this.held=0;
    if(this.lesson==='release')this.lesson='charge';
  }
  inscribe(rune,center){
    if(this.ended||!['fire','bolt','ward'].includes(rune))return;
    this.putDown();
    if(rune==='ward'){
      this.wardLeft=3;
      this.raisedAt=this.time;
      this.shield=true;
      this.emit('shield',{rune,center});
    }else{
      this.shoot(1,false,rune,center);
      if(this.lesson==='charge'){
        this.lesson='guard';
        this.next=.32;
      }
    }
  }
  read(hands,dt){
    if(hands!==undefined) {
      // Only poses matter. A resting second hand cannot override a shield.
      const pose=['thumb','fist','open'].find(p=>hands.some(h=>h.pose===p));
      if(pose){this.seen=this.time;this.pose=pose}
    }
    if(this.time-this.seen>.115)this.pose='other';
    if(this.pose==='thumb')this.lastThumb=this.time;
    const raised=this.time-this.lastThumb<.13;
    if(raised&&!this.shield){this.raisedAt=this.time;this.emit('shield')}
    this.shield=raised||this.wardLeft>0;
    this.guard=Math.max(0,Math.min(1,this.guard+dt*(this.shield?10:-7)));
    if(this.lesson==='guard'||this.lesson==='return'||raised){
      this.held=0;
      return;
    }
    if(this.pose==='fist'){
      const old=this.held;
      this.held=Math.min(this.hero.spell.delay,this.held+dt);
      this.lastFist=this.time;
      if(old<.12&&this.held>=.12)this.emit('charge');
      if(this.lesson==='charge' && this.power>=.76)this.lesson='release';
    }else if(this.time-this.lastFist>.42||this.pose==='open'){
      if(this.pose==='open'&&this.held>=.12&&this.lesson!=='charge'){
        this.shoot(this.power,false);
        if(this.lesson==='release')this.lesson='guard';
      }
      this.held=0;
      if(this.lesson==='release')this.lesson='charge';
    }
  }
  shoot(power,reflected,rune,center){
    const duration=reflected?.47:rune==='bolt'?.19:rune==='fire'?.49:this.hero.spell.id===14?.24:.42;
    const s={progress:0,power,reflected,rune,center,duration};
    this.shots.push(s);
    if(reflected){this.saves++;this.flash=1}
    else {this.casts++;this.recoil=1}
    this.emit(reflected?'parry':'cast',s);
  }
  strike(s){
    const {damage,spell,ring}=this.hero;
    let amount;
    if(s.reflected){
      amount=damage*1.65*(this.hero.reflect??1)*(ring===9?1.5:1);
      if(ring===7)this.hp=Math.min(this.hero.hp,this.hp+6);
    }else if(s.rune){
      amount=damage*(s.rune==='fire'?1.85:1.15);
    }else{
      amount=damage*(.14+.86*s.power**1.45)*(spell.id===14?1.2:1);
      if(spell.id===15)amount*=1+s.power;
    }
    if(this.armor){
      this.armor=s.reflected?0:Math.max(0,this.armor-s.power);
      if(this.armor<.01){this.armor=0;this.emit('break')}
      else if(s.rune?s.rune!=='bolt':spell.id!==14)amount*=.23;
    }
    amount=Math.max(1,Math.round(amount));
    this.life=Math.max(0,this.life-amount);
    if(this.hero.drain)this.hp=Math.min(this.hero.hp,this.hp+this.hero.drain);
    this.hit=1;
    this.emit('hit',{damage:amount,reflected:s.reflected,rune:s.rune});
    if(this.life>0 && this.life<=this.enemy.hp*.5 && !this.rage && this.enemy.index>0){
      this.rage=true;
      if(this.enemy.index>=3){this.armor=3;this.emit('armor')}
    }
  }
  defend(dt){
    if(!this.incoming && this.elapsed>=this.next){
      const fast=this.enemy.elite&&this.attack%2===1;
      const lance=this.enemy.kind==='warden'&&this.attack%2===1;
      this.incoming={charge:0,progress:0,training:this.lesson==='guard',lance,
        duration:this.enemy.fly*(fast||lance?.8:1)*(this.hero.spell.id===13?1/.7:1)};
    }
    const b=this.incoming;
    if(!b)return;
    if(b.charge<1){
      b.charge=Math.min(1,b.charge+dt/(this.rage?.76:1.04));
      if(b.charge===1){
        this.cast=1;
        this.emit('incoming',b);
      }
      return;
    }
    // Render the last near-camera frame even at low frame rates.
    if(b.progress<1){
      b.progress=Math.min(1,b.progress+dt/b.duration);
      if(b.training && b.progress>=.70 && !this.shield)b.progress=.70;
      if(!this.shield || flightZ(b.z0??0,b.progress)<nearShield)return;
    }
    if(this.shield){
      const timing=b.duration*(1-b.progress)+this.time-this.raisedAt;
      if(b.training||this.wardLeft>0||timing<this.parryWindow){
        this.shoot(1,true);
        if(b.training)this.lesson='return';
      }else{
        this.flash=1;this.blocks++;this.emit('block');
      }
    }else{
      this.hp=Math.max(0,this.hp-this.enemy.dmg);
      this.hurt=1;
      this.emit('hurt',{damage:this.enemy.dmg});
    }
    this.incoming=null;
    this.attack++;
    this.next=this.elapsed+this.enemy.wait*(this.rage?.64:1);
  }
  update(dt,hands,drawing=false){
    this.time+=dt;
    for(const [key,duration] of [['hit',.35],['cast',.4],['hurt',.49],['recoil',.36],['flash',.48]]){
      this[key]=Math.max(0,this[key]-dt/duration);
    }
    if(this.ended){
      if(!this.life)this.dead=Math.min(1,this.dead+dt);
      return;
    }
    this.wardLeft=Math.max(0,this.wardLeft-dt);
    this.drawingTime=drawing?this.drawingTime+dt:0;
    if(drawing)this.putDown();
    this.read(drawing?[]:hands,dt);
    if(!this.casts)return;
    // Give the hand time to trace a sign. A stationary pinch cannot freeze an attack.
    const enemyStep=drawing&&this.drawingTime<2.2?dt*.35:dt;
    this.elapsed+=enemyStep;
    for(const shot of this.shots){
      shot.progress+=dt/shot.duration;
      if(shot.progress>=1&&this.life){
        this.strike(shot);
        if(this.lesson==='return'&&shot.reflected){this.lesson='';this.emit('learned')}
      }
    }
    this.shots=this.shots.filter(s=>s.progress<1);
    if(this.life)this.defend(enemyStep);
    if(this.ended){
      this.incoming=null;this.shots.length=0;this.resetHands();
      this.emit(this.life?'lose':'win');
    }
  }
}
