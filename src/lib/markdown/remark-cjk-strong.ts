import type { Parent, PhrasingContent, Root, Text } from 'mdast';
import { SKIP, visit } from 'unist-util-visit';

/**
 * CommonMark cannot close `**…。**` when a letter follows directly (`**一句话。**接着写`): the closing
 * run follows punctuation and is not followed by space or punctuation, so both asterisk pairs stay
 * literal. Chinese text hits this whenever a bold sentence ends in full-width punctuation.
 *
 * Only spans that start or end with full-width punctuation are converted, so literal `**` elsewhere
 * (`2 ** 10` in prose) is left alone.
 */
const FULL_WIDTH_PUNCTUATION = /[　-〿！-／：-＠［-｀｛-･‘-‟…—]/u;
const LITERAL_STRONG = /\*\*(?=[^\s*])([^*\n]*?[^\s*])\*\*/g;

function split(text: string): PhrasingContent[] | undefined {
  const parts: PhrasingContent[] = [];
  let last = 0;
  for (const match of text.matchAll(LITERAL_STRONG)) {
    const inner = match[1];
    if (!FULL_WIDTH_PUNCTUATION.test(inner[0]) && !FULL_WIDTH_PUNCTUATION.test(inner[inner.length - 1])) continue;
    const start = match.index ?? 0;
    if (start > last) parts.push({ type: 'text', value: text.slice(last, start) });
    parts.push({ type: 'strong', children: [{ type: 'text', value: inner }] });
    last = start + match[0].length;
  }
  if (!parts.length) return undefined;
  if (last < text.length) parts.push({ type: 'text', value: text.slice(last) });
  return parts;
}

export function remarkCjkStrong() {
  return (tree: Root) => {
    visit(tree, 'text', (node: Text, index, parent: Parent | undefined) => {
      if (!parent || index === undefined || !node.value.includes('**')) return;
      const parts = split(node.value);
      if (!parts) return;
      parent.children.splice(index, 1, ...(parts as Parent['children']));
      return [SKIP, index + parts.length];
    });
  };
}
