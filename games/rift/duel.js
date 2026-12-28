export const MAX_LIFE = 420;
const powerTime = .78, minTime = .13;
const pattern = [[-1,.54],[1,.59],[-1,.39],[-1,.63],[1,.43],[1,.66],[-1,.48],[1,.54]];

// Simulation coordinates are fractions of the visible, mirrored video.
export class Duel {
  constructor(emit) {
    this.emit = emit;
    this.time = this.elapsed = this.casts = this.saves = 0;
    this.hp = 100;
    this.life = MAX_LIFE;
    this.armor = 0;
    this.rage = false;
    this.hands = new Map();
    this.shots = [];
    this.next = .75;
    this.attack = 0;
    this.cast = this.hit = this.hurt = this.dead = 0;
  }
  get ended() { return !this.hp || !this.life }
  get charge() { return this.incoming?.charge ?? 0 }
  get progress() { return this.incoming?.progress ?? 0 }
  target(aspect) {
    const [side,y] = pattern[this.attack % pattern.length];
    return {x:.5 + side * Math.min(.255,.39/aspect),y};
  }
  guard(aspect) {
    const target=this.target(aspect);
    for (const h of this.hands.values()) {
      if (h.pose === 'open' && Math.hypot((h.x-target.x)*aspect,h.y-target.y) <= .184 * Math.min(1,aspect/.72)) return h;
    }
  }
  resetHands() { this.hands.clear() }
  read(hands) {
    if (hands === undefined) return;
    for (const old of this.hands.values()) {
      if (!hands.some(hand => hand.id === old.id)) old.pose = 'other';
    }
    for (const hand of hands) {
      let state = this.hands.get(hand.id);
      if (!state) {
        state = {held:0, lastFist:-1, cool:0};
        this.hands.set(hand.id, state);
      }
      Object.assign(state, hand, {seen:this.time});
    }
  }
  useHands(dt) {
    for (const h of this.hands.values()) {
      if (this.time - h.seen > .32) {
        this.hands.delete(h.id);
        continue;
      }
      if (h.pose === 'fist' && this.time >= h.cool) {
        h.lastFist = this.time;
        const old = h.held;
        h.held = Math.min(powerTime,h.held + dt);
        if (old < minTime && h.held >= minTime) this.emit('charge', h);
      } else if (this.time - h.lastFist > .3) h.held = 0;
      else if (h.pose === 'open' && h.held > 0) {
        if (h.held >= minTime) {
          this.shoot(h, h.held / powerTime, false);
          h.cool = this.time + .23;
        }
        h.held = 0;
      }
      h.power = h.held / powerTime;
    }
  }
  shoot(from, power, reflected) {
    const shot = {x:from.x, y:from.y, reflected, power, progress:0, duration:reflected ? .46 : .34};
    this.shots.push(shot);
    if (reflected) this.saves++;
    else this.casts++;
    this.emit(reflected ? 'parry' : 'cast', shot);
  }
  strike(shot) {
    let damage = shot.reflected ? 37 : Math.round(4 + 17 * shot.power ** 1.65);
    if (this.armor) {
      this.armor = shot.reflected ? 0 : Math.max(0, this.armor - shot.power);
      if (this.armor < .01) {
        this.armor = 0;
        this.emit('break');
      } else damage = Math.ceil(damage * .2);
    }
    this.life = Math.max(0, this.life - damage);
    this.hit = 1;
    this.emit('hit', {damage, reflected:shot.reflected});
    if (this.life <= MAX_LIFE / 2 && !this.rage && this.life) {
      this.rage = true;
      this.armor = 3;
      this.emit('armor');
    }
  }
  defend(dt, aspect) {
    if (!this.incoming && this.elapsed >= this.next) {
      this.incoming = {charge:0,progress:0};
      this.emit('warning');
    }
    const ball = this.incoming;
    if (!ball) return;
    if (ball.charge < 1) {
      ball.charge = Math.min(1, ball.charge + dt / (this.rage ? .9 : 1.15));
      if (ball.charge === 1) {
        this.cast = 1;
        this.emit('incoming');
      }
      return;
    }
    ball.progress += dt / (this.rage ? .95 : 1.22);
    if (ball.progress < .93) return;
    const target = this.target(aspect);
    const caught = this.guard(aspect);
    if (caught) {
      this.shoot(caught, 1, true);
    } else if (ball.progress >= 1.14) {
      this.hp = Math.max(0,this.hp - 20);
      this.hurt = 1;
      this.emit('hurt', target);
    } else return;
    this.incoming = null;
    this.attack++;
    this.next = this.elapsed + (this.rage ? .75 : 1.3);
  }
  update(dt, hands, aspect) {
    this.time += dt;
    this.hit = Math.max(0,this.hit-dt/.35);
    this.cast = Math.max(0,this.cast-dt/.4);
    this.hurt = Math.max(0,this.hurt-dt/.52);
    if (this.ended) {
      if (!this.life) this.dead = Math.min(1,this.dead + dt);
      return;
    }
    this.read(hands);
    this.useHands(dt);
    if (!this.casts) return; // Give the player time to learn the first gesture.
    this.elapsed += dt;
    for (const shot of this.shots) {
      shot.progress += dt / shot.duration;
      if (shot.progress >= 1 && this.life) this.strike(shot);
    }
    this.shots = this.shots.filter(shot => shot.progress < 1);
    if (this.life) this.defend(dt, aspect);
    if (this.ended) {
      this.incoming = null;
      this.shots.length = 0;
      this.resetHands();
      this.emit(this.life ? 'lose' : 'win');
    }
  }
}
