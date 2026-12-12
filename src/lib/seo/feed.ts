/** RSS channel metadata that @astrojs/rss does not emit by itself. */

export const ATOM_NAMESPACE = 'http://www.w3.org/2005/Atom';

const escapeXmlAttribute = (value: string) =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/**
 * `<language>` and the feed's own address (`atom:link rel="self"`, which needs the `atom`
 * namespace from {@link ATOM_NAMESPACE}), as recommended by the RSS Advisory Board.
 */
export function feedChannelData({ language, selfUrl }: { language: string; selfUrl: string }): string {
  return `<language>${language}</language><atom:link href="${escapeXmlAttribute(selfUrl)}" rel="self" type="application/rss+xml"/>`;
}
