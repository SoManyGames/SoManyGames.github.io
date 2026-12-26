import {videoFrames, PointFilter, filterSetting} from '../tracking.js?v=1';
import {Battle, waves, handPose, blade} from './battle.js?v=1';
import {Scene} from './draw.js?v=1';
import {cameraFrame, environment} from './environment.js?v=1';
import {power, buzz, sound} from './sound.js?v=1';

const $ = id => document.getElementById(id);
const feed = $('feed'), arena = $('arena'), action = $('action');
const buffer = document.createElement('canvas'), frames = videoFrames(feed, 'Рука');
const position = new PointFilter(), direction = new PointFilter(), scene = new Scene(action);
const health = document.querySelectorAll('.health i');
const cameraGuide = $('guide').innerHTML;
let camera = true, facing = 'user', mirror, model, detector, paintWorld;
let battle, mode = 'lobby', session = 0, animation, previous, lastSwing, speed, lastHand;
let w, h, trail = [], pointer, signalSince, ending, hudKey;

function resetGrip() {
  trail = [];
  lastHand = pointer = null;
  position.reset();
  direction.reset();
  speed = lastSwing = 0;
  buzz(-1);
}
filterSetting($('adaptive'), 'neon-blade-filter', resetGrip);

function resize() {
  const size = $('stage').getBoundingClientRect();
  if (!size.width || !size.height) return;
  w = size.width;
  h = size.height;
  scene.resize(w, h);
  resetGrip();
  if (battle && !arena.hidden) scene.paint(battle, 0, performance.now(), []);
}
new ResizeObserver(resize).observe($('stage'));
resize();

function record() {
  const key = camera ? 'neon-blade-hand' : 'neon-blade-pointer';
  let best = 0;
  try {
    best = Number(localStorage.getItem(key)) || 0;
    if (mode === 'result' && battle.score > best) {
      best = battle.score;
      localStorage.setItem(key, best);
    }
  } catch {}
  $('record').hidden = !best;
  $('record').querySelector('b').textContent = best;
  return best;
}

function control(useCamera) {
  camera = useCamera;
  $('camera').setAttribute('aria-pressed', camera);
  $('manual').setAttribute('aria-pressed', !camera);
  $('guide').innerHTML = camera ? cameraGuide : 'Веди мышью или пальцем по экрану,<br>чтобы рубить дронов.';
  record();
}
$('camera').onclick = () => control(true);
$('manual').onclick = () => control(false);
record();

function stop() {
  session++;
  cancelAnimationFrame(animation);
  frames.reset();
  for (const track of feed.srcObject?.getTracks() || []) track.stop();
  feed.srcObject = null;
  resetGrip();
  power(false);
  $('world').hidden = true;
  $('switch').hidden = true;
}

function panel(state, title, info, label, fallback = false) {
  mode = state;
  $('panel').hidden = false;
  $('heading').textContent = title;
  $('message').textContent = info;
  $('resume').hidden = !label;
  $('resume').textContent = label;
  $('alternative').hidden = !fallback;
}

function home() {
  stop();
  mode = 'lobby';
  arena.hidden = $('panel').hidden = true;
  $('lobby').hidden = false;
  battle = null;
  record();
}
$('home').onclick = home;

function failure(message) {
  stop();
  panel('error', 'Камера недоступна', message, 'Повторить', true);
}

function pause() {
  if (mode !== 'live' && mode !== 'loading') return;
  stop();
  panel('pause', 'Пауза', 'Волна ' + (battle.wave+1) + ' из ' + waves.length + ' · Очки ' + battle.score, 'Продолжить');
}
$('pause').onclick = pause;
$('help').onclick = () => {
  pause();
  $('rules').showModal();
};
$('rules').addEventListener('click', event => {
  if (event.target === $('rules') && !event.target.matches(':hover')) $('rules').close();
});
document.addEventListener('keydown', event => {
  if (event.code !== 'Space' || event.repeat || $('rules').open || event.target.closest('button')) return;
  if (mode === 'live') pause();
  else if (mode === 'pause') start();
  else return;
  event.preventDefault();
});

async function start(fresh = false) {
  stop();
  const token = session;
  if (fresh) {
    battle = new Battle();
    resize();
  }
  power(true);
  $('lobby').hidden = true;
  arena.hidden = false;
  $('signal').hidden = $('banner').hidden = $('combo').hidden = true;
  hudKey = '';
  hud(false);
  if (camera) {
    panel('loading', 'Запуск камеры', 'Разреши доступ к камере для управления мечом.', '', true);
    if (!navigator.mediaDevices?.getUserMedia) {
      failure('Браузер не поддерживает камеру. Можно играть мышью или пальцем.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:false, video:{
        facingMode:{ideal:facing}, width:{ideal:1280}, height:{ideal:720}, frameRate:{ideal:60}
      }});
      if (token !== session) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      feed.srcObject = stream;
      const track = stream.getVideoTracks()[0];
      track.onended = () => { if (token === session) failure('Камера отключилась. Проверь подключение.'); };
      mirror = (track.getSettings().facingMode || facing) === 'user';
      $('message').textContent = 'Загружаем распознавание руки…';
      await feed.play();
      if (token !== session) return;
      model ??= import('../pautina/vision.js?v=3').then(m => m.makeTracker(1))
        .catch(error => { model = null; throw error; });
      detector = await model;
      if (token !== session) return;
      paintWorld ??= environment($('world'));
      $('switch').hidden = false;
    } catch (error) {
      if (token === session) failure(error.name === 'NotAllowedError'
        ? 'Разреши доступ к камере в браузере или выбери игру без камеры.'
        : 'Не удалось запустить камеру или распознавание руки. Попробуй ещё раз.');
      return;
    }
  }
  mode = 'live';
  $('panel').hidden = true;
  document.activeElement?.blur();
  previous = signalSince = performance.now();
  animation = requestAnimationFrame(loop);
}

$('start').onclick = () => start(true);
$('resume').onclick = () => start(mode === 'result');
$('alternative').onclick = () => { control(false); start(true); };
$('switch').onclick = () => {
  facing = mirror ? 'environment' : 'user';
  start();
};

function events(list) {
  for (const event of list) {
    scene.event(event);
    sound(event.type);
  }
}

function move(pose, now) {
  const next = {...blade(pose, w, h), time:now};
  const old = trail.at(-1);
  if (old && now - old.time > 245) trail = [];
  if (trail.length) {
    // Use a short window instead of a per-frame threshold on high refresh displays.
    const from = trail.find(p => now - p.time <= 82) || old;
    speed = Math.hypot(next.bx - from.bx, next.by - from.by) * 1000 /
      (Math.min(w,h) * Math.max(12, now - from.time));
    if (speed > 1.32 && now - lastSwing > 230) {
      sound('swing');
      lastSwing = now;
    }
    events(battle.slash(from, next, w, h));
  }
  trail.push(next);
  trail = trail.filter(p => now - p.time < 165);
  buzz(speed);
}

function scan(now) {
  const result = frames.scan(now, () => {
    cameraFrame(feed, buffer, w, h, mirror);
    const detection = detector.detectForVideo(buffer, now);
    const pose = handPose(detection?.landmarks[0], w, h);
    paintWorld(buffer, pose, w, h);
    $('world').hidden = false;
    if (!detection) return;
    return pose;
  });
  if (result === null || (result === undefined && lastHand && now - lastHand > 450)) {
    if (lastHand) {
      resetGrip();
      signalSince = now;
    }
  } else if (result) {
    lastHand = now;
    let pose = result;
    if ($('adaptive').checked) {
      pose = position.sample(result, now, Math.min(w,h));
      const dir = direction.sample({x:Math.sin(result.angle), y:Math.cos(result.angle)}, now, 2);
      pose.angle = Math.atan2(dir.x, dir.y);
    }
    move(pose, now);
  }
  return !!lastHand;
}

function point(event) {
  if (mode !== 'live' || camera || !event.isPrimary) return;
  const rect = action.getBoundingClientRect();
  if (!pointer) resetGrip();
  pointer = {x:event.clientX - rect.left, y:event.clientY - rect.top};
  if (!trail.length) manual(performance.now());
}
action.onpointerdown = event => {
  if (!camera && mode === 'live' && event.isPrimary) {
    action.setPointerCapture(event.pointerId);
    resetGrip();
    point(event);
  }
};
action.onpointermove = point;
action.onpointerleave = event => { if (!camera && event.pointerType === 'mouse') resetGrip(); };
action.onpointercancel = () => { if (!camera) resetGrip(); };

function manual(now) {
  if (trail.at(-1)?.time >= now) return true;
  const p = pointer || {x:w*.65, y:h*.56};
  const angle = (.5 - p.x/w) * .68;
  const offset = Math.min(w,h) * .195;
  move({x:p.x - Math.sin(angle)*offset, y:p.y + Math.cos(angle)*offset,
    angle, size:Math.min(w,h)*.123}, now);
  return true;
}

function hud(active) {
  const key = [battle.lives, battle.score, battle.wave, battle.combo, battle.banner > 0, active].join('/');
  if (key === hudKey) return;
  hudKey = key;
  $('score').textContent = battle.score;
  health.forEach((bar, i) => bar.classList.toggle('empty', i >= battle.lives));
  health[0].parentElement.setAttribute('aria-label', 'Жизней ' + battle.lives);
  $('wave').textContent = 'Волна ' + (battle.wave + 1) + ' / ' + waves.length;
  $('combo').hidden = battle.combo < 2;
  $('combo').textContent = 'Серия ×' + battle.combo;
  $('banner').hidden = !active || battle.banner <= 0;
  $('banner').textContent = battle.wave === waves.length - 1 ? 'Босс' : 'Волна ' + (battle.wave + 1);
}

function finish() {
  stop();
  mode = 'result';
  const best = record();
  panel('result', battle.lives ? 'Победа!' : 'Бой окончен',
    'Очки ' + battle.score + '  ·  Рекорд ' + best + '\nДронов сбито ' + battle.kills +
    '  ·  Лучшая серия ' + battle.bestCombo, 'Ещё раз');
}

function loop(now) {
  const dt = Math.min(.09, Math.max(0, (now - previous) / 1000));
  previous = now;
  let active = false;
  if (mode === 'live') {
    try { active = camera ? scan(now) : manual(now); }
    catch {
      model = null;
      failure('Сбой распознавания руки. Попробуй ещё раз.');
      return;
    }
    $('signal').hidden = active || now - signalSince < 240;
    if (!$('signal').hidden) {
      const message = now - signalSince > 4500
        ? 'Покажи всю ладонь при хорошем освещении' : 'Покажи руку в камеру';
      if ($('signal').textContent !== message) $('signal').textContent = message;
    }
    if (active) events(battle.update(dt));
    if (battle.over) {
      mode = 'ending';
      ending = now;
      $('switch').hidden = true;
      buzz(-1);
    }
  } else if (now - ending > 680) {
    finish();
    return;
  }
  scene.paint(battle, active || battle.over ? dt : 0, now, trail, camera ? buffer : null);
  hud(active);
  animation = requestAnimationFrame(loop);
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  if (mode === 'ending') finish();
  else pause();
});
window.addEventListener('pagehide', home);
