// Этот порядок используется в каталоге и для кнопки «Следующая игра».
const games = [
  {
    id: 'fingers',
    title: 'На пальцах!',
    aliases: ['математика', 'счёт', 'пальцы', 'сложение', 'вычитание', 'Finger Math'],
    url: './games/fingers/',
    cover: './assets/fingers.webp',
    description: 'Реши 10 примеров в своём темпе. Показывай ответы на пальцах и получай бонусы за скорость и точность.',
    genre: 'Устный счёт',
    players: '1 игрок',
    controls: 'Жесты',
    badge: 'Новинка'
  },
  {
    id: 'face-racing',
    title: 'Face Racing',
    aliases: ['Фейс рейсинг', 'автомобили', 'машины'],
    url: './games/face-racing/',
    cover: './assets/racing.webp',
    description: 'Наклоняй голову, обгоняй машины и собирай молнии на трассе у моря.',
    genre: 'Гонки',
    players: '1 игрок',
    controls: 'Наклоны головы',
    badge: 'Новинка'
  },
  {
    id: 'morgni',
    title: 'Моргни!',
    aliases: ['Mogni'],
    url: './games/morgni/',
    cover: './assets/cover.webp',
    description: 'Глаза, нос и рот падают сверху. Моргай вовремя, чтобы собрать своё лицо!',
    genre: 'На реакцию',
    players: '1 игрок',
    controls: 'Мимика'
  },
  {
    id: 'pautina',
    title: 'Паутина',
    aliases: ['Паутина AR', 'Web shooter'],
    url: './games/pautina/',
    cover: './assets/pautina.jpg',
    description: 'Наведи кисть на цель и согни средний и безымянный пальцы, чтобы выстрелить паутиной!',
    genre: 'На меткость',
    players: '1 игрок',
    controls: 'Жесты',
    badge: 'Демо'
  }
];
