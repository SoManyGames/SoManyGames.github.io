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

    let started = false, finalized = 0;
    const submitted = [];
    recognizer.onstart = () => {
      if (!active()) return;
      started = true;
      this.onState('listening');
    };
    recognizer.onspeechstart = () => { if (active()) this.onState('speaking'); };
    recognizer.onspeechend = () => { if (active()) this.onState('listening'); };
    recognizer.onresult = ({ results }) => {
      if (!active() || results.length <= finalized) return;
      this.onState(results[results.length - 1].isFinal ? 'listening' : 'speaking');
      // The browser may revise, join or split interim results. Count each word
      // immediately, then keep its place until that part of the speech is final.
      let offset = 0;
      for (let i = finalized; i < results.length; i++) {
        const part = results[i];
        const numbers = part[0].transcript.trim().split(/\s+/).map(spokenNumber);
        const prior = submitted.slice(offset);
        const value = numbers.at(-1);
        // "три" followed by "три пять" adds only five. A revision of
        // "три" to "3" or even "два" cannot answer the next question.
        if (value !== null && numbers.length === prior.length + 1 &&
            prior.every((n, j) => numbers[j] === n)) {
          submitted.push(value);
          this.onNumber(value);
        } else if (part.isFinal && !prior.length) {
          this.onNumber(null);
        }
        if (part.isFinal) {
          finalized = i + 1;
          submitted.splice(0, numbers.length);
        } else {
          offset += numbers.length;
          if (offset > submitted.length) break;
        }
      }
      if (finalized === results.length) submitted.length = 0;
    };
    recognizer.onnomatch = () => { if (active() && !submitted.length) this.onNumber(null); };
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
