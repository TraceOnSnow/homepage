import assert from 'node:assert/strict';
import test from 'node:test';
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeSlug from 'rehype-slug';
import remarkDirective from 'remark-directive';
import { rehypeEncryptedBlock } from '../markdown/rehype-encrypted-block';
import { rehypeEncryptedPost } from '../markdown/rehype-encrypted-post';
import { rehypeShokaAttrs } from '../markdown/rehype-shoka-attrs';
import { remarkEncryptedDirective } from '../markdown/remark-encrypted-directive';
import { findWorkHeading, headingMatchKey, renderedHeadings, withFragment } from './article-anchor';

// The same heading plugins, in the same order, as astro.config.mjs. Astro's own collector then
// records the final id of every heading; the Library links to those ids and never re-derives them.
async function render(markdown: string, frontmatter: Record<string, unknown> = {}) {
  const processor = await createMarkdownProcessor({
    syntaxHighlight: false,
    remarkPlugins: [remarkDirective, remarkEncryptedDirective],
    rehypePlugins: [
      rehypeSlug,
      [rehypeAutolinkHeadings, { behavior: 'append', properties: { className: ['anchor-link'] } }],
      rehypeShokaAttrs,
      rehypeEncryptedBlock,
      rehypeEncryptedPost,
    ],
  });
  return processor.render(markdown, { frontmatter });
}

const roundup = [
  '# 从大学到研究生，那些年我们一起玩过的SOC',
  '',
  '## 方舟：生存进化',
  '',
  '大学宿舍。',
  '',
  '## Don’t Starve Together',
  '',
  '## 幻兽帕鲁',
  '',
  '### 幻兽帕鲁',
  '',
  '## 英灵神殿（Valheim）',
  '',
].join('\n');

test('match keys ignore width, case, spacing and punctuation but keep CJK and digits', () => {
  assert.equal(headingMatchKey('方舟：生存进化'), headingMatchKey('方舟: 生存 进化'));
  assert.equal(headingMatchKey('ＨＡＤＥＳ II'), headingMatchKey('hades ii'));
  assert.notEqual(headingMatchKey('Hades II'), headingMatchKey('Hades'));
  assert.equal(headingMatchKey('—— · ——'), '');
});

test('rendered Chinese headings resolve to the exact ids the article page carries', async () => {
  const { code, metadata } = await render(roundup);
  const slug = findWorkHeading({ title: '方舟: 生存进化' }, metadata.headings);
  assert.ok(slug);
  assert.ok(code.includes(`id="${slug}"`), `the page must contain id="${slug}"`);
  assert.equal(slug, '方舟生存进化');
  assert.equal(findWorkHeading({ title: "Don't Starve Together" }, metadata.headings), 'dont-starve-together');
  // A repeated heading resolves to its first section, in document order.
  assert.equal(findWorkHeading({ title: '幻兽帕鲁' }, metadata.headings), '幻兽帕鲁');
  assert.ok(code.includes('id="幻兽帕鲁-1"'));
});

test('aliases find a section whose heading uses another name; the title wins when both match', async () => {
  const { metadata } = await render(roundup);
  assert.equal(findWorkHeading({ title: 'Valheim' }, metadata.headings), undefined);
  assert.equal(findWorkHeading({ title: 'Valheim', aliases: ['英灵神殿（Valheim）'] }, metadata.headings), '英灵神殿valheim');
  assert.equal(findWorkHeading({ title: '幻兽帕鲁', aliases: ['方舟：生存进化'] }, metadata.headings), '幻兽帕鲁');
});

test('the article title (h1) is never a section target', async () => {
  const { metadata } = await render(roundup);
  assert.equal(findWorkHeading({ title: '从大学到研究生，那些年我们一起玩过的SOC' }, metadata.headings), undefined);
});

test('an explicit Shoka id pins a section independently of its wording', async () => {
  const { code, metadata } = await render('## 方舟：生存进化\n{#ark}\n\n正文\n');
  assert.equal(findWorkHeading({ title: '方舟：生存进化' }, metadata.headings), 'ark');
  assert.ok(code.includes('id="ark"'));
});

test('password-protected articles expose no headings to link to', async () => {
  const { metadata } = await render(roundup, { password: 'secret' });
  assert.deepEqual(metadata.headings, []);
});

test('rendered metadata yields only well-formed headings', async () => {
  const { metadata } = await render(roundup);
  assert.deepEqual(renderedHeadings(metadata), metadata.headings);
  assert.equal(renderedHeadings(undefined), undefined);
  assert.equal(renderedHeadings({ headings: 'x' }), undefined);
  assert.deepEqual(renderedHeadings({ headings: [null, { depth: 2, slug: 'a', text: 'A' }, { depth: 2, slug: 1 }] }), [
    { depth: 2, slug: 'a', text: 'A' },
  ]);
});

test('headings inside an encrypted block are not recorded, so no card can reveal them', async () => {
  const { metadata } = await render('## Public game\n\n:::encrypted{password="secret"}\n## Hidden game\n\nSecret.\n:::\n');
  assert.deepEqual(
    metadata.headings.map((heading) => heading.text),
    ['Public game'],
  );
  assert.equal(findWorkHeading({ title: 'Hidden game' }, metadata.headings), undefined);
});

test('fragments are percent-encoded and replace an existing fragment', () => {
  assert.equal(withFragment('/post/soc', '幻兽帕鲁'), '/post/soc#%E5%B9%BB%E5%85%BD%E5%B8%95%E9%B2%81');
  assert.equal(withFragment('/post/soc#old', 'ark'), '/post/soc#ark');
});
