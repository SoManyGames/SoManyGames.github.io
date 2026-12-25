// games.js содержит ссылки относительно каталога сайта.
const gameNav = document.querySelector('[data-game-nav]');
const gameIndex = games.findIndex(game => game.id === gameNav.dataset.gameNav);
if (gameIndex >= 0 && games.length > 1) {
  const next = games[(gameIndex + 1) % games.length];
  const link = document.createElement('a');
  link.href = new URL(next.url, gameNav.querySelector('a').href);
  link.title = 'Следующая игра — ' + next.title;
  link.setAttribute('aria-label', link.title);
  link.innerHTML = 'Следующая игра <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>';
  gameNav.append(link);
}
