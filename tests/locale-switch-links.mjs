// Build-output check: every language-switch link and hreflang alternate must point at a page the build produced.
// Usage: node tests/locale-switch-links.mjs [distDir]
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

async function htmlFiles(directory, prefix = '') {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) files.push(...(await htmlFiles(path.join(directory, entry.name), relative)));
    else if (entry.name.endsWith('.html')) files.push(relative);
  }
  return files;
}

const attribute = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

/** The locale-switch targets on one page: header switcher data, mobile drawer links and hreflang alternates. */
export function localeSwitchTargets(html) {
  const targets = [];
  for (const tag of html.match(/<meta\s[^>]*name="locale-switch"[^>]*>/g) ?? []) {
    targets.push({ kind: 'switcher', href: attribute(tag, 'content') });
  }
  const drawer = html.match(/class="drawer-locale-menu"[^>]*>([\s\S]*?)<\/div>/)?.[1] ?? '';
  for (const tag of drawer.match(/<a\s[^>]*>/g) ?? []) targets.push({ kind: 'drawer', href: attribute(tag, 'href') });
  for (const tag of html.match(/<link\s[^>]*hreflang="[^"]*"[^>]*>/g) ?? []) {
    targets.push({ kind: 'hreflang', href: attribute(tag, 'href') });
  }
  return targets;
}

/** Checks a built site and returns its dead links; throws when the pages carry no switcher data at all. */
export async function findDeadLocaleLinks(distDirectory) {
  const pages = new Set(await htmlFiles(distDirectory));
  const exists = (href) => {
    if (!href) return false;
    const pathname = decodeURIComponent(new URL(href, 'https://site.invalid').pathname);
    return pages.has(pathname) || pages.has(`${pathname.replace(/\/$/, '')}/index.html`);
  };
  const dead = [];
  const seen = { switcher: 0, drawer: 0, hreflang: 0 };
  for (const page of pages) {
    const html = await readFile(path.join(distDirectory, page), 'utf8');
    const targets = localeSwitchTargets(html);
    for (const { kind, href } of targets) {
      seen[kind]++;
      if (!exists(href)) dead.push(`${page}: ${kind} -> ${href}`);
    }
    // A page with the language menu but without its switch data falls back to plain prefix swapping.
    const count = (kind) => targets.filter((target) => target.kind === kind).length;
    if (count('drawer') > 0 && count('switcher') !== count('drawer')) dead.push(`${page}: switcher data missing`);
    // Alternates must stay on this site; a path check alone would accept another host.
    const canonical = html.match(/<link\s[^>]*rel="canonical"[^>]*>/)?.[0];
    const origin = canonical && new URL(attribute(canonical, 'href')).origin;
    for (const { kind, href } of targets) {
      if (kind === 'hreflang' && origin && href && new URL(href, origin).origin !== origin) {
        dead.push(`${page}: hreflang -> ${href} (other site)`);
      }
    }
  }
  assert.ok(seen.switcher > 0 && seen.drawer > 0 && seen.hreflang > 0, `no locale links found in ${distDirectory}`);
  return dead;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dead = await findDeadLocaleLinks(path.resolve(process.argv[2] ?? 'dist'));
  assert.deepEqual(dead, [], `language-switch links to missing pages:\n${dead.join('\n')}`);
  console.log('locale switch links: all targets exist');
}
