import { AsyncPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { combineLatest, map, startWith } from 'rxjs';

import { GenerationBatchSummary } from '../../models/generation-batch.model';
import { IndicatorDomain } from '../../models/indicator-tree.model';
import { IndicatorTreeStatus } from '../../models/indicator.model';
import { filterTree } from '../../services/indicator-selectors';
import { IndicatorStateService } from '../../services/indicator-state.service';
import { UnsavedChangesGuard } from '../../services/unsaved-changes-guard';
import { IndicatorTreeDomain } from '../indicator-tree-domain/indicator-tree-domain';
import { LoadFailureAlert } from '../load-failure-alert/load-failure-alert';

interface DomainView {
  readonly domain: IndicatorDomain;
  readonly expanded: boolean;
}

interface StatusFilterControls {
  readonly empty: FormControl<boolean>;
  readonly draft: FormControl<boolean>;
  readonly failed: FormControl<boolean>;
}

const LEGEND: readonly { readonly status: IndicatorTreeStatus; readonly label: string }[] = [
  { status: 'empty', label: 'Empty' },
  { status: 'draft', label: 'Draft' },
  { status: 'failed', label: 'Failed' },
];

@Component({
  selector: 'app-indicator-tree',
  imports: [AsyncPipe, ReactiveFormsModule, IndicatorTreeDomain, LoadFailureAlert],
  host: {
    class: 'flex min-h-0 w-full flex-1 flex-col',
  },
  templateUrl: './indicator-tree.html',
})
export class IndicatorTree {
  protected readonly state = inject(IndicatorStateService);
  private readonly unsavedChanges = inject(UnsavedChangesGuard);

  protected readonly search = new FormControl<string>('', { nonNullable: true });

  protected readonly statusFilter = new FormGroup<StatusFilterControls>({
    empty: new FormControl<boolean>(false, { nonNullable: true }),
    draft: new FormControl<boolean>(false, { nonNullable: true }),
    failed: new FormControl<boolean>(false, { nonNullable: true }),
  });

  protected readonly legend = LEGEND;
  protected readonly filterOpen = signal<boolean>(false);

  protected readonly batch$ = this.state.batchGeneration$;
  protected readonly projectEmpty$ = this.state.projectEmpty$;
  protected readonly treeLoading$ = this.state.treeLoading$;
  protected readonly treeFailure$ = this.state.loadFailure$.pipe(
    map((failure) => (failure?.target === 'tree' ? failure : null)),
  );
  protected readonly activeCode$ = this.state.activeIndicator$.pipe(
    map((indicator) => indicator?.code ?? null),
  );

  private readonly query$ = this.search.valueChanges.pipe(startWith(this.search.value));
  private readonly statuses$ = this.statusFilter.valueChanges.pipe(
    startWith(this.statusFilter.getRawValue()),
    map((value) => this.selectedStatuses(value)),
  );

  protected readonly filterActive$ = this.statuses$.pipe(map((statuses) => statuses.length > 0));

  protected readonly visibleTree$ = combineLatest([
    this.state.state$,
    this.query$,
    this.statuses$,
  ]).pipe(
    map(([screenState, query, statuses]) =>
      filterTree(screenState.tree, query, statuses).map<DomainView>((domain) => ({
        domain,
        expanded: screenState.expandedDomainIds.includes(domain.id),
      })),
    ),
  );

  constructor() {
    combineLatest([this.query$, this.statuses$])
      .pipe(takeUntilDestroyed())
      .subscribe(([query, statuses]) => this.state.setFilter(query, statuses));
  }

  protected onSelect(code: string): void {
    this.unsavedChanges.run(() => this.state.selectIndicator(code));
  }

  protected generateAll(): void {
    this.state.generateAllEmpty();
  }

  protected summaryText(summary: GenerationBatchSummary): string {
    const noun = summary.succeeded === 1 ? 'indicator' : 'indicators';
    const failed = summary.failed > 0 ? `, ${summary.failed} failed` : '';
    const reason =
      summary.reason === null
        ? ''
        : ` Reason: ${summary.reason}${summary.reason.endsWith('.') ? '' : '.'}`;
    return `Generated ${summary.succeeded} ${noun}${failed}.${reason}`;
  }

  protected clearFilters(): void {
    this.search.setValue('');
    this.statusFilter.reset();
  }

  protected toggleFilter(): void {
    this.filterOpen.update((open) => !open);
  }

  protected dotClass(status: IndicatorTreeStatus): string {
    switch (status) {
      case 'draft':
        return 'bg-primary';
      case 'failed':
        return 'bg-error';
      case 'empty':
        return 'bg-outline';
    }
  }

  private selectedStatuses(
    value: Partial<Record<IndicatorTreeStatus, boolean>>,
  ): IndicatorTreeStatus[] {
    const statuses: IndicatorTreeStatus[] = [];
    for (const option of LEGEND) {
      if (value[option.status]) {
        statuses.push(option.status);
      }
    }
    return statuses;
  }
}
