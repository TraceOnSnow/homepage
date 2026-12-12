import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getRssString } from '@astrojs/rss';
import { getSanitizeHtml } from '../sanitize';
import { ATOM_NAMESPACE, feedChannelData } from './feed';

test('the feed declares its language and its own address', async () => {
  const xml = await getRssString({
    title: 'Site',
    description: 'Feed',
    site: 'https://example.com',
    trailingSlash: true,
    xmlns: { atom: ATOM_NAMESPACE },
    customData: feedChannelData({ language: 'zh-CN', selfUrl: 'https://example.com/rss.xml' }),
    items: [{ title: 'A', link: '/post/a/', pubDate: new Date('2026-01-01T00:00:00Z') }],
  });
  assert.match(xml, /<rss [^>]*xmlns:atom="http:\/\/www\.w3\.org\/2005\/Atom"/);
  assert.match(xml, /<language>zh-CN<\/language>/);
  assert.match(xml, /<atom:link href="https:\/\/example\.com\/rss\.xml" rel="self" type="application\/rss\+xml"\/>/);
  assert.match(xml, /<link>https:\/\/example\.com\/post\/a\/<\/link>/);
});

test('feed content links and images are absolute', () => {
  const html = getSanitizeHtml(
    '<h2 id="x">X<a href="#x">#</a></h2><a href="/post/b/">b</a><a href="https://other.test/">o</a><img src="/img/c.webp" alt="">',
    'https://example.com/post/a/',
  );
  assert.match(html, /href="https:\/\/example\.com\/post\/a\/#x"/);
  assert.match(html, /href="https:\/\/example\.com\/post\/b\/"/);
  assert.match(html, /href="https:\/\/other\.test\/"/);
  assert.match(html, /src="https:\/\/example\.com\/img\/c\.webp"/);
});

test('page HTML without a base keeps its links as written', () => {
  assert.equal(getSanitizeHtml('<a href="#x">x</a>'), '<a href="#x">x</a>');
});
