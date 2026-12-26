import { videoFrames } from '../tracking.js?v=1';
import { Match, names, readHand, handDots, rivals, revealMs, roundResultMs, matchResultMs } from './match.js?v=4';
import { soundtrack, cue } from './audio.js?v=3';
import { Call, invitation } from './call.js?v=1';
import { FriendMatch } from './friend.js?v=1';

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
let call, online = !!invitation(), invite, copying;
const rival = () => call ? 'Друг' : rivals[opponent];

function choose(duo) {
  online = duo;
  $('solo').setAttribute('aria-pressed', String(!duo));
  $('duo').setAttribute('aria-pressed', String(duo));
  hint.innerHTML = prompt;
  if (duo) hint.textContent = invitation()
    ? 'Войти к другу с камерой и микрофоном'
    : 'Создать комнату с камерой и микрофоном';
  start.querySelector('span').textContent = 'Старт';
}
$('solo').onclick = () => choose(false);
$('duo').onclick = () => choose(true);
choose(online);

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
  $('gameMenu').hidden = true;
  cancelAnimationFrame(frame);
  advanceAt = pausedAt = 0;
  frames.reset();
  soundtrack(false);
  if (call) {
    call.close();
    call = match = null;
  }
  clearTimeout(copying);
  $('remote').onplaying = null;
  $('link').value = '';
  invite = null;
  arena.classList.remove('online');
  for (const id of ['callControls','hear','live','inviteBox','invites','link','roomFinal']) $(id).hidden = true;
  clearMarks();
  for (const track of feed.srcObject?.getTracks() || []) track.stop();
  feed.srcObject = null;
}

function home(text, button) {
  stopCamera();
  arena.hidden = true;
  $('lobby').hidden = false;
  $('lobby').classList.remove('lost');
  $('intro').hidden = $('modes').hidden = false;
  $('solo').disabled = $('duo').disabled = false;
  $('result').hidden = $('nextMatch').hidden = $('stop').hidden = true;
  hint.hidden = false;
  choose(online);
  if (text) hint.textContent = text;
  start.disabled = false;
  start.querySelector('span').textContent = button;
}

function leave(text = '') {
  if (call && invitation()) {
    const url = new URL(parent.location.href);
    url.hash = '';
    parent.history.replaceState(parent.history.state, '', url);
  }
  home(text, 'Старт');
  match = null;
  document.querySelectorAll('.confetti').forEach(piece => piece.remove());
  if (rules.open) rules.close();
}

$('copy').onclick = async () => {
  const link = invite;
  try {
    await navigator.clipboard.writeText(link);
    if (link !== invite) return;
    $('copy').textContent = 'Ссылка скопирована!';
    clearTimeout(copying);
    copying = setTimeout(() => $('copy').textContent = 'Скопировать ссылку', 2300);
  } catch {
    if (link !== invite) return;
    $('link').hidden = false;
    $('link').select();
  }
};
$('share').onclick = async () => {
  try { await navigator.share({ title: 'Камень, ножницы, бумага', url: invite }) }
  catch (error) { if (error.name !== 'AbortError' && invite) $('copy').click() }
};
$('gameMenu').onclick = $('stop').onclick = $('hangup').onclick = () => leave();
function audioButtons() {
  for (const [id, off, label] of [['mic', call.muted, 'микрофон'], ['speaker', call.quiet, 'голос друга']]) {
    const button = $(id);
    button.setAttribute('aria-pressed', String(!off));
    button.title = (off ? 'Включить ' : 'Выключить ') + label;
    button.setAttribute('aria-label', button.title);
  }
  call.sync();
}
$('mic').onclick = () => { call.muted = !call.muted; audioButtons() };
$('speaker').onclick = () => { call.quiet = !call.quiet; audioButtons() };
$('hear').onclick = async () => {
  try {
    await $('remote').play();
    $('hear').hidden = true;
  } catch {}
};

function roomEvent(msg) {
  if (msg.type === 'invite') {
    const link = new URL('./', location.href);
    link.hash = 'room=' + msg.code;
    invite = $('link').value = link.href;
    $('inviteTitle').textContent = 'Пригласи друга';
    $('copy').textContent = 'Скопировать ссылку';
    $('invites').hidden = false;
    $('share').hidden = !navigator.share;
  } else if (msg.type === 'connecting') {
    $('inviteTitle').textContent = 'Подключаем видео…';
    $('invites').hidden = $('live').hidden = true;
    $('inviteBox').hidden = false;
  } else if (msg.type === 'connected') {
    $('inviteBox').hidden = true;
    $('live').hidden = false;
  } else if (msg.type === 'play') {
    $('hear').hidden = false;
    $('remote').onplaying = () => $('hear').hidden = true;
  } else if (msg.type === 'mic') {
    call.peerMuted = msg.muted;
    if (match.phase !== 'reveal') $('choice').textContent = msg.muted ? 'Микрофон выкл.' : 'Друг';
  } else {
    match.receive(msg, performance.now(), time => time - call.offset);
  }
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
  $('intro').hidden = hint.hidden = $('modes').hidden = true;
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
  $('rivalName').textContent = rival();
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
  $('theirName').textContent = rival();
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
  const view = phase + count + (call && phase === 'waiting'
    ? [call.connected, match.paused, !!match.hand, !!invite].join() : '');
  if (lastView === view) return;
  lastView = view;
  const reveal = phase === 'reveal';
  stars('you', match.you);
  stars('bot', match.bot);
  $('round').textContent = 'Раунд ' + match.round;
  if (count) arena.dataset.count = count;
  else delete arena.dataset.count;
  arena.dataset.outcome = reveal ? result : '';
  $('unknown').hidden = reveal || !!call;
  $('move').hidden = !reveal || !!call;
  $('choice').hidden = !!call && !call.connected;
  $('choice').textContent = reveal ? names[match.choice] :
    call ? (call.peerMuted ? 'Микрофон выкл.' : 'Друг') : 'Знак скрыт';
  $('burst').hidden = phase === 'final';
  $('roomFinal').hidden = phase !== 'final';
  $('beat').textContent = beats[count];
  if (!reduceMotion.matches) {
    $('burst').animate([{scale: .65}, {scale: 1.14}, {scale: 1}], {duration: 260});
  }
  const messages = {
    waiting: 'Покажи руку в камеру',
    count: count === 3 ? 'Покажи жест!' : 'На «фа» покажи жест',
    retry: 'Жест не виден. Повторим!',
    locked: 'Жест принят!',
    reveal: results[result],
    final: 'Реванш'
  };
  if (call) {
    if (!call.connected) messages.waiting = invite && !call.pc ? 'Ждём друга' : 'Подключаемся…';
    else if (match.paused) messages.waiting = 'Пауза у друга';
    else if (hand) messages.waiting = 'Ждём руку друга';
    if (phase === 'final') {
      const won = match.you === 3;
      $('duelVerdict').textContent = won ? 'Победа!' : 'Поражение';
      $('duelVerdict').classList.toggle('gold', won);
      $('duelReward').textContent = match.you + ' : ' + match.bot + ' · +' + match.points + ' к рейтингу';
      cue(won ? 'victory' : 'defeat');
    }
  }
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
  if (match.phase === 'reveal' || match.phase === 'locked') brush.drawImage(feed, 0, 0, width, height);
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

function updateDuel(now, sample, hand) {
  const before = match.phase;
  match.step(now, hand, call.connected && call.offset !== null && !call.away);
  if (!match.showingResult && match.phase !== 'locked') {
    if (sample) drawMarks(sample.landmarks[0], hand);
    else if (!match.hand) clearMarks();
  } else if (match.phase === 'locked' && before !== 'locked') {
    drawMarks(sample.landmarks[0], hand);
  } else if (match.phase === 'final' && before !== 'final') clearMarks();
  render();
  const remaining = match.until - now;
  const recap = remaining - (match.over ? matchResultMs : 0);
  if (match.phase === 'reveal' && recap <= roundResultMs) {
    if ($('roundResult').hidden) roundResult();
    timer('nextRound', recap, roundResultMs);
  } else $('roundResult').hidden = true;
  if (match.phase === 'final') {
    const text = 'Реванш через ' + Math.ceil(remaining / 1000) + ' с';
    if ($('callout').textContent !== text) $('callout').textContent = text;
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
    } else if (!call && match.phase === 'reveal') {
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
      if (call) updateDuel(now, sample, hand);
      else {
        const previouslyTracked = match.hand;
        match.step(now, hand);
        if (sample) drawMarks(sample.landmarks[0], hand);
        else if (previouslyTracked && !match.hand) clearMarks();
        render();
      }
    }
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
}

function interrupt(message) {
  if (!feed.srcObject && !start.disabled) return;
  match?.next();
  home(message, 'Продолжить');
}

async function begin() {
  if (advanceAt) {
    playMatch();
    return;
  }
  if (!online) match ??= new Match();
  const token = ++session;
  $('gameMenu').hidden = false;
  soundtrack(true, online);
  start.disabled = $('solo').disabled = $('duo').disabled = true;
  start.querySelector('span').textContent = 'Камера…';
  if (online) hint.textContent = 'Разреши доступ к камере и микрофону';
  else hint.innerHTML = prompt;
  if (online && !window.RTCPeerConnection) {
    home('Открой ссылку в браузере с поддержкой видеозвонков.', 'Повторить');
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    home('Камера недоступна. Открой игру по HTTPS в браузере с поддержкой камеры.', 'Повторить');
    return;
  }
  try {
    const active = await navigator.mediaDevices.getUserMedia({
      audio: online && { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 }, frameRate: { ideal: 60 } }
    });
    if (token !== session) {
      active.getTracks().forEach(track => track.stop());
      return;
    }
    feed.srcObject = active;
    if (!active.getVideoTracks().length || (online && !active.getAudioTracks().length)) {
      throw new DOMException('Missing input', 'NotFoundError');
    }
    active.getVideoTracks()[0].onended = () => {
      if (token === session) interrupt('Камера отключилась. Подключи её и продолжи матч.');
    };
    if (online) active.getAudioTracks()[0].onended = () => {
      if (token === session) interrupt('Микрофон отключился. Проверь подключение.');
    };
    await feed.play();
    if (token !== session) return;
    start.querySelector('span').textContent = 'Загрузка…';
    tracker ??= import('../pautina/vision.js?v=3').then(m => m.makeTracker(1))
      .catch(error => { tracker = null; throw error });
    const detector = await tracker;
    if (token !== session) return;
    if (online) {
      const code = invitation();
      call = new Call(code, active, $('remote'), roomEvent, leave);
      match = new FriendMatch(code ? 1 : 0, message => call.send(message));
      arena.classList.add('online');
      $('inviteBox').hidden = $('callControls').hidden = false;
      $('inviteTitle').textContent = code ? 'Входим в комнату…' : 'Создаём комнату…';
      call.away = document.hidden || rules.open;
      audioButtons();
    }
    playMatch();
    scan(detector, token);
  } catch (error) {
    if (token !== session) return;
    const reasons = {
      NotAllowedError: 'Разреши доступ к камере в настройках сайта и попробуй снова.',
      NotFoundError: 'Камера не найдена. Подключи её и попробуй снова.',
      NotReadableError: 'Камера занята. Закрой другие приложения с камерой.'
    };
    if (online) {
      reasons.NotAllowedError = 'Разреши камеру и микрофон в настройках сайта.';
      reasons.NotFoundError = 'Для звонка нужны камера и микрофон.';
      reasons.NotReadableError = 'Камера или микрофон заняты. Закрой другие звонки.';
    }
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
    if (call) {
      call.away = true;
      call.sync();
    }
  }
  rules.showModal();
};
rules.onclose = async () => {
  if (!pausedAt) return;
  const delay = performance.now() - pausedAt;
  pausedAt = 0;
  soundtrack(true, online);
  if (call) {
    call.away = document.hidden;
    call.sync();
  } else if (advanceAt) advanceAt += delay;
  else if (match?.phase === 'reveal') match.at += delay;
  else match?.wait();
  if (start.disabled && arena.hidden) return; // Camera or detector still loading.
  scan(await tracker, session);
};
document.addEventListener('visibilitychange', () => {
  if (call) {
    // Let the host share the invite in another app without ending the room.
    call.away = document.hidden || rules.open;
    call.sync();
    soundtrack(!call.away, true);
  } else if (document.hidden) interrupt('Матч на паузе');
});
window.addEventListener('pagehide', stopCamera);
