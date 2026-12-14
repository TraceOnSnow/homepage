import type { LibraryWork } from '../library/types';

export interface ArticleCoverInput {
  slug: string;
  link?: string;
  cover?: string;
  payloadId?: number;
  payloadIds?: number[];
  works?: string[];
}

export interface ArticleCover {
  src: string;
  source: 'manual' | 'work' | 'pool';
}

/** Only stable, explicit article identities participate; titles and list positions never do. */
export function articleCoverIdentity(post: ArticleCoverInput): string {
  const ids = [...new Set([post.payloadId, ...(post.payloadIds ?? [])].filter((id) => id !== undefined))].sort((a, b) => a - b);
  return ids.length ? `payload:${ids[0]}` : `post:${post.link || post.slug}`;
}

export function stableCoverIndex(identity: string, length: number): number {
  let hash = 2166136261;
  for (const character of identity) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return length ? (hash >>> 0) % length : 0;
}

/** Articles that fall back to the pool, keyed by {@link articleCoverIdentity}, each with its own image. */
export type PoolCoverAssignments = ReadonlyMap<string, string>;

/**
 * Give every pool article a different image while the pool is large enough.
 * Articles are placed oldest first: each takes its hashed slot, or the next free one, so publishing a
 * new article never changes the image of an older one. Once the pool is used up, later articles share.
 */
export function assignPoolCovers(
  posts: (ArticleCoverInput & { date: Date })[],
  works: LibraryWork[],
  pool: string[],
  payloadMode: boolean,
): Map<string, string> {
  const assigned = new Map<string, string>();
  if (!pool.length) return assigned;
  const taken = new Set<number>();
  const ordered = posts
    .filter((post) => resolveArticleCover(post, works, pool, payloadMode).source === 'pool')
    .map((post) => ({ identity: articleCoverIdentity(post), time: post.date.getTime() }))
    .sort((a, b) => a.time - b.time || a.identity.localeCompare(b.identity, 'en'));
  for (const { identity } of ordered) {
    if (assigned.has(identity)) continue; // translations share their original's image
    let index = stableCoverIndex(identity, pool.length);
    if (taken.size < pool.length) while (taken.has(index)) index = (index + 1) % pool.length;
    taken.add(index);
    assigned.set(identity, pool[index]);
  }
  return assigned;
}

/** Works must already have passed publicLibraryWork; never fetch privileged records for artwork. */
export function resolveArticleCover(
  post: ArticleCoverInput,
  works: LibraryWork[],
  pool: string[],
  payloadMode: boolean,
  assignments?: PoolCoverAssignments,
): ArticleCover {
  if (post.cover) return { src: post.cover, source: 'manual' };
  const ids = new Set([post.payloadId, ...(post.payloadIds ?? [])].filter((id) => id !== undefined).map(String));
  const associated = works.filter(
    (work) =>
      work.coverUrl &&
      ((work.articleId !== undefined && ids.has(String(work.articleId))) || (!payloadMode && post.works?.includes(work.slug))),
  );
  // Prefer canonical Posts relationships over the legacy files-mode slug mapping.
  associated.sort((a, b) => {
    const aCanonical = a.articleId !== undefined && ids.has(String(a.articleId));
    const bCanonical = b.articleId !== undefined && ids.has(String(b.articleId));
    return (
      Number(bCanonical) - Number(aCanonical) ||
      a.slug.localeCompare(b.slug, 'en') ||
      String(a.id).localeCompare(String(b.id), 'en')
    );
  });
  if (associated[0]?.coverUrl) return { src: associated[0].coverUrl, source: 'work' };
  if (!pool.length) throw new Error('Article cover pool must contain at least one image.');
  const identity = articleCoverIdentity(post);
  return { src: assignments?.get(identity) ?? pool[stableCoverIndex(identity, pool.length)], source: 'pool' };
}
