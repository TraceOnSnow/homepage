// After pnpm build: node tests/email-navigation.browser.mjs [dist]
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { parse } from 'yaml';

const dist = process.argv[2] || 'dist';
const origin = 'http://127.0.0.1:4321';
const email = parse(readFileSync('config/site.yaml', 'utf8')).social.email.url;
const protectedHref = '/cdn-cgi/l/email-protection#fixture';
const decoder = '/cdn-cgi/scripts/fixture/cloudflare-static/email-decode.min.js';

// Reproduce the edge response, including repeated, self-removing scripts. Use a
// fixed test token: the browser needs the script lifecycle, not the encoding.
function edgePage(pathname) {
  const html = readFileSync(join(dist, pathname, 'index.html'), 'utf8');
  const protectedHtml = html.replaceAll(`href="${email}"`, `href="${protectedHref}"`);
  assert.notEqual(protectedHtml, html);
  const scripts = `<script src="${decoder}"></script>`.repeat(2);
  return protectedHtml.replace('</body>', `${scripts}</body>`);
}

const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === decoder) {
      return route.fulfill({
        contentType: 'text/javascript',
        body: `for (const a of document.querySelectorAll('a[href="${protectedHref}"]')) a.href = ${JSON.stringify(email)};
          window.decoderRuns = (window.decoderRuns || 0) + 1;
          document.currentScript.remove();`,
      });
    }
    if (['/about/', '/posts/'].includes(url.pathname)) {
      return route.fulfill({ contentType: 'text/html; charset=utf-8', body: edgePage(url.pathname) });
    }
    if (/^\/_astro\/[\w.-]+\.(js|css)$/.test(url.pathname)) return route.fulfill({ path: join(dist, url.pathname) });
    return route.abort();
  });

  const checkAbout = async () => {
    const links = page.locator('a[data-platform="email"], .custom-content a:text-is("Email")');
    await expect(links).toHaveCount(3);
    for (const link of await links.all()) await expect(link).toHaveAttribute('href', email);
  };
  await page.goto(`${origin}/about/`);
  await checkAbout();
  await page.evaluate(() => {
    window.decoderRuns = 0;
    window.swaps = 0;
    document.addEventListener('astro:page-load', () => window.swaps++);
  });
  // The first swap can succeed because the original scripts removed themselves.
  for (const [index, pathname] of ['/posts/', '/about/', '/posts/', '/about/'].entries()) {
    await page.locator(`#site-header nav a[href="${pathname}"]`).click();
    await page.waitForURL(origin + pathname);
    await page.waitForFunction((n) => window.swaps === n, index + 1);
    if (pathname === '/about/') await checkAbout();
    assert.equal(await page.evaluate(() => window.decoderRuns), index + 1, 'Expected one decoder run per swap');
  }
} finally {
  await browser.close();
}
