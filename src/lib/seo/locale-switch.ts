/**
 * Where the language switcher sends a visitor.
 *
 * Every root page has a `[lang]/` mirror except the routes listed as exempt (the 404 page, the
 * editor, Chinese-only pages). For those, switching to another language would land on a 404, so
 * the switcher goes to the nearest page above it that the target language does have, ending at
 * its home page. The decision uses the page routes known at build time; nothing is probed.
 */

export interface LocaleRouteTable {
  /** Root route patterns without a locale prefix, e.g. `index`, `post/[...slug]`, `library/timeline/[year]`. */
  routes: readonly string[];
  /** Root routes that have no `[lang]/` mirror. */
  mirrorExempt: ReadonlySet<string>;
  defaultLocale: string;
}

/** Routes that are not pages a visitor can be sent to. */
const NOT_A_DESTINATION = new Set(['404']);

const routeSegments = (route: string) =>
  route.split('/').filter((segment, index, all) => !(segment === 'index' && index === all.length - 1));

function matches(route: string, segments: readonly string[]): boolean {
  const pattern = routeSegments(route);
  for (let index = 0; index < pattern.length; index++) {
    const part = pattern[index];
    if (/^\[\.\.\.[^\]]+\]$/.test(part)) return index < segments.length || index === segments.length;
    if (index >= segments.length) return false;
    if (/^\[[^\]]+\]$/.test(part)) continue;
    // Endpoint files such as `post/[...slug].md` are not pages.
    if (part.includes('[')) return false;
    if (part !== segments[index]) return false;
  }
  return pattern.length === segments.length;
}

/** Astro's precedence, simplified: fewer dynamic segments win, and a rest parameter loses to a single one. */
function specificity(route: string): number {
  return routeSegments(route).reduce(
    (score, part) => score + (part.startsWith('[...') ? 100 : part.startsWith('[') ? 1 : 0),
    0,
  );
}

/** The route that serves this locale-free path, or undefined when no page route matches it. */
export function resolveRoute(table: LocaleRouteTable, segments: readonly string[]): string | undefined {
  const candidates = table.routes.filter((route) => matches(route, segments));
  return candidates.sort((a, b) => specificity(a) - specificity(b))[0];
}

function existsIn(table: LocaleRouteTable, segments: readonly string[], locale: string): boolean {
  const route = resolveRoute(table, segments);
  if (!route || NOT_A_DESTINATION.has(route)) return false;
  return locale === table.defaultLocale || !table.mirrorExempt.has(route);
}

/**
 * The locale-free path to open in `locale` for a page at `path` (also locale-free): the page itself
 * when that language has it, otherwise its nearest ancestor that does, otherwise `/`.
 */
export function localeSwitchTarget(table: LocaleRouteTable, path: string, locale: string): string {
  const segments = path.split('/').filter(Boolean);
  while (segments.length > 0 && !existsIn(table, segments, locale)) segments.pop();
  return segments.length > 0 ? `/${segments.join('/')}` : '/';
}
