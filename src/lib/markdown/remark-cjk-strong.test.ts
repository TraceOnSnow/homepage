import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { remarkCjkStrong } from './remark-cjk-strong';

async function render(source: string) {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    smartypants: false,
    remarkPlugins: [remarkCjkStrong],
  });
  return (await processor.render(source)).code;
}

test('bold sentence ending in full-width punctuation closes before a following letter', async () => {
  assert.equal(
    await render('**提交成功不代表执行完成。**普通队列就能实现。\n'),
    '<p><strong>提交成功不代表执行完成。</strong>普通队列就能实现。</p>',
  );
});

test('bold that CommonMark already closes is unchanged', async () => {
  assert.equal(await render('前文 **重点** 后文\n'), '<p>前文 <strong>重点</strong> 后文</p>');
});

test('literal double asterisks that CommonMark leaves alone stay literal', async () => {
  assert.equal(await render('2 ** 10 和 3 **次方**。\n'), '<p>2 ** 10 和 3 <strong>次方</strong>。</p>');
  assert.equal(await render('**没有闭合。\n'), '<p>**没有闭合。</p>');
});

test('escaped asterisks stay literal', async () => {
  assert.equal(await render('\\*\\*想要星号。\\*\\*后文\n'), '<p>**想要星号。**后文</p>');
});
