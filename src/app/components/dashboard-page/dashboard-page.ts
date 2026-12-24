import { CdkTrapFocus } from '@angular/cdk/a11y';
import { AsyncPipe } from '@angular/common';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { Observable } from 'rxjs';
import { distinctUntilChanged, filter, map, skip, take } from 'rxjs/operators';

import { DocumentStateService } from '../../services/document-state.service';
import { IndicatorStateService } from '../../services/indicator-state.service';
import { UnsavedChangesGuard } from '../../services/unsaved-changes-guard';
import { EvidencePanel } from '../evidence-panel/evidence-panel';
import { IndicatorEditor } from '../indicator-editor/indicator-editor';
import { IndicatorTree } from '../indicator-tree/indicator-tree';
import { SidebarNav } from '../sidebar-nav/sidebar-nav';

const TREE_INLINE_MIN_WIDTH = 1024;
const EVIDENCE_INLINE_MIN_WIDTH = 1280;

@Component({
  selector: 'app-dashboard-page',
  imports: [AsyncPipe, CdkTrapFocus, SidebarNav, IndicatorTree, IndicatorEditor, EvidencePanel],
  providers: [IndicatorStateService, UnsavedChangesGuard],
  host: {
    '(window:beforeunload)': 'onBeforeUnload($event)',
    '(window:resize)': 'onResize()',
    '(document:keydown.escape)': 'closeDrawers()',
  },
  templateUrl: './dashboard-page.html',
})
export class DashboardPage {
  private readonly state = inject(IndicatorStateService);
  private readonly route = inject(ActivatedRoute);
  private readonly documents = inject(DocumentStateService);
  private readonly unsavedChanges = inject(UnsavedChangesGuard);

  private readonly treeToggle = viewChild<ElementRef<HTMLButtonElement>>('treeToggle');
  private readonly evidenceToggle = viewChild<ElementRef<HTMLButtonElement>>('evidenceToggle');

  protected readonly projectId = this.route.snapshot.paramMap.get('projectId');

  protected readonly viewportWidth = signal(window.innerWidth);
  protected readonly treeOpen = signal(false);
  protected readonly evidenceOpen = signal(false);

  protected readonly treeDrawer = computed(() => this.viewportWidth() < TREE_INLINE_MIN_WIDTH);
  protected readonly evidenceDrawer = computed(
    () => this.viewportWidth() < EVIDENCE_INLINE_MIN_WIDTH,
  );
  protected readonly drawerOpen = computed(
    () => (this.treeOpen() && this.treeDrawer()) || (this.evidenceOpen() && this.evidenceDrawer()),
  );

  protected readonly sourceCount$ = this.state.state$.pipe(
    map((screen) => screen.sources.length),
    distinctUntilChanged(),
  );

  constructor() {
    const projectId = this.projectId;
    if (projectId === null) {
      return;
    }
    this.documents.load(projectId);

    this.state.state$
      .pipe(
        map((state) => state.tree),
        filter((tree) => tree.length > 0),
        take(1),
        takeUntilDestroyed(),
      )
      .subscribe((tree) => {
        const firstDomain = tree[0];
        this.state.toggleDomain(firstDomain.id);
        const firstCode = firstDomain.criteria[0]?.indicators[0]?.code;
        if (firstCode !== undefined) {
          this.state.selectIndicator(firstCode);
        }
      });

    this.state.activeIndicator$
      .pipe(
        map((indicator) => indicator?.code ?? null),
        distinctUntilChanged(),
        skip(1),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        if (this.treeOpen()) {
          this.closeDrawers();
        }
      });

    this.state.loadProjectIndicators(projectId);
  }

  confirmLeave(): Observable<boolean> {
    return this.unsavedChanges.confirmProceed();
  }

  protected openTree(): void {
    this.evidenceOpen.set(false);
    this.treeOpen.set(true);
  }

  protected openEvidence(): void {
    this.treeOpen.set(false);
    this.evidenceOpen.set(true);
  }

  protected closeDrawers(): void {
    const treeWasOpen = this.treeOpen();
    const evidenceWasOpen = this.evidenceOpen();
    if (!treeWasOpen && !evidenceWasOpen) {
      return;
    }
    this.treeOpen.set(false);
    this.evidenceOpen.set(false);
    if (treeWasOpen && this.treeDrawer()) {
      this.treeToggle()?.nativeElement.focus();
    } else if (evidenceWasOpen && this.evidenceDrawer()) {
      this.evidenceToggle()?.nativeElement.focus();
    }
  }

  protected onResize(): void {
    const width = window.innerWidth;
    this.viewportWidth.set(width);
    if (width >= TREE_INLINE_MIN_WIDTH) {
      this.treeOpen.set(false);
    }
    if (width >= EVIDENCE_INLINE_MIN_WIDTH) {
      this.evidenceOpen.set(false);
    }
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.unsavedChanges.hasUnsavedChanges) {
      event.preventDefault();
    }
  }
}
