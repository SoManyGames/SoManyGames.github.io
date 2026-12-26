import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const root = new URL('../', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
const games = runInNewContext(read('games.js') + '\ngames');
const home = read('index.html');
const catalogVersion = home.match(/src="\.\/(games\.js[^"]*)"/)?.[1];
const playerScript = home.match(/src="\.\/games\/(player\.js[^"]*)"/)?.[1];
const playerStyle = home.match(/href="\.\/games\/(player\.css[^"]*)"/)?.[1];

test('На стартовом экране каждой игры одна кнопка запуска с подписью «Старт»', () => {
  for (const { id, url, badge } of games) {
    const page = read(url + 'play.html');
    const screen = page.replace(/<dialog\b[^>]*>[\s\S]*?<\/dialog>/g, '');
    const buttons = [...screen.matchAll(/<button\b[^>]*\bdata-game-start\b[^>]*>([\s\S]*?)<\/button>/g)];
    assert.deepEqual(buttons.map(m => m[1].replace(/<[^>]+>/g, '').trim()), ['Старт'], id);
    assert.doesNotMatch(page, /демо|(?:видео|фото|селфи|звук) оста(?:н)?[её]тся на устройстве/i, id);
    assert.notEqual(badge, 'Демо', id);
  }
});

test('Обычная ссылка Moto Line запускает V2 с управлением кивками', () => {
  const game = games.find(game => game.id === 'moto-line');
  assert.equal(game.variant, 'v2');
  assert.equal(game.controls, 'Кивки головой');
});

for (const [id, variant] of [['star-rush', 'v2'], ['moto-line', 'v1'], ['moto-line', 'v2'], ['moto-line', 'v3'], ['face-racing', 'v2'], ['riviera-run', 'v2']]) {
  test(id + ' ' + variant + ' открывается по отдельной ссылке с тем же каталогом и плеером', () => {
    const page = read('games/' + id + '/' + variant + '/index.html');
    assert.ok(page.includes('href="../../' + playerStyle + '"'));
    const registry = page.indexOf('src="../../../' + catalogVersion + '"');
    assert.ok(registry >= 0 && registry < page.indexOf('src="../../' + playerScript + '" data-variant="' + variant + '"'));
    assert.equal(games.find(game => game.id === id).url, './games/' + id + '/');
  });
}

test('Все игры из каталога используют общую панель и одинаковые версии её ресурсов', () => {
  assert.ok(catalogVersion && playerScript && playerStyle);
  const versions = new Set();
  const ids = new Set();
  for (const { id, title, url } of games) {
    assert.ok(title && id && !ids.has(id), 'Проверь название и уникальность id игры ' + id);
    ids.add(id);
    assert.equal(url, './games/' + id + '/');
    const shell = read(url + 'index.html');
    const registry = shell.indexOf('src="../../' + catalogVersion + '"');
    assert.ok(registry >= 0 && registry < shell.indexOf('src="../' + playerScript + '"'), id);
    assert.ok(shell.includes('href="../' + playerStyle + '"'), id);
    const page = read(url + 'play.html');
    assert.match(page, /<button\b[^>]*\bdata-game-start\b/, id);
    const menus = [...page.matchAll(/<nav\b[^>]*data-game-nav="([^"]*)"[^>]*>/g)];
    assert.deepEqual(menus.map(m => m[1]), [id], id);
    assert.match(menus[0][0], /class="game-nav"/);
    const css = page.match(/href="\.\.\/(nav\.css[^"]*)"/);
    const script = page.match(/src="\.\.\/(nav\.js[^"]*)"/);
    const catalog = page.indexOf('src="../../' + catalogVersion + '"');
    assert.ok(css && script && catalog >= 0 && catalog < script.index, id);
    assert.doesNotMatch(page, /id="fullscreen"/, id);
    versions.add(css[1] + ' ' + script[1]);
  }
  assert.equal(versions.size, 1, [...versions].join(', '));
  for (const directory of readdirSync(new URL('games/', root), { withFileTypes: true })) {
    if (!directory.isDirectory()) continue;
    const pages = readdirSync(new URL('games/' + directory.name + '/', root));
    if (pages.includes('index.html')) assert.ok(ids.has(directory.name), directory.name + ' отсутствует в каталоге');
  }
});
