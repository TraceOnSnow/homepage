// node --import tsx tests/library/public-links.mjs dist [optional public post snapshot root]
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { parse as yaml } from 'yaml';
import { headingMatchKey } from '../../src/lib/library/article-anchor.ts';
import { libraryWorkLink, resolveLibraryView } from '../../src/lib/library/view.ts';

const root = process.argv[2] || 'dist';
const posts = process.argv[3] || root;
const errors = [];
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined, args: ['--disable-gpu'] });
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  await page.route('**/*', (route) => route.abort());
  // Parse the built public island without running page scripts or contacting any hosts.
  const parse = (file) =>
    page.evaluate(
      (html) => {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const body = doc.querySelector('article[data-reader-content]');
        const decode = ([kind, value]) => {
          if (kind === 1) return value.map(decode);
          if (kind === 0 && value && typeof value === 'object')
            return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, decode(v)]));
          return value;
        };
        const island = doc.querySelector('[data-library-shelf]')?.closest('astro-island');
        return {
          works: island && decode(JSON.parse(island.getAttribute('props')).works),
          home: Array.from(doc.querySelectorAll('[data-home-works] li a'), (a) => [
            a.getAttribute('href'),
            a.querySelector('h3').textContent.trim(),
          ]),
          title: doc.querySelector('h1')?.textContent.trim(),
          content: Boolean(body?.textContent.trim()),
          headings: Array.from(body?.querySelectorAll('h2,h3,h4,h5,h6') || [], (h) => [
            h.id,
            h.textContent.trim(),
            doc.querySelectorAll(`#${CSS.escape(h.id || 'missing')}`).length,
          ]),
        };
      },
      readFileSync(file, 'utf8'),
    );
  const { works } = await parse(resolve(root, 'library/index.html'));
  if (!works?.length) throw Error('No public Works in library/index.html. Check build inputs.');
  const home = (await parse(resolve(root, 'index.html'))).home;
  const rule = yaml(readFileSync('config/site.yaml', 'utf8')).home?.favoriteWorks;
  const expected = rule ? Math.min(rule.limit, works.filter((w) => w.rating >= rule.minRating).length) : 0;
  if (home.length !== expected) errors.push(`Home: expected ${expected} links, got ${home.length}`);
  const seenHome = new Set();
  const pages = new Map();
  const ids = new Set();
  const slugs = new Set();
  const refs = works.flatMap((w) => w.articles.map((a) => [w, a]));
  for (const work of works) {
    const name = `${work.title} [${work.slug}]`;
    if (!work.slug?.trim() || slugs.has(work.slug) || work.id == null || ids.has(String(work.id)))
      errors.push(`${name} missing/duplicate identifier`);
    if (work.articleId != null && !work.articles.length)
      errors.push(`${name} missing public article (check publication/locale)`);
    ids.add(String(work.id));
    slugs.add(work.slug);
    const url = new URL(libraryWorkLink('/library/', work), 'https://example.org');
    url.searchParams.set('q', 'old title');
    url.searchParams.set('page', '99');
    url.searchParams.set('type', 'movie');
    const state = resolveLibraryView(url.searchParams, works);
    if (state.work !== work.slug || state.q !== work.title || state.type !== 'all' || state.page !== 1)
      errors.push(`${name} unstable URL`);
  }
  for (const [href, title] of home) {
    const url = new URL(href, 'https://example.org');
    const target = works.find((w) => w.slug === url.searchParams.get('work'));
    if (seenHome.has(target?.slug) || url.searchParams.get('q') !== title || (rule && !(target?.rating >= rule.minRating)))
      errors.push(`${title} duplicate or inconsistent favorite → ${href}`);
    seenHome.add(target?.slug);
    if (url.origin !== 'https://example.org' || url.pathname !== '/library/' || target?.title !== title)
      errors.push(`${title} home → ${href}`);
  }
  for (const [w, a] of refs) {
    const name = `${w.title} [${w.slug}] → ${a.url}`;
    try {
      const url = new URL(a.url, 'https://example.org');
      if (url.origin !== 'https://example.org' || !url.pathname.startsWith('/post/')) throw Error('invalid post path');
      const path = decodeURIComponent(url.pathname);
      if (path.includes('..') || /[\\:]/.test(path)) throw Error('unsafe post path');
      if (!pages.has(path)) pages.set(path, parse(resolve(posts, `.${path}`, 'index.html')));
      const doc = await pages.get(path);
      if (!doc.content || doc.title !== a.title) throw Error(`empty body or wrong article: ${doc.title}`);
      const id = decodeURIComponent(url.hash.slice(1));
      if (!id && refs.some(([other, b]) => other !== w && b.url.split('#')[0] === url.pathname))
        throw Error('shared post without fragment');
      if (id) {
        const heading = doc.headings.find(([key]) => key === id);
        if (!heading || heading[2] !== 1) throw Error('missing or duplicate heading');
        if (headingMatchKey(heading[1]) !== headingMatchKey(w.title)) throw Error(`review heading/alias: ${heading[1]}`);
      }
    } catch (e) {
      errors.push(`${name} ${e.message}`);
    }
  }
  console.log({
    works: works.length,
    home: home.length,
    articles: refs.length,
    pages: pages.size,
    anchors: refs.filter(([, a]) => a.url.includes('#')).length,
    errors: errors.length,
  });
  for (const message of errors) console.error(message);
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
}
