import {
  ContentBlock,
  ContentSection,
  HeadingLevel,
  InlineMark,
  InlineRun,
  IndicatorContent,
  ListBlock,
  ListItem,
  ParagraphBlock,
  isListBlock,
} from '../models/indicator-content.model';

export interface SectionHeadingAttrs {
  readonly sectionId: string;
  readonly level: HeadingLevel;
}

export interface SectionHeadingNode {
  readonly type: 'sectionHeading';
  readonly attrs: SectionHeadingAttrs;
  readonly content?: readonly TextNode[];
}

export interface BlockParagraphAttrs {
  readonly blockId: string;
}

export interface BlockParagraphNode {
  readonly type: 'blockParagraph';
  readonly attrs: BlockParagraphAttrs;
  readonly content?: readonly InlineNode[];
}

export interface ListItemAttrs {
  readonly itemId: string;
}

export interface ListItemNode {
  readonly type: 'listItemBlock';
  readonly attrs: ListItemAttrs;
  readonly content: readonly ListChildNode[];
}

export interface ListAttrs {
  readonly listId: string;
}

export interface BulletListNode {
  readonly type: 'bulletListBlock';
  readonly attrs: ListAttrs;
  readonly content: readonly ListItemNode[];
}

export interface OrderedListNode {
  readonly type: 'orderedListBlock';
  readonly attrs: ListAttrs;
  readonly content: readonly ListItemNode[];
}

export type ListNode = BulletListNode | OrderedListNode;

export type ListChildNode = BlockParagraphNode | ListNode;

export interface UnsourcedMarkJson {
  readonly type: 'unsourced';
}

export interface HumanEditedMarkJson {
  readonly type: 'humanEdited';
}

export interface BoldMarkJson {
  readonly type: 'bold';
}

export interface ItalicMarkJson {
  readonly type: 'italic';
}

export interface UnderlineMarkJson {
  readonly type: 'underline';
}

export interface StrikeMarkJson {
  readonly type: 'strike';
}

export interface CodeMarkJson {
  readonly type: 'code';
}

export interface LinkMarkJson {
  readonly type: 'link';
  readonly attrs: { readonly href: string };
}

export type TextMarkJson =
  | UnsourcedMarkJson
  | HumanEditedMarkJson
  | BoldMarkJson
  | ItalicMarkJson
  | UnderlineMarkJson
  | StrikeMarkJson
  | CodeMarkJson
  | LinkMarkJson;

export interface TextNode {
  readonly type: 'text';
  readonly text: string;
  readonly marks?: readonly TextMarkJson[];
}

export interface CitationAttrs {
  readonly sourceRef: number;
  readonly label: string;
}

export interface CitationNode {
  readonly type: 'citation';
  readonly attrs: CitationAttrs;
}

export interface MissingDocAttrs {
  readonly label: string;
}

export interface MissingDocNode {
  readonly type: 'missingDoc';
  readonly attrs: MissingDocAttrs;
}

export interface HardBreakNode {
  readonly type: 'hardBreak';
}

export type InlineNode = TextNode | CitationNode | MissingDocNode | HardBreakNode;

export type DocNode = SectionHeadingNode | BlockParagraphNode | ListNode;

export interface EditorDoc {
  readonly type: 'doc';
  readonly content: readonly DocNode[];
}

function textMarksFor(marks: readonly InlineMark[]): readonly TextMarkJson[] {
  const result: TextMarkJson[] = [];
  for (const mark of marks) {
    switch (mark.type) {
      case 'unsourced':
        result.push({ type: 'unsourced' });
        break;
      case 'human-edited':
        result.push({ type: 'humanEdited' });
        break;
      case 'bold':
        result.push({ type: 'bold' });
        break;
      case 'italic':
        result.push({ type: 'italic' });
        break;
      case 'underline':
        result.push({ type: 'underline' });
        break;
      case 'strike':
        result.push({ type: 'strike' });
        break;
      case 'code':
        result.push({ type: 'code' });
        break;
      case 'link':
        result.push({ type: 'link', attrs: { href: mark.href } });
        break;
      default:
        break;
    }
  }
  return result;
}

function runToInlineNode(run: InlineRun): InlineNode {
  if (run.text === '\n') {
    return { type: 'hardBreak' };
  }
  const marks = run.marks ?? [];
  const citation = marks.find((mark): mark is Extract<InlineMark, { type: 'citation' }> => {
    return mark.type === 'citation';
  });
  if (citation !== undefined) {
    return { type: 'citation', attrs: { sourceRef: citation.sourceRef, label: run.text } };
  }
  if (marks.some((mark) => mark.type === 'missing-doc')) {
    return { type: 'missingDoc', attrs: { label: run.text } };
  }
  const textMarks = textMarksFor(marks);
  if (textMarks.length > 0) {
    return { type: 'text', text: run.text, marks: textMarks };
  }
  return { type: 'text', text: run.text };
}

function paragraphToNode(block: ParagraphBlock): BlockParagraphNode {
  const content = block.runs.map(runToInlineNode);
  if (content.length === 0) {
    return { type: 'blockParagraph', attrs: { blockId: block.id } };
  }
  return { type: 'blockParagraph', attrs: { blockId: block.id }, content };
}

function listItemToNode(item: ListItem): ListItemNode {
  const content = item.blocks.map(blockToListChild);
  const safeContent =
    content.length > 0
      ? content
      : [{ type: 'blockParagraph', attrs: { blockId: '' } } as BlockParagraphNode];
  return { type: 'listItemBlock', attrs: { itemId: item.id }, content: safeContent };
}

function listToNode(block: ListBlock): ListNode {
  const content = block.items.map(listItemToNode);
  const attrs: ListAttrs = { listId: block.id };
  return block.ordered
    ? { type: 'orderedListBlock', attrs, content }
    : { type: 'bulletListBlock', attrs, content };
}

function blockToListChild(block: ContentBlock): ListChildNode {
  if (isListBlock(block)) {
    return listToNode(block);
  }
  return paragraphToNode(block);
}

function blockToDocNode(block: ContentBlock): DocNode {
  if (isListBlock(block)) {
    return listToNode(block);
  }
  return paragraphToNode(block);
}

function sectionToNodes(section: ContentSection): readonly DocNode[] {
  const level = section.level ?? 3;
  const heading: SectionHeadingNode =
    section.heading.length > 0
      ? {
          type: 'sectionHeading',
          attrs: { sectionId: section.id, level },
          content: [{ type: 'text', text: section.heading }],
        }
      : { type: 'sectionHeading', attrs: { sectionId: section.id, level } };
  const blocks = section.blocks.map(blockToDocNode);
  return [heading, ...blocks];
}

export function toEditorDoc(content: IndicatorContent): EditorDoc {
  const nodes: DocNode[] = [];
  for (const section of content.sections) {
    for (const node of sectionToNodes(section)) {
      nodes.push(node);
    }
  }
  return { type: 'doc', content: nodes };
}

function marksFromText(marks: readonly TextMarkJson[] | undefined): readonly InlineMark[] {
  if (marks === undefined) {
    return [];
  }
  const result: InlineMark[] = [];
  for (const mark of marks) {
    switch (mark.type) {
      case 'unsourced':
        result.push({ type: 'unsourced' });
        break;
      case 'humanEdited':
        result.push({ type: 'human-edited' });
        break;
      case 'bold':
        result.push({ type: 'bold' });
        break;
      case 'italic':
        result.push({ type: 'italic' });
        break;
      case 'underline':
        result.push({ type: 'underline' });
        break;
      case 'strike':
        result.push({ type: 'strike' });
        break;
      case 'code':
        result.push({ type: 'code' });
        break;
      case 'link':
        result.push({ type: 'link', href: mark.attrs.href });
        break;
      default:
        break;
    }
  }
  return result;
}

function inlineNodeToRun(node: InlineNode): InlineRun {
  if (node.type === 'hardBreak') {
    return { text: '\n' };
  }
  if (node.type === 'citation') {
    return {
      text: node.attrs.label,
      marks: [{ type: 'citation', sourceRef: node.attrs.sourceRef }],
    };
  }
  if (node.type === 'missingDoc') {
    return { text: node.attrs.label, marks: [{ type: 'missing-doc' }] };
  }
  const marks = marksFromText(node.marks);
  if (marks.length > 0) {
    return { text: node.text, marks };
  }
  return { text: node.text };
}

function headingText(node: SectionHeadingNode): string {
  if (node.content === undefined) {
    return '';
  }
  return node.content.map((text) => text.text).join('');
}

function headingLevel(node: SectionHeadingNode): HeadingLevel {
  const level = node.attrs?.level;
  return level === undefined ? 3 : level;
}

function paragraphToBlock(node: BlockParagraphNode): ParagraphBlock {
  const runs = (node.content ?? []).map(inlineNodeToRun);
  return { id: node.attrs?.blockId ?? '', runs };
}

function listItemToBlock(node: ListItemNode): ListItem {
  const blocks = node.content.map(listChildToBlock);
  return { id: node.attrs?.itemId ?? '', blocks };
}

function listToBlock(node: ListNode): ListBlock {
  const items = node.content.map(listItemToBlock);
  return {
    id: node.attrs?.listId ?? '',
    kind: 'list',
    ordered: node.type === 'orderedListBlock',
    items,
  };
}

function listChildToBlock(node: ListChildNode): ContentBlock {
  if (node.type === 'bulletListBlock' || node.type === 'orderedListBlock') {
    return listToBlock(node);
  }
  return paragraphToBlock(node);
}

export function fromEditorDoc(doc: EditorDoc): IndicatorContent {
  const sections: ContentSection[] = [];
  let current: {
    id: string;
    heading: string;
    level: HeadingLevel;
    blocks: ContentBlock[];
  } | null = null;

  const pushSection = (section: {
    id: string;
    heading: string;
    level: HeadingLevel;
    blocks: ContentBlock[];
  }): void => {
    sections.push(toContentSection(section));
  };

  for (const node of doc.content) {
    if (node.type === 'sectionHeading') {
      if (current !== null) {
        pushSection(current);
      }
      current = {
        id: node.attrs?.sectionId ?? '',
        heading: headingText(node),
        level: headingLevel(node),
        blocks: [],
      };
      continue;
    }
    if (current === null) {
      current = { id: '', heading: '', level: 3, blocks: [] };
    }
    if (node.type === 'bulletListBlock' || node.type === 'orderedListBlock') {
      current.blocks.push(listToBlock(node));
    } else {
      current.blocks.push(paragraphToBlock(node));
    }
  }
  if (current !== null) {
    pushSection(current);
  }

  return { sections };
}

function toContentSection(section: {
  id: string;
  heading: string;
  level: HeadingLevel;
  blocks: ContentBlock[];
}): ContentSection {
  if (section.level === 3) {
    return { id: section.id, heading: section.heading, blocks: section.blocks };
  }
  return {
    id: section.id,
    heading: section.heading,
    level: section.level,
    blocks: section.blocks,
  };
}

function appendTextToParagraph(node: BlockParagraphNode, text: string): BlockParagraphNode {
  const content = node.content ?? [];
  const last = content[content.length - 1];
  if (last !== undefined && last.type === 'text' && last.marks === undefined) {
    const merged: TextNode = { type: 'text', text: `${last.text}${text}` };
    return {
      type: 'blockParagraph',
      attrs: node.attrs,
      content: [...content.slice(0, content.length - 1), merged],
    };
  }
  const appended: TextNode = { type: 'text', text };
  return { type: 'blockParagraph', attrs: node.attrs, content: [...content, appended] };
}

function emptyStreamDoc(text: string): EditorDoc {
  const section: SectionHeadingNode = {
    type: 'sectionHeading',
    attrs: { sectionId: 'section-streamed', level: 3 },
  };
  const paragraph: BlockParagraphNode = {
    type: 'blockParagraph',
    attrs: { blockId: 'block-streamed' },
    content: [{ type: 'text', text }],
  };
  return { type: 'doc', content: [section, paragraph] };
}

export function appendStreamedText(doc: EditorDoc, text: string): EditorDoc {
  let lastParagraphIndex = -1;
  for (let index = doc.content.length - 1; index >= 0; index -= 1) {
    if (doc.content[index].type === 'blockParagraph') {
      lastParagraphIndex = index;
      break;
    }
  }
  if (lastParagraphIndex === -1) {
    if (doc.content.length === 0) {
      return emptyStreamDoc(text);
    }
    const paragraph: BlockParagraphNode = {
      type: 'blockParagraph',
      attrs: { blockId: 'block-streamed' },
      content: [{ type: 'text', text }],
    };
    return { type: 'doc', content: [...doc.content, paragraph] };
  }
  const target = doc.content[lastParagraphIndex];
  const updated = appendTextToParagraph(target as BlockParagraphNode, text);
  const nextContent = doc.content.map((node, index) =>
    index === lastParagraphIndex ? updated : node,
  );
  return { type: 'doc', content: nextContent };
}
