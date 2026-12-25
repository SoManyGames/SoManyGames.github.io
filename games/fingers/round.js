import { classify } from '../pautina/gesture.js';

export const TOTAL = 10;
const random = max => Math.floor(Math.random() * max);
const take = (list, count = list.length) => list.splice(random(count), 1)[0];

export function questions() {
  // Start with two one-handed answers. No repeated gesture across questions.
  const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const answers = [take(numbers, 4), take(numbers, 4)];
  while (numbers.length) answers.push(take(numbers));
  return answers.map((answer, i) => {
    const plus = answer > 1 && (i === 0 || random(2) === 0);
    const right = 1 + random(plus ? answer - 1 : Math.min(i < 2 ? 5 : 9, 15 - answer));
    return { left: plus ? answer - right : answer + right, sign: plus ? '+' : '−', right, answer };
  });
}

export function speedBonus(ms) {
  // No deadline. Only the extra points depend on how quickly the player answers.
  return Math.round(100 / (1 + ms / 4000));
}

export function points(ms, misses) {
  return Math.max(25, 100 - 15 * misses) + (misses ? 0 : 50) + speedBonus(ms);
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const vector = (a, b) => [b.x - a.x, b.y - a.y, b.z - a.z];
const dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];

// MediaPipe world coordinates. Project the thumb onto the palm's own lateral
// axis, so mirroring the image or rotating the wrist doesn't change the count.
export function raisedTips(hand, image = hand, aspect = 1) {
  const tips = [];
  const { fingers } = classify(hand);
  fingers.forEach((state, i) => { if (state === 1) tips.push(8 + 4*i); });
  const across = vector(hand[17], hand[5]);
  const outside = dot(vector(hand[5], hand[4]), across) / dot(across, across);
  const reach = dist(hand[4], hand[17]) / dist(hand[5], hand[17]);
  const straight = dist(hand[2], hand[4]) / (dist(hand[2], hand[3]) + dist(hand[3], hand[4]));
  // A thumb resting on curled knuckles can look straight in 3D. Require a
  // visible gap from the index finger, especially when it is the only digit.
  const gap = Math.min(...[5, 6, 7, 8].map(i => dist(hand[4], hand[i]))) / dist(hand[0], hand[9]);
  const alone = tips.length === 0;
  const acrossX = (image[5].x - image[17].x) * aspect;
  const acrossY = image[5].y - image[17].y;
  const visible = (image[4].x - image[5].x) * aspect * acrossX + (image[4].y - image[5].y) * acrossY > 0;
  if (visible && outside > (alone ? .35 : .18) && gap > (alone ? .4 : .28)
      && reach > 1.28 && straight > .91) tips.push(4);
  return tips;
}

const START_MS = 500;
const CORRECT_MS = 350;
const WRONG_MS = 3000;

// Count a settled pose once. A brief tracking dropout cannot resubmit it.
export class Gesture {
  constructor() {
    this.blocked = 0;
    this.value = 0;
    this.resetCandidate();
  }

  resetCandidate() {
    this.last = -Infinity;
  }

  update(value, now, expected) {
    // Before the first question, only the open palm starts the game.
    const starting = expected === null;
    if (starting && value !== 5) value = 0;
    if (this.value !== value || now - this.last > 320) {
      this.value = value;
      this.since = now;
    }
    this.last = now;
    const elapsed = now - this.since;
    if (!value) {
      if (elapsed >= 260) this.blocked = 0;
      return 0;
    }
    if (value === this.blocked) return 0;
    // Give the player time to bring the second hand into position.
    const duration = starting ? START_MS : value === expected ? CORRECT_MS : WRONG_MS;
    if (elapsed < duration) return elapsed / duration;
    this.blocked = value;
    return 1;
  }
}
