import assert from 'node:assert/strict';
import test from 'node:test';
import { publicLibraryWork } from '../library/data';
import type { LibraryWork } from '../library/types';
import { articleCoverIdentity, assignPoolCovers, resolveArticleCover } from './data';

const pool = ['/img/cover/1.webp', '/img/cover/2.webp', '/img/cover/3.webp'];
const work: LibraryWork = {
  id: 1,
  slug: 'a-game',
  title: 'A game',
  type: 'game',
  coverUrl: 'https://images.example.test/portrait.jpg',
  articleId: 7,
  articles: [],
};

test('explicit article artwork wins; canonical relationships support translated Payload IDs', () => {
  const post = { slug: 'review', payloadId: 8, payloadIds: [7, 8] };
  assert.deepEqual(resolveArticleCover(post, [work], pool, true), { src: work.coverUrl, source: 'work' });
  assert.deepEqual(resolveArticleCover({ ...post, cover: '/manual.webp' }, [work], pool, true), {
    src: '/manual.webp',
    source: 'manual',
  });
  assert.deepEqual(resolveArticleCover(post, [{ ...work, articleId: '7' }], pool, true).source, 'work');
});

test('files-mode explicit Work slugs remain compatible; Payload never revives stale slug or title matches', () => {
  const post = { slug: 'a-game', title: 'A game', works: ['a-game'] };
  assert.equal(resolveArticleCover(post, [work], pool, false).source, 'work');
  assert.equal(resolveArticleCover(post, [work], pool, true).source, 'pool');
  assert.equal(resolveArticleCover({ slug: 'a-game' }, [work], pool, false).source, 'pool');
  assert.equal(resolveArticleCover({ slug: 'review', payloadId: 42 }, [work], pool, true).source, 'pool');
});

test('public-Work sanitation keeps private, unpublished and trashed artwork out of article cards', () => {
  const input = { ...work, coverUrl: 'https://images.example.test/private.jpg', visibility: 'public', _status: 'published' };
  const works = [
    { ...input, visibility: 'private' },
    { ...input, _status: 'draft' },
    { ...input, deletedAt: '2026-01-01T00:00:00Z' },
  ]
    .map((doc) => publicLibraryWork(doc, 'https://cms.example.test'))
    .filter((doc): doc is LibraryWork => Boolean(doc));
  assert.equal(resolveArticleCover({ slug: 'review', payloadId: 7 }, works, pool, true).source, 'pool');
});

test('generic artwork is stable across list order, pagination, title edits and translation fallback', () => {
  const post = { slug: 'review', link: 'stable-review' };
  const first = resolveArticleCover(post, [], pool, true);
  for (let index = 0; index < 10; index++) {
    resolveArticleCover({ slug: `unrelated-${index}` }, [], pool, true);
    const edited = { ...post, title: `edited-${index}` };
    assert.deepEqual(resolveArticleCover(edited, [], pool, true), first);
  }
  assert.equal(articleCoverIdentity({ slug: 'en/review', payloadId: 8, payloadIds: [8, 7] }), 'payload:7');
  assert.equal(articleCoverIdentity({ slug: 'review', payloadId: 7, payloadIds: [7, 8] }), 'payload:7');
  assert.throws(() => resolveArticleCover(post, [], [], true), /at least one/);
});

test('multiple explicitly related Works choose the canonical relation then stable slug, independent of API order', () => {
  const other = { ...work, id: 2, slug: 'z-game', coverUrl: 'https://images.example.test/wide.jpg' };
  const legacy = { ...work, id: 3, slug: '0-legacy', articleId: 99 };
  const post = { slug: 'review', payloadId: 7, works: ['0-legacy'] };
  assert.deepEqual(resolveArticleCover(post, [legacy, other, work], pool, false), {
    src: work.coverUrl,
    source: 'work',
  });
  assert.deepEqual(
    resolveArticleCover(post, [work, other, legacy], pool, false),
    resolveArticleCover(post, [legacy, work, other], pool, false),
  );
  assert.equal(resolveArticleCover(post, [{ ...work, coverUrl: undefined }], pool, true).source, 'pool');
});

test('pool articles each get their own image, and a newer article never moves an older one', () => {
  const wide = Array.from({ length: 12 }, (_, index) => `/img/cover/${index + 1}.webp`);
  const posts = Array.from({ length: 10 }, (_, index) => ({ slug: `post-${index}`, date: new Date(2026, 0, index + 1) }));
  const first = assignPoolCovers(posts, [], wide, true);
  assert.equal(new Set(first.values()).size, posts.length);
  const later = assignPoolCovers([...posts, { slug: 'newest', date: new Date(2026, 5, 1) }], [], wide, true);
  for (const [identity, src] of first) assert.equal(later.get(identity), src);
  assert.equal(resolveArticleCover(posts[3], [], wide, true, first).src, first.get('post:post-3'));

  // Articles with their own artwork take nothing from the pool; translations share one image.
  const mixed = assignPoolCovers(
    [
      { slug: 'manual', cover: '/manual.webp', date: new Date(2026, 0, 1) },
      { slug: 'review', payloadId: 7, date: new Date(2026, 0, 2) },
      { slug: 'note', payloadId: 9, payloadIds: [9, 10], date: new Date(2026, 0, 3) },
      { slug: 'en/note', payloadId: 10, payloadIds: [9, 10], date: new Date(2026, 0, 3) },
    ],
    [work],
    wide,
    true,
  );
  assert.deepEqual([...mixed.keys()], ['payload:9']);

  // A pool smaller than the list still gives everyone an image.
  const small = assignPoolCovers(posts, [], pool, true);
  assert.equal(small.size, posts.length);
  assert.ok([...small.values()].every((src) => pool.includes(src)));
});
