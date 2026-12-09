/**
 * schema.org JSON-LD built only from the site's real data.
 *
 * Optional properties are left out when their source is empty (no theme placeholder
 * keywords, no invented descriptions); every URL is absolute.
 */

type JsonLd = Record<string, unknown>;

/** JSON for a `<script type="application/ld+json">` body; `<` is escaped so text cannot close the tag. */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/** Trimmed, non-empty, de-duplicated strings in their original order. */
export function cleanKeywords(values: readonly unknown[] | undefined): string[] {
  const seen = new Set<string>();
  for (const value of values ?? []) {
    if (typeof value !== 'string') continue;
    const keyword = value.trim();
    if (keyword) seen.add(keyword);
  }
  return [...seen];
}

/** A post's own keywords: its frontmatter `keywords`, otherwise its tags and category path. Never site defaults. */
export function postKeywords(input: {
  keywords?: readonly string[];
  tags?: readonly string[];
  categories?: readonly (string | readonly string[])[];
}): string[] {
  const own = cleanKeywords(input.keywords);
  if (own.length > 0) return own;
  return cleanKeywords([...(input.tags ?? []), ...(input.categories ?? []).flat()]);
}

const absolute = (value: string | URL, site: string | URL) => new URL(value, site).href;

/** Profile links usable as `sameAs`: absolute http(s) pages, not mail or site-relative links. */
export function profileLinks(urls: readonly (string | undefined)[]): string[] {
  return [...new Set(urls.filter((url): url is string => !!url && /^https?:\/\//i.test(url)))];
}

export interface SiteIdentity {
  /** Site origin, e.g. https://example.com */
  site: string | URL;
  name: string;
  alternateName?: string;
  description?: string;
  keywords?: readonly string[];
  author: string;
  /** Site-relative or absolute avatar path. */
  image?: string;
  sameAs?: readonly string[];
}

export const personId = (site: string | URL) => `${absolute('/', site)}#person`;
export const websiteId = (site: string | URL) => `${absolute('/', site)}#website`;

/** The author as an embedded `Person` that also points at the site-level Person node. */
export function authorReference(identity: Pick<SiteIdentity, 'site' | 'author'>): JsonLd {
  return { '@type': 'Person', '@id': personId(identity.site), name: identity.author, url: absolute('/', identity.site) };
}

/** Home page graph: the WebSite and the Person who writes it. */
export function buildSiteGraph(identity: SiteIdentity, inLanguage: string): JsonLd {
  const root = absolute('/', identity.site);
  const keywords = cleanKeywords(identity.keywords);
  const sameAs = profileLinks(identity.sameAs ?? []);
  const person: JsonLd = {
    '@type': 'Person',
    '@id': personId(identity.site),
    name: identity.author,
    url: root,
    ...(identity.image && { image: absolute(identity.image, identity.site) }),
    ...(sameAs.length > 0 && { sameAs }),
  };
  const website: JsonLd = {
    '@type': 'WebSite',
    '@id': websiteId(identity.site),
    url: root,
    name: identity.name,
    ...(identity.alternateName && identity.alternateName !== identity.name && { alternateName: identity.alternateName }),
    ...(identity.description && { description: identity.description }),
    inLanguage,
    ...(keywords.length > 0 && { keywords }),
    author: { '@id': person['@id'] },
    publisher: { '@id': person['@id'] },
  };
  return { '@context': 'https://schema.org', '@graph': [website, person] };
}

export interface BlogPostingInput {
  site: string | URL;
  author: string;
  /** Canonical page URL. */
  url: string;
  headline: string;
  description?: string;
  /** ISO 8601 date or date-time. */
  datePublished: string;
  dateModified?: string;
  image?: string;
  keywords?: readonly string[];
  section?: string;
  inLanguage: string;
}

export function buildBlogPosting(input: BlogPostingInput): JsonLd {
  const keywords = cleanKeywords(input.keywords);
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: input.headline,
    ...(input.description && { description: input.description }),
    ...(keywords.length > 0 && { keywords }),
    ...(input.section && { articleSection: input.section }),
    inLanguage: input.inLanguage,
    author: authorReference(input),
    datePublished: input.datePublished,
    ...(input.dateModified && { dateModified: input.dateModified }),
    ...(input.image && { image: absolute(input.image, input.site) }),
    url: absolute(input.url, input.site),
    mainEntityOfPage: { '@type': 'WebPage', '@id': absolute(input.url, input.site) },
  };
}
