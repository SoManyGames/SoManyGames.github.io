import { Calibration, laneAngles, edge } from '../head-control.js?v=2';
import { faceScanner, faceTracker, filterSetting, TiltFilter } from '../tracking.js?v=1';
import { ride, advance, step, inclination } from './ride.js?v=2';
import { scene } from './scene.js?v=2';
import { pitchAngles, pitchCamera, PitchCalibration, pitchInput } from './pitch.js?v=2';

const $ = id => document.getElementById(id);
const show = (id, visible) => $(id).hidden = !visible;
function say(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value;
}
const stage = $('stage'), video = $('video'), view = scene($('valley'));
const nod = window.frameElement?.dataset.variant === 'v2';
const storage = nod ? 'smg-moto-line-v2-' : 'smg-moto-line-';
const audio = arcadeAudio($('sound'));
const adaptive = $('adaptive'), filter = new TiltFilter();
const camera = nod ? pitchCamera(video, () => adaptive.checked) : faceScanner(video);
filterSetting(adaptive, storage + 'filter', () => { filter.reset(); camera.reset(); });
const calibration = nod ? new PitchCalibration() : new Calibration();
if (window.frameElement) document.querySelector('.game-title').textContent = window.frameElement.title;
if (nod) {
  stage.classList.add('pitch');
  document.querySelector('.heading p').textContent = 'Поднимай и опускай подбородок';
}
const sensitivity = $('sensitivity'), reverse = $('reverse'), keys = new Set();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let game = ride(), state = 'menu', best = 0, manual = false, touch = 0, steer = 0;
let stream, model, loader, session = 0, zero = 0, seen = 0;
let previous = 0, animation, accumulator = 0, count = 0, lastIntro = 0, flashTimer;

function save(key, value) {
  try { localStorage.setItem(storage + key, value) } catch {}
}
try {
  best = Number(localStorage.getItem(storage + 'best')) || 0;
  const level = Number(localStorage.getItem(storage + 'sensitivity'));
  if (level >= 1 && level <= 10) sensitivity.value = level;
  reverse.checked = localStorage.getItem(storage + 'reverse') === 'true';
} catch {}
const fullTilt = () => nod ? pitchAngles[sensitivity.valueAsNumber - 1] : edge * laneAngles[sensitivity.valueAsNumber - 1];
function settings() {
  const flipped = reverse.checked;
  say('level', sensitivity.value + ' / 10');
  say('hint', 'Максимальный уклон при наклоне на ' + fullTilt().toLocaleString('ru') + '°.');
  const tips = document.querySelectorAll('.tips span');
  if (nod) {
    say('guide', (flipped ? 'Опусти подбородок для подъёма, приподними для спуска.' :
      'Приподними подбородок для подъёма, опусти для спуска.') +
      ' Чем сильнее наклон, тем круче трасса. Верни голову в исходное положение, чтобы ехать ровно. Глазами следи за дорогой.');
    tips[0].lastChild.textContent = flipped ? 'Вверх — спуск' : 'Вниз — спуск';
    tips[1].firstChild.textContent = flipped ? 'Вниз — подъём' : 'Вверх — подъём';
    return;
  }
  say('guide', 'Наклоняй голову к ' + (flipped ? 'левому' : 'правому') +
    ' плечу для подъёма, к ' + (flipped ? 'правому' : 'левому') +
    ' для спуска. Держи голову ровно, чтобы сохранить высоту.');
  tips[0].lastChild.textContent = flipped ? 'Вправо — спуск' : 'Влево — спуск';
  tips[1].firstChild.textContent = flipped ? 'Влево — подъём' : 'Вправо — подъём';
}
sensitivity.oninput = reverse.onchange = () => {
  save('sensitivity', sensitivity.value);
  save('reverse', reverse.checked);
  settings();
};
settings();

const metres = () => Math.floor(game.bike.x).toLocaleString('ru') + ' м';
function record() {
  if (Math.floor(game.bike.x) <= best) return false;
  best = Math.floor(game.bike.x);
  save('best', best);
  return true;
}
function stopCamera() {
  session++;
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  video.srcObject = null;
  camera.reset();
  show('video', false);
}
function input() {
  const direction = reverse.checked ? -1 : 1;
  if (touch) return touch;
  if (keys.size) return Math.sign(Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown')) +
    direction * (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))));
  return manual ? 0 : direction * steer;
}
function hud() {
  say('distance', metres());
  say('speed', Math.round(Math.hypot(game.bike.vx, game.bike.vy) * 3.6) + ' км/ч');
  if (nod) $('needle').style.transform = 'translate(-50%,-50%) rotate(' + (-input()*32) + 'deg)';
  else $('needle').style.left = (50 + input()*48) + '%';
  show('boost', game.boost > 0);
  show('shield', game.shield);
  if ($('hearts').dataset.left !== String(game.hearts)) {
    $('hearts').dataset.left = game.hearts;
    $('hearts').setAttribute('aria-label', 'Жизней ' + game.hearts);
    [...$('hearts').children].forEach((el,i) => el.classList.toggle('empty', i >= game.hearts));
  }
}
function mode(next, title = '', subtitle = '') {
  state = stage.dataset.state = next;
  const riding = next === 'play' || next === 'count';
  const aligning = next === 'align';
  show('intro', next === 'menu');
  show('hud', riding);
  show('shade', !riding && next !== 'menu');
  show('count', next === 'count');
  show('calibration', aligning);
  show('resume', next === 'pause');
  show('retry', next === 'pause' || next === 'over');
  show('fallback', next === 'error');
  show('video', !!stream && (aligning || riding || next === 'lost'));
  $('retry').classList.toggle('primary', next === 'over');
  say('retry', next === 'over' ? 'Ещё заезд' : 'Заново');
  say('title', title);
  say('subtitle', subtitle);
  if (!riding) {
    clearTimeout(flashTimer);
    stage.classList.remove('hit');
    show('flash', false);
    touch = steer = 0;
    keys.clear();
  }
  audio.run(next === 'play');
  if (riding) hud();
  if (next === 'menu') view.intro(0);
  else view.draw(game, input());
}
function menu() {
  record();
  stopCamera();
  game = ride();
  say('best', best.toLocaleString('ru') + ' м');
  mode('menu');
}
function begin(seconds) {
  count = seconds;
  accumulator = 0;
  stage.append(video);
  say('count', String(Math.ceil(count)));
  mode('count');
  audio.effect('tap');
}
function align() {
  calibration.reset();
  filter.reset();
  seen = 0;
  $('holder').append(video);
  $('calibration').value = 0;
  mode('align', 'Смотри прямо', 'Помести лицо в центр кадра');
}
function failed(reason) {
  stopCamera();
  mode('error', 'Камера недоступна', reason);
}

async function start(withoutCamera) {
  record();
  stopCamera();
  audio.activate();
  manual = withoutCamera;
  game = ride();
  if (manual) return begin(2);
  if (!navigator.mediaDevices?.getUserMedia) return failed('Открой игру по HTTPS или выбери управление кнопками.');
  const current = session;
  mode('loading', 'Разреши камеру', 'Она нужна для управления наклонами головы');
  try {
    const media = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: 'user', width: { ideal: nod ? 640 : 960 }, height: { ideal: nod ? 480 : 720 }, frameRate: { ideal: 60 } }
    });
    if (session !== current) { media.getTracks().forEach(track => track.stop()); return }
    stream = media;
    media.getVideoTracks()[0].addEventListener('ended', () => {
      if (current === session) failed('Камера отключилась. Проверь подключение.');
    });
    video.srcObject = stream;
    await video.play();
    if (current !== session) return;
    say('title', 'Настраиваем камеру');
    say('subtitle', 'Загружаем распознавание наклонов');
    loader ??= faceTracker({pose: !nod}).catch(() => { loader = null; return null });
    model = await loader;
    if (current !== session) return;
    if (!model) return failed('Не загрузилась модель. Попробуй ещё раз.');
    align();
  } catch (e) {
    if (current !== session) return;
    failed(e.name === 'NotAllowedError' ? 'Разреши доступ в браузере или играй кнопками.' : 'Проверь подключение камеры или играй кнопками.');
  }
}

function scan(now) {
  const angle = camera.scan(model, now);
  const dt = Math.max(.008, Math.min(.15, (now - seen) / 1000));
  if (angle === null || now - seen > 300) filter.reset();
  if (angle != null) seen = now;
  const missing = now - seen > 350;
  if (state === 'align') {
    if (angle === undefined && !missing) return;
    const result = calibration.measure(angle ?? null, now);
    $('calibration').value = result.progress;
    switch (result.phase) {
      case 'missing': say('subtitle', 'Помести лицо в центр кадра'); break;
      case 'tilted': say('subtitle', 'Выпрями голову, чтобы начать'); break;
      case 'prepare': say('subtitle', 'Устройся поудобнее · ' + result.seconds + ' с'); break;
      case 'hold': say('subtitle', (nod ? 'Сохраняй эту позу' : 'Держи голову ровно') + ' · ' + result.seconds + ' с'); break;
      case 'ready': zero = result.zero; begin(2); break;
    }
  } else if (missing) {
    if (state !== 'lost') mode('lost', 'Лицо вне кадра', 'Вернись в кадр, чтобы продолжить');
  } else if (angle !== undefined) {
    const delta = angle === null ? 0 : angle - zero;
    steer = nod ? pitchInput(delta, fullTilt()) :
      inclination(delta, fullTilt(), adaptive.checked ? filter : null, dt);
    if (state === 'lost' && angle !== null) begin(2);
  }
}

function pause() {
  if (state === 'play' || state === 'count' || state === 'lost') mode('pause', 'Пауза', 'Пройдено ' + metres());
}
function finish() {
  hud();
  stopCamera();
  mode('over', record() ? 'Новый рекорд!' : 'Заезд окончен', metres() + '  ·  Бонусы × ' + game.collected + '  ·  Рекорд ' + best.toLocaleString('ru') + ' м');
  audio.effect('miss');
}
const messages = { crash: '−1 жизнь', bolt: 'Турбо!', shield: 'Щит!', block: 'Щит спас!' };
function effect(event) {
  audio.effect(event === 'crash' ? 'crash' : event === 'block' ? 'near' : 'bonus');
  clearTimeout(flashTimer);
  stage.classList.toggle('hit', event === 'crash');
  say('flash', messages[event]);
  show('flash', true);
  $('flash').animate([{opacity:1},{opacity:1,offset:.55},{opacity:0,translate:'0 -25px'}], 730);
  flashTimer = setTimeout(() => { show('flash', false); stage.classList.remove('hit') }, 720);
}
function frame(now) {
  animation = requestAnimationFrame(frame);
  const dt = Math.min(.09, (now - previous) / 1000);
  previous = now;
  if (document.hidden || $('how').open || $('settings').open) return;
  if (state === 'menu' && !reduced.matches && now-lastIntro > 40) {
    view.intro(now/1000); lastIntro = now;
  }
  if (!['count','play','align','lost'].includes(state)) return;
  if (!manual) {
    try { scan(now) } catch { loader = model = null; failed('Распознавание прервалось. Попробуй ещё раз.'); return }
  }
  if (state === 'count') {
    const before = Math.ceil(count);
    count -= dt;
    if (count <= 0) { mode('play'); audio.effect('go') }
    else if (Math.ceil(count) !== before) { say('count', String(Math.ceil(count))); audio.effect('tap') }
  }
  if (state === 'play') {
    accumulator += dt;
    while (accumulator >= step) {
      accumulator -= step;
      const event = advance(game, input());
      if (event) effect(event);
      if (!game.hearts) return finish();
    }
    audio.rev(game.bike.vx*16 + (game.bike.contact ? 0 : 35));
  }
  if (state === 'play' || state === 'count') {
    hud();
    view.draw(game, input());
  }
}

$('start').onclick = () => start(false);
$('manual').onclick = () => { $('how').close(); start(true) };
$('fallback').onclick = () => start(true);
$('exit').onclick = menu;
$('pause').onclick = pause;
$('resume').onclick = () => manual ? begin(2) : align();
$('retry').onclick = () => start(manual);
$('tune').onclick = () => { pause(); $('settings').showModal() };
$('apply').onclick = () => $('settings').close();
$('help').onclick = () => { pause(); show('manual', state === 'menu'); $('how').showModal() };
$('close').onclick = () => $('how').close();
for (const el of [$('lower'), $('raise')]) {
  el.onpointerdown = e => {
    el.setPointerCapture(e.pointerId);
    touch = el === $('raise') ? 1 : -1;
  };
  el.onlostpointercapture = () => { touch = 0 };
}
document.addEventListener('keydown', e => {
  if ($('how').open || $('settings').open) return;
  if (e.code === 'Space' && !e.repeat && ['play','count','pause'].includes(state)) {
    e.preventDefault();
    if (state === 'pause') $('resume').click();
    else pause();
  } else if (e.key.startsWith('Arrow')) {
    e.preventDefault();
    keys.add(e.key);
  }
});
document.addEventListener('keyup', e => keys.delete(e.key));
window.addEventListener('blur', () => { keys.clear(); touch = 0 });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause() });
window.addEventListener('pagehide', () => { cancelAnimationFrame(animation); menu(); audio.pause(true) });
window.addEventListener('pageshow', e => {
  if (e.persisted) { audio.pause(false); animation = requestAnimationFrame(frame) }
});
function resize() {
  view.resize();
  if (state === 'menu') view.intro(0);
  else view.draw(game,input());
}
new ResizeObserver(resize).observe(stage);
resize();
menu();
animation = requestAnimationFrame(frame);
