import {
  ContentBlock,
  IndicatorContent,
  InlineMarkType,
  InlineRun,
  isListBlock,
} from '../models/indicator-content.model';
import { BatchGenerationView } from '../models/generation-batch.model';
import { IndicatorScreenState, LoadFailure } from '../models/indicator-screen-state.model';
import { IndicatorDomain, IndicatorTreeRow } from '../models/indicator-tree.model';
import { IndicatorStatus, IndicatorTreeStatus } from '../models/indicator.model';

export type IndicatorViewToken = 'empty' | 'generating' | 'draft';

export type AdjacentDirection = 'prev' | 'next';

export function viewTokenFor(status: IndicatorStatus): IndicatorViewToken {
  switch (status) {
    case 'generating':
      return 'generating';
    case 'ready':
      return 'draft';
    case 'empty':
    case 'failed':
      return 'empty';
    default:
      return 'empty';
  }
}

export function isRetryableLoadFailure(failure: LoadFailure): boolean {
  return failure.kind === 'unknown';
}

export function describeLoadFailure(failure: LoadFailure): string {
  const unavailable = failure.kind === 'notFound';
  switch (failure.target) {
    case 'tree':
      return unavailable ? "This project isn't available." : "Couldn't load the indicators.";
    case 'indicator':
      return unavailable ? "This indicator isn't available." : "Couldn't load this indicator.";
    case 'version':
      return unavailable ? "This version isn't available." : "Couldn't load this version.";
  }
}

export function collectRuns(blocks: readonly ContentBlock[]): readonly InlineRun[] {
  const runs: InlineRun[] = [];
  for (const block of blocks) {
    if (isListBlock(block)) {
      for (const item of block.items) {
        for (const run of collectRuns(item.blocks)) {
          runs.push(run);
        }
      }
    } else {
      for (const run of block.runs) {
        runs.push(run);
      }
    }
  }
  return runs;
}

function markCount(content: IndicatorContent | null, type: InlineMarkType): number {
  if (content === null) {
    return 0;
  }
  let count = 0;
  for (const section of content.sections) {
    for (const run of collectRuns(section.blocks)) {
      if (run.marks?.some((mark) => mark.type === type)) {
        count += 1;
      }
    }
  }
  return count;
}

function blockLines(blocks: readonly ContentBlock[]): readonly string[] {
  const lines: string[] = [];
  for (const block of blocks) {
    if (isListBlock(block)) {
      for (const item of block.items) {
        for (const line of blockLines(item.blocks)) {
          lines.push(line);
        }
      }
    } else {
      lines.push(block.runs.map((run) => run.text).join(''));
    }
  }
  return lines;
}

export function contentToPlainText(content: IndicatorContent): string {
  const lines: string[] = [];
  for (const section of content.sections) {
    if (section.heading.length > 0) {
      lines.push(section.heading);
    }
    for (const line of blockLines(section.blocks)) {
      lines.push(line);
    }
  }
  return lines.join('\n');
}

export function unsourcedCount(content: IndicatorContent | null): number {
  return markCount(content, 'unsourced');
}

export function citationCount(content: IndicatorContent | null): number {
  return markCount(content, 'citation');
}

export function filterTree(
  tree: readonly IndicatorDomain[],
  query: string,
  statuses: readonly IndicatorTreeStatus[],
): readonly IndicatorDomain[] {
  const needle = query.trim().toLowerCase();
  const result: IndicatorDomain[] = [];
  for (const domain of tree) {
    const criteria = [];
    for (const criterion of domain.criteria) {
      const indicators = criterion.indicators.filter((row) => matchesRow(row, needle, statuses));
      if (indicators.length > 0) {
        criteria.push({ ...criterion, indicators });
      }
    }
    if (criteria.length > 0) {
      result.push({ ...domain, criteria });
    }
  }
  return result;
}

export function adjacentCode(
  tree: readonly IndicatorDomain[],
  code: string,
  direction: AdjacentDirection,
): string | null {
  const rows = flattenRows(tree);
  const index = rows.findIndex((row) => row.code === code);
  if (index === -1) {
    return null;
  }
  const target = direction === 'next' ? index + 1 : index - 1;
  if (target < 0 || target >= rows.length) {
    return null;
  }
  return rows[target].code;
}

export function flattenRows(tree: readonly IndicatorDomain[]): readonly IndicatorTreeRow[] {
  const rows: IndicatorTreeRow[] = [];
  for (const domain of tree) {
    for (const criterion of domain.criteria) {
      for (const row of criterion.indicators) {
        rows.push(row);
      }
    }
  }
  return rows;
}

function matchesRow(
  row: IndicatorTreeRow,
  needle: string,
  statuses: readonly IndicatorTreeStatus[],
): boolean {
  const matchesStatus = statuses.length === 0 || statuses.includes(row.status);
  if (!matchesStatus) {
    return false;
  }
  if (needle.length === 0) {
    return true;
  }
  return row.code.toLowerCase().includes(needle) || row.title.toLowerCase().includes(needle);
}

export function countEmptyRows(tree: readonly IndicatorDomain[]): number {
  return flattenRows(tree).filter((row) => row.status === 'empty').length;
}

export function batchGenerationView(state: IndicatorScreenState): BatchGenerationView {
  const batch = state.batch;
  const running = batch !== null && batch.active;
  return {
    emptyCount: countEmptyRows(state.tree),
    active: state.batchStarting || running,
    completed: running ? batch.succeeded + batch.failed : 0,
    total: running ? batch.total : 0,
    failureMessage: state.batchFailure,
    summary: state.batchSummary,
  };
}

export function batchGenerationViewEquals(a: BatchGenerationView, b: BatchGenerationView): boolean {
  return (
    a.emptyCount === b.emptyCount &&
    a.active === b.active &&
    a.completed === b.completed &&
    a.total === b.total &&
    a.failureMessage === b.failureMessage &&
    a.summary?.succeeded === b.summary?.succeeded &&
    a.summary?.failed === b.summary?.failed &&
    a.summary?.reason === b.summary?.reason
  );
}

export function isPendingInBatch(state: IndicatorScreenState, code: string): boolean {
  const batch = state.batch;
  return (
    batch !== null &&
    batch.active &&
    batch.items.some(
      (item) => item.code === code && (item.status === 'queued' || item.status === 'running'),
    )
  );
}
