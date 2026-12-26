import { AsyncPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { combineLatest, distinctUntilChanged, map } from 'rxjs';

import { IndicatorContent } from '../../models/indicator-content.model';
import { GenerationFailure, LoadFailure } from '../../models/indicator-screen-state.model';
import { Indicator } from '../../models/indicator.model';
import { IndicatorViewToken } from '../../services/indicator-selectors';
import { IndicatorStateService } from '../../services/indicator-state.service';
import { UnsavedChangesGuard } from '../../services/unsaved-changes-guard';
import { IndicatorActionBar } from '../indicator-action-bar/indicator-action-bar';
import { IndicatorEditorHeader } from '../indicator-editor-header/indicator-editor-header';
import { IndicatorEditorToolbar } from '../indicator-editor-toolbar/indicator-editor-toolbar';
import { IndicatorDraftView } from '../indicator-draft-view/indicator-draft-view';
import { IndicatorEmptyView } from '../indicator-empty-view/indicator-empty-view';
import { IndicatorGeneratingView } from '../indicator-generating-view/indicator-generating-view';
import { LoadFailureAlert } from '../load-failure-alert/load-failure-alert';

interface EditorView {
  readonly indicator: Indicator | null;
  readonly content: IndicatorContent | null;
  readonly token: IndicatorViewToken;
  readonly loadFailure: LoadFailure | null;
  readonly loading: boolean;
}

@Component({
  selector: 'app-indicator-editor',
  imports: [
    AsyncPipe,
    RouterLink,
    IndicatorEditorToolbar,
    IndicatorEditorHeader,
    IndicatorDraftView,
    IndicatorEmptyView,
    IndicatorGeneratingView,
    IndicatorActionBar,
    LoadFailureAlert,
  ],
  host: {
    class: 'bg-background relative flex min-h-0 min-w-0 flex-1 flex-col',
  },
  templateUrl: './indicator-editor.html',
})
export class IndicatorEditor {
  private readonly state = inject(IndicatorStateService);
  private readonly router = inject(Router);
  private readonly unsavedChanges = inject(UnsavedChangesGuard);

  protected readonly saveStatus$ = this.state.saveStatus$;
  protected readonly activeInBatch$ = this.state.activeIndicatorInBatch$;
  protected readonly projectEmpty$ = this.state.projectEmpty$;

  protected readonly generationFailure$ = this.state.state$.pipe(
    map((screen) => screen.generationFailure),
    distinctUntilChanged(),
  );

  protected readonly documentsLink$ = this.state.projectId$.pipe(
    map((projectId) => (projectId === null ? null : ['/project', projectId, 'documents'])),
  );

  protected readonly view$ = combineLatest([
    this.state.activeIndicator$,
    this.state.state$,
    this.state.viewToken$,
    this.state.loadFailure$,
    this.state.indicatorLoading$,
    this.state.treeLoading$,
  ]).pipe(
    map(
      ([
        indicator,
        screenState,
        token,
        loadFailure,
        indicatorLoading,
        treeLoading,
      ]): EditorView => ({
        indicator,
        content: screenState.content,
        token,
        loadFailure: loadFailure?.target === 'tree' ? null : loadFailure,
        loading: indicatorLoading || (treeLoading && indicator === null),
      }),
    ),
  );

  protected onGenerate(): void {
    this.unsavedChanges.run(() => this.state.generate());
  }

  protected onSave(): void {
    this.state.saveActiveVersion();
  }

  protected onUploadSources(): void {
    const projectId = this.state.currentProjectId;
    if (projectId !== null) {
      void this.router.navigate(['/project', projectId, 'documents']);
    }
  }

  protected onRetrySave(): void {
    this.state.saveActiveVersion();
  }

  protected onRetryLoad(): void {
    this.state.retryLoad();
  }

  protected onDismissGenerationFailure(): void {
    this.state.dismissGenerationFailure();
  }

  protected failureMessage(failure: GenerationFailure): string {
    switch (failure) {
      case 'noDocuments':
        return 'Upload at least one document and wait until it has finished processing before generating.';
      case 'providerUnavailable':
        return 'Generation failed because the language model could not be reached. Try again in a moment.';
      case 'unknown':
        return "Couldn't generate this indicator. Try again.";
    }
  }
}
