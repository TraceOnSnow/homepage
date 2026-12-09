/**
 * Give site-internal page links written in Markdown (`[媒体库](/library)`) the trailing slash of
 * the page's canonical URL, like the links the theme generates through `localizedPath`.
 * Files (`/rss.xml`, `/img/a.webp`), fragments-only links and non-page endpoints are left alone.
 */
import type { Element, Root } from 'hast';
import { visit } from 'unist-util-visit';
import { withTrailingSlash } from '../url';

const NON_PAGE_PATH = /^\/(?:api|admin|library-mcp|pagefind|_astro)(?:[/?#]|$)/;

export function rehypeInternalLinks() {
  return (tree: Root) => {
    visit(tree, 'element', (node: Element) => {
      const href = node.tagName === 'a' ? node.properties.href : undefined;
      if (typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//') || NON_PAGE_PATH.test(href)) return;
      node.properties.href = withTrailingSlash(href);
    });
  };
}
