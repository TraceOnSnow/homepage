/**
 * Keep one readable copy of each KaTeX formula in the Pagefind index.
 *
 * KaTeX renders every formula three times: MathML for assistive technology, the TeX source in
 * `<annotation>`, and the visual `.katex-html` spans. Pagefind indexed all three, so `$n$`
 * reached search excerpts as "nnn". The visual copy and the TeX annotation are excluded from
 * the index; the MathML text (what screen readers read) stays searchable. Runs after rehype-katex.
 *
 * It also records whether the document has any formula (`frontmatter.katex`), so the post page
 * links the KaTeX stylesheet only where it is used. Runs before encryption, so formulas inside
 * encrypted blocks still count.
 */
import type { Element, Root } from 'hast';
import { visit } from 'unist-util-visit';
import type { VFile } from 'vfile';

const hasClass = (node: Element, name: string) => {
  const value = node.properties.className;
  return Array.isArray(value) ? value.includes(name) : value === name;
};

export function rehypeKatexSearch() {
  return (tree: Root, file: VFile) => {
    let found = false;
    visit(tree, 'element', (node: Element) => {
      if (hasClass(node, 'katex')) found = true;
      if (node.tagName === 'annotation' || hasClass(node, 'katex-html')) node.properties.dataPagefindIgnore = '';
    });
    file.data.astro ??= {};
    const astro = file.data.astro as { frontmatter?: Record<string, unknown> };
    astro.frontmatter ??= {};
    astro.frontmatter.katex = found;
  };
}
