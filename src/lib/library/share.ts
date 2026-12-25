import type { LibraryWork } from './types';

// Keep ordinary slugs readable. Encode other names without case collisions,
// reserved filenames or separators on static hosts.
export function shareKey(slug: string): string {
  const key = /^[a-z0-9-]+$/.test(slug)
    ? `w-${slug}`
    : `u-${Array.from(new TextEncoder().encode(slug), (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  if (!slug || key.length > 240) throw new Error(`Invalid library share path for ${slug}`);
  return key;
}

export function sharePath(slug: string) {
  return `/library/share/${shareKey(slug)}/`;
}

export function shareTitle(work: Pick<LibraryWork, 'title' | 'year'>, type: string) {
  return [work.title, type, work.year].filter(Boolean).join(' · ');
}
