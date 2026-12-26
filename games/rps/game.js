import { videoFrames } from '../tracking.js?v=1';
import { Match, names, readHand, handDots, rivals, revealMs, roundResultMs, matchResultMs } from './match.js?v=3';
import { soundtrack, cue } from './audio.js?v=2';

const $ = id => document.getElementById(id);
const arena = $('arena'), hint = $('hint'), start = $('start');
const feed = $('feed'), frames = videoFrames(feed, 'Рука');
const marks = $('marks'), brush = marks.getContext('2d');
const rules = $('rules');
const ratingKey = 'smg-rps-rating';
const prompt = hint.innerHTML;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const beats = ['VS', 'Цу', 'Е', 'Фа'];
let match, tracker, frame, session = 0, rating = 0;
let opponent = 0, advanceAt = 0, pausedAt = 0;
let lastView, lastHand;

function loadRating() {
  try {
    const saved = Number(localStorage.getItem(ratingKey));
    if (Number.isSafeInteger(saved) && saved >= 0) rating = saved;
  } catch {}
  $('rating').textContent = rating.toLocaleString('ru');
}
loadRating();

function stopCamera() {
  session++;
  cancelAnimationFrame(frame);
  advanceAt = pausedAt = 0;
  frames.reset();
  soundtrack(false);
  clearMarks();
  for (const track of feed.srcObject?.getTracks() || []) track.stop();
  feed.srcObject = null;
}

function home(text, button) {
  stopCamera();
  arena.hidden = true;
  $('lobby').hidden = false;
  $('lobby').classList.remove('lost');
  $('intro').hidden = false;
  $('result').hidden = $('nextMatch').hidden = $('stop').hidden = true;
  hint.hidden = false;
  if (text) hint.textContent = text;
  else hint.innerHTML = prompt;
  start.disabled = false;
  start.querySelector('span').textContent = button;
}

function celebrate() {
  if (reduceMotion.matches) return;
  const colors = ['#ffda13', '#ffffff', '#a8ff35', '#ff56e0', '#6afaff'];
  const hero = document.querySelector('.hero');
  for (let i = 0; i < 48; i++) {
    const piece = document.createElement('span');
    piece.className = 'confetti';
    piece.style.background = colors[i % colors.length];
    piece.style.left = (i * 2.2 - 5) + '%';
    piece.style.animationDelay = Math.random() * 1.4 + 's';
    piece.onanimationend = () => piece.remove();
    hero.append(piece);
  }
}

function timer(id, remaining, total) {
  const box = $(id);
  const seconds = Math.ceil(remaining / 1000) + ' с';
  const label = box.querySelector('b');
  if (label.textContent !== seconds) label.textContent = seconds;
  box.querySelector('.track div').style.transform = 'scaleX(' + remaining / total + ')';
}

function finish(now) {
  const won = match.you === 3;
  advanceAt = now + matchResultMs;
  arena.hidden = true;
  $('lobby').hidden = $('result').hidden = $('nextMatch').hidden = false;
  $('intro').hidden = hint.hidden = true;
  $('lobby').classList.toggle('lost', !won);
  $('verdict').textContent = won ? 'Победа!' : 'Поражение';
  $('verdict').classList.toggle('gold', won);
  $('finalScore').textContent = match.you + ' : ' + match.bot;
  $('reward').textContent = '+' + match.points + ' к рейтингу';
  $('lastRival').textContent = rivals[opponent];
  $('nextRival').textContent = 'Дальше — ' + rivals[(opponent + 1) % rivals.length] + ' через';
  timer('nextMatch', matchResultMs, matchResultMs);
  start.disabled = false;
  start.querySelector('span').textContent = 'Играть сейчас';
  cue(won ? 'victory' : 'defeat');
  if (won) celebrate();
}

function playMatch() {
  if (match.over) {
    opponent = (opponent + 1) % rivals.length;
    match = new Match();
  }
  advanceAt = 0;
  $('lobby').hidden = $('nextMatch').hidden = $('roundResult').hidden = true;
  arena.hidden = false;
  $('rivalName').textContent = rivals[opponent];
  document.querySelectorAll('.confetti').forEach(piece => piece.remove());
  lastView = lastHand = undefined;
  match.wait();
  clearMarks();
  render();
  cue('tap');
}

function award() {
  loadRating();
  rating += match.points;
  $('rating').textContent = rating.toLocaleString('ru');
  try { localStorage.setItem(ratingKey, String(rating)) } catch {}
}

function stars(id, score) {
  const row = $(id);
  if (!row.children.length) {
    row.innerHTML = '<svg aria-hidden="true"><use href="#star"/></svg>'.repeat(3);
  }
  row.setAttribute('aria-label', score + ' из 3');
  [...row.children].forEach((star, i) => star.classList.toggle('won', i < score));
}

const results = { win: 'Победа!', draw: 'Ничья!', lose: 'Поражение' };
const reasons = { rock: 'Камень бьёт ножницы', scissors: 'Ножницы режут бумагу', paper: 'Бумага накрывает камень' };

function roundResult() {
  const { hand, choice, result } = match;
  $('roundNumber').textContent = 'Раунд ' + match.round;
  $('roundTitle').textContent = results[result];
  $('roundTitle').classList.toggle('gold', result === 'win');
  $('myHand').className = 'hand ' + (hand === 'rock' ? 'blue' : hand);
  $('theirHand').className = 'hand ' + choice;
  $('theirName').textContent = rivals[opponent];
  $('roundScore').textContent = match.you + ' : ' + match.bot;
  $('reason').textContent = result === 'draw' ? 'Одинаковые жесты' : reasons[result === 'win' ? hand : choice];
  $('nextLabel').textContent = match.over ? 'Итоги матча через' : 'Следующий раунд через';
  $('roundResult').hidden = false;
}

function render() {
  const { phase, hand, result } = match;
  const count = phase === 'count' ? match.beat : 0;
  if (lastHand !== hand) {
    $('sign').classList.toggle('tracked', !!names[hand]);
    $('sign').textContent = names[hand] || (hand ? 'Смени жест' : 'Нет руки');
    lastHand = hand;
  }
  const view = phase + count;
  if (lastView === view) return;
  lastView = view;
  const reveal = phase === 'reveal';
  stars('you', match.you);
  stars('bot', match.bot);
  $('round').textContent = 'Раунд ' + match.round;
  if (count) arena.dataset.count = count;
  else delete arena.dataset.count;
  arena.dataset.outcome = reveal ? result : '';
  $('unknown').hidden = reveal;
  $('move').hidden = !reveal;
  $('choice').textContent = reveal ? names[match.choice] : 'Знак скрыт';
  $('beat').textContent = beats[count];
  if (!reduceMotion.matches) {
    $('burst').animate([{scale: .65}, {scale: 1.14}, {scale: 1}], {duration: 260});
  }
  const messages = {
    waiting: 'Покажи руку в камеру',
    count: count === 3 ? 'Покажи жест!' : 'На «фа» покажи жест',
    retry: 'Жест не виден. Повторим!',
    reveal: results[result]
  };
  $('callout').textContent = messages[phase];
  if (count) cue(count);
  if (phase === 'retry') cue('retry');
  if (reveal) {
    $('move').className = 'hand ' + match.choice;
    cue(result);
    if (match.over) award();
  }
}

function clearMarks() {
  brush.clearRect(0, 0, marks.width, marks.height);
}

function drawMarks(points, hand) {
  if (marks.width !== feed.videoWidth || marks.height !== feed.videoHeight) {
    marks.width = feed.videoWidth;
    marks.height = feed.videoHeight;
  }
  clearMarks();
  const {width, height} = marks;
  // Freeze the scored frame on the overlay. The camera itself keeps playing.
  if (match.phase === 'reveal') brush.drawImage(feed, 0, 0, width, height);
  const size = Math.min(width, height);
  handDots(points, hand).forEach(({x, y}, index) => {
    const radius = size * (index ? .018 : .024);
    brush.beginPath();
    brush.arc(x * width, y * height, radius, 0, 2 * Math.PI);
    brush.fillStyle = hand === 'other' ? '#ffb52e' : '#caff27';
    brush.fill();
    brush.lineWidth = size * .014;
    brush.strokeStyle = '#100d30';
    brush.stroke();
    brush.lineWidth = size * .005;
    brush.strokeStyle = '#fff';
    brush.stroke();
  });
}

function updateRound(now) {
  const remaining = revealMs + roundResultMs - (now - match.at);
  if (remaining > roundResultMs) return;
  if (remaining > 0) {
    if ($('roundResult').hidden) roundResult();
    timer('nextRound', remaining, roundResultMs);
    return;
  }
  $('roundResult').hidden = true;
  clearMarks();
  if (match.over) finish(now);
  else {
    match.next();
    render();
  }
}

function scan(detector, token) {
  if (pausedAt) return;
  function tick(now) {
    if (token !== session) return;
    if (pausedAt) return;
    if (advanceAt) {
      if (now >= advanceAt) playMatch();
      else timer('nextMatch', advanceAt - now, matchResultMs);
    } else if (match.phase === 'reveal') {
      updateRound(now);
    } else {
      let sample;
      try {
        sample = frames.scan(now, () => detector.detectForVideo(feed, now));
      } catch {
        tracker = null;
        home('Не удалось распознать руку. Попробуй ещё раз.', 'Повторить');
        return;
      }
      const hand = sample && readHand(sample.worldLandmarks[0]);
      const previouslyTracked = match.hand;
      match.step(now, hand);
      if (sample) drawMarks(sample.landmarks[0], hand);
      else if (previouslyTracked && !match.hand) clearMarks();
      render();
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}

function interrupt(message) {
  if (!feed.srcObject && !start.disabled) return;
  match.next();
  home(message, 'Продолжить');
}

async function begin() {
  if (advanceAt) {
    playMatch();
    return;
  }
  match ??= new Match();
  const token = ++session;
  soundtrack(true);
  start.disabled = true;
  start.querySelector('span').textContent = 'Камера…';
  hint.innerHTML = prompt;
  if (!navigator.mediaDevices?.getUserMedia) {
    home('Камера недоступна. Открой игру по HTTPS в браузере с поддержкой камеры.', 'Повторить');
    return;
  }
  try {
    const active = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 60 } }
    });
    if (token !== session) {
      active.getTracks().forEach(track => track.stop());
      return;
    }
    active.getVideoTracks()[0].onended = () => {
      if (token === session) interrupt('Камера отключилась. Подключи её и продолжи матч.');
    };
    feed.srcObject = active;
    await feed.play();
    if (token !== session) return;
    start.querySelector('span').textContent = 'Загрузка…';
    tracker ??= import('../pautina/vision.js?v=3').then(m => m.makeTracker(1))
      .catch(error => { tracker = null; throw error });
    const detector = await tracker;
    if (token !== session) return;
    playMatch();
    scan(detector, token);
  } catch (error) {
    if (token !== session) return;
    const reasons = {
      NotAllowedError: 'Разреши доступ к камере в настройках сайта и попробуй снова.',
      NotFoundError: 'Камера не найдена. Подключи её и попробуй снова.',
      NotReadableError: 'Камера занята. Закрой другие приложения с камерой.'
    };
    home(reasons[error.name] || 'Не удалось запустить распознавание. Проверь подключение.', 'Повторить');
  }
}

start.onclick = begin;
$('help').onclick = () => {
  $('stop').hidden = !feed.srcObject && !start.disabled;
  if (!$('stop').hidden) {
    pausedAt = performance.now();
    cancelAnimationFrame(frame);
    soundtrack(false);
  }
  rules.showModal();
};
$('stop').onclick = () => {
  home('', 'Старт');
  match = null;
  rules.close();
};
rules.onclose = async () => {
  if (!pausedAt) return;
  const delay = performance.now() - pausedAt;
  pausedAt = 0;
  soundtrack(true);
  if (advanceAt) advanceAt += delay;
  else if (match.phase === 'reveal') match.at += delay;
  else match.wait();
  if (start.disabled && arena.hidden) return; // Camera or detector still loading.
  scan(await tracker, session);
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) interrupt('Матч на паузе');
});
window.addEventListener('pagehide', stopCamera);
