import { fromMarkdown } from 'mdast-util-from-markdown'
import { directiveFromMarkdown } from 'mdast-util-directive'
import { gfmFromMarkdown } from 'mdast-util-gfm'
import { mathFromMarkdown } from 'mdast-util-math'
import { directive } from 'micromark-extension-directive'
import { gfm } from 'micromark-extension-gfm'
import { math } from 'micromark-extension-math'
import type { Extension } from 'micromark-util-types'

// Content clients (API-key tools) publish to the same origin as /admin, so their Markdown must not
// carry raw HTML or script URLs. Administrators are not restricted. The parser mirrors the site's
// extensions (GFM, math, `:::name` containers only) so code and HTML are classified the same way.

type MarkdownNode = {
  type: string
  value?: string
  url?: string
  children?: MarkdownNode[]
}

const COLON = 58
const containerOnly: Extension = (() => {
  const flow = directive().flow?.[COLON]
  const constructs = (Array.isArray(flow) ? flow : flow ? [flow] : []).filter((construct) => construct.concrete)
  if (constructs.length !== 1) throw new Error('micromark-extension-directive no longer exposes one container construct')
  return { flow: { [COLON]: constructs } }
})()

const parse = (markdown: string) => fromMarkdown(markdown, {
  extensions: [gfm(), math(), containerOnly],
  mdastExtensions: [gfmFromMarkdown(), mathFromMarkdown(), directiveFromMarkdown()],
}) as MarkdownNode

/** Keep http(s), mailto and relative URLs. Browsers ignore whitespace and control characters in a scheme. */
export function safeUrl(url: string): boolean {
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url.replace(/[\u0000-\u0020\u007f]/g, ''))
  return !scheme || ['http', 'https', 'mailto'].includes(scheme[1].toLowerCase())
}

const scriptScheme = (value: string) => /^(?:javascript|vbscript|data):/i.test(value.replace(/[\u0000-\u0020\u007f]/g, ''))

// Lines the site's Shoka preprocessor rewrites into HTML blocks before parsing again.
const SHOKA_BLOCK = /^(?::::(?:default|primary|info|success|warning|danger)(?:\s+no-icon)?\s*$|\+\+\+\w+\s+.+$|;;;\S+\s+.+$|\s*\{% (?:links|media (?:audio|video)) %\}\s*$)/m
const TAG_TEXT = /<[A-Za-z!?/]/
const ATTRIBUTE_BLOCK = /\{([^}]*)\}/g
const ATTRIBUTE = /([A-Za-z0-9_:.-]+)=(?:"([^"]*)"|(\S+))/g
const HEXO_URL = /^\s*(?:-\s*)?(?:(?:url|image|src|cover|poster|avatar)\s*:\s*)?(["']?)(\S.*?)\1\s*$/

export const RAW_HTML_MESSAGE = '内容客户端不能提交原始 HTML、脚本链接或事件属性。请改用 Markdown 语法，或由管理员在后台发布。'

function walk(node: MarkdownNode, visit: (node: MarkdownNode) => string | undefined): string | undefined {
  const problem = visit(node)
  if (problem) return problem
  for (const child of node.children ?? []) {
    const found = walk(child, visit)
    if (found) return found
  }
}

function attributeProblem(text: string): string | undefined {
  for (const block of text.matchAll(ATTRIBUTE_BLOCK)) {
    for (const [, key, quoted, bare] of block[1].matchAll(ATTRIBUTE)) {
      const name = key.toLowerCase()
      if (name.startsWith('on') || name === 'srcdoc' || !safeUrl(quoted ?? bare ?? '')) return 'attribute'
    }
  }
}

function hexoTagProblem(markdown: string): string | undefined {
  let inside = false
  for (const line of markdown.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (/^\{% (?:links|media (?:audio|video)) %\}$/.test(trimmed)) inside = true
    else if (/^\{% end(?:links|media) %\}$/.test(trimmed)) inside = false
    else if (inside) {
      const value = HEXO_URL.exec(line)?.[2]
      if (value && scriptScheme(value)) return 'hexo-url'
    }
  }
}

/** Return a reason code when content-client Markdown could produce script on the site, else undefined. */
export function unsafeMarkdownReason(markdown: string | null | undefined): string | undefined {
  const source = markdown ?? ''
  if (!source) return undefined
  // Containers are rewritten to HTML and re-parsed; refuse tag-like text there instead of predicting the result.
  if (SHOKA_BLOCK.test(source) && TAG_TEXT.test(source)) return 'shoka-tag-text'
  const hexo = hexoTagProblem(source)
  if (hexo) return hexo
  return walk(parse(source), (node) => {
    if (node.type === 'html') return 'html'
    if ((node.type === 'link' || node.type === 'image' || node.type === 'definition') && !safeUrl(node.url ?? '')) return 'url'
    if (node.type === 'text' && node.value?.includes('{')) return attributeProblem(node.value)
    if (node.children?.some((child) => child.type === 'text')) {
      // Attribute syntax can span several adjacent text nodes (for example around escapes).
      const joined = node.children.map((child) => child.type === 'text' ? child.value ?? '' : '\u0000').join('')
      return attributeProblem(joined)
    }
  })
}

/** Frontmatter strings reach templates (for example `cover`); refuse script URLs anywhere in it. */
export function unsafeFrontmatterReason(value: unknown): string | undefined {
  if (typeof value === 'string') return scriptScheme(value) ? 'frontmatter-url' : undefined
  if (Array.isArray(value)) return value.map(unsafeFrontmatterReason).find(Boolean)
  if (value && typeof value === 'object') return Object.values(value).map(unsafeFrontmatterReason).find(Boolean)
}
