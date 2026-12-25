'use strict';

const $ = id => document.getElementById(id);
const scene = new SpaceScene($('sky'));
const audio = arcadeAudio($('sound'));
const nav = document.querySelector('.game-nav');
const pressed = new Set();
let flight = new Flight();
let screen = 'home', mode = 'voice', input = null, center = 0;
let last = 0, clock = 0, elapsed = 0, pointer = null, resumeFlight = false;
let best = 0, newBest = false;

function release() {
  input?.close();
  input = null;
  pointer = null;
  pressed.clear();
}

function updateScore() {
  $('score').textContent = flight.score;
  $('lives').setAttribute('aria-label', ['Нет жизней','1 жизнь','2 жизни','3 жизни'][flight.lives]);
  Array.from($('lives').children).forEach((el, i) => el.classList.toggle('lost', i >= flight.lives));
}

function switchScreen(next) {
  screen = next;
  elapsed = 0;
  $('stage').dataset.screen = next;
  const setup = next === 'connecting' || next === 'tuning';
  const flying = next === 'flying' || next === 'ready';
  const dialog = next === 'paused' || next === 'over' || next === 'error';
  $('home').hidden = next !== 'home';
  $('hud').hidden = !flying;
  $('dialog').hidden = !dialog;
  $('setup').hidden = !setup;
  $('progress').hidden = next !== 'tuning';
  $('sound').hidden = nav.hidden = !(dialog || next === 'home');
  $('meter').hidden = !(flying || next === 'tuning');
  $('inputIcon').setAttribute('href', mode === 'voice' ? '#mic' : '#hand');
  $('hint').hidden = true;
  $('results').hidden = next !== 'over';
  if (!flying && !setup) release();
  if (dialog) $('primary').focus({ preventScroll:true });
}

function home() {
  flight = new Flight();
  scene.fx.length = 0;
  switchScreen('home');
}

function modal(title, details, primary, action, secondary, alternative) {
  $('heading').textContent = title;
  $('details').textContent = details;
  $('primary').textContent = primary;
  $('primary').onclick = action;
  $('secondary').textContent = secondary;
  $('secondary').onclick = alternative;
}

function micError(error) {
  let text = 'Проверь, подключён ли микрофон. Можно играть пальцем или стрелками.';
  if (error?.name === 'NotAllowedError') text = 'Разреши доступ к микрофону в настройках браузера или играй пальцем.';
  if (error?.message === 'unsupported') text = 'Для микрофона открой игру по HTTPS в Chrome или Safari. Можно играть и пальцем.';
  modal('Нет микрофона', text, 'Попробовать ещё', () => start('voice', resumeFlight),
    'Без микрофона', () => start('touch'));
  switchScreen('error');
}

async function start(control, resume = false, tune = false) {
  release();
  mode = control;
  resumeFlight = resume;
  audio.activate();
  if (!resume) {
    flight = new Flight();
    scene.fx.length = 0;
    newBest = false;
    try { best = Number(localStorage.getItem('smg-kotolyot-' + mode)) || 0; } catch { best = 0; }
  }
  updateScore();
  if (mode === 'touch') {
    switchScreen('ready');
    return;
  }
  if (tune) center = 0;
  $('setupTitle').textContent = 'Включаем микрофон';
  $('setupText').textContent = 'Разреши доступ в браузере. Звук остаётся на устройстве.';
  switchScreen('connecting');
  const mic = input = new VoiceInput(center, () => {
    if (input !== mic) return;
    if (screen === 'flying' || screen === 'ready') resumeFlight = true;
    micError();
  });
  try {
    await mic.open();
    if (input !== mic) return;
    if (center) {
      switchScreen('ready');
    } else {
      $('setupTitle').textContent = 'Потяни «м-м-м»';
      $('setupText').textContent = 'Удерживай удобный звук одну секунду. Он задаст середину полёта.';
      $('progress').value = 0;
      switchScreen('tuning');
    }
  } catch (error) {
    if (input === mic) micError(error);
  }
}

function pause() {
  if (screen !== 'ready' && screen !== 'flying') return;
  const voice = mode === 'voice';
  modal('Пауза', voice ? 'Меняй высоту ноты. На вдохе ракета сохраняет высоту.' : 'Веди пальцем или мышью вверх и вниз. Можно играть стрелками.',
    'Продолжить', () => start(mode, true),
    voice ? 'Настроить голос заново' : 'Заново', () => start(mode, voice, voice));
  switchScreen('paused');
}

function finish() {
  $('total').textContent = flight.score;
  $('best').textContent = newBest ? 'Новый рекорд!' : 'Рекорд  ' + best;
  modal('Финиш!', 'Колец пройдено  ' + flight.passed, 'Ещё полёт', () => start(mode),
    mode === 'voice' ? 'Настроить голос заново' : 'Играть голосом', () => start('voice', false, true));
  switchScreen('over');
}

function signal(type, x, y, points) {
  scene.burst(type, x, y, points);
  updateScore();
  if (flight.score > best) {
    best = flight.score;
    newBest = true;
    try { localStorage.setItem('smg-kotolyot-' + mode, String(best)); } catch {}
  }
  if (type === 'miss') {
    $('impact').classList.add('hit');
    audio.effect('miss');
  } else if (type !== 'bead') audio.effect(type === 'perfect' ? 'great' : 'good');
}

function hint(message) {
  if ($('hint').textContent !== message) $('hint').textContent = message;
  $('hint').hidden = !message;
}

function control(now, dt) {
  const pitch = input?.pitch;
  if (pitch) {
    const value = input.read(now);
    if (screen === 'tuning') {
      $('progress').value = pitch.progress;
      if (pitch.center) {
        center = pitch.center;
        switchScreen('ready');
      } else if (elapsed > 6 && elapsed - dt <= 6) {
        $('setupText').textContent = 'Попробуй тянуть ровное «у-у-у» ближе к микрофону. Крик не нужен.';
      }
    }
    if (value !== null) flight.target = CENTER - value * TRAVEL;
  } else {
    const direction = Number(pressed.has('ArrowDown')) - Number(pressed.has('ArrowUp'));
    flight.target = clamp(flight.target + direction * dt * .64, CENTER - TRAVEL, CENTER + TRAVEL);
  }
  const quiet = pitch && now - pitch.lastTone > 350;
  $('meter').classList.toggle('quiet', !!quiet);
  if (screen === 'ready') {
    flight.steer(dt);
    const count = Math.ceil(2.4 - elapsed);
    const tip = pitch ? 'Выше нота — выше полёт' : 'Веди пальцем или стрелками';
    if (count > 0) hint(tip + ' · ' + count);
    else switchScreen('flying');
  } else if (screen === 'flying') {
    flight.tick(dt, signal);
    if (!flight.lives) return finish();
    hint(quiet && elapsed > 2.5 && now - pitch.lastTone > 3000 ? 'Потяни «м-м-м», чтобы сменить высоту' : '');
  }
  $('indicator').style.top = (50 + 46 * (flight.y - CENTER) / TRAVEL) + '%';
}

function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  const active = ['ready', 'flying', 'tuning'].includes(screen);
  if (!document.hidden) {
    elapsed += dt;
    if (active) control(now, dt);
    const moving = active || screen === 'home' || screen === 'connecting';
    if (moving) clock += dt;
    if (moving || scene.dirty) scene.draw(flight, clock, moving ? dt : 0, screen === 'home');
  }
  requestAnimationFrame(frame);
}

$('impact').onanimationend = () => $('impact').classList.remove('hit');
$('voice').onclick = () => start('voice', false, true);
$('touch').onclick = () => start('touch');
$('pause').onclick = pause;
$('cancel').onclick = () => {
  if (!resumeFlight) return home();
  switchScreen('ready');
  pause();
};
$('back').onclick = home;

function drag(event) {
  if (pointer !== event.pointerId) return;
  const box = $('sky').getBoundingClientRect();
  flight.target = clamp((event.clientY - box.top) / box.height, CENTER - TRAVEL, CENTER + TRAVEL);
}
$('sky').onpointerdown = event => {
  if (mode !== 'touch' || !['ready','flying'].includes(screen)) return;
  pointer = event.pointerId;
  $('sky').setPointerCapture(pointer);
  drag(event);
};
$('sky').onpointermove = drag;
$('sky').onlostpointercapture = () => { pointer = null; };

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.repeat) {
    if (screen === 'paused') $('primary').click();
    else if (['connecting','tuning'].includes(screen)) $('cancel').click();
    else pause();
  }
  if (mode === 'touch' && ['ArrowDown','ArrowUp'].includes(event.key)) {
    event.preventDefault();
    pressed.add(event.key);
  }
});
document.addEventListener('keyup', e => pressed.delete(e.key));
window.addEventListener('blur', () => pressed.clear());
function suspend() {
  if (screen === 'connecting' || screen === 'tuning') $('cancel').click();
  else pause();
  release();
}
document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); });
window.addEventListener('pagehide', suspend);
requestAnimationFrame(frame);
