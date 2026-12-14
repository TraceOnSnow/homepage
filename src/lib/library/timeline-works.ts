import { siteConfig } from '@lib/config/site';
import { getPostSlug, getSortedPosts } from '@lib/content';
import { renderedHeadings } from '@lib/library/article-anchor';
import { attachArticles } from '@lib/library/data';
import { loadLibraryWorks } from '@lib/library/server';
import { type DatedWork, datedWorks } from '@lib/library/timeline';
import { localizedPath } from '@/i18n';

export const timelineTimeZone = siteConfig.timezone ?? 'Asia/Shanghai';

/** The same public Works the media library shows, with their article links, placed on the calendar. */
export async function loadTimelineWorks(locale: string): Promise<DatedWork[]> {
  const records = await loadLibraryWorks();
  const posts = await getSortedPosts(locale);
  const works = attachArticles(
    records,
    posts.map((post) => ({
      title: post.data.title,
      url: localizedPath(`/post/${getPostSlug(post)}`, locale),
      works: post.data.works,
      draft: post.data.draft,
      payloadId: post.data.payloadId,
      payloadIds: post.data.payloadIds,
      headings: post.data.password ? undefined : renderedHeadings(post.rendered?.metadata),
    })),
    import.meta.env.CONTENT_SOURCE === 'payload',
  );
  return datedWorks(works, timelineTimeZone);
}
