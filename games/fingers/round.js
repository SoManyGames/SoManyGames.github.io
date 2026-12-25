import { classify } from '../pautina/gesture.js';

export const MAX_ANSWER = 5;
export const TOTAL = 10;
const numbers = Array.from({ length: MAX_ANSWER }, (_, i) => i + 1);
const pick = list => list[Math.floor(Math.random() * list.length)];
const between = (min, max) => min + Math.floor(Math.random() * (max - min + 1));

// Build two different expressions for each target, so even the hardest
// questions can always be answered with one hand.
function sum(answer, left) {
  return left + ' + ' + (answer - left);
}

function difference(answer, right) {
  return (answer + right) + ' − ' + right;
}

function reduceTo(value, expression, answer) {
  return value === answer ? expression : expression + ' − ' + (value - answer);
}

export const levels = [
  {
    name: 'Сложение', icon: '+', sample: '2 + 3',
    pair(a) {
      const left = Math.max(1, Math.floor(a / 2));
      const other = pick(numbers.filter(n => n < a && n !== left)) ?? 0;
      return [sum(a, left), sum(a, other)];
    }
  },
  {
    name: 'Вычитание', icon: '−', sample: '7 − 3',
    pair: a => [difference(a, between(1, 2)), difference(a, between(3, 5))]
  },
  {
    name: 'Плюс и минус', icon: '±', sample: '4 + 1',
    pair: a => [sum(a, between(1, Math.max(1, a - 1))), difference(a, between(1, 5))]
  },
  {
    name: 'Двузначные числа', icon: '42', sample: '42 − 39',
    pair: a => [difference(a, between(10, 49)), difference(a, between(50, 94))]
  },
  {
    name: 'Трёхзначные числа', icon: '123', sample: '127 − 123',
    pair: a => [difference(a, a === 4 ? 123 : between(100, 499)), difference(a, between(500, 994))]
  },
  {
    name: 'Три числа', icon: '−+', sample: '123 − 122 + 2',
    pair(a) {
      const n = a === 3 ? 122 : between(100, 480);
      const plus = a === 3 ? 2 : between(1, Math.max(1, a - 1));
      const minus = between(2, 9);
      return [difference(a - plus, n) + ' + ' + plus, difference(a + minus, between(500, 980)) + ' − ' + minus];
    }
  },
  {
    name: 'Умножение', icon: '×', sample: '3 × 2 − 1',
    pair(a) {
      const b = between(3, 6);
      const c = between(2, 5);
      const small = Math.max(2, Math.ceil(a / 2));
      return [reduceTo(2 * small, '2 × ' + small, a), reduceTo(b * c, b + ' × ' + c, a)];
    }
  },
  {
    name: 'Деление', icon: '÷', sample: '24 ÷ 6',
    pair: a => [between(2, 5), between(6, 9)].map(d => (a * d) + ' ÷ ' + d)
  },
  {
    name: 'Квадратный корень', icon: '√', sample: '√16',
    pair(a) {
      const root = between(6, 10);
      return ['√' + (a * a), reduceTo(root, '√' + (root * root), a)];
    }
  },
  {
    name: 'Степени', icon: 'x²', sample: '2³ − 5',
    pair(a) {
      const base = between(3, 6);
      const cube = between(2, 3);
      return [reduceTo(base ** 2, base + '²', a), reduceTo(cube ** 3, cube + '³', a)];
    }
  }
];

export function nextLevelIndex(level) {
  return (level + 1) % levels.length;
}

export function questions(level = 0, held = MAX_ANSWER) {
  // Use each gesture once per five questions. Don't ask for the hand already
  // on screen, whether it is the starting palm or the last level's answer.
  const pairs = numbers.map(answer => {
    const pair = levels[level].pair(answer);
    return Math.random() < .5 ? pair : pair.reverse();
  });
  const tasks = [];
  const remaining = [];
  while (tasks.length < TOTAL) {
    if (!remaining.length) remaining.push(...numbers);
    const last = tasks.at(-1)?.answer ?? held;
    const answer = pick(remaining.filter(n => n !== last));
    remaining.splice(remaining.indexOf(answer), 1);

    tasks.push({ expression: pairs[answer - 1].pop(), answer });
  }
  return tasks;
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
    // Allow time to adjust a gesture before counting a mistake.
    const duration = starting ? START_MS : value === expected ? CORRECT_MS : WRONG_MS;
    if (elapsed < duration) return elapsed / duration;
    this.blocked = value;
    return 1;
  }
}
