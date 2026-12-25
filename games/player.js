// Полноэкранный режим принадлежит верхней странице. Игры сменяются внутри неё.
(() => {
  const script = new URL(document.currentScript.src);
  const site = new URL('../', script);
  const build = new URL(location.href).searchParams.get('v');
  const root = document.documentElement;
  const initialTitle = document.title;
  // При смене адреса через pushState ссылки и картинки каталога сохраняют исходную базу.
  const base = document.createElement('base');
  base.href = location.href;
  document.head.prepend(base);
  const routes = new Map(games.map(game => [new URL(game.url, site).pathname, game]));
  const route = () => routes.get(location.pathname.replace(/index\.html$/, ''));
  const current = () => document.fullscreenElement || document.webkitFullscreenElement;
  let frame, opener, onScreenChange;
  let autoStart = true;
  let expanded = false;

  function showState(value) {
    expanded = value;
    onScreenChange?.(value);
  }
  async function enter() {
    autoStart = false;
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (request) {
      try {
        await request.call(root);
        return;
      } catch {
        // Если браузер запретил полный экран, игра всё равно занимает всё окно.
      }
    }
    showState(true);
  }
  async function leave() {
    autoStart = false;
    if (current()) {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      try { await exit.call(document); } catch { showState(!!current()); }
    } else showState(false);
  }
  for (const name of ['fullscreenchange', 'webkitfullscreenchange']) {
    document.addEventListener(name, () => showState(!!current()));
  }

  function render() {
    const game = route();
    if (game?.id === frame?.dataset.game) return;

    // Удаление прежнего фрейма вызывает pagehide и освобождает его камеру и звук.
    onScreenChange = null;
    frame?.remove();
    frame = null;
    root.classList.toggle('playing', !!game);
    if (!game) {
      document.title = initialTitle;
      leave();
      opener?.focus({ preventScroll: true });
      return;
    }
    document.title = game.title + ' · SoManyGames';
    frame = document.createElement('iframe');
    frame.id = 'game-player';
    frame.dataset.game = game.id;
    frame.title = game.title;
    frame.allow = 'camera; microphone; autoplay; xr-spatial-tracking';
    const source = new URL('play.html' + script.search, new URL(game.url, site));
    if (build) source.searchParams.set('build', build);
    frame.src = source.href;
    document.body.append(frame);
    frame.focus();
  }

  function open(game) {
    history.pushState(null, '', new URL(game.url, site));
    render();
  }

  window.smgPlayer = {
    connect(child, update) {
      if (frame?.contentWindow !== child) return;
      onScreenChange = update;
      update(expanded);
    },
    next(id) {
      const game = games.find(item => item.id === id);
      if (game) open(game);
    },
    start() {
      if (autoStart && !expanded && !current()) enter();
    },
    toggle() {
      if (expanded || current()) leave();
      else enter();
    }
  };

  document.addEventListener('click', event => {
    const link = event.target.closest('a[href]');
    if (!link || link.target || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const game = link.origin === location.origin && routes.get(link.pathname);
    if (!game) return;
    event.preventDefault();
    opener = link;
    // Браузеру нужен сам клик, до любых загрузок и ожиданий.
    enter();
    open(game);
  });
  window.addEventListener('popstate', render);
  window.addEventListener('pageshow', event => {
    if (event.persisted) showState(!!current());
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && expanded) leave();
  });
  render();
})();
