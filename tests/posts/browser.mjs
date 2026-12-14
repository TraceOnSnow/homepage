// Real import/migration -> frozen Payload snapshot -> native Astro -> static browser.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { chromium, expect } from '@playwright/test';

const root = process.cwd();
const backend = path.join(root, 'services/payload');
const directory = await mkdtemp(path.join(tmpdir(), 'homepage-posts-browser-'));
const plan = path.join(directory, 'plan.json');
const snapshot = path.join(directory, 'snapshot.json');
const env = {
  ...process.env,
  NODE_ENV: 'production',
  DISABLE_PAYLOAD_HMR: 'true',
  NEXT_TELEMETRY_DISABLED: '1',
  PAYLOAD_SECRET: 'isolated-post-browser-secret-not-production',
  DATABASE_URL: `file:${directory}/payload.db`,
  MEDIA_DIR: `${directory}/media`,
  POSTS_FIXTURE_SNAPSHOT: snapshot,
};
const children = [];
let browser;
function start(command, args, options = {}) {
  const child = spawn(command, args, {
    cwd: root,
    env,
    ...options,
    detached: process.platform !== 'win32',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  children.push(child);
  let output = '';
  child.stdout.on('data', (data) => {
    output += data;
  });
  child.stderr.on('data', (data) => {
    output += data;
  });
  child.output = () => output;
  return child;
}
function signalTree(child, signal) {
  if (!child.pid) return;
  try {
    if (process.platform === 'win32') child.kill(signal);
    else process.kill(-child.pid, signal);
  } catch (error) {
    if (error.code !== 'ESRCH') throw error;
  }
}
async function run(command, args, options, expected = 0) {
  const child = start(command, args, options);
  const code = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', resolve);
  });
  assert.equal(code, expected, child.output().slice(-6000));
  return child.output();
}
try {
  await run('pnpm', ['content:plan', 'src/content/blog', plan]);
  await run(process.execPath, ['node_modules/payload/bin.js', 'migrate'], { cwd: backend });
  await run(process.execPath, ['--import', 'tsx', 'scripts/import-markdown.ts', plan], { cwd: backend });
  await run(process.execPath, ['--import', 'tsx', 'scripts/import-markdown.ts', plan, '--apply'], { cwd: backend });
  const refused = await run(
    process.execPath,
    ['--import', 'tsx', 'scripts/import-markdown.ts', plan, '--apply'],
    { cwd: backend },
    1,
  );
  assert.ok(refused.includes('would be overwritten'));
  await run(process.execPath, ['--import', 'tsx', 'tests/helpers/posts-snapshot.ts'], { cwd: backend });
  // Extend only this disposable frozen input; no content or production API writes.
  const coverFixture = JSON.parse(await readFile(snapshot, 'utf8'));
  const fixtureWorkCover = 'https://covers.example.test/portrait.svg';
  const fixturePoolCovers = ['https://covers.example.test/pool-a.svg', 'https://covers.example.test/pool-b.svg'];
  const nativeReview = coverFixture.posts.find((post) => post.link === 'native-review');
  assert.ok(nativeReview);
  nativeReview.publishedAt = '2030-01-01T00:00:00Z';
  for (const work of coverFixture.works) {
    if (['fallback-work', 'own-reaction'].includes(work.slug)) work.coverUrl = fixtureWorkCover;
  }
  const nextFixtureID = Math.max(...coverFixture.posts.map((post) => post.id)) + 1;
  coverFixture.posts.push(
    {
      id: nextFixtureID,
      title: 'Manual cover review',
      link: 'manual-cover-review',
      locale: 'zh',
      markdown: 'Manual cover fixture with the formula $O(n)$.',
      publishedAt: '2030-01-02T00:00:00Z',
      _status: 'published',
      frontmatter: { cover: '/img/cover/2.webp' },
    },
    {
      id: nextFixtureID + 1,
      title: 'Pool cover review',
      link: 'pool-cover-review',
      locale: 'zh',
      markdown: 'Pool cover fixture.',
      publishedAt: '2030-01-03T00:00:00Z',
      _status: 'published',
    },
  );
  coverFixture.coverPool = { version: 1, covers: fixturePoolCovers };
  await writeFile(snapshot, JSON.stringify(coverFixture), { mode: 0o600 });
  await run('pnpm', ['build'], {
    env: {
      ...env,
      CONTENT_SOURCE: 'payload',
      CONTENT_BUILD_SNAPSHOT: snapshot,
      PAYLOAD_URL: 'http://127.0.0.1:3399',
      CONTENT_BUILD_TOKEN: 'test-build-only-credential-at-least-32-chars',
    },
  });
  const html = await readFile('dist/post/protected-review/index.html', 'utf8');
  assert.ok(!html.includes('PROTECTED BODY MUST NEVER BE PUBLISHED IN PLAINTEXT'));
  await assert.rejects(readFile('dist/post/protected-review.md'));
  await assert.rejects(readFile('dist/post/private-draft/index.html'));
  // Posts are shared as articles; only real artwork gets a large card, the square avatar fallback a small one.
  const manualHtml = await readFile('dist/post/manual-cover-review/index.html', 'utf8');
  assert.match(manualHtml, /property="og:type" content="article"/);
  assert.match(manualHtml, /property="article:published_time" content="\d{4}-\d{2}-\d{2}"/);
  assert.match(manualHtml, /name="twitter:card" content="summary_large_image"/);
  // A post without its own cover shares the pool image its list card shows.
  const poolHtml = await readFile('dist/post/pool-cover-review/index.html', 'utf8');
  const poolOgImage = poolHtml.match(/property="og:image" content="([^"]+)"/)?.[1];
  assert.ok(fixturePoolCovers.includes(poolOgImage));
  assert.match(poolHtml, /name="twitter:card" content="summary_large_image"/);
  const aboutHtml = await readFile('dist/about/index.html', 'utf8');
  assert.match(aboutHtml, /property="og:type" content="website"/);
  assert.match(aboutHtml, /name="twitter:card" content="summary"/);
  // Markdown pages publish their own frontmatter description.
  const aboutDescription = (await readFile('src/pages/about.md', 'utf8')).match(/^description: "(.*)"$/m)?.[1];
  assert.ok(aboutDescription && aboutHtml.includes(`<meta name="description" content="${aboutDescription}"`));
  // Structured data comes from real data: no theme placeholder keywords, absolute URLs, ISO dates.
  const jsonLd = (html) =>
    [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(([, json]) => JSON.parse(json));
  const nodes = (html) => jsonLd(html).flatMap((data) => data['@graph'] ?? [data]);
  const placeholderKeywords = /博客|Astro|前端/;
  const homeHtml = await readFile('dist/index.html', 'utf8');
  const homeNodes = nodes(homeHtml);
  const website = homeNodes.find((node) => node['@type'] === 'WebSite');
  const person = homeNodes.find((node) => node['@type'] === 'Person');
  assert.ok(website && person, JSON.stringify(homeNodes));
  assert.match(website.url, /^https?:\/\/[^/]+\/$/);
  assert.ok(website.name && website.inLanguage && website.publisher['@id'] === person['@id'], JSON.stringify(website));
  assert.ok(person.name && /^https?:\/\//.test(person.url) && /^https?:\/\//.test(person.image), JSON.stringify(person));
  assert.ok(
    (person.sameAs ?? []).every((url) => /^https?:\/\//.test(url)),
    JSON.stringify(person),
  );
  // site.yaml keywords are empty, so neither the WebSite nor the page meta carries any.
  assert.ok(!('keywords' in website));
  assert.ok(!homeHtml.includes('<meta name="keywords"'));
  const notesHtml = await readFile('dist/post/markdown-notes/index.html', 'utf8');
  const notesPosting = nodes(notesHtml).find((node) => node['@type'] === 'BlogPosting');
  assert.deepEqual(notesPosting.keywords, ['dev', 'markdown', '技术']);
  assert.match(notesHtml, /<meta name="keywords" content="dev, markdown, 技术"/);
  assert.match(notesPosting.datePublished, /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2}))?$/);
  assert.equal(notesPosting.url, notesPosting.mainEntityOfPage['@id']);
  assert.match(notesPosting.url, /^https?:\/\/[^/]+\/post\/markdown-notes\/$/);
  assert.ok(notesPosting.headline && notesPosting.author.name && /^https?:\/\//.test(notesPosting.image));
  assert.match(notesHtml, new RegExp(`<link rel="canonical" href="${notesPosting.url}"`));
  const manualNodes = nodes(manualHtml);
  const manualPosting = manualNodes.find((node) => node['@type'] === 'BlogPosting');
  assert.ok(manualPosting && !('keywords' in manualPosting), JSON.stringify(manualPosting));
  assert.ok(!manualHtml.includes('<meta name="keywords"'));
  assert.ok(manualNodes.some((node) => node['@type'] === 'BreadcrumbList'));
  // A fallback copy under /en/ describes the original page, not itself.
  const enNotes = await readFile('dist/en/post/markdown-notes/index.html', 'utf8').catch(() => undefined);
  if (enNotes) assert.equal(nodes(enNotes).find((node) => node['@type'] === 'BlogPosting').url, notesPosting.url);
  for (const file of ['dist/index.html', 'dist/post/markdown-notes/index.html', 'dist/post/manual-cover-review/index.html']) {
    const keywords = nodes(await readFile(file, 'utf8')).flatMap((node) => node.keywords ?? []);
    assert.ok(!keywords.some((keyword) => placeholderKeywords.test(keyword)), `${file}: ${keywords}`);
  }
  // Search excerpts carry each formula once (MathML text), not MathML + TeX annotation + visual spans.
  assert.match(manualHtml, /<span class="katex-html"[^>]*data-pagefind-ignore/);
  let formulaExcerpt;
  for (const name of await readdir('dist/pagefind/fragment')) {
    const raw = gunzipSync(await readFile(path.join('dist/pagefind/fragment', name))).toString('utf8');
    const fragment = JSON.parse(raw.slice(raw.indexOf('{')));
    if (fragment.url === '/post/manual-cover-review/') formulaExcerpt = fragment.content.replaceAll('\u200b', '');
  }
  assert.ok(formulaExcerpt?.includes('O(n)') && !/O\(n\)\s*O/.test(formulaExcerpt), formulaExcerpt);
  // Every navigation landmark is named, and the site header (logo included) is a banner landmark.
  for (const file of ['dist/index.html', 'dist/posts/index.html', 'dist/post/native-review/index.html']) {
    const built = await readFile(file, 'utf8');
    const unnamed = [...built.matchAll(/<nav\b[^>]*>/g)]
      .map(([tag]) => tag)
      .filter((tag) => !/\saria-label(?:ledby)?=/.test(tag));
    assert.deepEqual(unnamed, [], file);
    assert.match(built, /<header\b[^>]*\sid="site-header"/, file);
  }
  // Internal page links use the trailing-slash form their built pages declare as canonical.
  const isPageLink = (href) =>
    href.startsWith('/') &&
    !href.startsWith('//') &&
    !/^\/(?:api|admin|library-mcp|pagefind|_astro)(?:\/|$)/.test(href) &&
    !/\.[a-z0-9]+$/i.test(href.split(/[?#]/)[0]);
  const slashless = new Map();
  for (const entry of await readdir('dist', { recursive: true })) {
    if (!entry.endsWith('.html')) continue;
    const page = await readFile(path.join('dist', entry), 'utf8');
    // Astro's redirect stubs (e.g. an unconfigured /bangumi → /404, built as 404.html) are not site links.
    if (/http-equiv="refresh"/i.test(page)) continue;
    for (const [, href] of page.matchAll(/<a\b[^>]*?\shref=["']([^"']+)["']/g)) {
      if (isPageLink(href) && !href.split(/[?#]/)[0].endsWith('/')) slashless.set(href, entry);
    }
  }
  assert.deepEqual([...slashless].slice(0, 20), []);
  // /sitemap.xml is a static copy of the sitemap index, and robots.txt names a sitemap that was built.
  const sitemapIndex = await readFile('dist/sitemap-index.xml', 'utf8');
  assert.match(sitemapIndex, /<sitemapindex\b[\s\S]*<loc>https?:\/\/[^<]+\/sitemap-0\.xml<\/loc>/);
  assert.equal(await readFile('dist/sitemap.xml', 'utf8'), sitemapIndex);
  const robotsSitemaps = [...(await readFile('dist/robots.txt', 'utf8')).matchAll(/^Sitemap:\s*(\S+)$/gm)].map(
    ([, url]) => url,
  );
  assert.ok(robotsSitemaps.length > 0, 'robots.txt names a sitemap');
  for (const url of robotsSitemaps) await readFile(path.join('dist', new URL(url).pathname));
  const sitemap = await readFile('dist/sitemap-0.xml', 'utf8');
  const sitemapUrls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc);
  assert.ok(sitemapUrls.length > 0 && sitemapUrls.every((loc) => loc.endsWith('/')), JSON.stringify(sitemapUrls));
  const feed = await readFile('dist/rss.xml', 'utf8');
  const feedLinks = [...feed.matchAll(/<item>[\s\S]*?<link>([^<]+)<\/link>/g)].map(([, link]) => link);
  assert.ok(feedLinks.length > 0 && feedLinks.every((link) => link.endsWith('/')), JSON.stringify(feedLinks));
  // The feed names its language and address, and its content links resolve outside the site.
  assert.match(feed, /<language>zh-CN<\/language>/);
  assert.match(feed, /<atom:link href="https?:\/\/[^"]+\/rss\.xml" rel="self" type="application\/rss\+xml"\/>/);
  const feedItems = feed.match(/<item>[\s\S]*?<\/item>/g) ?? [];
  assert.ok(feedItems.every((item) => !/(?:href|src)=(?:"|&quot;)[#/](?!\/)/.test(item)));
  assert.match(await readFile('dist/en/rss.xml', 'utf8'), /<atom:link href="https?:\/\/[^"]+\/en\/rss\.xml" rel="self"/);
  const preview = start('pnpm', ['preview', '--host', '127.0.0.1', '--port', '4333'], {
    env: {
      ...env,
      CONTENT_SOURCE: 'payload',
      PAYLOAD_URL: 'http://127.0.0.1:3399',
      CONTENT_BUILD_TOKEN: 'test-build-only-credential-at-least-32-chars',
    },
  });
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      const response = await fetch('http://127.0.0.1:4333', { signal: AbortSignal.timeout(2000) });
      await response.body?.cancel();
      if (response.ok) break;
    } catch {
      /* startup */
    }
    if (preview.exitCode !== null) throw new Error(preview.output());
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  browser = await chromium.launch();
  async function mockCoverImages(page) {
    await page.route('https://covers.example.test/**', (route) => {
      const portrait = route.request().url().endsWith('/portrait.svg');
      return route.fulfill({
        contentType: 'image/svg+xml',
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="${portrait ? 180 : 640}" height="${portrait ? 300 : 320}"><rect width="100%" height="100%" fill="#36556c"/><circle cx="50%" cy="50%" r="60" fill="#f3bc83"/></svg>`,
      });
    });
  }
  for (const width of [1440, 768, 390, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 940 } });
    await mockCoverImages(page);
    const errors = [];
    const requests = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      if (new URL(request.url()).pathname.startsWith('/api/')) requests.push(request.url());
    });
    await page.goto('http://127.0.0.1:4333/posts', { waitUntil: 'networkidle' });
    const workCard = page
      .locator('.post-item-card')
      .filter({ has: page.getByRole('heading', { name: 'Native Markdown review', exact: true }) });
    const manualCard = page
      .locator('.post-item-card')
      .filter({ has: page.getByRole('heading', { name: 'Manual cover review', exact: true }) });
    const poolCard = page
      .locator('.post-item-card')
      .filter({ has: page.getByRole('heading', { name: 'Pool cover review', exact: true }) });
    await expect(workCard).toHaveAttribute('data-cover-source', 'work');
    await expect(workCard.locator('.post-cover-image')).toHaveAttribute('src', fixtureWorkCover);
    await expect(workCard.locator('.post-cover-backdrop')).toHaveAttribute('src', fixtureWorkCover);
    await workCard.scrollIntoViewIfNeeded();
    await expect
      .poll(() => workCard.locator('.post-cover-image').evaluate((image) => image.complete && image.naturalWidth > 0))
      .toBe(true);
    const workLayout = await workCard.evaluate((card) => {
      const image = card.querySelector('.post-cover-image');
      const cover = card.querySelector('.post-item-cover');
      const backdrop = card.querySelector('.post-cover-backdrop');
      const content = card.querySelector('.post-item-content').getBoundingClientRect();
      const cardBox = card.getBoundingClientRect();
      const box = cover.getBoundingClientRect();
      return {
        fit: getComputedStyle(image).objectFit,
        filter: getComputedStyle(backdrop).filter,
        clip: getComputedStyle(cover).clipPath,
        width: box.width,
        cardWidth: cardBox.width,
        cardHeight: cardBox.height,
        contentRight: content.right,
        coverLeft: box.left,
        coverRight: box.right,
        cardRight: cardBox.right,
        verticalOverlap: Math.min(content.bottom, box.bottom) - Math.max(content.top, box.top),
        moreRight: card.querySelector('.post-item-more').getBoundingClientRect().right,
      };
    });
    assert.equal(workLayout.fit, 'contain');
    assert.ok(workLayout.filter.includes('blur('));
    assert.equal(workLayout.clip, 'none');
    assert.ok(workLayout.contentRight <= workLayout.coverLeft + 1);
    assert.ok(Math.abs(workLayout.coverRight - workLayout.cardRight) < 3);
    assert.ok(workLayout.width < workLayout.cardWidth / 2);
    assert.ok(Math.abs(workLayout.width / workLayout.cardWidth - (width <= 768 ? 0.3 : 0.4)) < 0.02);
    assert.ok(workLayout.verticalOverlap > 180);
    assert.ok(workLayout.cardHeight <= 260);
    assert.ok(workLayout.moreRight <= workLayout.coverLeft);
    await expect(manualCard).toHaveAttribute('data-cover-source', 'manual');
    await expect(manualCard.locator('.post-cover-backdrop')).toHaveCount(0);
    await expect(poolCard).toHaveAttribute('data-cover-source', 'pool');
    const assignedPoolCover = await poolCard.locator('.post-cover-image').getAttribute('src');
    assert.ok(fixturePoolCovers.includes(assignedPoolCover));
    await page.reload({ waitUntil: 'networkidle' });
    await expect(poolCard.locator('.post-cover-image')).toHaveAttribute('src', assignedPoolCover);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    // Untagged cards must not print the tag count ("0"), and the Chinese list shows a Chinese reading time.
    const cardText = await page.locator('.post-item-card').evaluateAll((cards) =>
      cards.map((card) => {
        const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
        const texts = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) texts.push(node.textContent.trim());
        return texts;
      }),
    );
    assert.ok(
      cardText.every((texts) => !texts.includes('0')),
      JSON.stringify(cardText),
    );
    assert.ok(cardText.flat().every((text) => !text.includes('min read')));
    const reviewLink = workCard.locator('a:has(h2)');
    await reviewLink.focus();
    await reviewLink.press('Enter');
    await expect(page.locator('.custom-content ins')).toHaveText('Highlighted');
    await expect(page.locator('.custom-content')).toContainText('Native note');
    await page.goto('http://127.0.0.1:4333/library');
    const fallback = page.locator('[data-work-slug="fallback-work"]');
    await expect(fallback.getByRole('link', { name: 'Native Markdown review', exact: true })).toBeVisible();
    await expect(fallback.getByRole('link')).toHaveCount(1);
    const own = page.locator('[data-work-slug="own-reaction"]');
    await expect(own.getByRole('link', { name: 'MY SHORT REACTION' })).toHaveAttribute('href', '/post/native-review/');
    const draft = page.locator('[data-work-slug="draft-work"]');
    await expect(draft).toContainText('Draft article remains a gray note');
    await expect(draft.getByRole('link')).toHaveCount(0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    await fallback.getByRole('link').click();
    await expect(page.locator('.custom-content ins')).toHaveText('Highlighted');
    await expect(page.locator('.custom-content')).toContainText('Native note');
    await page.goto('http://127.0.0.1:4333/post/markdown-notes');
    await expect(page.locator('.custom-content')).toContainText('文本格式');
    await expect(page.locator('.custom-content img[src*="Mikoto"]')).toHaveCount(1);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    await page.close();
  }
  const noScript = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 940 } });
  await mockCoverImages(noScript);
  const noScriptApiRequests = [];
  noScript.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/')) noScriptApiRequests.push(request.url());
  });
  await noScript.goto('http://127.0.0.1:4333/posts', { waitUntil: 'networkidle' });
  const noScriptWork = noScript
    .locator('.post-item-card')
    .filter({ has: noScript.getByRole('heading', { name: 'Native Markdown review', exact: true }) });
  await expect(noScriptWork.locator('.post-cover-image')).toBeVisible();
  await noScriptWork.locator('a:has(h2)').click();
  await expect(noScript.locator('.custom-content ins')).toHaveText('Highlighted');
  await expect(noScript.locator('.custom-content')).toContainText('Native note');
  assert.deepEqual(noScriptApiRequests, []);
  await noScript.close();
  // The music player keeps the page below in place: its placeholder reserves the rendered height
  // while the playlist is pending (held here), and nothing after it moves once the player renders.
  const fixtureSongs = Array.from({ length: 12 }, (_, index) => ({
    name: `Fixture song ${index + 1}`,
    artist: 'Fixture artist',
    url: 'https://163.hyc.moe/fixture.mp3',
    pic: '',
    lrc: '[00:00.00]First line\n[00:05.00]Second line\n[00:10.00]Third line',
  }));
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    let releasePlaylist;
    const playlistHeld = new Promise((resolve) => {
      releasePlaylist = resolve;
    });
    let playlistRequested;
    const requested = new Promise((resolve) => {
      playlistRequested = resolve;
    });
    await page.route('https://163.hyc.moe/**', async (route) => {
      if (!new URL(route.request().url()).searchParams.has('id')) return route.fulfill({ status: 404, body: '' });
      playlistRequested();
      await playlistHeld;
      return route.fulfill({ contentType: 'application/json', body: JSON.stringify(fixtureSongs) });
    });
    await page.goto('http://127.0.0.1:4333/music/', { waitUntil: 'load' });
    const placeholder = page.locator('[data-audio-player]');
    await placeholder.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    const layout = () =>
      placeholder.evaluate((element) => {
        let ancestor = element;
        // The first following element outside the content wrapper (scripts and islands take no space).
        const isBlock = (node) => node && !['SCRIPT', 'ASTRO-ISLAND'].includes(node.tagName);
        while (!isBlock(ancestor.nextElementSibling)) ancestor = ancestor.parentElement;
        const player = element.querySelector('.audio-player:not(.audio-player-loading)');
        return {
          top: element.getBoundingClientRect().top + scrollY,
          next: ancestor.nextElementSibling.getBoundingClientRect().top + scrollY,
          player: player ? player.getBoundingClientRect().height : 0,
          reserved: Number.parseFloat(getComputedStyle(element).minHeight),
        };
      });
    const empty = await layout();
    await requested;
    await expect(placeholder.locator('.audio-player-loading')).toHaveCount(1);
    const loading = await layout();
    releasePlaylist();
    await expect(placeholder.locator('.audio-player-lrc p')).toHaveCount(3);
    assert.equal(empty.reserved, width > 600 ? 657 : 759, `${width}: ${JSON.stringify(empty)}`);
    // Reserved height matches the rendered player (tabs, full song list, lyrics), so the content below never jumps.
    await expect
      .poll(async () => Math.abs((await layout()).player - empty.reserved) <= 2, {
        message: `${width}: rendered player height should equal the ${empty.reserved}px reservation`,
      })
      .toBe(true);
    const rendered = await layout();
    assert.equal(rendered.reserved, 0, `${width}: reservation released`);
    for (const state of [loading, rendered]) {
      assert.ok(
        Math.abs(state.top - empty.top) <= 1 && Math.abs(state.next - empty.next) <= 2,
        `${width}: ${JSON.stringify({ empty, state })}`,
      );
    }
    await page.close();
  }
  // Labelled links include their visible text (axe label-content-name-mismatch): the phone-width year
  // abbreviation is CSS content, and tag counts are spoken from hidden text instead of a label.
  const tagsHtml = await readFile('dist/tags/index.html', 'utf8');
  assert.ok(!/<a class="index-tag"[^>]*aria-label=/.test(tagsHtml));
  // Projects without a screenshot show their write-up alone, never a placeholder box.
  const projectsHtml = await readFile('dist/projects/index.html', 'utf8');
  assert.doesNotMatch(projectsHtml, /project-initials/);
  assert.match(
    await readFile('dist/archives/index.html', 'utf8'),
    /<span class="calendar-short-year" aria-hidden="true" data-short-year="(?:'|&#39;|&#x27;)\d\d"[^>]*><\/span>/,
  );
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    for (const route of ['/tags/', '/projects/', '/archives/']) {
      await page.goto(`http://127.0.0.1:4333${route}`, { waitUntil: 'load' });
      const mismatched = await page.evaluate(() => {
        const normalize = (text) => text.replace(/[\s\p{P}]+/gu, '').toLowerCase();
        return [...document.querySelectorAll('a[aria-label]')]
          .filter((link) => link.checkVisibility())
          .map((link) => [link.getAttribute('aria-label'), link.innerText.trim()])
          .filter(([label, text]) => text && !normalize(label).includes(normalize(text)));
      });
      assert.deepEqual(mismatched, [], `${width} ${route}`);
    }
    await page.goto('http://127.0.0.1:4333/tags/');
    const firstTag = page.locator('a.index-tag').first();
    const tagCount = await firstTag.locator('sup').innerText();
    await expect(firstTag).toHaveAccessibleName(new RegExp(`^\\S.*, ${tagCount} 篇文章$`));
    await page.close();
  }
  await writeFile(snapshot, JSON.stringify({ works: [], posts: [] }));
  await run('pnpm', ['build'], {
    env: { ...env, CONTENT_SOURCE: 'payload', CONTENT_BUILD_SNAPSHOT: snapshot, PAYLOAD_URL: 'http://127.0.0.1:3399' },
  });
  await assert.rejects(readFile('dist/post/native-review/index.html'));
  assert.ok(!(await readFile('dist/library/index.html', 'utf8')).includes('data-work-slug='));
  console.log(
    'PASS: transactional Markdown import, overwrite refusal, native Markdown, protected/draft privacy, single article links, title fallback, original reactions, desktop/mobile and no visitor API calls',
  );
} finally {
  await browser?.close();
  for (const child of children) {
    signalTree(child, 'SIGTERM');
    if (child.exitCode !== null || child.signalCode !== null) continue;
    const ended = new Promise((resolve) => child.once('close', resolve));
    const timeout = setTimeout(() => signalTree(child, 'SIGKILL'), 5000);
    await ended;
    clearTimeout(timeout);
  }
  await rm(directory, { recursive: true, force: true });
}
