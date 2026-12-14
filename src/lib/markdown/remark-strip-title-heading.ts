/**
 * Drops a leading `# Title` that repeats the post title.
 *
 * Notes written in Obsidian start with their own H1. The post layout already shows the title above the body,
 * so the body heading would appear twice and become the first table-of-contents entry. Only the first block is
 * considered, and only when its text matches the frontmatter title (ignoring emoji, punctuation, spacing and case);
 * any other heading is kept.
 */

import type { Heading, Root } from 'mdast';
import type { Node } from 'unist';
import type { VFile } from 'vfile';

const nodeText = (node: Node): string => {
  if ('value' in node && typeof node.value === 'string') return node.value;
  if ('children' in node && Array.isArray(node.children)) return (node.children as Node[]).map(nodeText).join('');
  return '';
};

const normalize = (value: string) =>
  value
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .toLowerCase();

export function isTitleHeading(heading: string, title: string): boolean {
  const key = normalize(title);
  return key.length > 0 && normalize(heading) === key;
}

export function remarkStripTitleHeading() {
  return (tree: Root, file: VFile) => {
    const frontmatter = (file.data.astro as { frontmatter?: Record<string, unknown> } | undefined)?.frontmatter;
    const title = frontmatter?.title;
    if (typeof title !== 'string') return;
    const first = tree.children.find((node) => node.type !== 'yaml' && node.type !== 'html');
    if (first?.type !== 'heading' || (first as Heading).depth !== 1) return;
    if (!isTitleHeading(nodeText(first), title)) return;
    tree.children.splice(tree.children.indexOf(first), 1);
  };
}
