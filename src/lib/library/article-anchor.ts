/**
 * Deep links from Work cards into a section of a shared article.
 *
 * A roundup article (one Post linked by two or more Works, e.g. one heading per game) sends each
 * card to the heading that names its Work. Nothing is stored: the target is resolved at build time
 * from the article's current rendered headings, so renaming a heading can never leave a stale
 * fragment behind. A Work whose heading cannot be found keeps the plain article link (top of the
 * page) and is reported to the build log.
 */

/** Rendered heading metadata, as produced by Astro's Markdown pipeline (`entry.rendered.metadata.headings`). */
export interface ArticleHeading {
  depth: number;
  slug: string;
  text: string;
}

/** Content entries type `rendered.metadata` loosely; accept only well-formed heading records. */
export function renderedHeadings(metadata: unknown): ArticleHeading[] | undefined {
  const headings = (metadata as { headings?: unknown } | undefined)?.headings;
  if (!Array.isArray(headings)) return undefined;
  return headings.filter(
    (heading): heading is ArticleHeading =>
      typeof heading?.depth === 'number' && typeof heading.slug === 'string' && typeof heading.text === 'string',
  );
}

/**
 * Compare names, not formatting: NFKC folds full-width punctuation and letters, case is ignored,
 * and only letters and digits remain. "方舟：生存进化" matches "方舟: 生存进化" and "Hades II" matches "hades ii".
 */
export function headingMatchKey(text: string): string {
  return text
    .normalize('NFKC')
    .toLocaleLowerCase('en')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/**
 * The fragment for a Work inside a shared article: the first section heading (h2–h6) whose name
 * equals the Work title, otherwise the first one equal to an alias. The page title (h1) is never a target.
 */
export function findWorkHeading(
  names: { title: string; aliases?: readonly string[] },
  headings: readonly ArticleHeading[] | undefined,
): string | undefined {
  if (!headings?.length) return undefined;
  const sections = headings.filter((heading) => heading.depth >= 2 && heading.slug && headingMatchKey(heading.text));
  for (const name of [names.title, ...(names.aliases ?? [])]) {
    const key = headingMatchKey(name);
    if (!key) continue;
    const found = sections.find((heading) => headingMatchKey(heading.text) === key);
    if (found) return found.slug;
  }
  return undefined;
}

/** Append a heading id to an article URL; ids may contain CJK, so they are percent-encoded. */
export function withFragment(url: string, slug: string): string {
  return `${url.split('#', 1)[0]}#${encodeURIComponent(slug)}`;
}
