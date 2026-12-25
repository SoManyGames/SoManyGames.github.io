import { Gesture, MAX_ANSWER, TOTAL, points, questions } from './round.js?v=6';
import { startCamera, stopCamera } from './camera.js?v=6';
import { cue, soundtrack } from './sound.js';

const $ = id => document.getElementById(id);
const show = (id, visible) => { $(id).hidden = !visible; };
function text(id, value) {
  const el = $(id);
  if (el.textContent !== String(value)) el.textContent = value;
}
const records = {};
const holdBar = $('hold').firstElementChild;
const key = mode => 'smg-fingers-' + mode + '-scores';
let mode, phase, tasks, index, misses, score, first, started, advance, frame, gesture, paused;

for (const name of ['cam', 'keys']) {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key(name))); } catch {}
  records[name] = { best: Number(saved?.best) || 0, last: Number(saved?.last) || 0 };
  text(name + 'Best', records[name].best);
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
}

function stop() {
  cancelAnimationFrame(frame);
  stopCamera();
  soundtrack(false);
  paused = null;
}

function home(message = '') {
  stop();
  phase = 'home';
  screen('home');
  text('notice', message);
  show('notice', !!message);
}

function start(input) {
  stop();
  mode = input;
  phase = 'loading';
  gesture = new Gesture();
  holdBar.style.transform = 'scaleX(0)';
  index = score = first = 0;
  tasks = questions();
  screen('play');
  delete $('play').dataset.mark;
  const camera = mode === 'cam';
  show('cameraBox', camera);
  show('prepare', camera);
  show('hud', !camera);
  show('pad', !camera);
  show('fallback', camera);
  soundtrack(true);
  if (!camera) {
    nextQuestion();
    return;
  }
  text('cameraTitle', 'Включаю камеру…');
  text('feedback', 'Разреши доступ к камере в браузере');
  startCamera(() => {
    phase = 'ready';
    text('cameraTitle', 'Покажи пять пальцев');
    text('feedback', 'Задержи ладонь, пока заполнится полоска');
  }, readHands, home);
}

function readHands(count, now) {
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
  const {left, sign, right} = tasks[index];
  text('problem', left + ' ' + sign + ' ' + right + ' =');
  text('number', index + 1);
  text('score', score);
  [...$('progress').children].forEach((el, i) => {
    el.className = i < index ? 'solved' : i === index ? 'now' : '';
  });
  delete $('play').dataset.mark;
  for (const button of $('pad').children) button.className = '';
  text('answer', '?');
  text('feedback', mode === 'cam' ? 'Смени жест' : 'Выбери ответ');
  misses = 0;
  phase = 'answer';
  started = performance.now();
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

function answer(value) {
  if (phase !== 'answer' || paused !== null) return;
  const now = performance.now();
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
  advance = now + 220;
  frame = requestAnimationFrame(endFeedback);
  const reward = points(now - started, misses);
  score += reward;
  if (!misses) first++;
  cue(misses ? 'hit' : 'first');
  text('score', score);
  text('feedback', (misses ? 'Верно!' : 'С первой попытки!') + '  +' + reward);
  $('progress').children[index].className = 'solved';
}

function finish() {
  stop();
  phase = 'result';
  screen('result');
  cue('finish');
  const {last, best} = records[mode];
  const delta = score - last;
  const record = records[mode] = { last: score, best: Math.max(best, score) };
  text('headline', score > best && best ? 'Новый рекорд!' : first === TOTAL ? 'Без ошибок!' : 'Раунд завершён!');
  text('total', score + ' очк' + (score % 100 >= 11 && score % 100 <= 14 ? 'ов' :
    score % 10 === 1 ? 'о' : [2,3,4].includes(score % 10) ? 'а' : 'ов'));
  text('compare', (mode === 'cam' ? 'С камерой' : 'Без камеры') + ' · ' +
    (last ? 'Прошлый раунд ' + last + ' (' + (delta > 0 ? '+' : '') + delta + ')' : 'Первый результат'));
  text('first', first + ' из ' + TOTAL);
  text('best', record.best);
  text(mode + 'Best', record.best);
  show('storage', false);
  try { localStorage.setItem(key(mode), JSON.stringify(record)); }
  catch { show('storage', true); }
}

function pause() {
  if ($('rules').open || document.hidden) {
    if (paused === null) paused = performance.now();
    soundtrack(false);
  } else if (paused !== null) {
    const delay = performance.now() - paused;
    started += delay;
    advance += delay;
    paused = null;
    if (phase !== 'home' && phase !== 'result') {
      gesture.resetCandidate();
      holdBar.style.transform = 'scaleX(0)';
      soundtrack(true);
    }
  }
}

$('start').onclick = () => start('cam');
$('manual').onclick = $('fallback').onclick = () => start('keys');
$('backBtn').onclick = $('choose').onclick = () => home();
$('retry').onclick = () => start(mode);
$('help').onclick = () => { $('rules').showModal(); pause(); };
$('close').onclick = () => $('rules').close();
$('rules').onclose = pause;
document.addEventListener('keydown', event => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || $('rules').open) return;
  if (event.key === 'Escape') home();
  const value = Number(event.key);
  if (mode === 'keys' && value >= 1 && value <= MAX_ANSWER) answer(value);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'cam' && !$('play').hidden) home('Камера выключена при сворачивании.');
  else pause();
});
window.addEventListener('pagehide', () => home());
home();
