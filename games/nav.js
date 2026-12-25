// Порядок игр и названия задаёт каталог games.js.
(() => {
  const bar = document.querySelector('[data-game-nav]');
  if (!bar) return;
  const index = games.findIndex(game => game.id === bar.dataset.gameNav);
  const controls = [...bar.children];
  const home = document.createElement('a');
  home.className = 'game-brand';
  home.href = '../../#games';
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
    actions.append(link);
  }
  actions.append(...controls);
  const full = document.createElement('button');
  full.type = 'button';
  full.id = 'fullscreen';
  actions.append(full);
  bar.replaceChildren(home, title, actions);

  // Разворачиваем всю страницу, чтобы панель оставалась доступной во время игры.
  const root = document.documentElement;
  const current = () => document.fullscreenElement || document.webkitFullscreenElement;
  function showState(expanded) {
    root.classList.toggle('expanded', expanded);
    full.title = expanded ? 'Выйти из полноэкранного режима' : 'На весь экран';
    full.setAttribute('aria-label', full.title);
    full.setAttribute('aria-pressed', String(expanded));
    full.innerHTML = icon(expanded
      ? 'M9 4v5H4m16 0h-5V4M4 15h5v5m6 0v-5h5'
      : 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5');
  }
  async function toggleScreen() {
    if (current()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      try { await exit.call(document); } catch { showState(!!current()); }
      return;
    }
    if (root.classList.contains('expanded')) {
      showState(false);
      return;
    }
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (request) {
      try { await request.call(root); return; } catch { /* Используем доступную область окна. */ }
    }
    showState(true);
  }
  full.addEventListener('click', toggleScreen);
  for (const name of ['fullscreenchange', 'webkitfullscreenchange']) {
    document.addEventListener(name, () => showState(!!current()));
  }
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !root.classList.contains('expanded') || document.querySelector('dialog[open]')) return;
    event.stopPropagation();
    toggleScreen();
  }, true);
  showState(!!current());
})();
