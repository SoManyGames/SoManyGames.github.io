import { Gesture, MAX_ANSWER, TOTAL, levels, nextLevelIndex, points, questions } from './round.js?v=8';
import { startCamera, stopCamera } from './camera.js?v=9';
import { VoiceInput } from './voice.js?v=1';
import { cue, soundtrack } from './sound.js?v=8';
import { celebrate, clearCelebration, showVictory } from './victory.js?v=8';

const $ = id => document.getElementById(id);
const show = (id, visible) => { $(id).hidden = !visible; };
function text(id, value) {
  const el = $(id);
  if (el.textContent !== String(value)) el.textContent = value;
}
const holdBar = $('hold').firstElementChild;
const RESULT_MS = 2667;
let mode, phase, tasks, index, misses, score, first, started, advance, frame, gesture, paused;
const modeNames = { cam: 'С камерой', voice: 'Голосом', keys: 'Кнопками' };
const cameraInstructions = $('instructions').textContent;
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const voice = new VoiceInput(Recognition, voiceState, readVoice);
let voiceReady = false;
let heard = null;

const progressKey = 'smg-fingers-levels';
function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}
const saved = load(progressKey);
let level = Number.isInteger(saved?.level) && levels[saved.level] ? saved.level : 0;
const records = levels.map((_, i) => {
  const record = { done: saved?.records?.[i]?.done === true };
  for (const name of Object.keys(modeNames)) {
    // Keep the old mixed-operation scores with the mixed level.
    const data = saved?.records?.[i]?.[name] ?? (i === 2 ? load('smg-fingers-' + name + '-scores') : null);
    record[name] = { best: Number(data?.best) || 0, last: Number(data?.last) || 0 };
  }
  return record;
});

function saveProgress(selected) {
  try {
    localStorage.setItem(progressKey, JSON.stringify({ level: selected, records }));
    show('storage', false);
  } catch { show('storage', true); }
}

function selectLevel(i) {
  level = i;
  text('levelNumber', 'Уровень ' + (i + 1) + ' из ' + levels.length);
  text('levelName', levels[i].name);
  text('levelIcon', levels[i].icon);
  text('activeLevel', 'Уровень ' + (i + 1) + ' · ' + levels[i].name);
  for (const name of Object.keys(modeNames)) text(name + 'Best', records[i][name].best);
}

function openLevels() {
  const list = $('levelList');
  list.replaceChildren();
  text('completed', 'Пройдено ' + records.filter(r => r.done).length + ' из ' + levels.length);
  levels.forEach(({ name, sample }, i) => {
    const button = document.createElement('button');
    const number = document.createElement('b');
    const example = document.createElement('span');
    number.textContent = i + 1;
    example.textContent = sample;
    button.append(number, name, example);
    button.setAttribute('aria-current', String(i === level));
    if (records[i].done) {
      button.classList.add('done');
      button.setAttribute('aria-label', (i + 1) + '. ' + name + ', пройден');
    }
    button.onclick = () => {
      selectLevel(i);
      saveProgress(i);
      $('levels').close();
    };
    list.append(button);
  });
  $('levels').showModal();
  list.children[level].focus({preventScroll: true});
  list.children[level].scrollIntoView({block: 'nearest'});
}

for (let n = 1; n <= MAX_ANSWER; n++) {
  const button = document.createElement('button');
  button.textContent = n;
  button.onclick = () => answer(n);
  $('pad').append(button);
}
for (let i = 0; i < TOTAL; i++) {
  $('progress').append(document.createElement('i'));
}

function screen(id) {
  for (const name of ['home', 'play', 'result']) show(name, name === id);
  show('records', id === 'home');
  show('backBtn', id !== 'home');
  show('activeLevel', id !== 'home');
}

function stop() {
  cancelAnimationFrame(frame);
  clearCelebration();
  stopCamera();
  voice.stop();
  voiceReady = false;
  soundtrack(false);
  paused = null;
}

function home(message = '') {
  stop();
  selectLevel(phase === 'result' ? nextLevelIndex(level) : level);
  phase = 'home';
  screen('home');
  updateMode();
  text('notice', message);
  show('notice', !!message);
}

function updateMode() {
  const spoken = $('byVoice').checked;
  $('start').disabled = spoken && !Recognition;
  show('notice', false);
  text('instructions', !spoken ? cameraInstructions : !Recognition ?
    'Здесь нет распознавания речи. Попробуй Chrome или выбери «Пальцами».' :
    'Назови число от 1 до 5. Браузер может отправлять звук в сервис распознавания.');
}

function setupRound(waitingForPalm) {
  holdBar.style.transform = 'scaleX(0)';
  index = score = first = 0;
  tasks = questions(level, waitingForPalm ? MAX_ANSWER : gesture.blocked);
  screen('play');
  delete $('play').dataset.mark;
  show('cameraBox', mode === 'cam');
  show('voiceBox', mode === 'voice');
  const waitingForVoice = mode === 'voice' && !voiceReady;
  show('prepare', waitingForPalm);
  show('hud', !waitingForPalm && !waitingForVoice);
  show('feedback', !waitingForVoice);
  show('pad', mode === 'keys');
  show('fallback', waitingForPalm);
  if (waitingForPalm || waitingForVoice) phase = 'loading';
  else nextQuestion();
}

function start(input) {
  stop();
  mode = input;
  gesture = new Gesture();
  setupRound(mode === 'cam');
  soundtrack(true);
  if (mode === 'voice') return voice.start();
  if (mode !== 'cam') return;
  text('cameraTitle', 'Включаю камеру…');
  text('feedback', 'Разреши доступ к камере в браузере');
  startCamera(() => {
    phase = 'ready';
    text('cameraTitle', 'Покажи пять пальцев');
    text('feedback', 'Задержи ладонь, пока заполнится полоска');
  }, readHands, home);
}

function voiceState(state, message = '') {
  voiceReady = state === 'listening' || state === 'speaking';
  if (!voiceReady && heard) {
    if (phase === 'answer') {
      text('answer', '?');
      text('feedback', 'Скажи число от 1 до 5');
    }
    heard = null;
  }
  $('voiceBox').dataset.state = state;
  text('voiceStatus', message);
  show('voiceRetry', state === 'error');
  show('feedback', voiceReady);
  if (phase === 'loading' && voiceReady) {
    show('hud', true);
    nextQuestion();
  } else if (phase === 'answer') {
    // Exclude reconnects and permission prompts from the speed bonus.
    pause();
  }
}

function readVoice(value, final) {
  const question = phase === 'answer' && paused === null ? tasks[index] : null;
  // A word first heard during the celebration must not answer the next question.
  const previous = heard;
  heard = final ? null : previous ?? { question };
  if (!question || (previous && previous.question !== question)) return;
  if (final && value !== null) {
    return answer(value, previous?.value === value ? previous.time : performance.now());
  }
  delete $('play').dataset.mark;
  text('answer', value ?? '?');
  if (final) text('feedback', 'Повтори одно число от 1 до 5');
  else {
    // Show a preview, but award points only when the browser confirms the word.
    if (heard.value !== value) heard.time = performance.now();
    heard.value = value;
    text('feedback', 'Слушаю…');
  }
}

function readHands(count, now) {
  if (phase === 'result') {
    // Keep tracking the current pose without submitting it during the celebration.
    if (count !== null) gesture.blocked = count;
    return;
  }
  if (paused !== null || (phase !== 'ready' && phase !== 'answer')) return;
  const ready = phase === 'ready';
  const value = count ?? 0;
  const progress = gesture.update(value, now, ready ? null : tasks[index].answer);
  holdBar.style.transform = 'scaleX(' + progress + ')';
  if (ready) {
    if (progress < 1) return;
    cue('start');
    show('prepare', false);
    show('fallback', false);
    show('hud', true);
    nextQuestion();
    return;
  }
  if (progress === 1) return answer(value);
  const repeated = value > 0 && value === gesture.blocked;
  if (repeated && $('play').dataset.mark === 'bad') return;
  delete $('play').dataset.mark;
  text('answer', repeated ? '?' : count ?? '?');
  text('feedback', repeated ? 'Смени жест' : value ? 'Задержи жест' : 'Покажи ответ на пальцах');
}

function nextQuestion() {
  gesture.resetCandidate();
  holdBar.style.transform = 'scaleX(0)';
  const { expression } = tasks[index];
  text('problem', expression + ' =');
  $('equation').dataset.size = expression.length > 10 ? 'long' : expression.length > 6 ? 'medium' : 'short';
  text('number', index + 1);
  text('score', score);
  [...$('progress').children].forEach((el, i) => {
    el.className = i < index ? 'solved' : i === index ? 'now' : '';
  });
  delete $('play').dataset.mark;
  for (const button of $('pad').children) button.className = '';
  text('answer', '?');
  text('feedback', mode === 'cam' ? 'Смени жест' : mode === 'voice' ? 'Скажи число от 1 до 5' : 'Выбери ответ');
  misses = 0;
  phase = 'answer';
  started = performance.now();
  if (mode === 'voice' && !voiceReady) pause();
}

function endFeedback(t) {
  if (paused !== null || t < advance) {
    frame = requestAnimationFrame(endFeedback);
    return;
  }
  if (++index === TOTAL) {
    finish();
  } else {
    nextQuestion();
  }
}

function answer(value, answeredAt = performance.now()) {
  if (phase !== 'answer' || paused !== null) return;
  const correct = value === tasks[index].answer;
  const mark = correct ? 'good' : 'bad';
  $('play').dataset.mark = mark;
  text('answer', value);
  if (mode === 'keys') {
    $('pad').querySelector('.bad')?.classList.remove('bad');
    $('pad').children[value - 1].className = mark;
  }
  if (!correct) {
    misses++;
    cue('miss');
    text('feedback', mode === 'cam' ? 'Неверно. Смени жест' : 'Неверно. Попробуй ещё!');
    return;
  }
  phase = 'good';
  advance = performance.now() + 220;
  frame = requestAnimationFrame(endFeedback);
  const reward = points(answeredAt - started, misses);
  score += reward;
  if (!misses) first++;
  cue(misses ? 'hit' : 'first');
  text('score', score);
  text('feedback', (misses ? 'Верно!' : 'С первой попытки!') + '  +' + reward);
  $('progress').children[index].className = 'solved';
}

function continueGame(target) {
  if (phase !== 'result' || paused !== null) return;
  cancelAnimationFrame(frame);
  clearCelebration();
  selectLevel(target);
  saveProgress(level);
  setupRound(false);
  cue('start');
}

function victoryFrame(t) {
  if (paused === null) {
    if (t >= advance) return continueGame(nextLevelIndex(level));
    celebrate(RESULT_MS - (advance - t), RESULT_MS);
  }
  frame = requestAnimationFrame(victoryFrame);
}

function finish() {
  phase = 'result';
  screen('result');
  const {last, best} = records[level][mode];
  const delta = score - last;
  const record = records[level][mode] = { last: score, best: Math.max(best, score) };
  const newlyPassed = !records[level].done;
  records[level].done = true;
  const allDone = records.every(r => r.done);
  const next = nextLevelIndex(level);
  text('nextName', 'Уровень ' + (next + 1) + ' · ' + levels[next].name);
  text('nextLabel', next === 0 ? 'Новый круг' : 'Дальше');
  text('headline', newlyPassed && allDone ? 'Все уровни пройдены!' :
    score > best && best ? 'Новый рекорд!' : first === TOTAL ? 'Без ошибок!' : 'Уровень пройден!');
  text('total', score + ' очк' + (score % 100 >= 11 && score % 100 <= 14 ? 'ов' :
    score % 10 === 1 ? 'о' : [2,3,4].includes(score % 10) ? 'а' : 'ов'));
  text('compare', modeNames[mode] + ' · ' +
    (last ? 'Прошлый раунд ' + last + ' (' + (delta > 0 ? '+' : '') + delta + ')' : 'Первый результат'));
  text('first', first + ' из ' + TOTAL);
  text('best', record.best);
  text(mode + 'Best', record.best);
  saveProgress(next);
  showVictory(RESULT_MS);
  advance = performance.now() + RESULT_MS;
  frame = requestAnimationFrame(victoryFrame);
}

function pause() {
  if ($('rules').open || document.hidden || (mode === 'voice' && phase === 'answer' && !voiceReady)) {
    if (paused === null) paused = performance.now();
    soundtrack(false);
  } else if (paused !== null) {
    const delay = performance.now() - paused;
    started += delay;
    advance += delay;
    paused = null;
    if (phase !== 'home') {
      gesture.resetCandidate();
      holdBar.style.transform = 'scaleX(0)';
      soundtrack(true);
    }
  }
}

$('modes').onchange = updateMode;
$('start').onclick = () => start($('byVoice').checked ? 'voice' : 'cam');
$('voiceRetry').onclick = () => voice.start();
$('manual').onclick = () => { $('rules').close(); start('keys'); };
$('fallback').onclick = () => start('keys');
$('backBtn').onclick = () => home();
$('selectLevel').onclick = openLevels;
$('closeLevels').onclick = () => $('levels').close();
$('choose').onclick = () => { home(); openLevels(); };
$('nextLevel').onclick = () => continueGame(nextLevelIndex(level));
$('retry').onclick = () => continueGame(level);
$('help').onclick = () => {
  $('manual').hidden = phase !== 'home';
  $('rules').showModal();
  if (mode === 'voice' && phase !== 'home') {
    voice.stop();
    voiceReady = false;
  }
  pause();
};
$('close').onclick = () => $('rules').close();
$('rules').onclose = () => {
  if (mode === 'voice' && phase !== 'home' && $('voiceRetry').hidden) voice.start();
  pause();
};
document.addEventListener('keydown', event => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || $('rules').open || $('levels').open) return;
  if (event.key === 'Escape') home();
  const value = Number(event.key);
  if (mode === 'keys' && value >= 1 && value <= MAX_ANSWER) answer(value);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'cam' && phase !== 'home') home('Камера выключена при сворачивании.');
  else if (document.hidden && mode === 'voice' && phase !== 'home') home('Микрофон выключен при сворачивании.');
  else pause();
});
window.addEventListener('pagehide', () => home());
home();
