import { describe, expect, it } from 'vitest';

import { IndicatorContent } from '../models/indicator-content.model';
import { INDICATOR_CONTENT_SOURCED } from '../mocks/indicator-content-states.mock';
import { INDICATOR_A111_CONTENT } from '../mocks/indicator-a111.mock';
import { INDICATORS_TREE } from '../mocks/indicators-tree.mock';
import {
  citationCount,
  contentToPlainText,
  progress,
  unsourcedCount,
  viewTokenFor,
} from './indicator-selectors';

describe('viewTokenFor', () => {
  it('maps generating status to the generating token', () => {
    expect(viewTokenFor('generating')).toBe('generating');
  });

  it('maps ready status to the draft token', () => {
    expect(viewTokenFor('ready')).toBe('draft');
  });

  it('falls back to empty for empty and failed statuses', () => {
    expect(viewTokenFor('empty')).toBe('empty');
    expect(viewTokenFor('failed')).toBe('empty');
  });
});

describe('unsourcedCount', () => {
  it('returns zero for null content', () => {
    expect(unsourcedCount(null)).toBe(0);
  });

  it('returns zero when no runs are marked unsourced', () => {
    expect(unsourcedCount(INDICATOR_CONTENT_SOURCED)).toBe(0);
  });

  it('counts each run marked unsourced in the populated fixture', () => {
    expect(unsourcedCount(INDICATOR_A111_CONTENT)).toBe(2);
  });
});

describe('mark counting across nested lists', () => {
  const nested: IndicatorContent = {
    sections: [
      {
        id: 'section-1',
        heading: 'Heading',
        level: 3,
        blocks: [
          { id: 'p-1', runs: [{ text: 'cited', marks: [{ type: 'citation', sourceRef: 1 }] }] },
          {
            id: 'list-1',
            kind: 'list',
            ordered: false,
            items: [
              {
                id: 'item-1',
                blocks: [
                  {
                    id: 'p-item-1',
                    runs: [{ text: 'claim', marks: [{ type: 'unsourced' }] }],
                  },
                  {
                    id: 'list-nested',
                    kind: 'list',
                    ordered: true,
                    items: [
                      {
                        id: 'item-nested',
                        blocks: [
                          {
                            id: 'p-nested',
                            runs: [
                              { text: 'deep', marks: [{ type: 'citation', sourceRef: 2 }] },
                              { text: 'unsourced deep', marks: [{ type: 'unsourced' }] },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };

  it('counts unsourced runs inside nested list items', () => {
    expect(unsourcedCount(nested)).toBe(2);
  });

  it('counts citation runs inside nested list items and paragraphs', () => {
    expect(citationCount(nested)).toBe(2);
  });

  it('returns zero citation count for null content', () => {
    expect(citationCount(null)).toBe(0);
  });
});

describe('contentToPlainText', () => {
  it('emits one line per heading, paragraph, and list item, recursing into nested lists', () => {
    const content: IndicatorContent = {
      sections: [
        {
          id: 's',
          heading: 'Heading',
          level: 3,
          blocks: [
            { id: 'p', runs: [{ text: 'Paragraph text' }] },
            {
              id: 'list',
              kind: 'list',
              ordered: false,
              items: [
                {
                  id: 'i1',
                  blocks: [
                    { id: 'p1', runs: [{ text: 'First item' }] },
                    {
                      id: 'nested',
                      kind: 'list',
                      ordered: true,
                      items: [
                        { id: 'i2', blocks: [{ id: 'p2', runs: [{ text: 'Nested item' }] }] },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(contentToPlainText(content)).toBe('Heading\nParagraph text\nFirst item\nNested item');
  });

  it('skips empty headings and returns an empty string for empty content', () => {
    expect(contentToPlainText({ sections: [] })).toBe('');
    expect(
      contentToPlainText({
        sections: [{ id: 's', heading: '', blocks: [{ id: 'p', runs: [{ text: 'Body' }] }] }],
      }),
    ).toBe('Body');
  });
});

describe('progress', () => {
  it('returns zeros for an empty tree', () => {
    expect(progress([])).toEqual({ reviewed: 0, total: 0, ratio: 0 });
  });

  it('counts reviewed rows over total rows in the fixture', () => {
    const result = progress(INDICATORS_TREE);
    expect(result.total).toBe(39);
    expect(result.reviewed).toBe(19);
    expect(result.ratio).toBeCloseTo(19 / 39);
  });

  it('never divides by zero', () => {
    const content: IndicatorContent = { sections: [] };
    expect(content.sections.length).toBe(0);
    expect(progress([]).ratio).toBe(0);
  });
});
