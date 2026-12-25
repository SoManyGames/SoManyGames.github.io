const words = ['один', 'два', 'три', 'четыре', 'пять'];

export function spokenNumber(transcript) {
  const word = transcript.toLowerCase().trim().replace(/[.,!?…]+$/, '');
  if (/^[1-5]$/.test(word)) return Number(word);
  const index = words.indexOf(word);
  return index < 0 ? null : index + 1;
}

// During fast speech the same sequence can be rewritten as "пять пять",
// "55" or groups of digits separated like a phone number.
function speechTokens(transcript) {
  return transcript.trim().replace(/(\S)[–—-](?=\S)/g, '$1 ')
    .replace(/[.,!?…]+$/, '').split(/[\s,]+/)
    .flatMap(word => /^[1-5]+$/.test(word) ? Array.from(word, Number) : [spokenNumber(word)]);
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
    let submitted = 0, previousLength = 0, retryValue = null;
    recognizer.onstart = () => {
      if (!active()) return;
      started = true;
      this.onState('listening');
    };
    recognizer.onspeechstart = () => { if (active()) this.onState('speaking'); };
    recognizer.onspeechend = () => { if (active()) this.onState('listening'); };
    recognizer.onresult = ({ results }) => {
      if (!active() || results.length < finalized) return;
      if (results.length > finalized) {
        this.onState(results[results.length - 1].isFinal ? 'listening' : 'speaking');
      }
      // The browser may revise, join or split interim results. Count each word
      // immediately, then keep its place until that part of the speech is final.
      let offset = 0, confirmed = 0;
      for (let i = finalized; i < results.length; i++) {
        const part = results[i];
        const numbers = speechTokens(part[0].transcript);
        const prior = Math.max(0, submitted - offset);
        // "три" followed by "три пять" adds only five. A revision of
        // "три" to "3" or even "два" cannot answer the next question.
        // Don't guess from a standalone phrase. A growing list of numbers
        // or a batch following a wrong answer is a series of attempts.
        let start = prior;
        if (!prior && numbers.length > 1) {
          if (numbers.includes(null)) start = numbers.length;
          else if (retryValue === null) start = previousLength > offset ? previousLength - offset : numbers.length;
        }
        // Only a rejected answer can be corrected in place. The recognizer
        // may also shorten the entire interim phrase to the latest word.
        const replacement = retryValue !== null && prior >= numbers.length &&
          i === results.length - 1 && numbers.at(-1) !== retryValue;
        if (replacement) start = numbers.length - 1;
        for (let j = start; j < numbers.length; j++) {
          const value = numbers[j];
          if (value === null) continue;
          submitted = offset + j + 1;
          retryValue = this.onNumber(value, replacement) === 'retry' ? value : null;
        }
        if (part.isFinal && submitted <= offset) this.onNumber(null);
        offset += numbers.length;
        if (part.isFinal) {
          finalized = i + 1;
          confirmed = offset;
        }
      }
      previousLength = offset - confirmed;
      submitted = previousLength ? Math.max(0, submitted - confirmed) : 0;
    };
    recognizer.onnomatch = () => { if (active() && !submitted) this.onNumber(null); };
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
