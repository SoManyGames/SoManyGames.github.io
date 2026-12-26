const files = {
  chant: 'chant.mp3',
  music: 'groove.mp3', win: 'win.mp3', lose: 'lose.mp3',
  pop: '../fingers/pop.wav', sparkle: '../fingers/sparkle.wav'
};
const buffers = {};
const effects = new Set();
let context, music, playing = false, chatting = false;

const enabled = id => document.getElementById(id).getAttribute('aria-pressed') === 'true';

function play(name, volume, rate = 1, delay = 0, offset = 0, duration) {
  if (!buffers[name] || context.state !== 'running' || document.hidden) return;
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = buffers[name];
  source.playbackRate.value = rate;
  gain.gain.value = chatting ? volume * (name === 'music' ? .22 : .7) : volume;
  source.connect(gain).connect(context.destination);
  if (name === 'music') {
    source.loop = true;
    music = source;
  } else {
    effects.add(source);
    source.onended = () => effects.delete(source);
  }
  source.start(context.currentTime + delay, offset, duration);
}

function sync() {
  if (!playing || document.hidden || !enabled('music')) {
    music?.stop();
    music = null;
  } else if (!music) play('music', .24);
  if (!playing || document.hidden || !enabled('sound')) {
    for (const effect of effects) effect.stop();
    effects.clear();
  }
}

export function soundtrack(on, inCall = false) {
  chatting = inCall;
  playing = on;
  if (on && !context) {
    try { context = new (window.AudioContext || window.webkitAudioContext)() }
    catch { return }
    context.onstatechange = sync;
    for (const [name, file] of Object.entries(files)) {
      fetch(file).then(r => r.arrayBuffer()).then(data => context.decodeAudioData(data))
        .then(buffer => { buffers[name] = buffer; sync() })
        .catch(() => {}); // Missing audio must not block a match.
    }
  }
  if (on) context.resume().catch(() => {});
  sync();
}

export function cue(event) {
  if (!playing || !enabled('sound')) return;
  // Each half-second slice starts on the same frame as the matching syllable.
  // Keep the original clicks as a fallback if the voice has not loaded yet.
  if (buffers.chant && (event === 1 || event === 2 || event === 3)) {
    play('chant', .85, 1, 0, (event - 1) * .5, .5);
    return;
  }
  switch (event) {
    case 1: play('pop', .78, .85); break;
    case 2: play('pop', .78, 1.12); break;
    case 3: play('pop', .84, 1.5); play('sparkle', .58, 1.9, .04); break;
    case 'win': play('win', .8); break;
    case 'lose': play('lose', 1.05); break;
    case 'draw': play('pop', .65); play('pop', .65, 1, .2); break;
    case 'victory': play('win', .76, .9); play('sparkle', .86, 1, .44); break;
    case 'defeat': play('lose', 1, .83); play('lose', .8, .61, .52); break;
    case 'retry': play('pop', .55, .63); break;
    default: play('pop', .65, 1.3);
  }
}

for (const [id, label, key] of [['sound', 'звуки', 'smg-audio'], ['music', 'музыку', 'smg-rps-music']]) {
  const button = document.getElementById(id);
  function reflect(on) {
    button.setAttribute('aria-pressed', String(on));
    button.title = (on ? 'Выключить ' : 'Включить ') + label;
    button.setAttribute('aria-label', button.title);
  }
  try { reflect(localStorage.getItem(key) !== 'off') } catch { reflect(true) }
  button.onclick = () => {
    const on = !enabled(id);
    reflect(on);
    try { localStorage.setItem(key, on ? 'on' : 'off') } catch {}
    sync();
    if (playing && on) context?.resume().catch(() => {});
    if (id === 'sound' && on) cue('tap');
  };
}
