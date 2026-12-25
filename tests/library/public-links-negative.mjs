import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Mutate an isolated copy of the published island, never the built site.
const root = process.argv[2] || 'dist';
const temp = mkdtempSync(join(tmpdir(), 'trace-link-check-'));
try {
  mkdirSync(join(temp, 'library'));
  const index = readFileSync(join(root, 'index.html'), 'utf8');
  writeFileSync(
    join(temp, 'index.html'),
    index.replace(/<li[^>]*>\s*<a [^>]*href="[^"]*library\/\?work=[^"]+"[\s\S]*?<\/li>/, ''),
  );
  const html = readFileSync(join(root, 'library/index.html'), 'utf8');
  const fragment = html.match(/\/post\/[^"#&\s]+\/#(?:%[0-9A-F]{2}|[a-z0-9-])+/i)?.[0];
  assert.ok(fragment, 'requires a public work with an article fragment');
  const siblings = [...new Set(html.match(/\/post\/[^"#&\s]+\/#(?:%[0-9A-F]{2}|[a-z0-9-])+/gi))].filter(
    (url) => url.split('#')[0] === fragment.split('#')[0] && url !== fragment,
  );
  let broken = html.replaceAll(fragment, `${fragment}-deliberately-missing`);
  if (siblings.length >= 2) broken = broken.replaceAll(siblings[0], siblings[1]);
  writeFileSync(join(temp, 'library/index.html'), broken);
  const result = spawnSync(
    process.execPath,
    ['--import', 'tsx', 'tests/library/public-links.mjs', temp, process.argv[3] || root],
    { encoding: 'utf8' },
  );
  console.log(result.stderr);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /missing or duplicate heading/);
  assert.match(result.stderr, /Home: expected/);
  if (siblings.length >= 2) assert.match(result.stderr, /review heading/);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
