import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { beforeEach, describe, expect, it } from 'vitest';

import { IndicatorEditorHeader } from './indicator-editor-header';

describe('IndicatorEditorHeader', () => {
  let fixture: ReturnType<typeof TestBed.createComponent<IndicatorEditorHeader>>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [IndicatorEditorHeader] });
    fixture = TestBed.createComponent(IndicatorEditorHeader);
    fixture.componentRef.setInput('code', 'B.2.1.1');
    fixture.componentRef.setInput('title', 'Publicații științifice ale doctoranzilor');
    fixture.detectChanges();
  });

  it('renders the indicator code and its own title', () => {
    const text = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).toContain('INDICATOR B.2.1.1');
    expect(fixture.nativeElement.querySelector('h1')?.textContent).toContain(
      'Publicații științifice ale doctoranzilor',
    );
  });

  it('does not render the hardcoded rubric panel or standard reference', () => {
    const text = (fixture.nativeElement.textContent ?? '').replace(/\s+/g, ' ');
    expect(text).not.toContain('ESG 1.2');
    expect(text).not.toContain('Rubric');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });

  it('has no detectable accessibility violations', async () => {
    const results = await axe.run(fixture.nativeElement as HTMLElement, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
