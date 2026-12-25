// node --import tsx tests/library/share-pages.mjs dist
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { parse } from 'yaml';
import { sharePath } from '../../src/lib/library/share.ts';

const root = process.argv[2] || 'dist';
const site = parse(readFileSync('config/site.yaml', 'utf8')).site;
const read = (name) => readFileSync(resolve(root, name), 'utf8');
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined, args: ['--disable-gpu'] });
try {
  const page = await browser.newPage();
  await page.route('**/*', (r) => r.abort());
  const works = await page.evaluate((html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const props = JSON.parse(doc.querySelector('[data-library-shelf]').closest('astro-island').getAttribute('props'));
    return props.works[1].map(([, w]) => ({
      slug: w.slug[1],
      title: w.title[1],
      year: w.year?.[1],
      rating: w.rating?.[1],
      cover: w.coverUrl?.[1],
    }));
  }, read('library/index.html'));
  assert.ok(works.length);
  const paths = works.map((w) => sharePath(w.slug));
  assert.equal(new Set(paths).size, works.length);
  assert.deepEqual(readdirSync(resolve(root, 'library/share')).sort(), paths.map((p) => p.split('/')[3]).sort());
  for (const f of readdirSync(root).filter((f) => /^sitemap.*xml$/.test(f))) assert.ok(!read(f).includes('/library/share/'));
  const html = paths.map((path) => read(`${path.slice(1)}index.html`));
  const rows = await page.evaluate(
    (pages) =>
      pages.map((s) => {
        const doc = new DOMParser().parseFromString(s, 'text/html');
        const meta = (key) => doc.querySelector(`meta[property="og:${key}"]`)?.content;
        return {
          name: meta('title'),
          url: meta('url'),
          image: meta('image'),
          description: meta('description'),
          heading: doc.querySelector('h1')?.textContent,
          link: doc.querySelector('#work')?.getAttribute('href'),
          robots: doc.querySelector('[name="robots"]')?.content,
          scripts: Array.from(doc.scripts, (e) => e.src || e.textContent.trim()),
        };
      }),
    html,
  );
  for (const [i, w] of works.entries()) {
    const row = rows[i],
      url = new URL(paths[i], site.url);
    assert.equal(row.url, url.href, w.slug);
    assert.equal(row.name, row.heading, w.slug);
    assert.ok(row.name.startsWith(`${w.title} · `), w.slug);
    assert.ok(row.robots.includes('noindex'));
    assert.deepEqual(row.scripts, ["location.replace(document.getElementById('work').href);"]);
    assert.equal(row.link, `/library/?${new URLSearchParams({ work: w.slug, q: w.title })}`, w.slug);
    assert.equal(
      row.description,
      [site.title, '媒体库', w.rating === undefined ? '' : `★ ${w.rating}/100`].filter(Boolean).join(' · '),
      w.slug,
    );
    if (row.image) {
      assert.match(new URL(row.image).pathname, /^\/library-covers\/[a-f0-9]+\.webp$/);
      assert.equal(row.image, new URL(w.cover, site.url).href);
      assert.equal(new URL(row.image).origin, url.origin);
    }
    assert.ok(!/localhost|127\.0\.0\.1|astro-island|articleId|sourceUrl/.test(html[i]), w.slug);
  }
  console.log(
    'share pages',
    works.length,
    'bytes',
    html.reduce((n, s) => n + Buffer.byteLength(s), 0),
  );
} finally {
  await browser.close();
}
