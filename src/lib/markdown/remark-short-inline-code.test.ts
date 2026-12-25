import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { inlineCodeWidth, remarkShortInlineCode } from './remark-short-inline-code';

async function render(source: string) {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    smartypants: false,
    remarkPlugins: [remarkShortInlineCode],
  });
  return (await processor.render(source)).code;
}

test('short inline code is kept on one line', async () => {
  assert.match(await render('成分：`#喜加一` `#GameJam`\n'), /<code class="code-nowrap">#喜加一<\/code>/);
});

test('long inline code may still wrap', async () => {
  const html = await render('`a_very_long_identifier_that_needs_to_wrap_on_phones`\n');
  assert.doesNotMatch(html, /code-nowrap/);
});

test('wide characters count twice', () => {
  assert.equal(inlineCodeWidth('#喜加一'), 7);
  assert.equal(inlineCodeWidth('abc'), 3);
});
