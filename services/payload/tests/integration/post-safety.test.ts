import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import type { Payload } from 'payload'

test('content clients cannot store raw HTML or script URLs in Posts; administrators can', async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'homepage-post-safety-'))
  Object.assign(process.env, { NODE_ENV: 'production', DATABASE_URL: `file:${directory}/payload.db`, MEDIA_DIR: `${directory}/media`, PAYLOAD_SECRET: 'isolated-post-safety-integration-secret', DISABLE_PAYLOAD_HMR: 'true' })
  let payload: Payload | undefined
  try {
    const { getPayload, handleEndpoints } = await import('payload')
    const { default: config } = await import('../../src/payload.config')
    payload = await getPayload({ config })
    await payload.db.migrate()
    const owner = await payload.create({ collection: 'users', data: { email: 'owner@example.test', password: 'original-owner-password-123' } })
    const key = 'isolated-post-safety-client-key-at-least-32-chars'
    await payload.create({ collection: 'content-clients', data: { name: 'Safety client', apiKey: key } })
    const raw = (route: string, method: string, data?: object) => handleEndpoints({ config,
      request: new Request('http://127.0.0.1:3321/api/' + route, { method,
        headers: { Authorization: `content-clients API-Key ${key}`, 'Content-Type': 'application/json' },
        ...(data ? { body: JSON.stringify(data) } : {}) }) })

    const created = await raw('posts', 'POST', { title: 'Plain', link: 'note/plain', markdown: '## 纯 Markdown\n\n`<code>` 与 [链接](https://example.com)\n\n:::note\n提示\n:::\n' })
    assert.equal(created.status, 201)
    const { doc } = await created.json()

    for (const markdown of ['<script>alert(1)</script>', '图 <img src=x onerror=alert(1)>', '[x](javascript:alert(1))', '++x++{onmouseover=alert(1)}']) {
      for (const [route, method, data] of [
        ['posts', 'POST', { title: 'Refused', link: `note/refused-${Math.random().toString(36).slice(2)}`, markdown }],
        ['posts?draft=true', 'POST', { title: 'Refused draft', link: `note/refused-${Math.random().toString(36).slice(2)}`, markdown }],
        [`posts/${doc.id}`, 'PATCH', { markdown }],
        [`posts/${doc.id}?draft=true`, 'PATCH', { markdown }],
      ] as const) {
        const response = await raw(route, method, data)
        assert.equal(response.status, 400, `${method} ${route} ${markdown}`)
        assert.match(JSON.stringify(await response.json()), /原始 HTML/)
      }
    }
    assert.equal((await raw(`posts/${doc.id}`, 'PATCH', { frontmatter: { cover: 'javascript:alert(1)' } })).status, 400)
    assert.equal((await payload.find({ collection: 'posts', draft: true })).totalDocs, 1, 'refused posts were not stored')
    assert.equal((await payload.findByID({ collection: 'posts', id: doc.id, draft: true })).markdown, doc.markdown)

    // Administrators may still write HTML; a later content-client edit of that post is refused.
    const admin = await payload.create({ collection: 'posts', user: owner, overrideAccess: false,
      data: { title: 'Admin HTML', link: 'note/admin-html', locale: 'zh', publishedAt: '2020-01-01T00:00:00Z', markdown: '<details><summary>x</summary>y</details>', _status: 'published' } })
    assert.equal(admin.markdown, '<details><summary>x</summary>y</details>')
    assert.equal((await raw(`posts/${admin.id}`, 'PATCH', { title: 'Edited by tool' })).status, 400)
  } finally { await payload?.destroy(); await rm(directory, { recursive: true, force: true }) }
})
