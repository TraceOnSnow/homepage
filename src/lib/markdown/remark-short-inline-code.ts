/**
 * Marks short inline code so it does not break across lines.
 *
 * Inline code may wrap anywhere, which splits short tags such as `#喜加一` into `#` and `喜加一` on two lines.
 * Code that fits comfortably on a phone line (about twelve Chinese characters or twenty-four Latin ones) gets
 * the `code-nowrap` class; longer code keeps wrapping so it never overflows the column.
 */

import type { InlineCode, Root } from 'mdast';
import { visit } from 'unist-util-visit';

const MAX_WIDTH = 24;

/** Rough display width: East Asian wide characters count twice. */
export function inlineCodeWidth(text: string): number {
  let width = 0;
  for (const char of text) width += /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/u.test(char) ? 2 : 1;
  return width;
}

export function remarkShortInlineCode() {
  return (tree: Root) => {
    visit(tree, 'inlineCode', (node: InlineCode) => {
      if (inlineCodeWidth(node.value) > MAX_WIDTH) return;
      node.data ??= {};
      node.data.hProperties ??= {};
      const props = node.data.hProperties as { className?: string[] | string };
      const existing = Array.isArray(props.className) ? props.className : props.className ? [props.className] : [];
      props.className = [...existing, 'code-nowrap'];
    });
  };
}
