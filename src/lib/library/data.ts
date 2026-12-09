import { z } from 'zod';
import { type ArticleHeading, findWorkHeading, withFragment } from './article-anchor';
import { type ArticleLink, type LibraryWork, WORK_STATUSES, WORK_TYPES } from './types';

const workSchema = z.object({
  id: z.union([z.number(), z.string()]),
  slug: z.string().min(1),
  title: z.string().min(1),
  type: z.enum(WORK_TYPES),
  visibility: z.literal('public'),
  _status: z.literal('published'),
  status: z.enum(WORK_STATUSES).nullish(),
  cloud: z.boolean().nullish(),
  rating: z.number().min(0).max(100).nullish(),
  releaseDate: z.string().nullish(),
  createdAt: z.string().nullish(),
  experiences: z.array(z.object({ startedOn: z.string().nullish(), endedOn: z.string().nullish() })).nullish(),
  note: z.string().nullish(),
  aliases: z.array(z.string()).nullish(),
  article: z.union([z.number(), z.string(), z.object({ id: z.union([z.number(), z.string()]) })]).nullish(),
  coverUrl: z.string().nullish(),
  cover: z
    .union([
      z.number(),
      z.string(),
      z.object({
        url: z.string().nullish(),
        sizes: z.object({ card: z.object({ url: z.string().nullish() }).nullish() }).nullish(),
      }),
    ])
    .nullish(),
  sources: z.array(z.object({ url: z.string().nullish() })).nullish(),
});

export function safePublicURL(value: string | null | undefined, base?: string): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value, base);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export function publicLibraryWork(input: unknown, base: string): LibraryWork | undefined {
  // Defense in depth: authenticated/frozen snapshots must not expose latest drafts.
  if (
    !input ||
    typeof input !== 'object' ||
    !('visibility' in input) ||
    input.visibility !== 'public' ||
    !('_status' in input) ||
    input._status !== 'published' ||
    ('deletedAt' in input && Boolean(input.deletedAt))
  )
    return undefined;
  const result = workSchema.safeParse(input);
  if (!result.success) throw new Error('Library received an invalid public Work. Check the Payload schema.');
  const work = result.data;
  const media = typeof work.cover === 'object' ? work.cover : undefined;
  return {
    id: work.id,
    slug: work.slug,
    title: work.title,
    type: work.type,
    status: work.status ?? undefined,
    ...(work.cloud ? { cloud: true } : {}),
    rating: work.rating ?? undefined,
    year: work.releaseDate?.match(/^\d{4}/)?.[0],
    recordedAt: validDate(work.createdAt),
    experiencedAt: work.experiences
      // Each experience counts by its end date, or by its start date when no end was recorded.
      ?.map((experience) => validExperienceDate(experience.endedOn) ?? validExperienceDate(experience.startedOn))
      .filter((date): date is string => Boolean(date))
      .sort((a, b) => Date.parse(a) - Date.parse(b))
      .at(-1),
    coverUrl:
      safePublicURL(media?.sizes?.card?.url, base) ?? safePublicURL(media?.url, base) ?? safePublicURL(work.coverUrl, base),
    sourceUrl: work.sources?.map((source) => safePublicURL(source.url)).find(Boolean),
    note: work.note || undefined,
    articles: [],
    articleId: typeof work.article === 'object' ? work.article?.id : (work.article ?? undefined),
    ...(work.aliases?.length ? { aliases: work.aliases.filter((alias) => alias.trim()) } : {}),
  };
}

function validDate(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined;
}

function validExperienceDate(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  if (/^[1-9]\d{3}(?:-\d{2}(?:-\d{2})?)?$/.test(value)) {
    const timestamp = Date.parse(value);
    return Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(value) ? value : undefined;
  }
  return validDate(value);
}

export async function fetchLibraryWorks(base: string, fetcher: typeof fetch = fetch): Promise<LibraryWork[]> {
  if (!safePublicURL(base)) throw new Error('PAYLOAD_URL must be an HTTP(S) URL without credentials.');
  const works: LibraryWork[] = [];
  const ids = new Set<number | string>();
  let page = 1;
  while (page <= 1000) {
    const url = new URL('api/works', base.endsWith('/') ? base : `${base}/`);
    url.search = new URLSearchParams({
      depth: '1',
      limit: '100',
      page: String(page),
      sort: 'slug',
      draft: 'false',
      'where[visibility][equals]': 'public',
      'where[_status][equals]': 'published',
    }).toString();
    const response = await fetcher(url, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) throw new Error(`Library could not read Payload (HTTP ${response.status}).`);
    const result = await response.json();
    if (!Array.isArray(result.docs) || typeof result.hasNextPage !== 'boolean')
      throw new Error('Library received an invalid Payload page.');
    for (const doc of result.docs) {
      const work = publicLibraryWork(doc, base);
      if (work && !ids.has(work.id)) {
        ids.add(work.id);
        works.push(work);
      }
    }
    if (!result.hasNextPage) return works;
    if (result.docs.length === 0) throw new Error('Library received an empty page with more pages indicated.');
    page += 1;
  }
  throw new Error('Library exceeded the Payload pagination limit.');
}

export interface LibraryArticle extends ArticleLink {
  works?: string[];
  draft?: boolean;
  payloadId?: number;
  payloadIds?: number[];
  /** Rendered section headings; absent for protected articles, whose headings are never exposed. */
  headings?: ArticleHeading[];
}

/** A shared article whose section for a Work could not be found; the card links to the article top. */
export interface MissingArticleSection {
  work: string;
  article: string;
}

export function attachArticles(
  works: LibraryWork[],
  posts: LibraryArticle[],
  payloadMode = false,
  onMissingSection?: (missing: MissingArticleSection) => void,
): LibraryWork[] {
  const index = new Map<string, ArticleLink[]>();
  for (const post of posts) {
    if (post.draft) continue;
    for (const slug of new Set(post.works ?? [])) {
      const articles = index.get(slug) ?? [];
      if (!articles.some((article) => article.url === post.url)) articles.push({ title: post.title, url: post.url });
      index.set(slug, articles);
    }
  }
  const linked = works.map((work) => {
    const article = posts.find(
      (post) =>
        !post.draft &&
        [post.payloadId, ...(post.payloadIds ?? [])].some((id) => id !== undefined && String(id) === String(work.articleId)),
    );
    const { aliases: _aliases, ...display } = work;
    return {
      ...display,
      articles: article ? [{ title: article.title, url: article.url }] : payloadMode ? [] : (index.get(work.slug) ?? []),
    };
  });
  // A Post linked by two or more Works is a roundup: each card goes to the section named after its Work.
  // A Post with a single Work keeps linking to the top, exactly as before.
  const readers = new Map<string, number>();
  for (const work of linked) for (const article of work.articles) readers.set(article.url, (readers.get(article.url) ?? 0) + 1);
  const headingsByUrl = new Map(posts.filter((post) => !post.draft).map((post) => [post.url, post.headings]));
  return linked.map((work, position) => {
    if (!work.articles.some((article) => (readers.get(article.url) ?? 0) > 1)) return work;
    const names = { title: work.title, aliases: works[position].aliases };
    return {
      ...work,
      articles: work.articles.map((article) => {
        if ((readers.get(article.url) ?? 0) < 2) return article;
        const slug = findWorkHeading(names, headingsByUrl.get(article.url));
        if (slug) return { ...article, url: withFragment(article.url, slug) };
        onMissingSection?.({ work: work.title, article: article.title });
        return article;
      }),
    };
  });
}
