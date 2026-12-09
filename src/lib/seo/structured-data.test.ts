import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildBlogPosting,
  buildSiteGraph,
  cleanKeywords,
  postKeywords,
  profileLinks,
  serializeJsonLd,
} from './structured-data';

const site = 'https://example.com';

test('post keywords come from the post itself and never from site defaults', () => {
  assert.deepEqual(postKeywords({ keywords: [' 自定义 ', ''], tags: ['阅读'], categories: ['随笔'] }), ['自定义']);
  assert.deepEqual(postKeywords({ tags: ['阅读', '游戏'], categories: [['笔记', '前端'], '阅读'] }), [
    '阅读',
    '游戏',
    '笔记',
    '前端',
  ]);
  assert.deepEqual(postKeywords({}), []);
  assert.deepEqual(cleanKeywords([' a ', 'a', 3, null, '']), ['a']);
});

test('a BlogPosting omits empty optional fields and makes URLs absolute', () => {
  const posting = buildBlogPosting({
    site,
    author: 'Author',
    url: '/post/a/',
    headline: 'A',
    datePublished: '2026-03-28',
    image: '/img/a.png',
    keywords: [],
    inLanguage: 'zh-CN',
  });
  assert.equal(posting['@type'], 'BlogPosting');
  assert.ok(!('keywords' in posting) && !('description' in posting) && !('dateModified' in posting));
  assert.equal(posting.url, 'https://example.com/post/a/');
  assert.equal(posting.image, 'https://example.com/img/a.png');
  assert.deepEqual(posting.mainEntityOfPage, { '@type': 'WebPage', '@id': 'https://example.com/post/a/' });
  assert.deepEqual(posting.author, {
    '@type': 'Person',
    '@id': 'https://example.com/#person',
    name: 'Author',
    url: 'https://example.com/',
  });
  assert.match(String(posting.datePublished), /^\d{4}-\d{2}-\d{2}/);
  const tagged = buildBlogPosting({
    site,
    author: 'Author',
    url: '/post/a/',
    headline: 'A',
    datePublished: '2026-03-28',
    keywords: ['阅读'],
    section: '随笔',
    inLanguage: 'zh-CN',
  });
  assert.deepEqual(tagged.keywords, ['阅读']);
  assert.equal(tagged.articleSection, '随笔');
});

test('the home graph names the WebSite and its Person without placeholder keywords', () => {
  const graph = buildSiteGraph(
    {
      site,
      name: 'Site',
      alternateName: 'site',
      description: 'About the site',
      keywords: [],
      author: 'Author',
      image: '/img/avatar.png',
      sameAs: ['https://github.com/someone', 'mailto:a@example.com', '/rss.xml'],
    },
    'zh-CN',
  );
  const [website, person] = graph['@graph'] as Record<string, unknown>[];
  assert.equal(graph['@context'], 'https://schema.org');
  assert.equal(website['@type'], 'WebSite');
  assert.equal(website.url, 'https://example.com/');
  assert.equal(website.inLanguage, 'zh-CN');
  assert.ok(!('keywords' in website));
  assert.deepEqual(website.publisher, { '@id': 'https://example.com/#person' });
  assert.equal(person['@type'], 'Person');
  assert.equal(person.image, 'https://example.com/img/avatar.png');
  assert.deepEqual(person.sameAs, ['https://github.com/someone']);
  const withKeywords = buildSiteGraph({ site, name: 'Site', author: 'Author', keywords: ['游戏'] }, 'en');
  assert.deepEqual((withKeywords['@graph'] as Record<string, unknown>[])[0].keywords, ['游戏']);
});

test('serialized JSON-LD cannot close its script element', () => {
  const json = serializeJsonLd({ headline: '</script><script>alert(1)</script>' });
  assert.ok(!json.includes('</script'));
  assert.deepEqual(JSON.parse(json), { headline: '</script><script>alert(1)</script>' });
  assert.deepEqual(profileLinks(['https://a.example/', 'https://a.example/', undefined]), ['https://a.example/']);
});
