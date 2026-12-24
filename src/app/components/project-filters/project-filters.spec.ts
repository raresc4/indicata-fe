import { TestBed } from '@angular/core/testing';
import axe from 'axe-core';

import { createProjectFilterForm } from '../../services/project-filter-form';
import { ProjectFilters } from './project-filters';

describe('ProjectFilters', () => {
  function render(): { host: HTMLElement; form: ReturnType<typeof createProjectFilterForm> } {
    const form = createProjectFilterForm();
    const fixture = TestBed.createComponent(ProjectFilters);
    fixture.componentRef.setInput('form', form);
    fixture.detectChanges();
    return { host: fixture.nativeElement as HTMLElement, form };
  }

  it('labels the search, level, status and sort fields', () => {
    const labels = Array.from(render().host.querySelectorAll('mat-label')).map((label) =>
      label.textContent?.trim(),
    );

    expect(labels).toEqual(['Search projects', 'Level', 'Status', 'Sort by']);
  });

  it('writes typed search text to the form', () => {
    const { host, form } = render();
    const input = host.querySelector<HTMLInputElement>('input[type="search"]');
    if (input === null) {
      throw new Error('Search input not found');
    }

    input.value = 'upt';
    input.dispatchEvent(new Event('input'));

    expect(form.controls.search.value).toBe('upt');
  });

  it('exposes a labelled search landmark', () => {
    const landmark = render().host.querySelector('[role="search"]');

    expect(landmark?.getAttribute('aria-label')).toBe('Filter projects');
  });

  it('has no detectable accessibility violations', async () => {
    const results = await axe.run(render().host, {
      rules: { 'color-contrast': { enabled: false }, region: { enabled: false } },
    });
    expect(results.violations).toEqual([]);
  });
});
