import assert from 'node:assert/strict';
import test from 'node:test';
import { type LocaleRouteTable, localeSwitchTarget, resolveRoute } from './locale-switch';

const table: LocaleRouteTable = {
  routes: [
    'index',
    '404',
    '[seriesSlug]',
    'about',
    'library',
    'library/timeline/index',
    'library/timeline/[year]',
    'post/[...slug]',
    'post/[...slug].md',
    'posts/[...page]',
    'tags/[tag]',
    'rss.xml',
    'editor/index',
    'editor/preview',
  ],
  mirrorExempt: new Set(['404', 'editor/index', 'editor/preview', 'library/timeline/index', 'library/timeline/[year]']),
  defaultLocale: 'zh',
};

test('static routes win over dynamic ones', () => {
  assert.equal(resolveRoute(table, ['editor']), 'editor/index');
  assert.equal(resolveRoute(table, ['weekly']), '[seriesSlug]');
  assert.equal(resolveRoute(table, ['library', 'timeline', '2026']), 'library/timeline/[year]');
  assert.equal(resolveRoute(table, ['post', 'a', 'b']), 'post/[...slug]');
  assert.equal(resolveRoute(table, []), 'index');
  assert.equal(resolveRoute(table, ['no', 'such', 'page']), undefined);
});

test('a page every language has switches to itself', () => {
  for (const locale of ['zh', 'en']) {
    assert.equal(localeSwitchTarget(table, '/post/hello', locale), '/post/hello');
    assert.equal(localeSwitchTarget(table, '/tags/游戏', locale), '/tags/游戏');
    assert.equal(localeSwitchTarget(table, '/', locale), '/');
  }
});

test('a page without a mirror falls back to its nearest section in that language', () => {
  assert.equal(localeSwitchTarget(table, '/library/timeline/2026', 'en'), '/library');
  assert.equal(localeSwitchTarget(table, '/library/timeline', 'en'), '/library');
  assert.equal(localeSwitchTarget(table, '/editor/preview', 'en'), '/');
  // The default language still has it.
  assert.equal(localeSwitchTarget(table, '/library/timeline/2026', 'zh'), '/library/timeline/2026');
});

test('the 404 page sends every language home', () => {
  assert.equal(localeSwitchTarget(table, '/404', 'zh'), '/');
  assert.equal(localeSwitchTarget(table, '/404', 'en'), '/');
});
