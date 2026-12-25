import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Gesture, MAX_ANSWER, TOTAL, levels, nextLevelIndex, points, questions, raisedTips, speedBonus } from '../games/fingers/round.js';
import { VoiceInput, spokenNumber } from '../games/fingers/voice.js';

function solve(expression) {
  function term(token) {
    if (token.startsWith('√')) return Math.sqrt(Number(token.slice(1)));
    if (token.endsWith('²')) return Number(token.slice(0, -1)) ** 2;
    if (token.endsWith('³')) return Number(token.slice(0, -1)) ** 3;
    return Number(token);
  }
  const tokens = expression.split(' ');
  let result = term(tokens[0]);
  for (let i = 1; i < tokens.length; i += 2) {
    const right = term(tokens[i + 1]);
    switch (tokens[i]) {
      case '+': result += right; break;
      case '−': result -= right; break;
      case '×': result *= right; break;
      case '÷': result /= right; break;
      default: assert.fail(expression);
    }
    assert.ok(Number.isInteger(result) && result >= 0, expression);
  }
  return result;
}

test('Десять уровней с разными операциями и целыми ответами от 1 до 5', () => {
  assert.equal(MAX_ANSWER, 5);
  assert.equal(TOTAL, 10);
  assert.equal(levels.length, 10);
  const formats = [
    /^\d \+ \d$/, /^\d+ − \d$/, /^\d+ [−+] \d$/,
    /^\d{2} − \d{2}$/, /^\d{3} − \d{3}$/, /^\d{3} − \d{3} [−+] \d$/,
    /^\d × \d( − \d+)?$/, /^\d+ ÷ \d$/, /^√\d+( − \d+)?$/, /^\d[²³]( − \d+)?$/
  ];
  for (let level = 0; level < levels.length; level++) {
    for (let i = 0; i < 100; i++) {
      const tasks = questions(level);
      assert.equal(tasks.length, TOTAL);
      const expressions = tasks.map(t => t.expression);
      assert.equal(new Set(expressions).size, TOTAL);
      if (level === 2) assert.equal(expressions.filter(s => s.includes('+')).length, 5);
      if (level === 4) assert.ok(expressions.includes('127 − 123'));
      if (level === 5) assert.ok(expressions.includes('123 − 122 + 2'));
      assert.deepEqual(tasks.map(t => t.answer).sort(), [1,1,2,2,3,3,4,4,5,5]);
      let previous = 5; // Стартовый жест с пятью пальцами ещё удерживается.
      for (const { expression, answer } of tasks) {
        assert.match(expression, formats[level]);
        assert.equal(solve(expression), answer, expression);
        assert.notEqual(answer, previous);
        previous = answer;
      }
    }
  }
});

test('После десятого уровня игра продолжается с первого без повтора удерживаемого жеста', () => {
  for (let i = 0; i < levels.length; i++) {
    const next = nextLevelIndex(i);
    assert.equal(next, i === 9 ? 0 : i + 1);
    for (let held = 1; held <= MAX_ANSWER; held++) {
      const gesture = new Gesture();
      for (let t = 0; t <= 400; t += 100) gesture.update(held, t, held);
      gesture.resetCandidate();
      const first = questions(next, gesture.blocked)[0].answer;
      assert.notEqual(first, held);
      for (let t = 4400; t <= 7800; t += 100) assert.equal(gesture.update(held, t, first), 0);
      assert.equal(gesture.update(first, 7900, first), 0);
      assert.equal(gesture.update(first, 8100, first), 200 / 350);
      assert.equal(gesture.update(first, 8250, first), 1);
    }
  }
});

test('Бонусы за скорость, точность и первую попытку независимы', () => {
  assert.equal(points(0, 0), 250);
  assert.equal(points(4000, 0), 200);
  assert.equal(points(4000, 1), 135);
  assert.equal(points(4000, 2), 120);
});

test('Можно думать сколько угодно, скорость влияет только на бонус', () => {
  assert.ok(speedBonus(8000) > speedBonus(16000));
  assert.ok(speedBonus(16000) > 0);
  assert.equal(points(3600000, 0), 150);
  assert.equal(points(3600000, 1), 85);
  assert.equal(points(3600000, 20), 25);
});

// MediaPipe world landmarks in millimetres from synthetic test images.
// The old classifier counted the thumb of this side-on fist.
const hand = coords => coords.map(([x, y, z]) => ({x, y, z}));
const fist = hand([
  [-68,47,39], [-45,36,8], [-8,28,-5], [28,22,-21], [42,11,-30],
  [7,-13,-10], [24,1,-21], [28,17,-14], [14,21,-7],
  [1,-5,0], [26,11,-16], [16,30,-14], [-2,30,-1],
  [-1,4,6], [14,29,-10], [3,39,-7], [-10,40,7],
  [-18,22,17], [-1,30,-5], [-10,43,-15], [-23,45,-8]
]);
const four = hand([
  [2,99,10], [-26,74,-5], [-35,49,-21], [-31,22,-40], [-17,2,-50],
  [-31,-1,0], [-32,-32,-6], [-32,-54,-13], [-37,-72,-38],
  [-5,-4,6], [-5,-45,-3], [-10,-68,-20], [-15,-91,-37],
  [19,-2,0], [22,-34,-11], [19,-58,-28], [16,-78,-42],
  [34,15,-5], [44,-11,-7], [45,-34,-18], [42,-52,-31]
]);

test('Четыре пальца и кулак дают четыре в том числе в зеркале', () => {
  for (const sign of [-1, 1]) {
    const mirror = points => points.map(p => ({...p, x: sign * p.x}));
    assert.deepEqual(raisedTips(mirror(fist)), []);
    assert.deepEqual(raisedTips(mirror(four)), [8, 12, 16, 20]);
  }
});

test('Явно отведённый большой палец считается отдельно', () => {
  const thumb = hand([[-26,74,-5], [-47,50,-7], [-68,35,-7], [-85,25,-8]]);
  const open = [four[0], ...thumb, ...four.slice(5)];
  assert.equal(raisedTips(open).length, 5);
  assert.equal(raisedTips(open, four).length, 4);
});

test('Открытая ладонь запускает игру за 500 мс и не отвечает на первый пример', () => {
  const gesture = new Gesture();
  assert.equal(gesture.update(4, 0, null), 0);
  assert.equal(gesture.update(4, 200, null), 0);
  assert.equal(gesture.update(5, 300, null), 0);
  assert.equal(gesture.update(5, 550, null), 0.5);
  assert.equal(gesture.update(5, 800, null), 1);
  gesture.resetCandidate();
  for (let t = 900; t <= 4100; t += 200) assert.equal(gesture.update(5, t, 3), 0);
});

test('Пока игрок подбирает жест, штрафа нет. Верный ответ занимает 350 мс', () => {
  const gesture = new Gesture();
  for (const [value, start] of [[2, 0], [3, 3000]]) {
    for (let ms = 0; ms < 3000; ms += 250) {
      assert.equal(gesture.update(value, start + ms, 4), ms / 3000);
    }
    assert.ok(gesture.update(value, start + 2999, 4) < 1);
  }
  assert.equal(gesture.blocked, 0);
  assert.equal(gesture.update(4, 6000, 4), 0);
  assert.equal(gesture.update(4, 6175, 4), 0.5);
  assert.ok(gesture.update(4, 6349, 4) < 1);
  assert.equal(gesture.update(4, 6350, 4), 1);
  assert.equal(gesture.update(4, 6400, 4), 0);
});

test('Неверный жест засчитывается один раз через 3 секунды и сразу допускает исправление', () => {
  const gesture = new Gesture();
  const attempts = [];
  for (let t = 0; t <= 6300; t += 100) {
    if (gesture.update(1, t, 3) === 1) attempts.push(t);
  }
  assert.deepEqual(attempts, [3000]);
  assert.equal(gesture.update(3, 6400, 3), 0);
  assert.equal(gesture.update(3, 6575, 3), 0.5);
  assert.equal(gesture.update(3, 6750, 3), 1);
});

test('Кулаки не отправляют ответ, краткий сбой не дублирует прежний жест', () => {
  const gesture = new Gesture();
  const inputs = [5,5,5,5,5,0,5,5,5,5,5,0,0,0,0,0,5,5,5,5,5];
  const submitted = inputs.filter((v, i) => gesture.update(v, 100 * i, 5) === 1);
  assert.deepEqual(submitted, [5,5]);
});

test('Пропуски кадров и пауза сбрасывают незавершённое подтверждение', () => {
  const gesture = new Gesture();
  gesture.update(3, 100, 3);
  assert.equal(gesture.update(3, 600, 3), 0);
  gesture.update(3, 800, 3);
  gesture.resetCandidate();
  assert.equal(gesture.update(3, 950, 3), 0);
});

test('Голосом принимаются только отдельные числа от одного до пяти', () => {
  for (const [i, word] of ['Один', 'два', 'ТРИ', 'четыре', 'пять'].entries()) {
    assert.equal(spokenNumber('  ' + word + '! '), i + 1);
    assert.equal(spokenNumber(' ' + (i + 1) + '.'), i + 1);
  }
  for (const text of ['', '0', '6', '15', '1.5', '-2', 'одиннадцать', 'дважды', 'пятьдесят', 'три четыре', 'мне 5 лет']) {
    assert.equal(spokenNumber(text), null);
  }
});

class Recognition {
  start() { this.onstart(); }
  abort() {
    this.aborted = true;
    this.onerror({ error: 'aborted' });
    this.onend();
  }
}

const speech = (transcript, isFinal = true) => ({ 0: { transcript }, isFinal });

test('Первое распознанное число засчитывается сразу, уточнения браузера не дублируют ответ', () => {
  const answers = [];
  const voice = new VoiceInput(Recognition, () => {}, value => answers.push(value));
  voice.start();
  const mic = voice.current;
  assert.equal(mic.lang, 'ru-RU');
  assert.equal(mic.continuous, true);
  assert.equal(mic.interimResults, true);
  mic.onresult({ resultIndex: 0, results: [speech('дв', false)] });
  assert.deepEqual(answers, []);
  mic.onresult({ resultIndex: 0, results: [speech('два', false)] });
  assert.deepEqual(answers, [2]);
  mic.onresult({ resultIndex: 0, results: [speech('2', false)] });
  const results = [speech('три')];
  mic.onresult({ resultIndex: 0, results });
  mic.onresult({ resultIndex: 0, results });
  assert.deepEqual(answers, [2]);
  results.push(speech(' 5'), speech('один', false));
  mic.onresult({ resultIndex: 1, results });
  assert.deepEqual(answers, [2, 5, 1]);
  voice.stop();
  assert.ok(mic.aborted);
  mic.onresult({ resultIndex: 2, results: [...results.slice(0, 2), speech('один'), speech('три')] });
  assert.deepEqual(answers, [2, 5, 1]);
});

test('Можно назвать следующее число до подтверждения первого, даже если браузер объединил их', () => {
  const answers = [];
  const voice = new VoiceInput(Recognition, () => {}, value => answers.push(value));
  voice.start();
  const emit = (...results) => voice.current.onresult({ results });
  emit(speech('три', false));
  assert.deepEqual(answers, [3]);
  emit(speech('3 пять', false));
  assert.deepEqual(answers, [3, 5]);
  emit(speech('3', false), speech('пять', false));
  emit(speech('три'), speech('5 один', false));
  assert.deepEqual(answers, [3, 5, 1]);
  emit(speech('три'), speech('пять один'));
  emit(speech('три'), speech('пять один'), speech('четыре'));
  assert.deepEqual(answers, [3, 5, 1, 4]);
  voice.stop();
});

test('Быстрые повторы, пропущенные обновления и склеенные цифры не блокируют следующий ответ', () => {
  const answers = [];
  const voice = new VoiceInput(Recognition, () => {}, value => answers.push(value));
  voice.start();
  const emit = (...results) => voice.current.onresult({ results });
  emit(speech('пять', false));
  emit(speech('пять, пять, пять', false));
  assert.deepEqual(answers, [5, 5, 5]);
  emit(speech('5553', false));
  emit(speech('55', false), speech('53 54', false));
  assert.deepEqual(answers, [5, 5, 5, 3, 5, 4]);
  emit(speech('555'), speech('35-41', false));
  assert.deepEqual(answers, [5, 5, 5, 3, 5, 4, 1]);
  emit(speech('555'), speech('три пять четыре один'));
  emit(speech('555'), speech('три пять четыре один'), speech('два', false));
  assert.deepEqual(answers, [5, 5, 5, 3, 5, 4, 1, 2]);
  voice.stop();
});

test('Изменения в начале фразы и неполные слова не мешают новым числам', () => {
  const answers = [];
  const voice = new VoiceInput(Recognition, () => {}, value => answers.push(value));
  voice.start();
  const say = (text, final = false) => voice.current.onresult({ results: [speech(text, final)] });
  say('пять');
  say('5 пять');
  say('пять три четы');
  say('пять три четыре');
  say('пять три четыре э');
  say('пять три четыре э один');
  say('5 3 4 э 1', true);
  assert.deepEqual(answers, [5, 5, 4, 1]);
  voice.stop();
});

test('После ошибки можно исправить число на том же месте, после верного ответа уточнения игнорируются', () => {
  const answers = [];
  const voice = new VoiceInput(Recognition, () => {}, (value, replacement) => {
    answers.push([value, replacement]);
    if (value !== 1) return 'retry';
  });
  voice.start();
  const say = (text, final = false) => voice.current.onresult({ results: [speech(text, final)] });
  say('пять');
  say('5');
  say('555');
  say('четыре');
  say('один');
  say('2');
  say('три', true);
  assert.deepEqual(answers, [[5, false], [5, false], [5, false], [4, true], [1, true]]);
  voice.stop();
});

test('Новая группа цифр после подтверждённой ошибки продолжает тот же пример', () => {
  const answers = [];
  const voice = new VoiceInput(Recognition, () => {}, value => {
    answers.push(value);
    if (value !== 1) return 'retry';
  });
  voice.start();
  const emit = (...results) => voice.current.onresult({ results });
  emit(speech('пять'));
  emit(speech('пять'), speech('55 35 4', false));
  emit(speech('пять'), speech('55 35 4'), speech('один'));
  emit(speech('пять'), speech('55 35 4'), speech('один'));
  assert.deepEqual(answers, [5, 5, 5, 3, 5, 4, 1]);
  voice.stop();
});

test('Лишние слова и несколько чисел сразу не отправляют случайный ответ', () => {
  const answers = [];
  const voice = new VoiceInput(Recognition, () => {}, value => answers.push(value));
  voice.start();
  const results = [speech('у меня пять'), speech('три четыре'), speech('два', false)];
  voice.current.onresult({ results });
  assert.deepEqual(answers, [null, null, 2]);
  results[2] = speech('два');
  voice.current.onresult({ results });
  assert.deepEqual(answers, [null, null, 2]);
  voice.stop();
});

test('После тишины голос включается сам, после запрета микрофона и выхода — нет', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const states = [];
  const voice = new VoiceInput(Recognition, state => states.push(state), () => {});
  voice.start();
  const first = voice.current;
  first.onerror({ error: 'no-speech' });
  first.onend();
  t.mock.timers.tick(500);
  assert.ok(voice.current && voice.current !== first);
  assert.equal(states.at(-1), 'listening');
  voice.current.onerror({ error: 'not-allowed' });
  t.mock.timers.tick(500);
  assert.equal(states.at(-1), 'error');
  assert.equal(voice.current, null);
  voice.start();
  voice.current.onend();
  voice.stop();
  t.mock.timers.tick(500);
  assert.equal(voice.current, null);
});
