import { videoFrames } from '../tracking.js?v=1';
import { renderer } from './renderer.js?v=1';

const $ = id => document.getElementById(id);
const stage = $('stage'), video = $('feed'), sample = $('sample');
const filters = [...document.querySelectorAll('.filters button')];
const settings = [64, 59, 70, 67, 22].map(amount => ({ amount, weight: 2 }));
const frames = videoFrames(video, 'Фильтр');
const render = renderer($('view'), refresh);
let mode = 0, live = false, compare = true, mirror = false;
let request = 0, loop, noticeTimer;

function message(text) {
  clearTimeout(noticeTimer);
  $('message').textContent = text;
  $('message').hidden = !text;
  if (text) noticeTimer = setTimeout(() => { $('message').hidden = true; }, 5500);
}

function refresh() {
  const source = live ? video : sample;
  if (live ? video.readyState < 2 : !sample.naturalWidth) return;
  const { width, height } = stage.getBoundingClientRect();
  if (!width || !height) return;
  return render(source, width, height, mode, settings[mode],
    compare ? $('split').valueAsNumber / 100 : 0, live && mirror);
}

function previews() {
  filters.forEach((button, i) => {
    const thumb = button.querySelector('canvas');
    thumb.width = thumb.height = 144;
    thumb.getContext('2d').drawImage(render(sample, 144, 144, i, settings[i]), 0, 0, 144, 144);
  });
  refresh();
}

function showComparison(enabled) {
  compare = enabled;
  $('compare').setAttribute('aria-pressed', String(enabled));
  $('divider').hidden = !enabled;
  stage.style.setProperty('--split', $('split').value + '%');
  refresh();
}

function showSettings(open) {
  $('settings').hidden = !open;
  $('tune').setAttribute('aria-expanded', String(open));
}

function select(i) {
  mode = i;
  filters.forEach((button, j) => button.setAttribute('aria-pressed', String(i === j)));
  $('amount-label').textContent = mode === 4 ? 'Размер граней' : 'Чувствительность';
  $('weight').parentElement.hidden = mode === 4;
  for (const id of ['amount', 'weight']) {
    $(id).value = settings[mode][id];
    $(id).previousElementSibling.value = $(id).value + (id === 'amount' ? '%' : '');
  }
  refresh();
}

function release(stream) {
  stream?.getTracks().forEach(track => track.stop());
}

function stop() {
  request++;
  cancelAnimationFrame(loop);
  frames.reset();
  release(video.srcObject);
  video.srcObject = null;
  live = false;
  $('source').classList.remove('live');
  $('source').textContent = 'Пример';
  $('start').hidden = false;
  $('flip').hidden = $('snap').hidden = $('stop').hidden = true;
  refresh();
}

function tick(now) {
  frames.scan(now, refresh);
  loop = requestAnimationFrame(tick);
}

async function start(facing = 'environment', deviceId) {
  stop();
  const token = request;
  message('');
  showSettings(false);
  $('start').hidden = true;
  $('stop').hidden = false;
  $('source').textContent = 'Запуск…';
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      stop();
      message('Камера недоступна. Открой страницу в браузере через HTTPS.');
      return;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: {
        ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: { ideal: facing } }),
        width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 }
      }
    });
    if (token !== request) return release(stream);
    const [track] = stream.getVideoTracks();
    video.srcObject = stream;
    track.onended = () => {
      if (token !== request) return;
      stop();
      message('Камера отключилась. Нажми «Старт», чтобы подключить её снова.');
    };
    await video.play();
    if (token !== request) return;
    const current = track.getSettings();
    mirror = current.facingMode === 'user';
    live = true;
    $('source').classList.add('live');
    $('source').textContent = 'Камера';
    $('snap').hidden = false;
    showComparison(false);
    loop = requestAnimationFrame(tick);
    if (!navigator.mediaDevices.enumerateDevices) return;
    const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
    if (token !== request) return;
    const cameras = devices.filter(d => d.kind === 'videoinput');
    if (cameras.length > 1) {
      $('flip').hidden = false;
      $('flip').onclick = () => {
        const index = cameras.findIndex(d => d.deviceId === current.deviceId);
        const next = cameras[(index + 1) % cameras.length];
        const facing = mirror ? 'environment' : 'user';
        start(facing, cameras.length === 2 || !current.facingMode ? next.deviceId : undefined);
      };
    }
  } catch (error) {
    if (token !== request) return;
    stop();
    const reason = {
      NotAllowedError: 'Разреши доступ к камере в настройках сайта и снова нажми «Старт».',
      NotFoundError: 'Камера не найдена. Попробуй фильтры на примере.',
      NotReadableError: 'Камера занята. Закрой другие приложения с камерой и повтори запуск.'
    };
    message(reason[error.name] || 'Не удалось включить камеру. Попробуй ещё раз.');
  }
}

$('snap').onclick = () => {
  const canvas = refresh();
  if (!canvas) return;
  canvas.toBlob(blob => {
    if (!blob) return message('Не удалось сохранить снимок.');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'outline-' + Date.now() + '.jpg';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }, 'image/jpeg', .94);
};
$('start').onclick = () => start();
$('stop').onclick = stop;
$('tune').onclick = () => showSettings($('settings').hidden);
$('compare').onclick = () => showComparison(!compare);
$('split').oninput = () => showComparison(true);
filters.forEach((button, i) => { button.onclick = () => select(i); });
for (const id of ['amount', 'weight']) {
  $(id).oninput = () => {
    settings[mode][id] = $(id).valueAsNumber;
    select(mode);
  };
}
stage.addEventListener('pointerdown', event => {
  if (!event.target.closest('#settings, #tune')) showSettings(false);
});
window.addEventListener('pagehide', stop);
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
new ResizeObserver(refresh).observe(stage);
stage.style.setProperty('--split', $('split').value + '%');
$('divider').hidden = false;
select(0);
if (sample.naturalWidth) previews();
else sample.onload = previews;
