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
  // A variant has its own entry URL but shares the parent game's play.html and menu.
  const variant = document.currentScript.dataset.variant;
  if (variant) {
    const parent = routes.get(new URL('../', base.href).pathname);
    if (parent) routes.set(new URL('./', base.href).pathname, {
      ...parent, variant, title: parent.title + ' ' + variant.toUpperCase()
    });
  }
  const route = () => routes.get(location.pathname.replace(/index\.html$/, ''));
  const current = () => document.fullscreenElement || document.webkitFullscreenElement;
  const loading = document.createElement('a');
  loading.id = 'game-loading';
  loading.href = new URL('#games', site);
  loading.title = 'В меню';
  loading.setAttribute('aria-label', 'SoManyGames — в меню');
  loading.innerHTML = '<img width="48" height="42" alt="">';
  loading.firstChild.src = new URL('assets/logo.svg', site);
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

  function reveal(loaded) {
    if (loaded !== frame || !loading.isConnected) return;
    loading.remove();
    frame.style.visibility = 'visible';
    frame.focus();
  }

  function render() {
    const game = route();
    if (game?.id === frame?.dataset.game && game?.variant === frame?.dataset.variant) return;

    // Удаление прежнего фрейма вызывает pagehide и освобождает его камеру и звук.
    onScreenChange = null;
    loading.remove();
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
    if (game.variant) frame.dataset.variant = game.variant;
    if (build) source.searchParams.set('build', build);
    frame.src = source.href;
    // Пока загружаются модули игры, кнопки ещё не обрабатывают нажатия.
    frame.style.visibility = 'hidden';
    frame.addEventListener('load', event => reveal(event.currentTarget), { once: true });
    document.body.append(loading, frame);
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
      child.document.addEventListener('DOMContentLoaded', () => reveal(child.frameElement), { once: true });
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
