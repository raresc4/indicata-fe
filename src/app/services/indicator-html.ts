import {
  ContentBlock,
  ContentSection,
  HeadingLevel,
  IndicatorContent,
  InlineMark,
  InlineRun,
  ListBlock,
  ListItem,
  ParagraphBlock,
  isListBlock,
} from '../models/indicator-content.model';

const HEADING_TAGS: ReadonlyMap<string, HeadingLevel> = new Map([
  ['h1', 1],
  ['h2', 2],
  ['h3', 3],
  ['h4', 4],
  ['h5', 5],
  ['h6', 6],
]);

interface IdFactory {
  next(prefix: string): string;
}

function createIdFactory(): IdFactory {
  const counters = new Map<string, number>();
  return {
    next(prefix: string): string {
      const current = counters.get(prefix) ?? 0;
      counters.set(prefix, current + 1);
      return `${prefix}-${current}`;
    },
  };
}

function isElement(node: Node): node is Element {
  return node.nodeType === 1;
}

function isText(node: Node): node is Text {
  return node.nodeType === 3;
}

function tagName(element: Element): string {
  return element.tagName.toLowerCase();
}

function markFromInlineElement(element: Element): InlineMark | null {
  switch (tagName(element)) {
    case 'strong':
    case 'b':
      return { type: 'bold' };
    case 'em':
    case 'i':
      return { type: 'italic' };
    case 'u':
      return { type: 'underline' };
    case 's':
    case 'del':
    case 'strike':
      return { type: 'strike' };
    case 'code':
      return { type: 'code' };
    case 'a': {
      const href = element.getAttribute('href');
      return href === null ? null : { type: 'link', href };
    }
    default:
      return null;
  }
}

function customMarkFromSpan(element: Element): InlineMark | null {
  if (element.hasAttribute('data-citation')) {
    const raw = element.getAttribute('data-source-ref');
    const parsed = raw === null ? Number.NaN : Number.parseInt(raw, 10);
    return { type: 'citation', sourceRef: Number.isFinite(parsed) ? parsed : 0 };
  }
  if (element.hasAttribute('data-missing-doc')) {
    return { type: 'missing-doc' };
  }
  if (element.hasAttribute('data-unsourced')) {
    return { type: 'unsourced' };
  }
  if (element.hasAttribute('data-human-edited')) {
    return { type: 'human-edited' };
  }
  return null;
}

function appendRun(runs: InlineRun[], text: string, marks: readonly InlineMark[]): void {
  if (text.length === 0) {
    return;
  }
  runs.push(marks.length > 0 ? { text, marks: [...marks] } : { text });
}

function collectInline(node: Node, marks: readonly InlineMark[], runs: InlineRun[]): void {
  if (isText(node)) {
    appendRun(runs, node.data, marks);
    return;
  }
  if (!isElement(node)) {
    return;
  }
  const tag = tagName(node);
  if (tag === 'br') {
    appendRun(runs, '\n', marks);
    return;
  }
  const custom = customMarkFromSpan(node);
  if (custom !== null) {
    appendRun(runs, node.textContent ?? '', [...marks, custom]);
    return;
  }
  const mark = markFromInlineElement(node);
  const nextMarks = mark === null ? marks : [...marks, mark];
  for (const child of Array.from(node.childNodes)) {
    collectInline(child, nextMarks, runs);
  }
}

function inlineRunsOf(element: Element): readonly InlineRun[] {
  const runs: InlineRun[] = [];
  for (const child of Array.from(element.childNodes)) {
    collectInline(child, [], runs);
  }
  return runs;
}

function paragraphBlock(runs: readonly InlineRun[], ids: IdFactory): ParagraphBlock {
  return { id: ids.next('block'), runs };
}

function listBlock(element: Element, ids: IdFactory): ListBlock {
  const ordered = tagName(element) === 'ol';
  const items: ListItem[] = [];
  for (const child of Array.from(element.children)) {
    if (tagName(child) !== 'li') {
      continue;
    }
    items.push({ id: ids.next('item'), blocks: blocksOf(child, ids) });
  }
  return { id: ids.next('list'), kind: 'list', ordered, items };
}

function blocksOf(parent: Element, ids: IdFactory): readonly ContentBlock[] {
  const blocks: ContentBlock[] = [];
  let looseRuns: InlineRun[] = [];

  const flushLoose = (): void => {
    if (looseRuns.length === 0) {
      return;
    }
    blocks.push(paragraphBlock(looseRuns, ids));
    looseRuns = [];
  };

  for (const child of Array.from(parent.childNodes)) {
    if (isText(child)) {
      collectInline(child, [], looseRuns);
      continue;
    }
    if (!isElement(child)) {
      continue;
    }
    const tag = tagName(child);
    if (tag === 'ul' || tag === 'ol') {
      flushLoose();
      blocks.push(listBlock(child, ids));
      continue;
    }
    if (tag === 'p') {
      flushLoose();
      blocks.push(paragraphBlock(inlineRunsOf(child), ids));
      continue;
    }
    if (tag === 'br') {
      collectInline(child, [], looseRuns);
      continue;
    }
    collectInline(child, [], looseRuns);
  }
  flushLoose();
  return blocks;
}

function headingLevelOf(element: Element): HeadingLevel {
  return HEADING_TAGS.get(tagName(element)) ?? 3;
}

export function htmlToIndicatorContent(html: string | null): IndicatorContent {
  if (html === null || html.trim().length === 0) {
    return { sections: [] };
  }
  const parser = new DOMParser();
  const parsed = parser.parseFromString(html, 'text/html');
  const body = parsed.body;
  const ids = createIdFactory();
  const sections: ContentSection[] = [];

  let current: {
    id: string;
    heading: string;
    level?: HeadingLevel;
    blocks: ContentBlock[];
  } | null = null;
  let looseRuns: InlineRun[] = [];

  const ensureSection = (): { blocks: ContentBlock[] } => {
    if (current === null) {
      current = { id: ids.next('section'), heading: '', blocks: [] };
    }
    return current;
  };

  const flushLoose = (): void => {
    if (looseRuns.length === 0) {
      return;
    }
    ensureSection().blocks.push(paragraphBlock(looseRuns, ids));
    looseRuns = [];
  };

  for (const node of Array.from(body.childNodes)) {
    if (isText(node)) {
      collectInline(node, [], looseRuns);
      continue;
    }
    if (!isElement(node)) {
      continue;
    }
    const tag = tagName(node);
    if (HEADING_TAGS.has(tag)) {
      flushLoose();
      if (current !== null) {
        sections.push({
          id: current.id,
          heading: current.heading,
          level: current.level,
          blocks: current.blocks,
        });
      }
      current = {
        id: ids.next('section'),
        heading: (node.textContent ?? '').trim(),
        level: headingLevelOf(node),
        blocks: [],
      };
      continue;
    }
    if (tag === 'ul' || tag === 'ol') {
      flushLoose();
      ensureSection().blocks.push(listBlock(node, ids));
      continue;
    }
    if (tag === 'p') {
      flushLoose();
      ensureSection().blocks.push(paragraphBlock(inlineRunsOf(node), ids));
      continue;
    }
    flushLoose();
    const section = ensureSection();
    for (const block of blocksOf(node, ids)) {
      section.blocks.push(block);
    }
  }

  flushLoose();
  if (current !== null) {
    sections.push({
      id: current.id,
      heading: current.heading,
      level: current.level,
      blocks: current.blocks,
    });
  }

  return { sections };
}

function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttribute(value: string): string {
  return escapeText(value).replace(/"/g, '&quot;');
}

function openTagForMark(mark: InlineMark): string {
  switch (mark.type) {
    case 'bold':
      return '<strong>';
    case 'italic':
      return '<em>';
    case 'underline':
      return '<u>';
    case 'strike':
      return '<s>';
    case 'code':
      return '<code>';
    case 'link':
      return `<a href="${escapeAttribute(mark.href)}">`;
    case 'citation':
      return `<span data-citation data-source-ref="${mark.sourceRef}">`;
    case 'missing-doc':
      return '<span data-missing-doc>';
    case 'unsourced':
      return '<span data-unsourced>';
    case 'human-edited':
      return '<span data-human-edited>';
  }
}

function closeTagForMark(mark: InlineMark): string {
  switch (mark.type) {
    case 'bold':
      return '</strong>';
    case 'italic':
      return '</em>';
    case 'underline':
      return '</u>';
    case 'strike':
      return '</s>';
    case 'code':
      return '</code>';
    case 'link':
      return '</a>';
    case 'citation':
    case 'missing-doc':
    case 'unsourced':
    case 'human-edited':
      return '</span>';
  }
}

function runToHtml(run: InlineRun): string {
  if (run.text === '\n') {
    return '<br>';
  }
  const marks = run.marks ?? [];
  const open = marks.map(openTagForMark).join('');
  const close = [...marks].reverse().map(closeTagForMark).join('');
  return `${open}${escapeText(run.text)}${close}`;
}

function runsToHtml(runs: readonly InlineRun[]): string {
  return runs.map(runToHtml).join('');
}

function listToHtml(block: ListBlock): string {
  const tag = block.ordered ? 'ol' : 'ul';
  const items = block.items
    .map((item: ListItem) => `<li>${blocksToHtml(item.blocks)}</li>`)
    .join('');
  return `<${tag}>${items}</${tag}>`;
}

function blockToHtml(block: ContentBlock): string {
  if (isListBlock(block)) {
    return listToHtml(block);
  }
  return `<p>${runsToHtml(block.runs)}</p>`;
}

function blocksToHtml(blocks: readonly ContentBlock[]): string {
  return blocks.map(blockToHtml).join('');
}

function sectionToHtml(section: ContentSection): string {
  const level = section.level ?? 3;
  const heading =
    section.heading.length > 0 ? `<h${level}>${escapeText(section.heading)}</h${level}>` : '';
  return `${heading}${blocksToHtml(section.blocks)}`;
}

export function indicatorContentToHtml(content: IndicatorContent): string {
  return content.sections.map(sectionToHtml).join('');
}
