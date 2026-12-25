import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium, expect } from '@playwright/test';
import { projects } from '../src/data/projects.ts';

const base = process.env.READING_TEST_URL || 'http://127.0.0.1:4385';
const output = '.cache/reading-projects';
let server;
let browser;
let serverOutput = '';
await mkdir(output, { recursive: true });
try {
  if (!process.env.READING_TEST_URL) {
    server = spawn(
      'node_modules/.bin/astro',
      [
        'preview',
        '--host',
        '127.0.0.1',
        '--port',
        '4385',
        ...(process.env.READING_TEST_CONFIG ? ['--config', process.env.READING_TEST_CONFIG] : []),
      ],
      {
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    server.stdout.on('data', (chunk) => {
      serverOutput += chunk;
    });
    server.stderr.on('data', (chunk) => {
      serverOutput += chunk;
    });
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        const response = await fetch(base, { signal: AbortSignal.timeout(1000) });
        await response.body?.cancel();
        if (response.ok) break;
      } catch {
        /* wait for the existing preview server */
      }
      if (server.exitCode !== null) throw Error(serverOutput);
      await sleep(200);
    }
  }
  browser = await chromium.launch();
  const results = [];
  for (const width of [1440, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 940 } });
    const errors = [];
    const contentApiRequests = [];
    page.on('request', (request) => {
      if (/\/api\/(works|site-covers)(?:[/?]|$)/.test(new URL(request.url()).pathname)) contentApiRequests.push(request.url());
    });
    page.on('pageerror', (error) => errors.push(error.message));
    const openNav = async (name) => {
      if (width < 993) {
        await page.locator('#mobile-menu-container button').click();
        await expect(page.locator('#mobile-drawer')).toHaveAttribute('data-state', 'open');
        const overview = page.locator('#mobile-drawer [data-sider-segmented]').getByText('站点概览', { exact: true });
        if (await overview.count()) await overview.click();
        return page.locator('#mobile-drawer [data-home-nav]').getByRole('link', { name, exact: true });
      }
      return page.locator('#site-header nav').getByRole('link', { name, exact: true });
    };
    await page.goto(base, { waitUntil: 'networkidle' });
    await expect(page.locator('[data-projects]')).toHaveCount(0);
    const articleLink = await openNav('文章');
    await expect(articleLink).toHaveAttribute('href', '/posts/');
    await articleLink.click();
    await expect(page).toHaveURL(/\/posts\/?$/);
    await expect(page.locator('.post-item-card').first()).toBeVisible();
    await expect(page.locator('[data-post-navigation] a')).toHaveCount(4);
    const firstCard = page.locator('.post-item-card').first();
    await firstCard.scrollIntoViewIfNeeded();
    const artwork = await firstCard.evaluate((card) => {
      const cover = card.querySelector('.post-item-cover');
      const image = cover.querySelector('.post-cover-image');
      const coverBox = cover.getBoundingClientRect();
      const cardBox = card.getBoundingClientRect();
      return {
        source: card.dataset.coverSource,
        src: image.getAttribute('src'),
        objectFit: getComputedStyle(image).objectFit,
        clipPath: getComputedStyle(cover).clipPath,
        coverWidth: coverBox.width,
        cardWidth: cardBox.width,
        ratio: coverBox.width / coverBox.height,
        backdropCount: card.querySelectorAll('.post-cover-backdrop').length,
      };
    });
    assert.ok(['manual', 'work', 'pool'].includes(artwork.source));
    assert.ok(artwork.src);
    assert.ok(Math.abs(artwork.coverWidth - artwork.cardWidth) < 3, 'Cover spans the full card width');
    assert.ok(artwork.ratio >= 1.98, 'Article artwork is a shallow horizontal banner');
    assert.equal(artwork.clipPath, 'none');
    if (artwork.source === 'work') {
      assert.equal(artwork.objectFit, 'contain');
      assert.equal(artwork.backdropCount, 1);
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    await page.screenshot({ path: `${output}/article-covers-${width}.png`, fullPage: true });
    await page.reload({ waitUntil: 'networkidle' });
    await expect(page.locator('.post-item-card .post-cover-image').first()).toHaveAttribute('src', artwork.src);
    const nextPage = page.locator('.paginator a[href$="/2"]').first();
    if (await nextPage.count()) {
      await nextPage.click();
      await expect(page).toHaveURL(/\/posts\/2\/?$/);
      await expect(page.locator('.post-item-card').first()).toBeVisible();
      await page.goto(`${base}/posts`, { waitUntil: 'networkidle' });
      await expect(page.locator('.post-item-card .post-cover-image').first()).toHaveAttribute('src', artwork.src);
    }
    const titleLink = page.locator('.post-item-card a:has(h2)').first();
    await titleLink.focus();
    await titleLink.press('Enter');
    await expect(page).toHaveURL(/\/post\//);
    await expect(page.locator('.custom-content')).toBeVisible();
    assert.ok((await page.locator('.custom-content').innerText()).trim().length > 80);
    await page.goto(`${base}/categories`, { waitUntil: 'networkidle' });
    const categoryLinks = await page
      .locator('.category-toc a')
      .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
    assert.ok(categoryLinks.length > 0);
    assert.ok(
      categoryLinks.every((href) => href && !/^\/categories\/?$/.test(href)),
      'A category must not link back to the overview',
    );
    assert.equal(new Set(categoryLinks).size, categoryLinks.length);
    await page.locator('.category-toc-head').first().click();
    await expect(page).toHaveURL(/\/categories\/[^/?#]+/);
    await expect(page.locator('.post-row-title').first()).toBeVisible();
    await page.locator('.post-row-title').first().click();
    await expect(page).toHaveURL(/\/post\//);
    await expect(page.locator('.custom-content')).toBeVisible();
    const projectLink = await openNav('项目');
    await projectLink.click();
    await expect(page).toHaveURL(/\/projects\/?$/);
    await expect(page.locator('[data-project-slug]')).toHaveCount(projects.length);
    for (const project of projects) {
      // The cover or, without one, the title links to the project.
      await expect(page.locator(`[data-project-slug="${project.slug}"] a[href="${project.url}"]`).first()).toBeVisible();
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1), false);
    await page.screenshot({ path: `${output}/after-${width}.png`, fullPage: true });
    assert.deepEqual(errors, []);
    assert.deepEqual(contentApiRequests, []);
    results.push({
      width,
      articleBodyVisible: true,
      horizontalArticleCover: artwork,
      contentApiRequests: 0,
      categoryPostsVisible: true,
      projectCount: projects.length,
      horizontalOverflow: false,
      errors,
    });
    await page.close();
  }
  const noScript = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 390, height: 940 } });
  await noScript.goto(`${base}/posts`, { waitUntil: 'networkidle' });
  await expect(noScript.locator('.post-item-card').first()).toBeVisible();
  await expect(noScript.locator('.post-item-card .post-cover-image').first()).toBeVisible();
  await noScript.locator('.post-item-card a:has(h2)').first().click();
  await expect(noScript.locator('.custom-content')).toBeVisible();
  await noScript.close();
  const page = await browser.newPage();
  for (const locale of ['en', 'ja', 'ko']) {
    const response = await page.goto(`${base}/${locale}/projects/`);
    assert.equal(response.status(), 200);
    await expect(page.locator('[data-project-slug]')).toHaveCount(projects.length);
  }
  await page.close();
  await writeFile(
    `${output}/browser-report.json`,
    JSON.stringify({ base, results, localizedProjects: true, noScriptArticleCards: true }, null, 2),
  );
  console.log(JSON.stringify({ passed: true, widths: results.map((row) => row.width), projectCount: projects.length }));
} finally {
  await browser?.close();
  if (server?.pid) {
    try {
      process.kill(-server.pid, 'SIGTERM');
    } catch {
      /* already closed */
    }
  }
}
