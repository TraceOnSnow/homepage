import assert from 'node:assert/strict';
import test from 'node:test';
import { publicLibraryWork } from './data';
import { shareKey, sharePath, shareTitle } from './share';

test('static work paths are distinct and stay within one safe path segment', () => {
  const names = ['笑傲江湖', 'A', 'a', '../?x#y', '<&"\'', 'u-41', 'con', '100%', '🎲'];
  assert.equal(new Set(names.map(shareKey)).size, names.length);
  for (const name of names) assert.match(sharePath(name), /^\/library\/share\/[a-z0-9-]+\/$/);
  assert.throws(() => shareKey(''));
});
test('share labels distinguish formats without copying notes', () => {
  const book = { title: '笑傲江湖', note: 'hidden' };
  assert.equal(shareTitle(book, '书籍'), '笑傲江湖 · 书籍');
  assert.equal(shareTitle({ ...book, year: '1990' }, '电影'), '笑傲江湖 · 电影 · 1990');
});
test('the public build source rejects private, draft, and removed works', () => {
  const item = { id: 1, title: 'A', slug: 'a', type: 'book', visibility: 'public', _status: 'published' };
  for (const change of [{ visibility: 'private' }, { _status: 'draft' }, { deletedAt: '2026-01-01' }])
    assert.equal(publicLibraryWork({ ...item, ...change }, 'https://example.org'), undefined);
});
