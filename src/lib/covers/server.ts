import { defaultCoverList } from '@lib/config/site';
import { getPostSlug, getSortedPosts } from '@lib/content';
import { loadLibraryWorks } from '@lib/library/server';
import { assignPoolCovers, type PoolCoverAssignments } from './data';
import { createCoverPoolLoader } from './pool';

// Build/server only: visitors receive image URLs, with no API client or backend credentials.
export const loadArticleCoverPool = createCoverPoolLoader({
  fallback: defaultCoverList,
  snapshot: import.meta.env.CONTENT_BUILD_SNAPSHOT,
  base: import.meta.env.PAYLOAD_URL,
  payloadMode: import.meta.env.CONTENT_SOURCE === 'payload',
  development: import.meta.env.DEV,
});

// One assignment per build, over every article in every locale, so a list page never has to know about the others.
let assignments: Promise<PoolCoverAssignments> | undefined;
export function loadPoolCoverAssignments(): Promise<PoolCoverAssignments> {
  assignments ??= Promise.all([getSortedPosts(), loadLibraryWorks(), loadArticleCoverPool()]).then(([posts, works, pool]) =>
    assignPoolCovers(
      posts.map((post) => ({
        slug: getPostSlug(post),
        link: post.data.link,
        cover: post.data.cover,
        payloadId: post.data.payloadId,
        payloadIds: post.data.payloadIds,
        works: post.data.works,
        date: post.data.date,
      })),
      works,
      pool,
      import.meta.env.CONTENT_SOURCE === 'payload',
    ),
  );
  return assignments;
}
