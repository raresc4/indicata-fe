import { AsyncPipe } from '@angular/common';
import { Component, computed, inject, input, output } from '@angular/core';
import { combineLatest, map } from 'rxjs';

import { IndicatorViewToken } from '../../services/indicator-selectors';
import { IndicatorStateService } from '../../services/indicator-state.service';
import { UnsavedChangesGuard } from '../../services/unsaved-changes-guard';

interface StatusBadge {
  readonly label: string;
  readonly classes: string;
  readonly spinning: boolean;
}

const FAILED_BADGE: StatusBadge = {
  label: 'Failed',
  classes: 'bg-error-container border-error/40 text-on-error-container',
  spinning: false,
};

const STATUS_BADGE: Record<IndicatorViewToken, StatusBadge> = {
  empty: {
    label: 'Empty',
    classes: 'bg-surface-container-high border-outline-variant text-on-surface-variant',
    spinning: false,
  },
  generating: {
    label: 'Synthesizing…',
    classes: 'bg-primary-container border-primary/30 text-on-primary-container',
    spinning: true,
  },
  draft: {
    label: 'AI Draft',
    classes: 'bg-primary-container border-primary/30 text-on-primary-container',
    spinning: false,
  },
};

@Component({
  selector: 'app-indicator-editor-toolbar',
  imports: [AsyncPipe],
  host: {
    class:
      'bg-surface/95 border-outline-variant sticky top-0 z-20 flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b px-4 py-2.5 backdrop-blur-xs sm:px-6',
  },
  templateUrl: './indicator-editor-toolbar.html',
})
export class IndicatorEditorToolbar {
  private readonly state = inject(IndicatorStateService);
  private readonly unsavedChanges = inject(UnsavedChangesGuard);

  readonly code = input.required<string>();
  readonly viewToken = input<IndicatorViewToken>('empty');
  readonly failed = input<boolean>(false);

  readonly save = output<void>();

  protected readonly saveStatus$ = this.state.saveStatus$;
  protected readonly savesAsNewVersion$ = this.state.savesAsNewVersion$;
  protected readonly inBatch$ = this.state.activeIndicatorInBatch$;

  protected readonly currentVersionLabel$ = combineLatest([
    this.state.activeVersionId$,
    this.state.state$.pipe(map((screen) => screen.versions)),
  ]).pipe(
    map(([activeVersionId, versions]) => {
      if (activeVersionId === null) {
        return '';
      }
      const version = versions.find((item) => item.id === activeVersionId);
      return version === undefined ? '' : `v${version.versionNumber}`;
    }),
  );

  protected readonly canSave$ = combineLatest([
    this.state.activeVersionId$,
    this.state.state$.pipe(map((screen) => screen.content !== null)),
    this.state.saveStatus$,
  ]).pipe(
    map(
      ([activeVersionId, hasContent, saveStatus]) =>
        activeVersionId !== null && hasContent && saveStatus !== 'saving',
    ),
  );

  protected readonly badge = computed<StatusBadge>(() =>
    this.failed() && this.viewToken() !== 'generating'
      ? FAILED_BADGE
      : STATUS_BADGE[this.viewToken()],
  );

  protected onGenerate(): void {
    this.unsavedChanges.run(() => this.state.generate());
  }

  protected onSave(): void {
    this.save.emit();
  }
}
