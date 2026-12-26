import { videoFrames } from '../tracking.js?v=1';
import { Match, names, readHand } from './match.js?v=1';

const $ = id => document.getElementById(id);
const arena = $('arena'), hint = $('hint'), start = $('start');
const feed = $('feed'), frames = videoFrames(feed, 'Рука');
const sound = arcadeAudio($('sound'));
const ratingKey = 'smg-rps-rating';
const prompt = hint.innerHTML;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let match, tracker, frame, timeout, session = 0, rating = 0;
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
  clearTimeout(timeout);
  frames.reset();
  for (const track of feed.srcObject?.getTracks() || []) track.stop();
  feed.srcObject = null;
}

function lobby(text, button) {
  stopCamera();
  arena.hidden = true;
  $('lobby').hidden = false;
  $('intro').hidden = match.over;
  $('result').hidden = !match.over;
  hint.hidden = !text;
  hint.textContent = text;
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

function finish() {
  const won = match.you === 3;
  $('lobby').classList.toggle('lost', !won);
  $('verdict').textContent = won ? 'Победа!' : 'Поражение';
  $('verdict').classList.toggle('gold', won);
  $('finalScore').textContent = match.you + ' : ' + match.bot;
  $('reward').textContent = '+' + match.points + ' к рейтингу';
  sound.effect(won ? 'win' : 'miss');
  lobby('', 'Ещё матч');
  if (won) celebrate();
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

const results = { win: 'Твой раунд!', draw: 'Ничья!', lose: 'Раунд за ботом' };
const effects = { win: 'good', draw: 'near', lose: 'miss' };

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
  $('beat').textContent = count || 'VS';
  if (!reduceMotion.matches) {
    $('burst').animate([{scale: .65}, {scale: 1.14}, {scale: 1}], {duration: 260});
  }
  const messages = {
    waiting: 'Покажи руку в камеру',
    count: count === 3 ? 'Покажи жест!' : 'Приготовься…',
    retry: 'Жест не виден. Повторим!',
    reveal: results[result]
  };
  $('callout').textContent = messages[phase];
  if (count) sound.effect(count === 3 ? 'go' : 'tap');
  if (phase === 'retry') sound.effect('near');
  if (reveal) {
    feed.pause();
    $('move').className = 'hand ' + match.choice;
    sound.effect(effects[result]);
    if (match.over) award();
  }
}

function scan(detector, token) {
  function tick(now) {
    if (token !== session) return;
    let hand;
    try {
      hand = frames.scan(now, () => {
        const sample = detector.detectForVideo(feed, now);
        if (sample) return readHand(sample.worldLandmarks[0]);
      });
    } catch {
      tracker = null;
      lobby('Не удалось распознать руку. Попробуй ещё раз.', 'Повторить');
      return;
    }
    match.step(now, hand);
    render();
    if (match.phase === 'reveal') {
      timeout = setTimeout(async () => {
        if (match.over) return finish();
        match.next();
        try { await feed.play() }
        catch { if (token === session) lobby('Камера остановилась.', 'Продолжить') }
        if (token === session) frame = requestAnimationFrame(tick);
      }, 1750);
    } else {
      frame = requestAnimationFrame(tick);
    }
  }
  frame = requestAnimationFrame(tick);
}

function interrupt(message, button) {
  if (!match || (arena.hidden && !start.disabled)) return;
  if (match.over) return finish();
  match.next();
  lobby(message, button);
}

async function begin() {
  if (!match || match.over) match = new Match();
  match.wait();
  const token = ++session;
  sound.activate();
  $('lobby').classList.remove('lost');
  document.querySelectorAll('.confetti').forEach(piece => piece.remove());
  $('intro').hidden = false;
  $('result').hidden = true;
  start.disabled = true;
  start.querySelector('span').textContent = 'Камера…';
  hint.hidden = false;
  hint.innerHTML = prompt;
  if (!navigator.mediaDevices?.getUserMedia) {
    lobby('Камера недоступна. Открой игру по HTTPS в браузере с поддержкой камеры.', 'Повторить');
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
      if (token === session) interrupt('Камера отключилась. Подключи её и продолжи матч.', 'Продолжить');
    };
    feed.srcObject = active;
    await feed.play();
    if (token !== session) return;
    start.querySelector('span').textContent = 'Загрузка…';
    tracker ??= import('../pautina/vision.js?v=3').then(m => m.makeTracker(1))
      .catch(error => { tracker = null; throw error });
    const detector = await tracker;
    if (token !== session) return;
    lastView = lastHand = undefined;
    $('lobby').hidden = true;
    arena.hidden = false;
    render();
    scan(detector, token);
  } catch (error) {
    if (token !== session) return;
    const reasons = {
      NotAllowedError: 'Разреши доступ к камере в настройках сайта и попробуй снова.',
      NotFoundError: 'Камера не найдена. Подключи её и попробуй снова.',
      NotReadableError: 'Камера занята. Закрой другие приложения с камерой.'
    };
    lobby(reasons[error.name] || 'Не удалось запустить распознавание. Проверь подключение.', 'Повторить');
  }
}

start.onclick = begin;
$('help').onclick = () => {
  interrupt('Матч на паузе', 'Продолжить');
  $('rules').showModal();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) interrupt('Матч на паузе', 'Продолжить');
});
window.addEventListener('pagehide', stopCamera);
