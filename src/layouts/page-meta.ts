/**
 * Document-metadata contract between pages, `Layout` and `HeadMeta`.
 *
 * `HeadMeta` owns every `<head>` derivation (canonical, OG image fallbacks,
 * hreflang, RSS links); pages only describe *what* the page is.
 */

export interface PageOpenGraph {
  title?: string;
  description?: string;
  /** Relative paths are resolved against `Astro.site`. */
  image?: string;
  /** Twitter card size for `image`; defaults to large for anything but the avatar. */
  largeImage?: boolean;
  type?: 'website' | 'article';
  url?: string;
  /** `article:*` properties, emitted only with `type: 'article'`. ISO 8601 times. */
  article?: { publishedTime?: string; modifiedTime?: string; section?: string; tags?: string[] };
}

export interface RssFeedLink {
  href: string;
  title: string;
}

/** Metadata a page may override. Every field is optional — `HeadMeta` fills the defaults. */
export interface PageMetaProps {
  /** Visible hero artwork; null disables its responsive image preload. */
  heroImage?: string | null;
  /** Override canonical URL (e.g. fallback pages pointing at the default-locale version). */
  canonical?: string;
  keywords?: string[];
  openGraph?: PageOpenGraph;
  /** Robots directive for dynamic or otherwise non-indexable pages. */
  robots?: string;
  /** Alternate RSS feeds. Pass `[]` to emit none; omit to keep the site's default feed. */
  rssFeeds?: RssFeedLink[];
  /** Disable locale hreflang links for a canonical route that is not duplicated per locale. */
  includeLocaleAlternates?: boolean;
  /**
   * Language of the main content when it differs from the page locale (a fallback copy).
   * Sets `<html lang>`, drops hreflang links and defaults canonical to the content-locale URL.
   */
  contentLocale?: string;
  /** Locales holding a real version of this page; hreflang lists only these. Omit when every locale has one. */
  localeAlternates?: string[];
}

export interface PageMeta extends PageMetaProps {
  locale: string;
  title: string;
  description?: string;
  /** Cover image seeding the OG image fallback chain (cover → defaultOgImage → avatar). */
  coverImage?: string;
}
