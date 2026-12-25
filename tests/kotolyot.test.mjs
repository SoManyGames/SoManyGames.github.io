import test from 'node:test';
import assert from 'node:assert/strict';
import { Flight, CENTER, TRAVEL, SHIP_X } from '../games/kotolyot/flight.js';
import { VoicePitch, makeDetector } from '../games/kotolyot/voice.js';

const ignore = () => {};

test('Анализатор различает высоту и громкость, пропускает тишину и шум', () => {
  for (const rate of [16000, 22050, 32000, 44100, 48000, 96000]) {
    const samples = new Float32Array(2 ** Math.ceil(Math.log2(rate * .042)));
    const detect = makeDetector(rate, samples.length);
    assert.equal(detect(samples), 0);
    for (const hz of [72, 90, 110, 130, 165, 204, 256, 309, 400, 564, 720, 840]) {
      for (const volume of [.025, .4]) {
        for (let i=0; i<samples.length; i++) {
          const phase = i * 2 * Math.PI * hz / rate;
          samples[i] = volume * (Math.sin(phase) + .48*Math.sin(2*phase) + .24*Math.sin(3*phase));
        }
        assert.ok(Math.abs(detect(samples)/hz - 1) < .02, rate + ' Hz, tone ' + hz);
      }
    }
    let seed = 5;
    for (let i=0; i<samples.length; i++) samples[i] = ((seed = seed*16807%2147483647)/2147483647-.5)*.8;
    assert.equal(detect(samples), 0);
  }
});

test('Индикатор видит шум без ноты, тихий и зашумлённый голос проходят настройку', () => {
  const detect = makeDetector(48000, 2048);
  const samples = new Float32Array(2048);
  let seed = 5;
  for (const [volume, noise] of [[0, .02], [.001, 0], [.01, .017]]) {
    const pitch = new VoicePitch();
    for (let frame=0; frame<25; frame++) {
      for (let i=0; i<samples.length; i++) {
        const phase = 2 * Math.PI * 138 * (i + frame*1440) / 48000;
        const random = (seed = seed*16807%2147483647) / 2147483647;
        samples[i] = volume*(Math.sin(phase)+.33*Math.sin(2*phase)) + noise*(random*2-1);
      }
      pitch.update(detect(samples), frame*30);
      assert.ok(detect.rms > .0005);
    }
    if (volume) assert.ok(Math.abs(pitch.center-138) < 5);
    else assert.equal(pitch.center, 0);
  }
  assert.equal(detect(samples.fill(.02)), 0);
  assert.ok(detect.rms < .00001);
});

test('До старта видна частота, короткие пропуски не сбрасывают настройку', () => {
  const pitch = new VoicePitch();
  for (let i=0; i<8; i++) pitch.update(145, i*30);
  assert.equal(pitch.hz, 145);
  assert.equal(pitch.center, 0);
  pitch.update(0, 490);
  assert.ok(pitch.progress > 0);
  for (let i=0; i<8; i++) pitch.update(150, 530+i*30);
  assert.ok(pitch.center >= 145 && pitch.center <= 150);
});

test('Калибровка требует устойчивого тона, короткий всплеск не сдвигает ракету', () => {
  const pitch = new VoicePitch();
  for (let i=0; i<30; i++) pitch.update(i%2 ? 110 : 250, i*30);
  assert.equal(pitch.center, 0);
  pitch.update(0, 1300);
  assert.equal(pitch.progress, 0);
  for (let i=0; i<20; i++) pitch.update(220, 1400+i*30);
  assert.equal(pitch.center, 220);
  assert.equal(pitch.update(440, 2020), 0);
  assert.equal(pitch.update(220, 2050), 0);
  assert.equal(pitch.update(0, 2080), null);
});

test('У разных голосов 81 последовательная высота без ступеней и плато', () => {
  for (const center of [100, 196, 320]) {
    const pitch = new VoicePitch(center);
    const flight = new Flight();
    let previous = 1;
    for (let i=-40; i<=40; i++) {
      const hz = center * 2 ** (i/120);
      for (let n=0; n<30; n++) {
        const value = pitch.update(hz, ((i+40)*30+n)*30);
        if (value !== null) flight.target = CENTER - value * TRAVEL;
        flight.steer(.03);
      }
      assert.ok(flight.y < previous);
      assert.ok(Math.abs(flight.y - (CENTER - i/40 * TRAVEL)) < .0001);
      previous = flight.y;
    }
  }
});

test('Плавный полёт при разных FPS и резкой смене ноты', () => {
  for (const fps of [30, 60, 120]) {
    const flight = new Flight();
    flight.target = 0;
    for (let i=0; i<fps; i++) {
      const old = flight.y;
      flight.steer(1/fps);
      assert.ok(flight.y < old && old-flight.y <= 1.321/fps);
    }
    assert.ok(Math.abs(flight.y - CENTER + TRAVEL) < .0001);
  }
});

test('Шарики и кольцо засчитываются по одному разу, за центр есть бонус', () => {
  const flight = new Flight();
  const g = flight.gates[0];
  flight.y = flight.target = g.y;
  const events = [];
  for (let i=0; i<130; i++) flight.tick(1/60, type => events.push(type));
  assert.deepEqual(events, ['bead','bead','bead','perfect']);
  assert.equal(flight.score, 180);
  assert.equal(flight.passed, 1);
  assert.equal(flight.lives, 3);
  const other = new Flight();
  other.gates[0].x = SHIP_X + .001;
  other.tick(.025, ignore);
  assert.equal(other.score, 100);
});

test('Один пропуск снимает одну жизнь, после трёх полёт прекращается', () => {
  const flight = new Flight();
  flight.y = flight.target = .86;
  for (let i=1; i<=3; i++) {
    flight.gates.length = 0;
    flight.addGate(SHIP_X + .005, .25, .48);
    for (let j=0; j<20; j++) flight.tick(.03, ignore);
    assert.equal(flight.lives, 3-i);
  }
  const end = flight.distance;
  flight.tick(.03, ignore);
  assert.equal(flight.distance, end);
});

test('Бесконечная трасса проходима, высоты и расстояния ограничены', () => {
  let seed = 5;
  const flight = new Flight(() => (seed = seed*16807%2147483647)/2147483647);
  for (let i=0; i<12000; i++) {
    const next = flight.gates.find(g => !g.result);
    assert.ok(next.y >= .225 && next.y <= .798);
    flight.target = next.y;
    flight.tick(1/30, ignore);
    assert.ok(flight.gates.length <= 3);
    assert.equal(flight.lives, 3);
  }
  assert.ok(flight.passed > 150);
});
