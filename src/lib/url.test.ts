import assert from 'node:assert/strict';
import test from 'node:test';
import { localePagePath, pagedPath, withTrailingSlash } from './url';

const localizedPath = (path: string, locale: string) => localePagePath(path, locale, 'zh');

test('internal page paths take the trailing slash of their canonical URL', () => {
  assert.equal(withTrailingSlash('/post/a'), '/post/a/');
  assert.equal(withTrailingSlash('/post/a/'), '/post/a/');
  assert.equal(withTrailingSlash('/tags/c%23'), '/tags/c%23/');
  assert.equal(withTrailingSlash('/'), '/');
  // Dots inside a slug are not file extensions.
  assert.equal(withTrailingSlash('/post/v1.2-notes'), '/post/v1.2-notes/');
});

test('files, queries and fragments keep their place', () => {
  assert.equal(withTrailingSlash('/rss.xml'), '/rss.xml');
  assert.equal(withTrailingSlash('/en/rss.xml'), '/en/rss.xml');
  assert.equal(withTrailingSlash('/post/a.md'), '/post/a.md');
  assert.equal(withTrailingSlash('/about#contact'), '/about/#contact');
  assert.equal(withTrailingSlash('/editor?from=/post/a.md'), '/editor/?from=/post/a.md');
  assert.equal(withTrailingSlash('#top'), '#top');
});

test('paged list paths end with a slash', () => {
  assert.equal(pagedPath('/posts', 2), '/posts/2/');
  assert.equal(pagedPath('/posts/', 7), '/posts/7/');
  assert.equal(pagedPath('/en/posts/', 3), '/en/posts/3/');
});

test('localized page paths always match the canonical form', () => {
  assert.equal(localizedPath('/post/hello', 'zh'), '/post/hello/');
  assert.equal(localizedPath('/post/hello', 'en'), '/en/post/hello/');
  assert.equal(localizedPath('categories/a/b', 'zh'), '/categories/a/b/');
  assert.equal(localizedPath('/', 'zh'), '/');
  assert.equal(localizedPath('/', 'en'), '/en/');
  assert.equal(localizedPath('/rss.xml', 'en'), '/en/rss.xml');
  assert.equal(localizedPath('/editor/', 'zh'), '/editor/');
});
