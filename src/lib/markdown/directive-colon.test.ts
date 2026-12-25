/**
 * Colon text must survive the real site Markdown pipeline while encrypted blocks are enabled.
 *
 * `remark-directive` (registered for `:::encrypted`) treats any `:name` as a text directive,
 * so `10:30`, `foo:bar` or `见下:详情` used to render as `10<div></div>` and lose text.
 * These cases load the actual `astro.config.mjs` processor and `config/site.yaml` settings.
 */
import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import type { MarkdownRenderer } from '@astrojs/markdown-remark';
import astroConfig from '../../../astro.config.mjs';
import { decryptContent } from '../crypto';

let renderer: MarkdownRenderer;

before(async () => {
  const markdown = astroConfig.markdown;
  assert.ok(markdown?.processor, 'astro.config.mjs must define markdown.processor');
  type SharedOptions = Parameters<typeof markdown.processor.createRenderer>[0];
  renderer = await markdown.processor.createRenderer({
    syntaxHighlight: markdown.syntaxHighlight as SharedOptions['syntaxHighlight'],
    shikiConfig: markdown.shikiConfig,
  });
});

async function render(source: string): Promise<string> {
  return (await renderer.render(source)).code;
}

function textOf(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&#x3C;/g, '<')
    .replace(/&#x26;/g, '&')
    .replace(/&#x22;/g, '"')
    .replace(/&quot;/g, '"');
}

const ordinaryColonText = [
  '时间 10:30，比例 1:1，速率:1Mbps',
  '状态 foo:bar，见下:详情，中文:1',
  '全角冒号：照常，英文 Note: ok',
  '端口 localhost:3000 与 https://example.com:8080/path 链接',
  '表情 :smile: 与 C:Users 路径',
  '正文 :1 内容，双冒号 a::b',
];

// `~sub~` makes remarkShokaPreprocess rewrite and re-parse the document; plain text skips the re-parse.
const variants = [
  { name: 'without Shoka preprocessing', prefix: '' },
  { name: 'with Shoka re-parse', prefix: 'H~2~O\n\n' },
];

for (const variant of variants) {
  describe(`colon text ${variant.name}`, () => {
    test('paragraph text keeps every colon segment', async () => {
      const html = await render(variant.prefix + ordinaryColonText.join('\n\n'));
      const text = textOf(html);
      for (const line of ordinaryColonText) assert.ok(text.includes(line), `missing: ${line}\n${html}`);
      assert.doesNotMatch(html, /<div><\/div>|<p><\/p>/);
    });

    test('headings, link text, emphasis, tables and image alt keep colons', async () => {
      const html = await render(
        `${variant.prefix}## 会议 10:30 开始\n\n` +
          '[文档:目录](https://example.com/a:b) 和 **粗体:强调**\n\n' +
          '| 时间 | 备注 |\n| --- | --- |\n| 10:30 | foo:bar |\n\n' +
          '![图:示意](https://example.com/x.png)\n',
      );
      const text = textOf(html);
      assert.ok(text.includes('会议 10:30 开始'), html);
      assert.match(html, /<a [^>]*href="https:\/\/example\.com\/a:b"[^>]*>文档:目录<\/a>/);
      assert.match(html, /<strong>粗体:强调<\/strong>/);
      assert.match(html, /<td>10:30<\/td>\s*<td>foo:bar<\/td>/);
      assert.match(html, /alt="图:示意"/);
      assert.doesNotMatch(html, /<div><\/div>/);
    });

    test('Shoka inline effects around colon text still apply', async () => {
      const html = await render(`${variant.prefix}!!密码:1234!! 与 ==重点:内容== 与 ++下划线:文本++`);
      assert.match(html, /密码:1234/);
      assert.match(html, /<mark>重点:内容<\/mark>/);
      assert.match(html, /<ins>下划线:文本<\/ins>/);
      assert.doesNotMatch(html, /!!|==/);
    });

    test('inline code and fenced code keep colons verbatim', async () => {
      const html = await render(`${variant.prefix}行内 \`key:value\` 示例\n\n\`\`\`yaml\ntime: 10:30\nname:value\n\`\`\`\n`);
      assert.match(html, /<code class="code-nowrap">key:value<\/code>/);
      const text = textOf(html);
      assert.ok(text.includes('10:30'), html);
      assert.ok(text.includes('name:value'), html);
    });

    test('colon-led lines that look like directives stay literal and do not swallow later Markdown', async () => {
      const html = await render(`${variant.prefix}::1\n\n::note[标签]\n\n:::1\n\n后续段落 **粗体** 10:30\n\n- 列表:一\n`);
      const text = textOf(html);
      assert.ok(text.includes('::1'), html);
      assert.ok(text.includes('::note[标签]'), html);
      assert.ok(text.includes(':::1'), html);
      // Content after an unclosed `:::name` fence must still be rendered as Markdown, not raw source.
      assert.match(html, /<strong>粗体<\/strong> 10:30/);
      assert.match(html, /<li>列表:一<\/li>/);
      assert.doesNotMatch(html, /\*\*粗体\*\*/);
    });

    test('a closed unknown container keeps its fences as text and renders its body', async () => {
      const html = await render(`${variant.prefix}:::foo\n内部 **加粗** a:b\n:::\n\n之后`);
      const text = textOf(html);
      assert.ok(text.includes(':::foo'), html);
      assert.match(html, /<strong>加粗<\/strong> a:b/);
      assert.ok(text.includes('之后'), html);
    });
  });
}

describe('real directives keep working', () => {
  test('encrypted block is still encrypted and its plaintext keeps colon text', async () => {
    const html = await render(':::encrypted{password="pw"}\n秘密 10:30 foo:bar\n:::\n\n公开 12:00');
    assert.match(html, /class="encrypted-block"/);
    assert.doesNotMatch(html, /秘密|data-password/);
    assert.ok(textOf(html).includes('公开 12:00'), html);
    const attr = (name: string) => html.match(new RegExp(`${name}="([^"]+)"`))?.[1] ?? '';
    const plaintext = await decryptContent(attr('data-cipher'), attr('data-iv'), attr('data-salt'), 'pw');
    assert.ok(plaintext?.includes('秘密 10:30 foo:bar'), String(plaintext));
  });

  test('encrypted block still works after Shoka re-parse', async () => {
    const html = await render('H~2~O\n\n:::encrypted{password="pw"}\n内容 a:b\n:::');
    assert.match(html, /class="encrypted-block"/);
    assert.doesNotMatch(html, /内容 a:b/);
  });

  test('Shoka note containers still render', async () => {
    const html = await render(':::warning\n注意 10:30\n:::');
    assert.match(html, /class="note-block note-warning"/);
    assert.ok(textOf(html).includes('注意 10:30'), html);
  });
});
