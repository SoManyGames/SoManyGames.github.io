import { classify } from '../pautina/gesture.js';

export const names = { rock: 'Камень', scissors: 'Ножницы', paper: 'Бумага' };
const signs = Object.keys(names);
const beats = { rock: 'scissors', scissors: 'paper', paper: 'rock' };
export const rivals = ['Искра', 'Блиц', 'Турбо', 'Луна', 'Пикс', 'Гром'];
export const beatMs = 1300;
export const revealMs = 500;
export const roundResultMs = 1000;
export const matchResultMs = 6000;

const tips = { rock: [], scissors: [8, 12], paper: [4, 8, 12, 16, 20], other: [] };
export function handDots(points, sign) {
  if (!points || !sign) return [];
  // Give the wrist extra weight so the marker stays below the row of knuckles.
  const palm = {x: points[0].x / 3, y: points[0].y / 3};
  for (const index of [5, 9, 13, 17]) {
    palm.x += points[index].x / 6;
    palm.y += points[index].y / 6;
  }
  return [palm, ...tips[sign].map(index => points[index])];
}

export function readHand(world) {
  if (!world) return null;
  // Compare individual fingers, not just the number raised. Ignore thumb position.
  const [index, middle, ring, little] = classify(world).fingers;
  if (index === 1 && middle === 1) {
    if (ring === 1 && little === 1) return 'paper';
    if (ring === -1 && little === -1) return 'scissors';
  }
  if (index === -1 && middle === -1 && ring === -1 && little === -1) return 'rock';
  return 'other';
}

export function outcome(player, bot) {
  if (player === bot) return 'draw';
  return beats[player] === bot ? 'win' : 'lose';
}

export class Match {
  you = 0;
  bot = 0;
  round = 1;
  phase = 'waiting';
  get over() { return this.you === 3 || this.bot === 3 }
  get points() { return this.over ? 5 + this.you * 10 + (this.you === 3 ? 15 : 0) : 0 }

  wait() {
    this.phase = 'waiting';
    this.hand = null;
    this.last = -Infinity;
    this.since = null;
    this.ready = null;
  }

  // An absent frame (undefined) is different from a fresh frame without a hand (null).
  observe(now, hand) {
    if (now - this.last > 320) {
      this.hand = null;
      this.ready = this.since = null;
    }
    if (hand !== undefined) {
      if (hand !== this.hand || !hand) this.since = null;
      this.hand = hand;
      this.last = now;
    }
  }

  captured(now, hand) {
    if (now - this.at < 400 || !signs.includes(hand)) return false;
    this.since ??= now;
    return now - this.since >= 150;
  }

  step(now, hand) {
    if (this.over || this.phase === 'reveal') return;
    if (this.phase === 'retry') {
      if (now - this.at < 1250) return;
      this.wait();
    }
    this.observe(now, hand);
    if (this.phase === 'waiting') {
      if (!this.hand) this.ready = null;
      else this.ready ??= now;
      // Only the first round needs a settling period. Later rounds already have the recap.
      if (hand && (this.round > 1 || now - this.ready >= 500)) {
        this.choice = signs[Math.floor(Math.random() * signs.length)];
        this.phase = 'count';
        this.beat = 1;
        this.at = now;
      }
      return;
    }
    if (this.beat < 3) {
      if (now - this.at >= beatMs) {
        this.beat++;
        this.at = now;
      }
      return;
    }
    // Let the player open their fist on «фа». Never score a pose from an earlier beat.
    if (now - this.at >= 2300) {
      this.phase = 'retry';
      this.at = now;
      this.hand = null;
    } else if (this.captured(now, hand)) {
      this.result = outcome(hand, this.choice);
      if (this.result === 'win') this.you++;
      if (this.result === 'lose') this.bot++;
      this.phase = 'reveal';
      this.at = now;
    }
  }

  next() {
    if (this.phase !== 'reveal' || this.over) return;
    this.round++;
    this.wait();
  }
}
