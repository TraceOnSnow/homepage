import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import rehypeKatex from 'rehype-katex';
import remarkMath from 'remark-math';
import { rehypeKatexSearch } from './rehype-katex-search';

async function render(source: string) {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    smartypants: false,
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex, rehypeKatexSearch],
  });
  return processor.render(source);
}

test('search indexes only the MathML copy of a formula', async () => {
  const { code: html, metadata } = await render('复杂度 $O(n)$。\n\n$$\nx^2\n$$\n');
  assert.equal(metadata.frontmatter.katex, true);
  assert.equal(html.match(/class="katex-html"/g)?.length, 2);
  assert.equal(html.match(/<span class="katex-html"[^>]*data-pagefind-ignore/g)?.length, 2);
  assert.equal(html.match(/<annotation[^>]*data-pagefind-ignore/g)?.length, 2);
  assert.doesNotMatch(html, /<math[^>]*data-pagefind-ignore/);
});

test('text outside formulas stays indexed', async () => {
  const { code: html, metadata } = await render('普通段落，没有公式。\n');
  assert.equal(metadata.frontmatter.katex, false);
  assert.doesNotMatch(html, /data-pagefind-ignore/);
});
