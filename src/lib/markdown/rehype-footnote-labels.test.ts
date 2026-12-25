import assert from 'node:assert/strict';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { fileLocale, rehypeFootnoteLabels } from './rehype-footnote-labels';

const options = { defaultLocale: 'zh', locales: ['zh', 'en'] };
const source = '正文[^a]，再一处[^a]。\n\n[^a]: 说明。\n';

async function render(path: string) {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    smartypants: false,
    rehypePlugins: [[rehypeFootnoteLabels, options]],
  });
  return (await processor.render(source, { fileURL: pathToFileURL(path) })).code;
}

test('locale comes from the folder right after the content root', () => {
  assert.equal(fileLocale('/site/src/content/blog/note/a.md', options), 'zh');
  assert.equal(fileLocale('/site/src/content/blog/en/note/a.md', options), 'en');
  assert.equal(fileLocale('/site/.cache/payload-posts/content/en/a.md', options), 'en');
  assert.equal(fileLocale('/site/.cache/payload-posts/content/a.md', options), 'zh');
  assert.equal(fileLocale(undefined, options), 'zh');
});

test('Chinese posts get Chinese footnote labels', async () => {
  const html = await render('/site/src/content/blog/note/a.md');
  assert.match(html, /id="footnote-label">脚注</);
  assert.match(html, /aria-label="返回第 1 处引用"/);
  assert.match(html, /aria-label="返回第 1-2 处引用"/);
});

test('English posts keep the English defaults', async () => {
  const html = await render('/site/src/content/blog/en/note/a.md');
  assert.match(html, /id="footnote-label">Footnotes</);
  assert.match(html, /aria-label="Back to reference 1"/);
});
