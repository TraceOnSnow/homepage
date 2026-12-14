/**
 * Resolved site configuration.
 *
 * The single place where `config/site.yaml` is turned into normalized values.
 * Everything here is derived through the pure normalizers in this directory, so
 * lower layers (`src/lib/**`) can depend on config without importing the
 * assembly layer in `src/constants/**`.
 */

import yamlConfig from '../../../config/site.yaml';
import { DEFAULT_TIMEZONE, isValidTimezone } from '../timezone';
import { normalizeColophonConfig } from './colophon';
import { normalizeContentConfig } from './content';
import { normalizeEditorConfig } from './editor';
import { enabledFeaturedSeriesSlugs, normalizeFeaturedSeries } from './featured-series';
import { normalizeFriendGroups } from './friends';
import { normalizeLibraryConfig } from './library';
import { normalizeMotionConfig } from './motion';
import { normalizePostActionsConfig } from './post-actions';
import { RESERVED_ROUTES } from './reserved-routes';
import type { I18nConfig, ResolvedContentConfig, ResolvedMotionConfig, ResolvedSiteConfig } from './types';

/** Category name → URL slug map, e.g. `{ '随笔': 'life' }`. */
export const categoryMap: Record<string, string> = yamlConfig.categoryMap ?? {};

export const friendGroups = normalizeFriendGroups(yamlConfig.friends?.groups);

/** Validated featured series, always an array with lowercase slugs. */
export const featuredSeriesList = normalizeFeaturedSeries(yamlConfig.featuredSeries, {
  categoryMap: yamlConfig.categoryMap,
  reservedRoutes: RESERVED_ROUTES,
});

/** Slugs of the series that are enabled — used to reserve their routes. */
export const enabledSeriesSlugList = enabledFeaturedSeriesSlugs(featuredSeriesList);

export const i18nConfig: I18nConfig = yamlConfig.i18n ?? {
  defaultLocale: 'zh',
  locales: [{ code: 'zh', label: '中文' }],
};

/** Locale codes that are not disabled — used to reserve their URL prefixes. */
export const enabledLocaleCodes = i18nConfig.locales.flatMap((locale) => (locale.enabled !== false ? [locale.code] : []));

/** Content processing flags with field-level defaults applied. */
export const contentConfig: ResolvedContentConfig = normalizeContentConfig(yamlConfig.content);

/**
 * Default article artwork when no custom list is configured: the theme's 21 images plus screenshots of
 * games from the media library (sources in docs/cover-sources.md). Keep the count in step with
 * services/payload/src/lib/cover-pool.ts and public/img/cover/.
 */
const BUILT_IN_COVER_COUNT = 142;
const BUILT_IN_COVERS = Array.from({ length: BUILT_IN_COVER_COUNT }, (_, i) => `/img/cover/${i + 1}.webp`);
export const defaultCoverList = yamlConfig?.defaultCoverList?.length ? yamlConfig.defaultCoverList : BUILT_IN_COVERS;

/** Default motion level and sakura effect switches with field-level defaults applied. */
export const motionConfig: ResolvedMotionConfig = normalizeMotionConfig(yamlConfig.motion);

/** Writing room pages are only available when explicitly enabled. */
export const editorConfig = normalizeEditorConfig(yamlConfig.editor);

/** Colophon mark dictionary in the default locale; localize via `getColophonConfig()` in `@lib/content/post-colophon`. */
export const colophonConfig = normalizeColophonConfig(yamlConfig.colophon);

export const postActionsConfig = normalizePostActionsConfig(yamlConfig.postActions);

/**
 * Site timezone in IANA format.
 * Falls back to {@link DEFAULT_TIMEZONE} when the configured value is invalid.
 */
export const siteTimezone: string = (() => {
  const configured = yamlConfig.site.timezone ?? DEFAULT_TIMEZONE;
  if (!isValidTimezone(configured)) {
    console.warn(`[config] Invalid timezone "${configured}", falling back to "${DEFAULT_TIMEZONE}"`);
    return DEFAULT_TIMEZONE;
  }
  return configured;
})();

export const siteConfig: ResolvedSiteConfig = {
  title: yamlConfig.site.title,
  alternate: yamlConfig.site.alternate,
  subtitle: yamlConfig.site.subtitle,
  name: yamlConfig.site.name,
  description: yamlConfig.site.description,
  avatar: yamlConfig.site.avatar,
  showLogo: yamlConfig.site.showLogo,
  author: yamlConfig.site.author,
  site: yamlConfig.site.url,
  startYear: yamlConfig.site.startYear,
  defaultOgImage: yamlConfig.site.defaultOgImage,
  keywords: yamlConfig.site.keywords,
  breadcrumbHome: yamlConfig.site.breadcrumbHome,
  home: {
    intro: yamlConfig.home?.intro ?? [],
    featuredProjects: yamlConfig.home?.featuredProjects ?? [],
    featuredPosts: yamlConfig.home?.featuredPosts ?? [],
    recentPosts: yamlConfig.home?.recentPosts ?? 5,
    favoriteWorks: yamlConfig.home?.favoriteWorks && {
      minRating: yamlConfig.home.favoriteWorks.minRating,
      limit: yamlConfig.home.favoriteWorks.limit ?? 12,
    },
  },
  featuredCategories: yamlConfig.featuredCategories,
  featuredSeries: featuredSeriesList,
  enableSlugTransliteration: yamlConfig.site.enableSlugTransliteration,
};

/** Public Works shelf, independently opt-in from the original Bangumi page. */
export const libraryConfig = normalizeLibraryConfig(yamlConfig.library);
