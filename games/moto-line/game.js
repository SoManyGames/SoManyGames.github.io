import { Calibration, laneAngles, edge } from '../head-control.js?v=2';
import { faceScanner, faceTracker, filterSetting, TiltFilter } from '../tracking.js?v=1';
import { ride, advance, step, inclination, gestureHeight, cursorHeight, restingHeight, scrollGrade } from './ride.js?v=6';
import { scene } from './scene.js?v=6';
import { pitchAngles, pitchCamera, PitchCalibration, pitchInput } from './pitch.js?v=2';
import { FingerCalibration, fingerCamera, fingerHeight, reach } from './finger.js?v=4';

const $ = id => document.getElementById(id);
const show = (id, visible) => $(id).hidden = !visible;
function say(id, value) {
  if ($(id).textContent !== value) $(id).textContent = value;
}
const variant = window.frameElement?.dataset.variant;
const nod = variant === 'v2', finger = variant === 'v3';
const free = nod || finger;
const stage = $('stage'), video = $('video'), view = scene($('valley'), free);
const storage = free ? 'smg-moto-line-' + variant + '-' : 'smg-moto-line-';
const preview = finger ? $('handPreview') : video;
const audio = arcadeAudio($('sound'));
const adaptive = $('adaptive'), filter = new TiltFilter();
const camera = finger ? fingerCamera(video, () => adaptive.checked) :
  nod ? pitchCamera(video, () => adaptive.checked) : faceScanner(video);
filterSetting(adaptive, storage + 'filter', () => { filter.reset(); camera.reset(); });
const calibration = finger ? new FingerCalibration() : nod ? new PitchCalibration() : new Calibration();
if (window.frameElement) document.querySelector('.game-title').textContent = window.frameElement.title;
if (free) {
  stage.classList.add('free');
  show('altitude', true);
  say('drawing', 'Удерживай точку на одной высоте для ровной дороги. Для непрерывного подъёма или спуска сдвинь её дальше, пока шкала внизу не загорится. Камера будет следовать за трассой.');
  say('controls', 'Без камеры рисуй касанием или мышью. Удерживай у края экрана для подъёма или спуска. Работают кнопки и стрелки.');
}
if (finger) {
  preview.prepend(video);
  video.hidden = false;
  video.onresize = () => {
    if (video.videoHeight) preview.style.setProperty('--aspect', video.videoWidth / video.videoHeight);
  };
  document.querySelector('.heading p').textContent = 'Рисуй трассу пальцем перед камерой';
  say('movement', 'Движение пальца');
  say('setup', 'Локоть можно оставить на столе. Задержи указательный палец на удобной высоте. Она станет серединой трассы.');
} else if (nod) {
  document.querySelector('.heading p').textContent = 'Поднимай и опускай подбородок';
  say('setup', 'Смотри на экран, как тебе удобно. Камера запомнит это положение головы как середину трассы.');
}
const sensitivity = $('sensitivity'), reverse = $('reverse'), keys = new Set();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const newRide = () => ride(Math.random, free);
let game = newRide(), state = 'menu', best = 0, manual = false, touch = 0, steer = 0;
let stream, model, loader, session = 0, zero = 0, seen = 0;
let target = null;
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
  say('hint', finger ? 'Для быстрой прокрутки сдвинь палец на ' + Math.round(100 * reach(sensitivity.valueAsNumber)) + '% высоты кадра.' :
    nod ? 'Для быстрой прокрутки наклони голову на ' + fullTilt().toLocaleString('ru') + '° от исходного положения.' :
    'Максимальный уклон при наклоне на ' + fullTilt().toLocaleString('ru') + '°.');
  const tips = document.querySelectorAll('.tips span');
  if (free) {
    const lift = finger ? 'Подними палец' : 'Приподними подбородок';
    say('guide', lift + ', чтобы рисовать ' + (flipped ? 'ниже' : 'выше') +
      '. Опусти, чтобы рисовать ' + (flipped ? 'выше' : 'ниже') +
      '. Чтобы задать середину заново, поставь игру на паузу и нажми «Продолжить».');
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
  preview.hidden = true;
  show('fingertip', false);
  target = null;
}
function input() {
  const direction = reverse.checked ? -1 : 1;
  if (touch) return touch;
  if (keys.size) return Math.sign(Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown')) +
    direction * (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))));
  if (free) return target ?? 0;
  return manual ? 0 : direction * steer;
}
function hud() {
  say('distance', metres());
  say('speed', Math.round(Math.hypot(game.bike.vx, game.bike.vy) * 3.6) + ' км/ч');
  if (free) {
    const level = Math.round(game.bike.y - restingHeight) || 0;
    say('elevation', (level > 0 ? '+' : '') + level.toLocaleString('ru') + ' м');
    const command = input();
    const offset = cursorHeight(game, command) - game.cameraY;
    $('needle').style.top = (50 - Math.max(-1, Math.min(1, offset / 4.15)) * 44) + '%';
    $('meter').classList.toggle('scrolling', command !== 0 && Math.abs(scrollGrade(offset)) > 0);
  } else $('needle').style.left = (50 + input()*48) + '%';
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
  preview.hidden = !stream || !(aligning || riding || next === 'lost');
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
  game = newRide();
  say('best', best.toLocaleString('ru') + ' м');
  mode('menu');
}
function begin(seconds) {
  count = seconds;
  accumulator = 0;
  stage.append(preview);
  say('count', String(Math.ceil(count)));
  mode('count');
  audio.effect('tap');
}
function align() {
  calibration.reset();
  filter.reset();
  seen = 0;
  $('holder').append(preview);
  $('calibration').value = 0;
  if (free) {
    camera.reset();
    target = null;
  }
  if (finger) {
    show('fingertip', false);
    preview.style.removeProperty('--center');
    mode('align', 'Покажи руку', 'Держи указательный палец на удобной высоте. Это будет середина трассы.');
  } else mode('align', nod ? 'Смотри на экран' : 'Смотри прямо', 'Помести лицо в центр кадра');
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
  game = newRide();
  if (manual) return begin(2);
  if (!navigator.mediaDevices?.getUserMedia) return failed('Открой игру по HTTPS или выбери «Без камеры».');
  const current = session;
  mode('loading', 'Разреши камеру', finger ? 'Камера отслеживает высоту пальца' : 'Она нужна для управления наклонами головы');
  try {
    const media = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: 'user', width: { ideal: free ? 640 : 960 }, height: { ideal: free ? 480 : 720 }, frameRate: { ideal: 60 } }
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
    say('subtitle', finger ? 'Загружаем распознавание руки' : 'Загружаем распознавание наклонов');
    loader ??= (finger ? import('../pautina/vision.js?v=3').then(module => module.makeTracker(1)) :
      faceTracker({pose: !nod})).catch(() => { loader = null; return null });
    model = await loader;
    if (current !== session) return;
    if (!model) return failed('Не загрузилась модель. Попробуй ещё раз.');
    align();
  } catch (e) {
    if (current !== session) return;
    const reason = e.name === 'NotAllowedError' ? 'Разреши доступ в браузере' : 'Проверь подключение камеры';
    failed(reason + (free ? ' или рисуй пальцем по экрану.' : ' или играй кнопками.'));
  }
}

function setHeight(offset, time) {
  target = { offset: reverse.checked ? -offset : offset, time };
}

function trackFinger(point, now) {
  if (point) {
    seen = now;
    const dot = $('fingertip');
    dot.hidden = false;
    dot.style.left = point.x * 100 + '%';
    dot.style.top = point.y * 100 + '%';
    if (state === 'align') {
      const result = calibration.measure(point.y, now);
      preview.style.setProperty('--center', result.zero * 100 + '%');
      $('calibration').value = result.progress;
      if (result.progress < 1) return;
      zero = result.zero;
      target = { offset: 0 };
      begin(2);
      return;
    }
    setHeight(fingerHeight(point.y, zero, sensitivity.valueAsNumber), now);
    if (state === 'lost') begin(2);
  } else if (point === null || now - seen > 350) {
    show('fingertip', false);
    if (state === 'align') {
      calibration.reset();
      preview.style.removeProperty('--center');
      $('calibration').value = 0;
    } else if (state !== 'lost' && now - seen > 350) {
      $('holder').append(preview);
      mode('lost', 'Рука вне кадра', 'Покажи камере кисть целиком и слегка пошевели указательным пальцем.');
    }
  }
}

function scan(now) {
  if (finger) return trackFinger(camera.scan(model, now), now);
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
      case 'hold': say('subtitle', (nod ? 'Запоминаем середину. Не двигай головой' : 'Держи голову ровно') + ' · ' + result.seconds + ' с'); break;
      case 'ready':
        zero = result.zero;
        if (nod) setHeight(0, now);
        begin(2);
        break;
    }
  } else if (missing) {
    if (state !== 'lost') mode('lost', 'Лицо вне кадра', 'Вернись в кадр, чтобы продолжить');
  } else if (angle !== undefined) {
    if (nod) {
      // Hold the last drawn height through a dropped detection.
      if (angle === null) target = null;
      else setHeight(gestureHeight(pitchInput(angle - zero, fullTilt())), now);
    } else {
      steer = inclination(angle === null ? 0 : angle - zero, fullTilt(), adaptive.checked ? filter : null, dt);
    }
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
if (free) {
  stage.onpointerdown = e => {
    if (!manual || !e.isPrimary || e.button !== 0 || e.target.closest('button') ||
        (state !== 'count' && state !== 'play')) return;
    stage.setPointerCapture(e.pointerId);
    target = { offset: view.heightAt(e.clientY), time: e.timeStamp };
  };
  stage.onpointermove = e => {
    if (stage.hasPointerCapture(e.pointerId)) target = { offset: view.heightAt(e.clientY), time: e.timeStamp };
  };
  stage.onlostpointercapture = e => {
    if (manual && e.target === stage && target) {
      game.cursor = cursorHeight(game, target);
      target = null;
    }
  };
}
for (const el of [$('lower'), $('raise')]) {
  el.onpointerdown = e => {
    el.setPointerCapture(e.pointerId);
    if (manual) target = null;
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
    if (manual) target = null;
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
