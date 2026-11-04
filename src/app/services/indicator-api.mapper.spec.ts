import { describe, expect, it } from 'vitest';

import { IndicatorDetailDto, IndicatorListItemDto } from '../models/indicator-api.model';
import { IndicatorContent } from '../models/indicator-content.model';
import {
  backendStatusToTreeStatus,
  buildIndicatorTree,
  codeToIdMap,
  mapIndicatorDetail,
} from './indicator-api.mapper';

const LIST: readonly IndicatorListItemDto[] = [
  { id: 'id-a111', code: 'A.1.1.1', title: 'First', position: 1, status: 'ready' },
  { id: 'id-a112', code: 'A.1.1.2', title: 'Second', position: 2, status: 'empty' },
  { id: 'id-a211', code: 'A.2.1.1', title: 'Third', position: 3, status: 'generating' },
  { id: 'id-b111', code: 'B.1.1.1', title: 'Fourth', position: 4, status: 'failed' },
];

describe('buildIndicatorTree', () => {
  it('groups a flat list into domains and criteria derived from code', () => {
    const tree = buildIndicatorTree(LIST);

    expect(tree.map((domain) => domain.id)).toEqual(['domain-a', 'domain-b']);
    const domainA = tree[0];
    expect(domainA.label).toBe('Domeniul A');
    expect(domainA.total).toBe(3);
    expect(domainA.reviewed).toBe(0);
    expect(domainA.criteria.map((criterion) => criterion.id)).toEqual([
      'criterion-a1',
      'criterion-a2',
    ]);
    expect(domainA.criteria[0].label).toBe('Criteriul A.1');
    expect(domainA.criteria[0].indicators.map((row) => row.code)).toEqual(['A.1.1.1', 'A.1.1.2']);
  });

  it('maps backend status into tree status', () => {
    const tree = buildIndicatorTree(LIST);
    expect(tree[0].criteria[0].indicators[0].status).toBe('draft');
    expect(tree[0].criteria[0].indicators[1].status).toBe('empty');
    expect(tree[0].criteria[1].indicators[0].status).toBe('empty');
    expect(tree[1].criteria[0].indicators[0].status).toBe('empty');
  });
});

describe('backendStatusToTreeStatus', () => {
  it('maps ready to draft and everything else to empty', () => {
    expect(backendStatusToTreeStatus('ready')).toBe('draft');
    expect(backendStatusToTreeStatus('empty')).toBe('empty');
    expect(backendStatusToTreeStatus('generating')).toBe('empty');
    expect(backendStatusToTreeStatus('failed')).toBe('empty');
  });
});

describe('codeToIdMap', () => {
  it('maps each code to its backend id', () => {
    const map = codeToIdMap(LIST);
    expect(map.get('A.1.1.1')).toBe('id-a111');
    expect(map.get('B.1.1.1')).toBe('id-b111');
    expect(map.has('Z.9.9.9')).toBe(false);
  });
});

function firstParagraphText(content: IndicatorContent): string {
  const block = content.sections[0].blocks[0];
  if (block.kind === 'list') {
    throw new Error('expected a paragraph block');
  }
  return block.runs.map((run) => run.text).join('');
}

describe('mapIndicatorDetail', () => {
  it('maps a detail with an HTML current version into structured content and versions', () => {
    const dto: IndicatorDetailDto = {
      id: 'id-a111',
      code: 'A.1.1.1',
      title: 'First',
      position: 1,
      status: 'ready',
      currentVersion: {
        id: 'ver-2',
        versionNumber: 2,
        origin: 'edited',
        createdAt: '2026-01-01T00:00:00Z',
        content: '<h3>Prezentarea stării de fapt</h3><p>Generated text</p>',
      },
      versions: [
        { id: 'ver-1', versionNumber: 1, origin: 'generated', createdAt: '2026-01-01T00:00:00Z' },
        { id: 'ver-2', versionNumber: 2, origin: 'edited', createdAt: '2026-01-02T00:00:00Z' },
      ],
    };

    const detail = mapIndicatorDetail(dto);

    expect(detail.indicator).toEqual({
      id: 'id-a111',
      code: 'A.1.1.1',
      title: 'First',
      position: 1,
      status: 'ready',
    });
    expect(detail.content.sections[0].heading).toBe('Prezentarea stării de fapt');
    expect(detail.content.sections[0].level).toBe(3);
    expect(firstParagraphText(detail.content)).toBe('Generated text');
    expect(detail.sources).toEqual([]);
    expect(detail.versions).toHaveLength(2);
    expect(detail.versions[0].versionNumber).toBe(1);
    expect(detail.currentVersionId).toBe('ver-2');
    expect(detail.currentVersionContent).not.toBeNull();
    expect(firstParagraphText(detail.currentVersionContent as IndicatorContent)).toBe(
      'Generated text',
    );
  });

  it('maps a detail without a current version into empty content', () => {
    const dto: IndicatorDetailDto = {
      id: 'id-a112',
      code: 'A.1.1.2',
      title: 'Second',
      position: 2,
      status: 'empty',
      currentVersion: null,
      versions: [],
    };

    const detail = mapIndicatorDetail(dto);

    expect(detail.content).toEqual({ sections: [] });
    expect(detail.versions).toEqual([]);
    expect(detail.currentVersionId).toBeNull();
    expect(detail.currentVersionContent).toBeNull();
  });
});
