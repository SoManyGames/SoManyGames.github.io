// Порядок карточек соответствует порядку в списке. Первая игра открывается с главного баннера.
const games = [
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
    controls: 'Мимика',
    badge: 'Новинка'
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
