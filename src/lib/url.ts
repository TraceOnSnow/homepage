/** Encode path segments without escaping their `/` separators (legacy Hexo permalinks). */
export const encodeSlug = (slug: string) => slug?.split('/').map(encodeURIComponent).join('/') ?? '';

/** Built files keep their exact name; every other internal path is a directory page (`dist/<path>/index.html`). */
const FILE_EXTENSION = /\.(?:avif|css|gif|html?|ico|jpe?g|js|json|md|mjs|pdf|png|svg|txt|webp|woff2?|xml|xsl)$/i;

/**
 * Internal page path in the trailing-slash form its built page declares as canonical
 * (`/post/a` → `/post/a/`). Files, a query and a fragment keep their place: `/about#me` → `/about/#me`.
 */
export function withTrailingSlash(href: string): string {
  const split = href.search(/[?#]/);
  const pathname = split === -1 ? href : href.slice(0, split);
  if (!pathname || pathname.endsWith('/') || FILE_EXTENSION.test(pathname)) return href;
  return `${pathname}/${split === -1 ? '' : href.slice(split)}`;
}

/** Page `n` of a paginated list rooted at `base` (`/posts/`, 2 → `/posts/2/`). */
export function pagedPath(base: string, page: number): string {
  return withTrailingSlash(`${base.replace(/\/+$/, '')}/${page}`);
}

/** Page path for `locale`: the default locale has no prefix, others are prefixed (`/en/post/a/`). */
export function localePagePath(path: string, locale: string, defaultLocale: string): string {
  const pagePath = withTrailingSlash(path.startsWith('/') ? path : `/${path}`);
  return locale === defaultLocale ? pagePath : `/${locale}${pagePath}`;
}
