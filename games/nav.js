// Порядок игр и названия задаёт каталог games.js.
(() => {
  const bar = document.querySelector('[data-game-nav]');
  if (!bar) return;
  // Публичный адрес игры — каталог с index.html. Внутреннюю страницу открывает плеер.
  const player = window.frameElement?.id === 'game-player' && window.parent.smgPlayer;
  if (!player) {
    if (window === window.top && location.pathname.endsWith('/play.html')) location.replace('./' + location.search);
    return;
  }
  const index = games.findIndex(game => game.id === bar.dataset.gameNav);
  const controls = [...bar.children];
  const home = document.createElement('a');
  home.className = 'game-brand';
  home.href = '../../#games';
  home.target = '_top';
  home.title = 'В меню';
  home.setAttribute('aria-label', 'SoManyGames — в меню');
  home.innerHTML = '<img src="../../assets/logo.svg" alt="" width="34" height="30"><span>SoMany<b>Games</b></span>';

  const title = document.createElement('strong');
  title.className = 'game-title';
  title.textContent = games[index]?.title || document.title;
  const actions = document.createElement('div');
  actions.className = 'game-actions';
  const icon = path => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + path + '"/></svg>';
  if (index >= 0 && games.length > 1) {
    const next = games[(index + 1) % games.length];
    const link = document.createElement('a');
    link.className = 'game-next';
    link.href = new URL(next.url, home.href);
    link.title = 'Следующая игра — ' + next.title;
    link.setAttribute('aria-label', link.title);
    link.innerHTML = '<span>Следующая игра</span>' + icon('M4 5l10 7-10 7zM19 5v14');
    link.target = '_top';
    link.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      player.next(next.id);
    });
    actions.append(link);
  }
  actions.append(...controls);
  const full = document.createElement('button');
  full.type = 'button';
  full.id = 'fullscreen';
  actions.append(full);
  bar.replaceChildren(home, title, actions);

  const root = document.documentElement;
  function showState(expanded) {
    root.classList.toggle('expanded', expanded);
    full.title = expanded ? 'Выйти из полноэкранного режима' : 'На весь экран';
    full.setAttribute('aria-label', full.title);
    full.setAttribute('aria-pressed', String(expanded));
    full.innerHTML = icon(expanded
      ? 'M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5'
      : 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5');
  }
  player.connect(window, showState);
  full.addEventListener('click', () => player.toggle());
  // Для прямой ссылки первый клик по режиму игры заменяет «Играть» в каталоге.
  document.addEventListener('click', event => {
    if (event.target.closest('[data-game-start]') && navigator.userActivation?.isActive !== false) player.start();
  });
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !root.classList.contains('expanded') || document.querySelector('dialog[open]')) return;
    event.stopPropagation();
    player.toggle();
  }, true);
})();
