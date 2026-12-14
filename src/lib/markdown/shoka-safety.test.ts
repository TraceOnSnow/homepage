import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { remarkIns, remarkMark } from './remark-shoka-effects';
import { preprocessShokaSyntax } from './shoka-preprocessor';
import { isUnsafeAttribute, safeUrl } from './shoka-renderers';

test('safeUrl keeps web, mail and relative URLs only', () => {
  for (const url of ['https://a.test/x', 'http://a.test', 'mailto:me@a.test', '/post/x', '#top', '../x', 'x.png'])
    assert.equal(safeUrl(url), url);
  for (const url of ['javascript:alert(1)', ' JaVa\tScRiPt:alert(1)', 'vbscript:x', 'data:text/html,x'])
    assert.equal(safeUrl(url), '');
});

test('isUnsafeAttribute blocks handlers, srcdoc and script URLs', () => {
  assert.equal(isUnsafeAttribute('onMouseOver', 'x'), true);
  assert.equal(isUnsafeAttribute('srcdoc', 'x'), true);
  assert.equal(isUnsafeAttribute('href', 'javascript:x'), true);
  assert.equal(isUnsafeAttribute('title', 'ok'), false);
  assert.equal(isUnsafeAttribute('color', ''), false);
});

test('++ins++ and ==mark== attributes cannot add event handlers', async () => {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    smartypants: false,
    remarkPlugins: [remarkIns, remarkMark],
  });
  const { code } = await processor.render('++a++{.wavy onmouseover=alert(1)} ==b=={title=t ONCLICK=x}\n');
  assert.match(code, /<ins class="wavy">a<\/ins>/);
  assert.match(code, /<mark title="t">b<\/mark>/);
  assert.doesNotMatch(code, /onmouseover|onclick/i);
});

test('friend links drop script URLs', () => {
  const html = preprocessShokaSyntax(
    '{% links %}\n- site: A\n  url: javascript:alert(1)\n  image: javascript:alert(2)\n- site: B\n  url: https://b.test\n{% endlinks %}\n',
  );
  assert.doesNotMatch(html, /javascript:/);
  assert.match(html, /href="https:\/\/b\.test"/);
  assert.match(html, /href=""/);
});
