/**
 * `/sitemap.xml` for crawlers and tools that try the conventional address.
 *
 * `@astrojs/sitemap` writes `sitemap-index.xml` (which robots.txt names) and its shards. This
 * integration copies the index to `sitemap.xml` in the build output, so the alias is a static
 * file served like any other and needs no server redirect. Register it after `sitemap()`:
 * `astro:build:done` hooks run in integration order.
 */

import { copyFile } from 'node:fs/promises';
import type { AstroIntegration } from 'astro';

export const SITEMAP_INDEX = 'sitemap-index.xml';
export const SITEMAP_ALIAS = 'sitemap.xml';

export async function writeSitemapAlias(dir: URL): Promise<boolean> {
  const base = dir.href.endsWith('/') ? dir : new URL(`${dir.href}/`);
  try {
    await copyFile(new URL(SITEMAP_INDEX, base), new URL(SITEMAP_ALIAS, base));
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw error;
  }
}

export function sitemapAlias(): AstroIntegration {
  return {
    name: 'sitemap-alias',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        if (await writeSitemapAlias(dir)) logger.info(`/${SITEMAP_ALIAS} copied from /${SITEMAP_INDEX}`);
        else logger.warn(`/${SITEMAP_INDEX} was not built; /${SITEMAP_ALIAS} not written`);
      },
    },
  };
}
