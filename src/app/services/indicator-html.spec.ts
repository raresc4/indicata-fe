import { describe, expect, it } from 'vitest';

import { IndicatorContent, ListBlock, ParagraphBlock } from '../models/indicator-content.model';
import { htmlToIndicatorContent, indicatorContentToHtml } from './indicator-html';

function paragraph(block: ParagraphBlock | ListBlock): ParagraphBlock {
  if (block.kind === 'list') {
    throw new Error('expected a paragraph block');
  }
  return block;
}

function list(block: ParagraphBlock | ListBlock): ListBlock {
  if (block.kind !== 'list') {
    throw new Error('expected a list block');
  }
  return block;
}

describe('htmlToIndicatorContent', () => {
  it('returns empty content for null, empty, or whitespace input', () => {
    expect(htmlToIndicatorContent(null)).toEqual({ sections: [] });
    expect(htmlToIndicatorContent('')).toEqual({ sections: [] });
    expect(htmlToIndicatorContent('   \n  ')).toEqual({ sections: [] });
  });

  it('maps an h3 heading to a section with level 3 and the heading text', () => {
    const content = htmlToIndicatorContent('<h3>Prezentarea stării de fapt</h3><p>Body.</p>');
    expect(content.sections).toHaveLength(1);
    expect(content.sections[0].heading).toBe('Prezentarea stării de fapt');
    expect(content.sections[0].level).toBe(3);
    expect(paragraph(content.sections[0].blocks[0]).runs).toEqual([{ text: 'Body.' }]);
  });

  it('starts a new section for each heading', () => {
    const content = htmlToIndicatorContent(
      '<h3>Prezentarea stării de fapt</h3><p>A</p><h3>Analiza stării de fapt</h3><p>B</p>',
    );
    expect(content.sections.map((section) => section.heading)).toEqual([
      'Prezentarea stării de fapt',
      'Analiza stării de fapt',
    ]);
  });

  it('preserves heading levels h1 through h6', () => {
    const content = htmlToIndicatorContent('<h1>One</h1><h2>Two</h2><h4>Four</h4><h6>Six</h6>');
    expect(content.sections.map((section) => section.level)).toEqual([1, 2, 4, 6]);
  });

  it('keeps a paragraph that precedes any heading in a leading section with empty heading', () => {
    const content = htmlToIndicatorContent('<p>Intro</p><h3>Heading</h3><p>Body</p>');
    expect(content.sections).toHaveLength(2);
    expect(content.sections[0].heading).toBe('');
    expect(paragraph(content.sections[0].blocks[0]).runs).toEqual([{ text: 'Intro' }]);
    expect(content.sections[1].heading).toBe('Heading');
  });

  it('maps strong to a bold mark', () => {
    const content = htmlToIndicatorContent(
      '<p>Regulamentul <strong>USVT - R075</strong> stabilește.</p>',
    );
    const runs = paragraph(content.sections[0].blocks[0]).runs;
    expect(runs).toEqual([
      { text: 'Regulamentul ' },
      { text: 'USVT - R075', marks: [{ type: 'bold' }] },
      { text: ' stabilește.' },
    ]);
  });

  it('maps em, u, s, and code to their marks', () => {
    const content = htmlToIndicatorContent('<p><em>a</em><u>b</u><s>c</s><code>d</code></p>');
    const runs = paragraph(content.sections[0].blocks[0]).runs;
    expect(runs).toEqual([
      { text: 'a', marks: [{ type: 'italic' }] },
      { text: 'b', marks: [{ type: 'underline' }] },
      { text: 'c', marks: [{ type: 'strike' }] },
      { text: 'd', marks: [{ type: 'code' }] },
    ]);
  });

  it('maps an anchor with href to a link mark carrying the href', () => {
    const content = htmlToIndicatorContent(
      '<p>See <a href="https://usvt.ro/doc">Regulament</a>.</p>',
    );
    const runs = paragraph(content.sections[0].blocks[0]).runs;
    expect(runs[1]).toEqual({
      text: 'Regulament',
      marks: [{ type: 'link', href: 'https://usvt.ro/doc' }],
    });
  });

  it('maps an unordered list to a list block with one item per li', () => {
    const content = htmlToIndicatorContent('<h3>H</h3><ul><li>First</li><li>Second</li></ul>');
    const block = list(content.sections[0].blocks[0]);
    expect(block.ordered).toBe(false);
    expect(block.items).toHaveLength(2);
    expect(paragraph(block.items[0].blocks[0]).runs).toEqual([{ text: 'First' }]);
    expect(paragraph(block.items[1].blocks[0]).runs).toEqual([{ text: 'Second' }]);
  });

  it('marks ordered lists with ordered true', () => {
    const content = htmlToIndicatorContent('<ol><li>One</li></ol>');
    expect(list(content.sections[0].blocks[0]).ordered).toBe(true);
  });

  it('parses nested lists inside list items', () => {
    const content = htmlToIndicatorContent('<ul><li>Outer<ul><li>Inner</li></ul></li></ul>');
    const outer = list(content.sections[0].blocks[0]);
    const outerItem = outer.items[0];
    expect(paragraph(outerItem.blocks[0]).runs).toEqual([{ text: 'Outer' }]);
    const inner = list(outerItem.blocks[1]);
    expect(inner.items).toHaveLength(1);
    expect(paragraph(inner.items[0].blocks[0]).runs).toEqual([{ text: 'Inner' }]);
  });

  it('preserves bold inside list items', () => {
    const content = htmlToIndicatorContent(
      '<ul><li><strong>Regulamentul R093</strong>, ediția 3</li></ul>',
    );
    const item = list(content.sections[0].blocks[0]).items[0];
    expect(paragraph(item.blocks[0]).runs).toEqual([
      { text: 'Regulamentul R093', marks: [{ type: 'bold' }] },
      { text: ', ediția 3' },
    ]);
  });

  it('decodes custom citation spans back into citation runs', () => {
    const content = htmlToIndicatorContent(
      '<p>Fact<span data-citation data-source-ref="3">[3]</span>.</p>',
    );
    const runs = paragraph(content.sections[0].blocks[0]).runs;
    expect(runs[1]).toEqual({ text: '[3]', marks: [{ type: 'citation', sourceRef: 3 }] });
  });

  it('decodes unsourced, missing-doc, and human-edited spans', () => {
    const content = htmlToIndicatorContent(
      '<p><span data-unsourced>claim</span><span data-missing-doc>doc</span><span data-human-edited>edited</span></p>',
    );
    const runs = paragraph(content.sections[0].blocks[0]).runs;
    expect(runs).toEqual([
      { text: 'claim', marks: [{ type: 'unsourced' }] },
      { text: 'doc', marks: [{ type: 'missing-doc' }] },
      { text: 'edited', marks: [{ type: 'human-edited' }] },
    ]);
  });

  it('converts a br into a newline run', () => {
    const content = htmlToIndicatorContent('<p>line one<br>line two</p>');
    const runs = paragraph(content.sections[0].blocks[0]).runs;
    expect(runs).toEqual([{ text: 'line one' }, { text: '\n' }, { text: 'line two' }]);
  });

  it('degrades an unknown block tag to its text content', () => {
    const content = htmlToIndicatorContent('<section>Fallback text</section>');
    expect(paragraph(content.sections[0].blocks[0]).runs).toEqual([{ text: 'Fallback text' }]);
  });

  it('degrades plain text without tags to a paragraph', () => {
    const content = htmlToIndicatorContent('Just plain text');
    expect(paragraph(content.sections[0].blocks[0]).runs).toEqual([{ text: 'Just plain text' }]);
  });

  it('parses the full generate payload into headings, paragraphs, bold, and a list', () => {
    const html = [
      '<h3>Prezentarea stării de fapt</h3>',
      '<p>Cadrul este stabilit prin <strong>Regulamentul USVT - R075</strong>.</p>',
      '<ul><li><strong>Regulamentul R093</strong>, ediția 3;</li><li><strong>Regulamentul R094</strong>, ediția 3.</li></ul>',
      '<h3>Analiza stării de fapt</h3>',
      '<p>Analiza stării de fapt evidențiază că structurile există.</p>',
      '<h3>Direcții viitoare de acțiune</h3>',
      '<p>În vederea menținerii conformității.</p>',
    ].join('');
    const content = htmlToIndicatorContent(html);
    expect(content.sections.map((section) => section.heading)).toEqual([
      'Prezentarea stării de fapt',
      'Analiza stării de fapt',
      'Direcții viitoare de acțiune',
    ]);
    const first = content.sections[0];
    expect(paragraph(first.blocks[0]).runs[1]).toEqual({
      text: 'Regulamentul USVT - R075',
      marks: [{ type: 'bold' }],
    });
    const listBlockValue = list(first.blocks[1]);
    expect(listBlockValue.items).toHaveLength(2);
  });
});

describe('indicatorContentToHtml', () => {
  it('returns an empty string for empty content', () => {
    expect(indicatorContentToHtml({ sections: [] })).toBe('');
  });

  it('emits a heading at its level and paragraphs', () => {
    const content: IndicatorContent = {
      sections: [
        { id: 's', heading: 'Title', level: 3, blocks: [{ id: 'p', runs: [{ text: 'Body' }] }] },
      ],
    };
    expect(indicatorContentToHtml(content)).toBe('<h3>Title</h3><p>Body</p>');
  });

  it('defaults heading level to 3 when omitted', () => {
    const content: IndicatorContent = {
      sections: [{ id: 's', heading: 'Title', blocks: [] }],
    };
    expect(indicatorContentToHtml(content)).toBe('<h3>Title</h3>');
  });

  it('omits the heading tag when heading is empty', () => {
    const content: IndicatorContent = {
      sections: [{ id: 's', heading: '', blocks: [{ id: 'p', runs: [{ text: 'Only body' }] }] }],
    };
    expect(indicatorContentToHtml(content)).toBe('<p>Only body</p>');
  });

  it('serializes link marks as anchors and bold as strong', () => {
    const content: IndicatorContent = {
      sections: [
        {
          id: 's',
          heading: '',
          blocks: [
            {
              id: 'p',
              runs: [
                { text: 'See ' },
                { text: 'doc', marks: [{ type: 'link', href: 'https://usvt.ro/x' }] },
                { text: ' and ' },
                { text: 'name', marks: [{ type: 'bold' }] },
              ],
            },
          ],
        },
      ],
    };
    expect(indicatorContentToHtml(content)).toBe(
      '<p>See <a href="https://usvt.ro/x">doc</a> and <strong>name</strong></p>',
    );
  });

  it('serializes custom marks as data-* spans', () => {
    const content: IndicatorContent = {
      sections: [
        {
          id: 's',
          heading: '',
          blocks: [
            {
              id: 'p',
              runs: [
                { text: '[3]', marks: [{ type: 'citation', sourceRef: 3 }] },
                { text: 'claim', marks: [{ type: 'unsourced' }] },
              ],
            },
          ],
        },
      ],
    };
    expect(indicatorContentToHtml(content)).toBe(
      '<p><span data-citation data-source-ref="3">[3]</span><span data-unsourced>claim</span></p>',
    );
  });

  it('serializes nested lists', () => {
    const content: IndicatorContent = {
      sections: [
        {
          id: 's',
          heading: '',
          blocks: [
            {
              id: 'list',
              kind: 'list',
              ordered: false,
              items: [
                {
                  id: 'item',
                  blocks: [
                    { id: 'p', runs: [{ text: 'Outer' }] },
                    {
                      id: 'inner',
                      kind: 'list',
                      ordered: true,
                      items: [{ id: 'ii', blocks: [{ id: 'ip', runs: [{ text: 'Inner' }] }] }],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(indicatorContentToHtml(content)).toBe(
      '<ul><li><p>Outer</p><ol><li><p>Inner</p></li></ol></li></ul>',
    );
  });

  it('escapes special characters in text', () => {
    const content: IndicatorContent = {
      sections: [
        { id: 's', heading: '', blocks: [{ id: 'p', runs: [{ text: 'a < b & c > d' }] }] },
      ],
    };
    expect(indicatorContentToHtml(content)).toBe('<p>a &lt; b &amp; c &gt; d</p>');
  });
});

describe('html round-trip stability', () => {
  const samples: readonly string[] = [
    '<h3>Heading</h3><p>Body text.</p>',
    '<h3>H</h3><p>Before <strong>bold</strong> after.</p>',
    '<h3>H</h3><ul><li><strong>R093</strong>, ediția 3;</li><li><strong>R094</strong>, ediția 3.</li></ul>',
    '<ul><li>Outer<ul><li>Inner</li></ul></li></ul>',
    '<p>See <a href="https://usvt.ro/doc">Regulament</a>.</p>',
    '<p><span data-citation data-source-ref="2">[2]</span> fact <span data-unsourced>claim</span>.</p>',
    '<h1>One</h1><h2>Two</h2><p>Body</p>',
  ];

  for (const sample of samples) {
    it(`content -> html -> content is stable for ${sample.slice(0, 32)}...`, () => {
      const content = htmlToIndicatorContent(sample);
      const roundTripped = htmlToIndicatorContent(indicatorContentToHtml(content));
      expect(roundTripped).toEqual(content);
    });

    it(`html -> content -> html is stable for ${sample.slice(0, 32)}...`, () => {
      const once = indicatorContentToHtml(htmlToIndicatorContent(sample));
      const twice = indicatorContentToHtml(htmlToIndicatorContent(once));
      expect(twice).toBe(once);
    });
  }
});
