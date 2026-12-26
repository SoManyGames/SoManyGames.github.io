// Этот порядок используется в каталоге и для кнопки «Следующая игра».
const games = [
  {
    id: 'riviera-run',
    title: 'Riviera Run',
    aliases: ['Ривьера', 'раннер', 'бег', 'прыжки', 'подкат', 'трамваи', 'run'],
    url: './games/riviera-run/',
    cover: './assets/riviera-run.webp',
    description: 'Пробеги по набережной и крышам трамваев! Поворачивай голову для смены полосы, подними подбородок для прыжка и опусти для подката.',
    genre: 'Раннер',
    players: '1 игрок',
    controls: 'Повороты и кивки',
    badge: 'Новинка'
  },
  {
    id: 'kitty',
    title: 'Я котик!',
    aliases: ['кот', 'котёнок', 'кошечка', 'маска', 'селфи', 'зеркало', 'эмоции', 'cat'],
    url: './games/kitty/',
    cover: './assets/kitty.webp',
    description: 'Примерь маску котика. Улыбнись, подмигни или удивись — котик повторит за тобой! Выполни пять заданий и сделай фото.',
    genre: 'AR-маска',
    players: '1 игрок',
    controls: 'Мимика',
    badge: 'Новинка'
  },
  {
    id: 'moto-line',
    title: 'Moto Line',
    variant: 'v2',
    aliases: ['Мотолайн', 'мотоцикл', 'мото', 'байк', 'мототриал', 'горы'],
    url: './games/moto-line/',
    cover: './assets/moto-line.webp',
    description: 'Приподними подбородок для подъёма, опусти для спуска. Объезжай барьеры и собирай молнии для разгона!',
    genre: 'Мототриал',
    players: '1 игрок',
    controls: 'Кивки головой',
    badge: 'Новинка'
  },
  {
    id: 'star-rush',
    title: 'Star Rush',
    aliases: ['Стар Раш', 'космос', 'корабль', 'спейс шутер', 'стрелялка', 'space shooter'],
    url: './games/star-rush/',
    cover: './assets/star-rush.webp',
    description: 'Наклоняй голову, уклоняйся от выстрелов и разбивай флот пришельцев. Корабль стреляет сам!',
    genre: 'Космический шутер',
    players: '1 игрок',
    controls: 'Наклоны головы',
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
    id: 'fingers',
    title: 'На пальцах!',
    aliases: ['математика', 'счёт', 'пальцы', 'сложение', 'вычитание', 'голосом', 'микрофон', 'Finger Math'],
    url: './games/fingers/',
    cover: './assets/fingers.webp',
    description: 'Реши 10 примеров в своём темпе. Покажи ответ на пальцах или назови число вслух. За скорость и точность получишь бонус!',
    genre: 'Устный счёт',
    players: '1 игрок',
    controls: 'Жесты и голос',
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
    id: 'kotolyot',
    title: 'Котолёт',
    aliases: ['кот', 'котёнок', 'ракета', 'голос', 'микрофон', 'ноты', 'пение', 'космос', 'kotolet'],
    url: './games/kotolyot/',
    cover: './assets/kotolyot.webp',
    description: 'Веди ракету через кольца и собирай звёзды. Чем выше нота, тем выше летит котёнок!',
    genre: 'Аркада',
    players: '1 игрок',
    controls: 'Голос',
    controlIcon: 'mic',
    badge: 'Новинка'
  },
  {
    id: 'husky',
    title: 'Хаски, танцуй!',
    aliases: ['пёс', 'собака', 'собачка', 'щенок', 'танцы', 'AR', 'Husky', 'Dog Dance'],
    url: './games/husky/',
    cover: './assets/husky.webp',
    description: 'Поставь танцующего хаски на свой стол. Погладь его, подними двумя пальцами или смени танец.',
    genre: 'AR-питомец',
    players: '1 игрок',
    controls: 'Касания',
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
    controls: 'Жесты'
  }
];
