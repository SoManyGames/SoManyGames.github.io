'use strict';

const $ = selector => document.querySelector(selector);
const icon = name => '<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const save = (key, value) => {
  try { localStorage.setItem('smg-'+key, value); return true; }
  catch { return false; }
};
let favorites = new Set();
try { favorites = new Set(JSON.parse(localStorage.getItem('smg-favorites') || '[]')); } catch {}
const isFavorites = () => location.hash === '#favorites';
const search = $('#query');
const dialog = $('#panel');
const normal = text => text.trim().toLowerCase().replaceAll('ё', 'е');
let noticeTimer;
function notify(text) {
  clearTimeout(noticeTimer);
  const el = $('#notice');
  el.textContent = text;
  el.hidden = false;
  noticeTimer = setTimeout(() => el.hidden = true, 2500);
}

function reflectTheme() {
  const dark = document.documentElement.dataset.theme === 'dark';
  const label = dark ? 'Включить светлую тему' : 'Включить тёмную тему';
  $('#theme').title = label;
  $('#theme').setAttribute('aria-label', label);
  $('#theme').innerHTML = icon(dark ? 'sun' : 'moon');
  $('meta[name=theme-color]').content = dark ? '#161525' : '#f6f7fc';
}
$('#theme').onclick = () => {
  const root = document.documentElement;
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  save('theme', root.dataset.theme);
  reflectTheme();
};
reflectTheme();

function openPanel(id) {
  const content = $('#panel-content');
  content.replaceChildren($('#'+id).content.cloneNode(true));
  content.querySelector('h2').id = 'dialog-title';
  dialog.showModal();
  dialog.scrollTop = 0;
}
document.querySelectorAll('[data-open]').forEach(button => button.onclick = () => openPanel(button.dataset.open));
dialog.querySelector('.x').onclick = () => dialog.close();
dialog.addEventListener('click', event => {
  if (event.target.closest('.go-games')) {
    dialog.close();
    goTo('games');
  }
  if (event.target !== dialog) return;
  const r = dialog.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close();
});

async function share(url, title) {
  url = new URL(url, location.href).href;
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    try { await navigator.share({ title, url }); return; }
    catch (error) { if (error.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(url);
    notify('Ссылка скопирована');
  } catch {
    const content = $('#panel-content');
    content.innerHTML = '<div class="symbol">'+icon('share')+'</div><h2 id="dialog-title">Поделиться</h2><input aria-label="Ссылка" readonly>';
    const field = content.querySelector('input');
    field.value = url;
    field.onclick = () => field.select();
    dialog.showModal();
    field.select();
  }
}
$('[data-share]').onclick = () => share('./', 'SoManyGames — студия AR-игр');

function gameCard(game) {
  const card = $('#card').content.firstElementChild.cloneNode(true);
  for (const link of card.querySelectorAll('a')) link.href = game.url;
  card.querySelector('img').src = game.cover;
  card.querySelector('.badge').textContent = game.badge || '';
  card.querySelector('.badge').hidden = !game.badge;
  card.querySelector('h3 a').textContent = game.title;
  card.querySelector('.summary p').textContent = game.description;
  card.querySelector('.primary').setAttribute('aria-label','Играть в «'+game.title+'»');
  for(const [name,value] of [['bolt',game.genre], ['user',game.players], ['scan',game.controls]]) {
    if (!value) continue;
    const tag = document.createElement('li');
    tag.innerHTML = icon(name);
    tag.append(value);
    card.querySelector('ul').append(tag);
  }
  const like = card.querySelector('.favorite');
  function reflectLike() {
    const liked = favorites.has(game.id);
    like.setAttribute('aria-pressed',String(liked));
    like.title = liked ? 'Убрать из избранного' : 'В избранное';
    like.setAttribute('aria-label',like.title+' — '+game.title);
  }
  like.onclick = () => {
    const liked = favorites.has(game.id);
    if(liked) favorites.delete(game.id);
    else favorites.add(game.id);
    const saved = save('favorites',JSON.stringify([...favorites]));
    reflectLike();
    notify(!saved ? 'Изменения действуют до закрытия страницы' : liked ? 'Убрано из избранного' : 'Добавлено в избранное');
    if(isFavorites()) render();
  };
  reflectLike();
  const shareGame = card.querySelector('.share-game');
  shareGame.title = 'Поделиться игрой';
  shareGame.onclick = () => share(game.url,game.title+' — SoManyGames');
  return card;
}

function render() {
  const query = normal(search.value);
  const saved = isFavorites();
  const listed = games.filter(game => !saved || favorites.has(game.id));
  const results = listed.filter(game => normal([game.title,game.genre,game.controls,game.id,game.description,...(game.aliases || [])].join(' ')).includes(query));
  $('.hero').hidden = saved;
  $('#catalog-title').textContent = saved ? 'Избранное' : 'Все игры';
  $('#nav-games').setAttribute('aria-current',saved ? 'false' : 'page');
  $('#nav-favorites').setAttribute('aria-current',saved ? 'page' : 'false');
  $('#games-list').replaceChildren(...results.map(gameCard));
  $('.empty').hidden = results.length !== 0;
  if (!results.length) {
    const first = saved && !listed.length;
    $('.empty h3').textContent = first ? 'Здесь будут любимые игры' : 'Ничего не нашли';
    $('.empty p').textContent = first ? 'Нажимай на сердечко рядом с игрой, чтобы сохранить её здесь.' : 'Попробуй другое название или жанр.';
    $('#reset').textContent = first ? 'Все игры' : 'Сбросить поиск';
    $('#reset').onclick = () => { if(first) goTo('games'); else { search.value='';render();search.focus(); } };
  }
}
function goTo(section) {
  if (location.hash !== '#'+section) location.hash = section;
  else navigate();
}
function navigate() {
  search.value = '';
  render();
  if (location.hash==='#games') $('#games').scrollIntoView({block:'start'});
  else window.scrollTo(0,0);
}
for (const tab of ['games','favorites']) {
  $('#nav-'+tab).onclick = e => {e.preventDefault();goTo(tab)};
}
search.addEventListener('input',render);
window.addEventListener('hashchange',navigate);
$('#featured').href = games[0].url;
$('#featured').setAttribute('aria-label','Играть в «'+games[0].title+'»');
render();
