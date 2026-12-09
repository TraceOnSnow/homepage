/**
 * Directive support limited to what encrypted blocks need.
 *
 * `remark-directive` adds three constructs: `:text`, `::leaf` and `:::container`. With all of
 * them enabled, ordinary colon text such as `10:30`, `foo:bar` or `见下:详情` becomes a
 * text directive and renders as an empty `<div>`, losing the text (upstream astro-koharu #280).
 *
 * - `remarkContainerDirective` registers only the `:::name` container construct, so inline
 *   colons (including image alt text) and `::` lines are never tokenized as directives.
 * - `remarkLiteralDirectives` turns every directive except `:::encrypted` back into ordinary
 *   Markdown: the fence lines become literal paragraphs and the body stays rendered Markdown,
 *   so an unclosed `:::1` cannot turn the rest of the article into raw source.
 */
import type { Paragraph, Parent, Root, RootContent, Text } from 'mdast';
import remarkDirective from 'remark-directive';
import type { Data, Processor } from 'unified';
import type { Node, Position } from 'unist';
import type { VFile } from 'vfile';

const DIRECTIVE_TYPES = new Set(['textDirective', 'leafDirective', 'containerDirective']);

interface DirectiveNode extends Node {
  name?: string;
  children?: RootContent[];
  data?: Data & { directiveLabel?: boolean };
}

interface FlowConstruct {
  concrete?: boolean;
}

interface DirectiveExtensions {
  micromarkExtensions?: Array<{ flow?: Record<number, FlowConstruct | FlowConstruct[]> }>;
  fromMarkdownExtensions?: unknown[];
  toMarkdownExtensions?: unknown[];
}

const COLON = 58;

function containerOnlyExtensions() {
  const collected: DirectiveExtensions = {};
  (remarkDirective as unknown as (this: { data(): DirectiveExtensions }) => void).call({ data: () => collected });
  const [syntax] = collected.micromarkExtensions ?? [];
  const flow = syntax?.flow?.[COLON];
  // The container construct is the only concrete one (`:::name` … `:::`); text and leaf are dropped.
  const container = (Array.isArray(flow) ? flow : flow ? [flow] : []).filter((construct) => construct.concrete);
  const [fromMarkdown] = collected.fromMarkdownExtensions ?? [];
  const [toMarkdown] = collected.toMarkdownExtensions ?? [];
  if (container.length !== 1 || !fromMarkdown || !toMarkdown) {
    throw new Error('remark-directive no longer exposes a single container construct; update remarkContainerDirective');
  }
  return { micromark: { flow: { [COLON]: container } }, fromMarkdown, toMarkdown };
}

/** Parse `:::name{attrs}` containers only; `:text` and `::leaf` directives stay plain text. */
export function remarkContainerDirective(this: Processor) {
  const data = this.data() as DirectiveExtensions & Data;
  const extensions = containerOnlyExtensions();
  data.micromarkExtensions ??= [];
  data.fromMarkdownExtensions ??= [];
  data.toMarkdownExtensions ??= [];
  data.micromarkExtensions.push(extensions.micromark as never);
  data.fromMarkdownExtensions.push(extensions.fromMarkdown);
  data.toMarkdownExtensions.push(extensions.toMarkdown);
}

function text(value: string, position?: Position): Text {
  return position ? { type: 'text', value, position } : { type: 'text', value };
}

function paragraph(value: string): Paragraph {
  return { type: 'paragraph', children: [text(value)] };
}

function sourceOf(node: Node, source: string): string | undefined {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  if (start === undefined || end === undefined || !source) return undefined;
  return source.slice(start, end);
}

function restoreContainer(node: DirectiveNode, source: string): RootContent[] {
  const raw = sourceOf(node, source);
  const lines = raw?.split(/\r?\n/) ?? [];
  const opening = lines[0] ?? `:::${node.name ?? ''}`;
  const body = (node.children ?? []).filter((child) => !(child as DirectiveNode).data?.directiveLabel);
  const restored: RootContent[] = [paragraph(opening), ...body];
  // A closing fence exists only when the last source line is a bare `:::` (after blockquote markers).
  const closing = lines.length > 1 ? lines[lines.length - 1].replace(/^[\s>]*/, '').trim() : '';
  if (/^:{3,}$/.test(closing)) restored.push(paragraph(closing));
  return restored;
}

function restore(node: DirectiveNode, source: string): RootContent[] {
  if (node.type === 'containerDirective') return restoreContainer(node, source);
  const literal = sourceOf(node, source) ?? `${node.type === 'leafDirective' ? '::' : ':'}${node.name ?? ''}`;
  if (node.type === 'leafDirective') return [paragraph(literal)];
  return [text(literal, node.position)];
}

function restoreChildren(parent: Parent, source: string) {
  const children: RootContent[] = [];
  let lastRestored = false;
  const append = (node: RootContent, restored: boolean) => {
    const previous = children[children.length - 1];
    if ((restored || lastRestored) && node.type === 'text' && previous?.type === 'text') {
      // Keep restored text contiguous so text-scanning plugins (spoiler, mark, ruby) still match.
      children[children.length - 1] = { ...previous, value: previous.value + node.value };
    } else {
      children.push(node);
    }
    lastRestored = restored;
  };
  for (const child of parent.children as RootContent[]) {
    if ('children' in child) restoreChildren(child as Parent, source);
    const directive = child as DirectiveNode;
    const keep = !DIRECTIVE_TYPES.has(child.type) || (child.type === 'containerDirective' && directive.name === 'encrypted');
    if (keep) append(child, false);
    else for (const node of restore(directive, source)) append(node, true);
  }
  parent.children = children as Parent['children'];
}

/** Restore every directive except `:::encrypted` as ordinary Markdown. */
export function remarkLiteralDirectives() {
  return (tree: Root, file: VFile) => {
    restoreChildren(tree, String(file.value ?? ''));
  };
}
