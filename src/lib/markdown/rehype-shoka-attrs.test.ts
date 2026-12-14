import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import { rehypeShokaAttrs } from './rehype-shoka-attrs';

async function render(source: string) {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    smartypants: false,
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeShokaAttrs, rehypeKatex],
  });
  return (await processor.render(source)).code;
}

test('a list item keeps the braces of trailing inline math', async () => {
  const html = await render('- 权重矩阵为 $V\\in\\mathbb{R}^{q\\times d}$。\n');
  assert.doesNotMatch(html, /katex-error/);
  assert.doesNotMatch(html, /<li[^>]*\sq/);
});

test('a list item keeps the braces of trailing inline code', async () => {
  const html = await render('- 写成 `map{a}`\n');
  assert.match(html, /<code>map\{a\}<\/code>/);
});

test('a trailing attribute on a list item still applies to the item', async () => {
  const html = await render('- 完成 {.done}\n');
  assert.match(html, /<li class="done">完成<\/li>/);
});

test('a trailing attribute after inline code still applies to the item', async () => {
  const html = await render('- 运行 `make` {.done}\n');
  assert.match(html, /<li class="done">运行 <code>make<\/code><\/li>/);
});

test('attribute syntax cannot add event handlers or script URLs', async () => {
  const html = await render(
    '[link](https://example.com){href=javascript:alert(1)}\n\n[x]{onclick=alert(1) srcdoc=x title=ok}\n',
  );
  assert.match(html, /href="https:\/\/example\.com\/?"/);
  assert.doesNotMatch(html, /javascript:|onclick|srcdoc/);
  assert.match(html, /title="ok"/);
});
