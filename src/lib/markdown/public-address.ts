/**
 * Build-time link previews run on the publishing host, next to loopback services.
 * Only fetch http(s) URLs whose host resolves exclusively to public addresses.
 */
import { lookup as dnsLookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';

const blocked = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const)
  blocked.addSubnet(network, prefix, 'ipv4');
for (const [network, prefix] of [
  ['::', 128],
  ['::1', 128],
  ['64:ff9b::', 96],
  ['100::', 64],
  ['2001:db8::', 32],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const)
  blocked.addSubnet(network, prefix, 'ipv6');

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, 'ipv4');
  if (family !== 6) return false;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return isPublicAddress(mapped[1]);
  return !blocked.check(address, 'ipv6');
}

export type Lookup = (hostname: string) => Promise<{ address: string }[]>;
const systemLookup: Lookup = (hostname) => dnsLookup(hostname, { all: true, verbatim: true });

/** Throw unless the URL is http(s), carries no credentials and every resolved address is public. */
export async function assertPublicUrl(url: string, lookup: Lookup = systemLookup): Promise<URL> {
  const parsed = new URL(url);
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password)
    throw new Error('Link preview only fetches public http(s) URLs');
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host);
  if (addresses.length === 0 || !addresses.every(({ address }) => isPublicAddress(address)))
    throw new Error('Link preview only fetches public addresses');
  return parsed;
}

/** fetch() that re-checks every redirect hop against assertPublicUrl. */
export async function fetchPublic(
  url: string,
  init: RequestInit,
  {
    lookup = systemLookup,
    fetcher = fetch,
    maxRedirects = 5,
  }: { lookup?: Lookup; fetcher?: typeof fetch; maxRedirects?: number } = {},
): Promise<Response> {
  let current = url;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertPublicUrl(current, lookup);
    const response = await fetcher(current, { ...init, redirect: 'manual' });
    const location = response.headers.get('location');
    if (response.status < 300 || response.status >= 400 || !location) return response;
    current = new URL(location, current).href;
  }
  throw new Error('Too many redirects');
}

type LookupCallback = (error: Error | null, address?: string | { address: string; family: number }[], family?: number) => void;

/**
 * `dns.lookup`-compatible resolver for got (favicon probes): resolves normally, then refuses
 * hosts with any non-public address. Applies to every connection, including redirects.
 */
export function publicDnsLookup(
  hostname: string,
  options: { all?: boolean; family?: number } | number | LookupCallback,
  callback?: LookupCallback,
): void {
  const done = (typeof options === 'function' ? options : callback) as LookupCallback;
  const opts = typeof options === 'object' ? options : typeof options === 'number' ? { family: options } : {};
  dnsLookup(hostname, { family: opts.family ?? 0, all: true, verbatim: true }).then(
    (addresses) => {
      if (addresses.length === 0 || !addresses.every(({ address }) => isPublicAddress(address)))
        return done(new Error('Link preview only fetches public addresses'));
      if (opts.all) return done(null, addresses);
      done(null, addresses[0].address, addresses[0].family);
    },
    (error: Error) => done(error),
  );
}

/** got `beforeRequest` hook: IP-literal hosts skip DNS, so check them here (also runs for redirects). */
export function refuseNonPublicIpLiteral(options: { url?: URL | string }): void {
  if (!options.url) return;
  const host = new URL(String(options.url)).hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && !isPublicAddress(host)) throw new Error('Link preview only fetches public addresses');
}
