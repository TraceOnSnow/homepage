import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { rehypeInternalLinks } from './rehype-internal-links';

async function render(source: string) {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    smartypants: false,
    rehypePlugins: [rehypeInternalLinks],
  });
  return (await processor.render(source)).code;
}

test('internal page links in Markdown take the canonical trailing slash', async () => {
  const html = await render('[媒体库](/library) [文章](/post/a#part) [项目](/projects/)');
  assert.match(html, /href="\/library\/"/);
  assert.match(html, /href="\/post\/a\/#part"/);
  assert.match(html, /href="\/projects\/"/);
});

test('files, external links, fragments and endpoints are untouched', async () => {
  const html = await render(
    '[feed](/rss.xml) [img](/img/a.webp) [ext](https://example.com/a) [proto](//example.com/a) [top](#top) [api](/api/works) [mcp](/library-mcp)',
  );
  for (const href of [
    '/rss.xml',
    '/img/a.webp',
    'https://example.com/a',
    '//example.com/a',
    '#top',
    '/api/works',
    '/library-mcp',
  ]) {
    assert.ok(html.includes(`href="${href}"`), href);
  }
});
