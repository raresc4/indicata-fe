import { FormControl, FormGroup } from '@angular/forms';
import { Observable, combineLatest, debounceTime, map, merge, of, startWith } from 'rxjs';

import { ProjectFilterControls, ProjectFilterValues } from '../models/project-summary.model';
import { DEFAULT_PROJECT_FILTERS } from './project-selectors';

export const SEARCH_DEBOUNCE_MS = 150;

export function createProjectFilterForm(): FormGroup<ProjectFilterControls> {
  return new FormGroup<ProjectFilterControls>({
    search: new FormControl(DEFAULT_PROJECT_FILTERS.search, { nonNullable: true }),
    level: new FormControl(DEFAULT_PROJECT_FILTERS.level, { nonNullable: true }),
    status: new FormControl(DEFAULT_PROJECT_FILTERS.status, { nonNullable: true }),
    sort: new FormControl(DEFAULT_PROJECT_FILTERS.sort, { nonNullable: true }),
  });
}

export function clearProjectFilters(form: FormGroup<ProjectFilterControls>): void {
  form.patchValue({
    search: DEFAULT_PROJECT_FILTERS.search,
    level: DEFAULT_PROJECT_FILTERS.level,
    status: DEFAULT_PROJECT_FILTERS.status,
  });
}

function current$<T>(control: FormControl<T>): Observable<T> {
  return control.valueChanges.pipe(startWith(control.value));
}

export function projectFilterValues$(
  form: FormGroup<ProjectFilterControls>,
): Observable<ProjectFilterValues> {
  const { search, level, status, sort } = form.controls;
  const debouncedSearch$ = merge(
    of(search.value),
    search.valueChanges.pipe(debounceTime(SEARCH_DEBOUNCE_MS)),
  );
  return combineLatest([debouncedSearch$, current$(level), current$(status), current$(sort)]).pipe(
    map(([searchValue, levelValue, statusValue, sortValue]) => ({
      search: searchValue,
      level: levelValue,
      status: statusValue,
      sort: sortValue,
    })),
  );
}
