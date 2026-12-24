import { AsyncPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink } from '@angular/router';
import { combineLatest, map } from 'rxjs';

import { EvidenceTab } from '../../models/indicator-screen-state.model';
import { citationCount } from '../../services/indicator-selectors';
import { IndicatorStateService } from '../../services/indicator-state.service';
import { UnsavedChangesGuard } from '../../services/unsaved-changes-guard';
import { SourceCard } from '../source-card/source-card';
import { VersionDiffView } from '../version-diff-view/version-diff-view';
import { VersionRow } from '../version-row/version-row';

interface SourcesSummary {
  readonly sources: number;
  readonly claims: number;
  readonly unsourced: number;
}

const TAB_ORDER: readonly EvidenceTab[] = ['sources', 'versions', 'diff'];

@Component({
  selector: 'app-evidence-panel',
  imports: [AsyncPipe, MatTabsModule, RouterLink, SourceCard, VersionRow, VersionDiffView],
  host: {
    class: 'flex min-h-0 w-full flex-1 flex-col',
  },
  styleUrl: './evidence-panel.scss',
  templateUrl: './evidence-panel.html',
})
export class EvidencePanel {
  protected readonly state = inject(IndicatorStateService);
  private readonly unsavedChanges = inject(UnsavedChangesGuard);

  protected readonly sources$ = this.state.state$.pipe(map((screen) => screen.sources));
  protected readonly selectedSourceId$ = this.state.selectedSourceId$;
  protected readonly versionCount$ = this.state.state$.pipe(
    map((screen) => screen.versions.length),
  );
  protected readonly versions$ = this.state.state$.pipe(map((screen) => screen.versions));
  protected readonly activeVersionId$ = this.state.activeVersionId$;
  protected readonly diffSelection$ = this.state.diffSelection$;
  protected readonly diff$ = this.state.diff$;
  protected readonly diffReady$ = this.state.diffPair$.pipe(map((pair) => pair !== null));

  protected readonly documentsLink$ = this.state.projectId$.pipe(
    map((projectId) => (projectId === null ? null : ['/project', projectId, 'documents'])),
  );

  protected readonly selectedIndex$ = this.state.state$.pipe(
    map((screen) => TAB_ORDER.indexOf(screen.evidenceTab)),
  );

  protected readonly summary$ = combineLatest([this.state.state$, this.state.unsourcedCount$]).pipe(
    map(([screen, unsourced]): SourcesSummary => ({
      sources: screen.sources.length,
      claims: citationCount(screen.content),
      unsourced,
    })),
  );

  protected onTabChange(index: number): void {
    const tab = TAB_ORDER[index];
    if (tab !== undefined) {
      this.state.setEvidenceTab(tab);
    }
  }

  protected onLoadVersion(versionId: string): void {
    if (this.state.snapshot.activeVersionId === versionId) {
      return;
    }
    this.unsavedChanges.run(() => this.state.loadVersion(versionId));
  }

  protected isSelected(versionId: string, selection: readonly string[] | null): boolean {
    return selection?.includes(versionId) ?? false;
  }

  protected pickLabel(versionId: string, selection: readonly string[] | null): string {
    if (selection === null) {
      return '';
    }
    const index = selection.indexOf(versionId);
    if (index === -1) {
      return '';
    }
    return index === 0 ? 'A' : 'B';
  }
}
