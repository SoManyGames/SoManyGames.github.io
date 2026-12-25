import { Hold, TOTAL, points, questions, speedBonus } from './round.js';
import { startCamera, stopCamera } from './camera.js';
import { cue, soundtrack } from './sound.js';

const $ = id => document.getElementById(id);
const show = (id, visible) => { $(id).hidden = !visible; };
function text(id, value) {
  const el = $(id);
  if (el.textContent !== String(value)) el.textContent = value;
}
const records = {};
const key = mode => 'smg-fingers-' + mode + '-scores';
let mode, phase, tasks, index, misses, score, first, elapsed, started, advance, frame, hold, paused;
const holdBar = $('hold').firstElementChild;

for (const name of ['cam', 'keys']) {
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key(name))); } catch {}
  records[name] = { best: Number(saved?.best) || 0, last: Number(saved?.last) || 0 };
  text(name + 'Best', records[name].best);
}

for (let n = 1; n <= TOTAL; n++) {
  const button = document.createElement('button');
  button.textContent = n;
  button.onclick = () => answer(n);
  $('pad').append(button);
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
  hold = new Hold();
  holdBar.style.transform = 'scaleX(0)';
  index = score = first = elapsed = 0;
  tasks = questions();
  screen('play');
  resetMark();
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
    text('feedback', 'Удержи ладонь в кадре, чтобы начать');
  }, readHands, home);
}

function readHands(count, now) {
  if (paused !== null || (phase !== 'ready' && phase !== 'answer')) return;
  const ready = phase === 'ready';
  const progress = hold.update(ready && count !== 5 ? 0 : count, now, ready ? 500 : 850);
  holdBar.style.transform = 'scaleX(' + progress + ')';
  if (!ready) {
    text('answer', count || '?');
    const hint = !count ? 'Покажи ответ на пальцах' :
      count === hold.blocked ? 'Смени жест' : 'Держи пальцы неподвижно';
    text('feedback', hint);
  }
  if (progress === 1) {
    if (ready) {
      cue('start');
      show('prepare', false);
      show('fallback', false);
      show('hud', true);
      nextQuestion();
    } else answer(count);
  }
}

function resetMark() {
  delete $('play').dataset.mark;
  for (const button of $('pad').children) button.className = '';
  text('answer', '?');
  text('feedback', mode === 'cam' ? 'Покажи ответ на пальцах' : 'Выбери ответ');
  holdBar.style.transform = 'scaleX(0)';
}

function nextQuestion() {
  const {left, sign, right} = tasks[index];
  text('problem', left + ' ' + sign + ' ' + right + ' =');
  text('number', index + 1);
  text('score', score);
  [...$('progress').children].forEach((el, i) => {
    el.className = i < index ? 'solved' : i === index ? 'now' : '';
  });
  resetMark();
  misses = 0;
  phase = 'answer';
  started = performance.now();
  updateBonus(0);
  frame = requestAnimationFrame(tick);
}

function updateBonus(ms) {
  const bonus = speedBonus(ms);
  text('bonus', '+' + bonus);
  $('speed').style.transform = 'scaleX(' + bonus / 100 + ')';
}

function tick(t) {
  if (paused === null) {
    if (phase === 'answer') updateBonus(Math.max(0, t - started));
    if ((phase === 'good' || phase === 'bad') && t >= advance) {
      if (phase === 'good') {
        if (++index === TOTAL) finish();
        else nextQuestion();
        return;
      }
      resetMark();
      phase = 'answer';
    }
  }
  frame = requestAnimationFrame(tick);
}

function answer(value) {
  if (phase !== 'answer' || paused !== null) return;
  const now = performance.now();
  const ms = now - started;
  const correct = value === tasks[index].answer;
  phase = correct ? 'good' : 'bad';
  advance = now + (correct ? 780 : 650);
  $('play').dataset.mark = phase;
  text('answer', value);
  if (mode === 'keys') $('pad').children[value - 1].className = phase;
  if (!correct) {
    misses++;
    cue('miss');
    text('feedback', 'Пока неверно. Попробуй ещё!');
    return;
  }
  const reward = points(ms, misses);
  updateBonus(ms);
  score += reward;
  elapsed += ms;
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
  text('time', (elapsed / 1000).toFixed(1).replace('.', ',') + ' с');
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
      hold.last = -Infinity;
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
  if (mode === 'keys' && /^[0-9]$/.test(event.key)) answer(Number(event.key) || 10);
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'cam' && !$('play').hidden) home('Камера выключена при сворачивании.');
  else pause();
});
window.addEventListener('pagehide', () => home());
home();
