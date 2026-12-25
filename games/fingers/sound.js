let context, music, playing = false;
const buffers = {};
const sources = new Set();

function play(name, volume, rate = 1, delay = 0) {
  if (!buffers[name] || context.state !== 'running') return;
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffers[name];
  source.playbackRate.value = rate;
  gain.gain.value = volume;
  source.connect(gain).connect(context.destination);
  if (name === 'groove') {
    source.loop = true;
    music = source;
  } else {
    sources.add(source);
    source.onended = () => sources.delete(source);
  }
  source.start(context.currentTime + delay);
}

function syncMusic() {
  if (!playing || document.hidden || !enabled('musicBtn')) {
    music?.stop();
    music = null;
  } else if (!music) play('groove', .37);
}

const enabled = id => document.getElementById(id).getAttribute('aria-pressed') === 'true';
function init() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  if (!context) {
    try { context = new Audio(); } catch { return; }
    context.onstatechange = syncMusic;
    for (const file of ['groove.mp3', 'pop.wav', 'sparkle.wav']) {
      fetch(file).then(r => r.arrayBuffer()).then(b => context.decodeAudioData(b))
        .then(buffer => { buffers[file.split('.')[0]] = buffer; syncMusic(); })
        .catch(() => {}); // Play on even if a sound failed to load.
    }
  }
  if (context.state === 'suspended') context.resume().catch(() => {});
}

export function soundtrack(on) {
  playing = on;
  if (on) init();
  syncMusic();
  if (!on) sources.forEach(s => s.stop());
}

export function cue(event) {
  if (!enabled('fxBtn') || document.hidden) return;
  if (event === 'miss') play('pop', .78, .54);
  if (event === 'start') play('pop', .65);
  if (event === 'hit' || event === 'first') {
    play('pop', .67, 1.22);
    if (event === 'first') play('sparkle', .47, 1.55, .07);
  }
  if (event === 'star1') play('pop', .65, .93);
  if (event === 'star2') play('pop', .7, 1.2);
  if (event === 'star3') {
    play('pop', .75, 1.5);
    play('sparkle', .8, 1, .04);
  }
}

for (const id of ['musicBtn', 'fxBtn']) {
  const button = document.getElementById(id);
  const key = 'smg-fingers-' + id;
  try { button.setAttribute('aria-pressed', localStorage.getItem(key) !== 'false'); } catch {}
  button.onclick = () => {
    button.setAttribute('aria-pressed', !enabled(id));
    try { localStorage.setItem(key, enabled(id)); } catch {}
    init();
    syncMusic();
    if (!enabled('fxBtn')) sources.forEach(s => s.stop());
    else if (id === 'fxBtn') cue('start');
  };
}
