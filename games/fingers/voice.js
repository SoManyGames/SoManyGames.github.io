const words = ['один', 'два', 'три', 'четыре', 'пять'];

export function spokenNumber(transcript) {
  const word = transcript.toLowerCase().trim().replace(/[.,!?…]+$/, '');
  if (/^[1-5]$/.test(word)) return Number(word);
  const index = words.indexOf(word);
  return index < 0 ? null : index + 1;
}

const errors = {
  'not-allowed': 'Разреши доступ к микрофону в настройках сайта.',
  'service-not-allowed': 'Браузер запретил распознавание речи. Попробуй другой браузер.',
  'audio-capture': 'Не слышу микрофон. Проверь подключение и доступ к нему.',
  'language-not-supported': 'Этот браузер не распознаёт русскую речь. Попробуй другой браузер.',
  network: 'Нет связи с сервисом распознавания. Проверь интернет.'
};

export class VoiceInput {
  constructor(Recognition, onState, onNumber) {
    this.Recognition = Recognition;
    this.onState = onState;
    this.onNumber = onNumber;
  }

  stop() {
    clearTimeout(this.restart);
    const previous = this.current;
    this.current = null;
    previous?.abort();
  }

  start() {
    this.stop();
    this.onState('starting', 'Разреши доступ к микрофону');
    this.connect();
  }

  connect() {
    let recognizer;
    try {
      recognizer = new this.Recognition();
      recognizer.lang = 'ru-RU';
      recognizer.continuous = true;
      recognizer.interimResults = true;
    } catch {
      return this.onState('error', 'Распознавание речи недоступно. Попробуй другой браузер.');
    }
    this.current = recognizer;
    const active = () => this.current === recognizer;
    const fail = code => {
      if (!active()) return;
      this.stop();
      this.onState('error', errors[code] || 'Не удалось включить распознавание речи.');
    };

    let started = false, next = 0;
    recognizer.onstart = () => {
      if (!active()) return;
      started = true;
      this.onState('listening');
    };
    recognizer.onspeechstart = () => { if (active()) this.onState('speaking'); };
    recognizer.onspeechend = () => { if (active()) this.onState('listening'); };
    recognizer.onresult = ({ resultIndex = 0, results }) => {
      if (!active()) return;
      // Continuous recognition keeps earlier answers and revises interim words in place.
      for (let i = Math.max(next, resultIndex); i < results.length; i++) {
        const part = results[i];
        this.onState(part.isFinal ? 'listening' : 'speaking');
        this.onNumber(spokenNumber(part[0].transcript), part.isFinal);
        if (!part.isFinal) break;
        next = i + 1;
      }
    };
    recognizer.onnomatch = () => { if (active()) this.onNumber(null, true); };
    recognizer.onerror = ({ error }) => {
      // Silence is normal while the player is thinking. The end event will reconnect.
      if (error !== 'no-speech') fail(error);
    };
    recognizer.onend = () => {
      if (!active()) return;
      if (!started) return fail();
      this.current = null;
      this.onState('starting', 'Включаю микрофон…');
      this.restart = setTimeout(() => this.connect(), 200);
    };
    try {
      recognizer.start();
    } catch (error) {
      fail(error.name === 'NotAllowedError' ? 'not-allowed' : null);
    }
  }
}
