export type InlineMarkType =
  | 'citation'
  | 'unsourced'
  | 'missing-doc'
  | 'human-edited'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'code'
  | 'link';

export interface CitationMark {
  readonly type: 'citation';
  readonly sourceRef: number;
}

export interface UnsourcedMark {
  readonly type: 'unsourced';
}

export interface MissingDocMark {
  readonly type: 'missing-doc';
}

export interface HumanEditedMark {
  readonly type: 'human-edited';
}

export interface BoldMark {
  readonly type: 'bold';
}

export interface ItalicMark {
  readonly type: 'italic';
}

export interface UnderlineMark {
  readonly type: 'underline';
}

export interface StrikeMark {
  readonly type: 'strike';
}

export interface CodeMark {
  readonly type: 'code';
}

export interface LinkMark {
  readonly type: 'link';
  readonly href: string;
}

export type InlineMark =
  | CitationMark
  | UnsourcedMark
  | MissingDocMark
  | HumanEditedMark
  | BoldMark
  | ItalicMark
  | UnderlineMark
  | StrikeMark
  | CodeMark
  | LinkMark;

export interface InlineRun {
  readonly text: string;
  readonly marks?: readonly InlineMark[];
}

export interface ParagraphBlock {
  readonly id: string;
  readonly kind?: 'paragraph';
  readonly runs: readonly InlineRun[];
}

export interface ListItem {
  readonly id: string;
  readonly blocks: readonly ContentBlock[];
}

export interface ListBlock {
  readonly id: string;
  readonly kind: 'list';
  readonly ordered: boolean;
  readonly items: readonly ListItem[];
}

export type ContentBlock = ParagraphBlock | ListBlock;

export type HeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface ContentSection {
  readonly id: string;
  readonly heading: string;
  readonly level?: HeadingLevel;
  readonly blocks: readonly ContentBlock[];
}

export interface IndicatorContent {
  readonly sections: readonly ContentSection[];
}

export function isListBlock(block: ContentBlock): block is ListBlock {
  return block.kind === 'list';
}

export function isParagraphBlock(block: ContentBlock): block is ParagraphBlock {
  return block.kind === undefined || block.kind === 'paragraph';
}
