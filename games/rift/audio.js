// Short, event-driven effects. The button and preference are shared with the arcade.
export function makeAudio(button) {
  let context, output, noise, enabled = true, active = false, paused = false;
  const voices = new Set(), last = new Map();
  try { enabled = localStorage.getItem('smg-audio') !== 'off'; } catch {}

  function icon() {
    button.title = enabled ? 'Выключить звук' : 'Включить звук';
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-pressed', String(enabled));
    const waves = enabled ? 'M16 8q4 4 0 8M19 5q7 7 0 14' : 'M16 9l6 6m0-6-6 6';
    button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor"/><path d="' + waves + '"/></svg>';
  }

  function silence() {
    for (const voice of voices) voice.stop();
    voices.clear();
    last.clear();
  }

  function stop() {
    active = false;
    silence();
    context?.close().catch(() => {});
    context = output = noise = null;
  }

  function sync() {
    if (!active || !enabled || paused || document.hidden) {
      silence();
      context?.suspend().catch(() => {});
      return;
    }
    try {
      if (!context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) return;
        context = new Audio();
        // Keep simultaneous impacts from both hands at a comfortable level.
        output = context.createDynamicsCompressor();
        output.threshold.value = -12;
        output.knee.value = 10;
        output.ratio.value = 5;
        output.connect(context.destination);
        noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
      context.resume().catch(() => {});
    } catch { stop(); }
  }

  function play(event) {
    if (!context || !active || !enabled || paused || document.hidden) return;
    const now = context.currentTime;
    if (now - last.get(event) < .055) return;
    last.set(event, now);

    // A moving band of wind, or a pitched resonance with the same soft envelope.
    function layer(type, from, to, length, level, attack = .008, delay = 0) {
      const start = now + delay, end = start + length;
      const wind = type === 'wind';
      const voice = wind ? context.createBufferSource() : context.createOscillator();
      const tone = wind ? context.createBiquadFilter() : voice;
      const envelope = context.createGain();
      if (wind) {
        voice.buffer = noise;
        tone.type = 'bandpass';
        tone.Q.value = .78;
        voice.connect(tone);
      } else voice.type = type;
      tone.frequency.setValueAtTime(from, start);
      tone.frequency.exponentialRampToValueAtTime(to, start + Math.max(attack, length * .64));
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(level, start + attack);
      envelope.gain.exponentialRampToValueAtTime(.0001, end);
      tone.connect(envelope).connect(output);
      voices.add(voice);
      voice.onended = () => voices.delete(voice);
      if (wind) voice.start(start, Math.random() * .6);
      else voice.start(start);
      voice.stop(end);
    }
    function shards(count) {
      for (let i = 0; i < count; i++) {
        const pitch = 1100 + Math.random() * 1750;
        layer('sine', pitch, pitch * .96, .18 + Math.random() * .3, .022, .004, i * .027);
      }
    }

    switch (event) {
      case 'start':
        layer('wind', 190, 1600, 1.1, .27, .33);
        layer('sine', 72, 152, .93, .12, .23);
        layer('wind', 2200, 320, .78, .14, .085, .32);
        break;
      case 'ink':
        layer('wind', 1300, 3400, .28, .105, .055);
        layer('sine', 860, 1170, .21, .033, .02);
        break;
      case 'fire':
        layer('wind', 130, 3200, .26, .24, .085);
        layer('wind', 2700, 120, .72, .4, .024,.09);
        layer('triangle', 137, 40, .46, .14);
        break;
      case 'bolt':
        for(const offset of [0,.031,.13,.19]){
          layer('wind', 6700, 420, .145, .43, .002,offset);
          layer('sawtooth', 410, 59, .07, .047, .002,offset);
        }
        layer('wind', 310, 87, .65, .31, .035,.15);
        layer('sine', 109, 43, .4, .17, .01,.18);
        break;
      case 'charge':
        layer('wind', 290, 2300, .72, .18, .5);
        layer('triangle', 98, 260, .72, .058, .5);
        break;
      case 'cast':
        layer('wind', 4200, 470, .46, .26, .028);
        layer('sine', 355, 88, .24, .12);
        shards(3);
        break;
      case 'incoming':
        layer('wind', 180, 1250, .66, .32, .19);
        layer('triangle', 135, 57, .51, .1, .038);
        break;
      case 'shield':
        layer('wind', 120, 3100, .34, .18, .07);
        layer('sine', 264, 396, .43, .06);
        break;
      case 'block':
      case 'parry':
        layer('sine', 132, 45, .35, .22);
        shards(10);
        layer('wind', 730, 3900, .38, .19, .035);
        layer('sine', 660, 694, .75, .088);
        layer('sine', 1520, 1490, .6, .042);
        break;
      case 'hit':
        layer('sine', 195, 59, .25, .19);
        layer('wind', 3500, 420, .19, .21);
        break;
      case 'hurt':
        layer('triangle', 145, 44, .48, .21);
        layer('wind', 960, 155, .43, .32);
        break;
      case 'break':
        layer('wind', 5200, 290, .55, .28);
        layer('triangle', 187, 58, .34, .14);
        shards(8);
        break;
      case 'win':
        layer('wind', 540, 3600, 1.15, .16, .28);
        layer('sine', 185, 390, 1.2, .095, .25);
        shards(9);
        break;
      case 'lose':
        layer('wind', 1350, 105, 1.16, .28, .12);
        layer('triangle', 148, 48, 1.05, .13, .08);
        break;
    }
  }

  button.onclick = () => {
    enabled = !enabled;
    icon();
    try { localStorage.setItem('smg-audio', enabled ? 'on' : 'off'); } catch {}
    sync();
  };
  icon();
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', stop);
  return {
    activate() { active = true; paused = false; sync(); },
    play,
    pause(value) { paused = value; sync(); },
    stop
  };
}
