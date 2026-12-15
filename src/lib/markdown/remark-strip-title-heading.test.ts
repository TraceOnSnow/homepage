import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { isTitleHeading, remarkStripTitleHeading } from './remark-strip-title-heading';

async function render(source: string, title?: string) {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    smartypants: false,
    remarkPlugins: [remarkStripTitleHeading],
  });
  const result = await processor.render(source, { frontmatter: title === undefined ? {} : { title } });
  return { html: result.code, headings: result.metadata.headings.map((heading) => heading.text) };
}

test('a leading H1 that repeats the title is removed from body and headings', async () => {
  const { html, headings } = await render('# 我最喜欢的还是魂一\n\n正文。\n\n## 探索\n', '我最喜欢的还是魂一');
  assert.doesNotMatch(html, /<h1/);
  assert.deepEqual(headings, ['探索']);
});

test('emoji, punctuation and spacing differences still count as the title', () => {
  assert.ok(isTitleHeading('🧠 Python OA / 白板复健 Cheat Sheet', 'Python OA / 白板复健 Cheat Sheet'));
  assert.ok(isTitleHeading('《Tunic》：满满的探索感', '《Tunic》： 满满的探索感'));
  assert.ok(!isTitleHeading('第一题', '笔试复盘'));
});

test('a different first heading, a later H1 and a missing title are kept', async () => {
  assert.match((await render('# 第一题\n\n正文\n', '笔试复盘')).html, /<h1/);
  assert.match((await render('引言\n\n# 笔试复盘\n', '笔试复盘')).html, /<h1/);
  assert.match((await render('# 笔试复盘\n')).html, /<h1/);
  assert.match((await render('## 笔试复盘\n', '笔试复盘')).html, /<h2/);
});
