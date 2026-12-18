import assert from 'node:assert/strict'
import test from 'node:test'
import { safeUrl, unsafeFrontmatterReason, unsafeMarkdownReason } from '../src/lib/post-safety'

test('ordinary Markdown and site syntax stay allowed for content clients', () => {
  for (const markdown of [
    '## 标题\n\n正文 [链接](https://example.com) ![图](/media/a.webp) <https://example.com> [信](mailto:a@example.test)',
    '```cpp\n#include <iostream>\nint main() { std::vector<int> v; }\n```',
    '行内代码 `<script>` 与 `std::vector<int>`，比较 a < b 和 1<2。',
    '    <div>缩进代码</div>',
    ':::note\n提示\n:::\n\n:::encrypted{password="x"}\n秘密\n:::',
    ':::info\n++下划线++{.wavy} ==高亮=={title=t} [文字]{.red #id}\n:::',
    '$a<b$ 与 $$\nx<y\n$$',
    '{% links %}\n- site: A\n  url: https://a.test\n  desc: "Note: 说明"\n{% endlinks %}',
    '| a | b |\n| --- | --- |\n| `x|y` | 1 |',
    '10:30 foo:bar 见下:详情 javascript 这个词',
  ]) assert.equal(unsafeMarkdownReason(markdown), undefined, markdown)
})

test('raw HTML, script URLs and event attributes are refused', () => {
  for (const markdown of [
    '<script>alert(1)</script>',
    '正文 <img src=x onerror=alert(1)> 结尾',
    '<!-- comment -->',
    '<details><summary>x</summary></details>',
    '[x](javascript:alert(1))',
    '[x](JaVaScRiPt:alert(1))',
    '[x](java\tscript:alert(1))'.replace('\t', '&#9;'),
    '![x](data:image/svg+xml,<svg>)',
    '<javascript:alert(1)>',
    '[x][r]\n\n[r]: javascript:alert(1)',
    '++x++{onmouseover=alert(1)}',
    '[x](https://ok.test){href=javascript:alert(1)}',
    '[x]{srcdoc=a}',
    '{% links %}\n- site: A\n  url: javascript:alert(1)\n{% endlinks %}',
    // GFM splits table cells before code spans, so this backtick does not open code.
    '| a | b |\n| --- | --- |\n| `<img src=x onerror=alert(1)>| ` |',
    // Inline math wins over the code span that would otherwise hide the tag.
    '$`$<img src=x onerror=alert(1)>`$',
    // A :::name container closes even inside a fenced block it contains.
    ':::encrypted{password="x"}\n```\n:::\n<img src=x onerror=alert(1)>\n```',
    // Shoka containers are rewritten to HTML and re-parsed; tag-like text is refused there.
    ':::info\n````\n```\n:::\n<script>alert(1)</script>\n````',
  ]) assert.notEqual(unsafeMarkdownReason(markdown), undefined, markdown)
})

test('safeUrl and frontmatter checks', () => {
  assert.equal(safeUrl('https://a.test'), true)
  assert.equal(safeUrl('/post/a'), true)
  assert.equal(safeUrl(' javascript:x'), false)
  assert.equal(unsafeFrontmatterReason({ cover: 'https://a.test/c.webp', sticky: true, colophon: [{ icon: 'x', label: 'Note: y' }] }), undefined)
  assert.notEqual(unsafeFrontmatterReason({ cover: 'javascript:alert(1)' }), undefined)
  assert.notEqual(unsafeFrontmatterReason({ nested: [{ url: ' data:text/html,x' }] }), undefined)
})
