import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ProjectFilterValues } from '../models/project-summary.model';
import {
  SEARCH_DEBOUNCE_MS,
  clearProjectFilters,
  createProjectFilterForm,
  projectFilterValues$,
} from './project-filter-form';
import { DEFAULT_PROJECT_FILTERS } from './project-selectors';

describe('project filter form', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts with the default filters', () => {
    expect(createProjectFilterForm().getRawValue()).toEqual(DEFAULT_PROJECT_FILTERS);
  });

  it('emits the defaults immediately', () => {
    const emitted: ProjectFilterValues[] = [];
    projectFilterValues$(createProjectFilterForm()).subscribe((value) => emitted.push(value));

    expect(emitted).toEqual([DEFAULT_PROJECT_FILTERS]);
  });

  it('applies level, status and sort changes immediately', () => {
    const form = createProjectFilterForm();
    const emitted: ProjectFilterValues[] = [];
    projectFilterValues$(form).subscribe((value) => emitted.push(value));

    form.controls.level.setValue('master');
    form.controls.sort.setValue('name');

    expect(emitted.at(-1)).toEqual({ ...DEFAULT_PROJECT_FILTERS, level: 'master', sort: 'name' });
  });

  it('waits for a pause before applying search text and uses the last value', () => {
    const form = createProjectFilterForm();
    const emitted: ProjectFilterValues[] = [];
    projectFilterValues$(form).subscribe((value) => emitted.push(value));

    form.controls.search.setValue('u');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 50);
    form.controls.search.setValue('upt');
    vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS - 1);
    expect(emitted.at(-1)?.search).toBe('');

    vi.advanceTimersByTime(1);
    expect(emitted.at(-1)?.search).toBe('upt');
  });

  it('clears search, level and status but keeps the sort', () => {
    const form = createProjectFilterForm();
    form.setValue({ search: 'upt', level: 'master', status: 'complete', sort: 'name' });

    clearProjectFilters(form);

    expect(form.getRawValue()).toEqual({ ...DEFAULT_PROJECT_FILTERS, sort: 'name' });
  });
});
