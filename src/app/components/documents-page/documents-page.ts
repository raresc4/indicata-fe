import { AsyncPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';

import { ConfirmDialogData } from '../../models/confirm-dialog.model';
import { DocumentScreenState, DocumentSummary } from '../../models/document-screen-state.model';
import { ProjectDocument } from '../../models/document.model';
import { summarizeDocuments } from '../../services/document-selectors';
import { DocumentStateService } from '../../services/document-state.service';
import { ConfirmDialog } from '../confirm-dialog/confirm-dialog';
import { SidebarNav } from '../sidebar-nav/sidebar-nav';

interface DocumentsViewModel {
  readonly state: DocumentScreenState;
  readonly summary: DocumentSummary;
  readonly summaryText: string;
  readonly continueHint: string;
  readonly isEmpty: boolean;
}

function describeSummary(summary: DocumentSummary): string {
  if (summary.total === 0) {
    return '';
  }
  const parts = [`${summary.total} ${summary.total === 1 ? 'document' : 'documents'}`];
  if (summary.ready > 0) {
    parts.push(`${summary.ready} ready`);
  }
  if (summary.processing > 0) {
    parts.push(`${summary.processing} processing`);
  }
  if (summary.failed > 0) {
    parts.push(`${summary.failed} failed`);
  }
  return parts.join(' · ');
}

function describeContinueHint(summary: DocumentSummary): string {
  return summary.processing > 0
    ? 'Available once a document has finished processing.'
    : 'Add a PDF to continue.';
}

function toViewModel(state: DocumentScreenState): DocumentsViewModel {
  const summary = summarizeDocuments(state.documents);
  return {
    state,
    summary,
    summaryText: describeSummary(summary),
    continueHint: describeContinueHint(summary),
    isEmpty: state.loaded && state.documents.length === 0 && state.uploads.length === 0,
  };
}

@Component({
  selector: 'app-documents-page',
  imports: [AsyncPipe, DatePipe, RouterLink, SidebarNav],
  templateUrl: './documents-page.html',
})
export class DocumentsPage {
  private readonly route = inject(ActivatedRoute);
  private readonly state = inject(DocumentStateService);
  private readonly dialog = inject(MatDialog);

  protected readonly projectId = this.route.snapshot.paramMap.get('projectId') ?? '';
  protected readonly dragging = signal(false);
  protected readonly vm$ = this.state.state$.pipe(map(toViewModel));

  constructor() {
    if (this.projectId.length > 0) {
      this.state.load(this.projectId);
    }
  }

  protected onFilesPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    this.state.upload(files);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    this.state.upload(Array.from(event.dataTransfer?.files ?? []));
  }

  protected confirmDelete(document: ProjectDocument): void {
    const data: ConfirmDialogData = {
      title: 'Delete this document?',
      message: `"${document.title}" and its extracted text will be removed from this project.`,
      confirmLabel: 'Delete',
    };
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, { data })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed === true) {
          this.state.remove(document.id);
        }
      });
  }

  protected dismissFailure(key: string): void {
    this.state.dismissFailure(key);
  }

  protected retryLoad(): void {
    this.state.reload();
  }

  protected isDeleting(state: DocumentScreenState, documentId: string): boolean {
    return state.deleting.includes(documentId);
  }
}
