/**
 * GFM footnotes get English screen-reader labels from remark-rehype ("Footnotes", "Back to reference 1").
 * Posts in the default locale (Chinese) get Chinese labels instead; posts under a locale folder
 * (`en/…`, same rule as `getPostLocale`) keep the defaults, which already suit English.
 */
import type { Element, Root } from 'hast';
import { visit } from 'unist-util-visit';
import type { VFile } from 'vfile';

interface Options {
  defaultLocale: string;
  locales: string[];
}

const LABELS: Record<string, { heading: string; back: (reference: string) => string }> = {
  zh: { heading: '脚注', back: (reference) => `返回第 ${reference} 处引用` },
};

/** Locale folder right after the content root (`src/content/blog/<locale>/…` or `payload-posts/content/<locale>/…`). */
export function fileLocale(path: string | undefined, { defaultLocale, locales }: Options): string {
  const segments = (path ?? '').replaceAll('\\', '/').split('/');
  for (let i = segments.length - 2; i >= 0; i--) {
    const root = segments[i] === 'blog' || (segments[i] === 'content' && segments[i - 1] === 'payload-posts');
    if (!root) continue;
    const next = segments[i + 1];
    return next !== defaultLocale && locales.includes(next) ? next : defaultLocale;
  }
  return defaultLocale;
}

export function rehypeFootnoteLabels(options: Options) {
  return (tree: Root, file: VFile) => {
    const labels = LABELS[fileLocale(file.path, options)];
    if (!labels) return;
    visit(tree, 'element', (node: Element) => {
      if (node.tagName === 'h2' && node.properties.id === 'footnote-label') {
        const text = node.children.find((child) => child.type === 'text');
        if (text && text.type === 'text') text.value = labels.heading;
      }
      if (node.tagName === 'a' && node.properties.dataFootnoteBackref !== undefined) {
        const label = String(node.properties.ariaLabel ?? '');
        const reference = label.match(/(\d+(?:-\d+)?)$/)?.[1];
        if (reference) node.properties.ariaLabel = labels.back(reference);
      }
    });
  };
}
