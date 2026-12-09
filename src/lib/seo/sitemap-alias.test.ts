import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { writeSitemapAlias } from './sitemap-alias';

test('the sitemap index is copied to /sitemap.xml, and a build without one is left alone', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sitemap-alias-'));
  try {
    const output = pathToFileURL(dir); // no trailing slash, as some hooks pass it
    assert.equal(await writeSitemapAlias(output), false);
    assert.ok(!fs.existsSync(path.join(dir, 'sitemap.xml')));
    const index =
      '<?xml version="1.0" encoding="UTF-8"?><sitemapindex><sitemap><loc>https://example.com/sitemap-0.xml</loc></sitemap></sitemapindex>';
    fs.writeFileSync(path.join(dir, 'sitemap-index.xml'), index);
    assert.equal(await writeSitemapAlias(output), true);
    assert.equal(fs.readFileSync(path.join(dir, 'sitemap.xml'), 'utf8'), index);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
