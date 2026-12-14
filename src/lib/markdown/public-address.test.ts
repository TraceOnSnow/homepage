import assert from 'node:assert/strict';
import test from 'node:test';
import { assertPublicUrl, fetchPublic, isPublicAddress, refuseNonPublicIpLiteral } from './public-address';

const lookupTo =
  (table: Record<string, string[]>) =>
  async (hostname: string): Promise<{ address: string }[]> =>
    (table[hostname] ?? []).map((address) => ({ address }));

test('only public unicast addresses pass', () => {
  for (const address of ['1.1.1.1', '93.184.216.34', '2606:4700::1111']) assert.equal(isPublicAddress(address), true, address);
  for (const address of [
    '127.0.0.1',
    '10.1.2.3',
    '172.20.0.5',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fd00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    'not-an-ip',
  ])
    assert.equal(isPublicAddress(address), false, address);
});

test('URLs must be http(s), without credentials, resolving only to public addresses', async () => {
  const lookup = lookupTo({
    'example.com': ['93.184.216.34'],
    'inside.test': ['127.0.0.1'],
    'mixed.test': ['93.184.216.34', '10.0.0.1'],
  });
  assert.equal((await assertPublicUrl('https://example.com/a', lookup)).hostname, 'example.com');
  for (const url of [
    'http://inside.test/',
    'http://mixed.test/',
    'http://127.0.0.1:3000/',
    'http://[::1]/',
    'file:///etc/passwd',
    'https://u:p@example.com/',
    'http://nowhere.test/',
  ])
    await assert.rejects(assertPublicUrl(url, lookup), /public/, url);
});

test('every redirect hop is checked', async () => {
  const lookup = lookupTo({ 'example.com': ['93.184.216.34'], 'inside.test': ['192.168.0.2'] });
  const seen: string[] = [];
  const fetcher = (async (input: string | URL | Request) => {
    const url = String(input);
    seen.push(url);
    if (url === 'https://example.com/start') return new Response(null, { status: 302, headers: { location: '/next' } });
    if (url === 'https://example.com/next')
      return new Response(null, { status: 301, headers: { location: 'http://inside.test/admin' } });
    return new Response('ok');
  }) as typeof fetch;
  await assert.rejects(fetchPublic('https://example.com/start', {}, { lookup, fetcher }), /public/);
  assert.deepEqual(seen, ['https://example.com/start', 'https://example.com/next']);
  const ok = await fetchPublic('https://example.com/page', {}, { lookup, fetcher });
  assert.equal(await ok.text(), 'ok');
});

test('favicon probes refuse private IP literals', () => {
  assert.throws(() => refuseNonPublicIpLiteral({ url: new URL('http://127.0.0.1:8766/favicon.ico') }), /public/);
  assert.doesNotThrow(() => refuseNonPublicIpLiteral({ url: 'https://example.com/favicon.ico' }));
});
