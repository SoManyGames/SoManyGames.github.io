import { raisedTips } from './round.js?v=4';

const feed = document.getElementById('feed');
const marks = document.getElementById('marks');
const ctx = marks.getContext('2d');
let tracker, stream, frame, session = 0;

export function stopCamera() {
  session++;
  cancelAnimationFrame(frame);
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  feed.srcObject = null;
  ctx.clearRect(0, 0, marks.width, marks.height);
}

function drawCount(wrist, count, width, height) {
  const r = Math.min(width, height) * .056;
  const x = Math.max(r + 3, Math.min(width - r - 3, wrist.x * width));
  const y = Math.max(r + 3, Math.min(height * .8, wrist.y * height));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(-1, 1); // The preview and the landmark canvas are mirrored.
  ctx.fillStyle = '#22183e';
  ctx.strokeStyle = '#fffdf6';
  ctx.lineWidth = r * .1;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = count ? '#d5fa58' : '#fffdf6';
  ctx.font = '800 ' + (r * 1.25) + 'px Manrope, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(count), 0, 0);
  ctx.restore();
}

function drawHands(result) {
  if (marks.width !== feed.videoWidth || marks.height !== feed.videoHeight) {
    marks.width = feed.videoWidth;
    marks.height = feed.videoHeight;
  }
  const { width, height } = marks;
  ctx.clearRect(0, 0, width, height);
  if (!result.landmarks.length) return null;
  let count = 0;
  result.landmarks.forEach((points, i) => {
    const tips = raisedTips(result.worldLandmarks[i], points, width / height);
    count += tips.length;
    for (const index of tips) {
      const {x, y} = points[index];
      ctx.beginPath();
      ctx.arc(x * width, y * height, Math.min(width, height) * .017, 0, 2 * Math.PI);
      ctx.fillStyle = '#d5fa58';
      ctx.fill();
      ctx.lineWidth = Math.max(2, height / 230);
      ctx.strokeStyle = '#22183e';
      ctx.stroke();
    }
    if (result.landmarks.length === 2) drawCount(points[0], tips.length, width, height);
  });
  return count;
}

export async function startCamera(ready, onCount, fail) {
  const token = ++session;
  if (!navigator.mediaDevices?.getUserMedia) {
    fail('Камера недоступна. Открой игру по HTTPS или выбери режим без камеры.');
    return;
  }
  try {
    const active = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } }
    });
    if (session !== token) {
      active.getTracks().forEach(track => track.stop());
      return;
    }
    stream = active;
    stream.getVideoTracks()[0].onended = () => {
      if (session === token) fail('Камера отключилась. Подключи её и попробуй снова.');
    };
    feed.srcObject = stream;
    await feed.play();
    if (session !== token) return;
    tracker ??= import('../pautina/vision.js?v=2').then(module => module.makeTracker(2))
      .catch(error => { tracker = null; throw error; });
    const detector = await tracker;
    if (session !== token) return;
    ready();
    let last = -Infinity, time = -1;
    function detect(t) {
      if (session !== token) return;
      if (feed.readyState >= 2 && feed.currentTime !== time && t - last >= 30) {
        time = feed.currentTime;
        last = t;
        try {
          const result = detector.detectForVideo(feed, t);
          onCount(drawHands(result), t);
        } catch {
          fail('Не удалось распознать руки. Попробуй снова или играй без камеры.');
          return;
        }
      }
      frame = requestAnimationFrame(detect);
    }
    frame = requestAnimationFrame(detect);
  } catch (error) {
    if (session !== token) return;
    const reasons = {
      NotAllowedError: 'Нет доступа к камере. Разреши доступ в браузере или играй без камеры.',
      NotFoundError: 'Камера не найдена. Попробуй режим без камеры.',
      NotReadableError: 'Камера занята. Закрой другие приложения с камерой.'
    };
    fail(reasons[error.name] || 'Не удалось запустить камеру. Попробуй снова или играй без камеры.');
  }
}
