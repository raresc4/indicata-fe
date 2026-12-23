import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BehaviorSubject, EMPTY, Observable, from } from 'rxjs';
import { catchError, distinctUntilChanged, map, mergeMap, tap } from 'rxjs/operators';

import {
  DocumentFailure,
  DocumentScreenState,
  PendingUpload,
} from '../models/document-screen-state.model';
import { ProjectDocument } from '../models/document.model';
import { ApiError } from '../models/project.model';
import { DocumentApiService } from './document-api.service';
import { hasPendingDocuments } from './document-selectors';
import { validatePdfUpload } from './document-upload-validator';

const POLL_INTERVAL_MS = 2500;
const UPLOAD_CONCURRENCY = 2;

const INITIAL_DOCUMENT_SCREEN_STATE: DocumentScreenState = Object.freeze({
  documents: [],
  loaded: false,
  loadFailed: false,
  uploads: [],
  failures: [],
  deleting: [],
});

interface QueuedUpload {
  readonly key: string;
  readonly file: File;
}

@Injectable({ providedIn: 'root' })
export class DocumentStateService {
  private readonly api = inject(DocumentApiService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly subject = new BehaviorSubject<DocumentScreenState>(
    INITIAL_DOCUMENT_SCREEN_STATE,
  );
  private projectId: string | null = null;
  private pollTimer: ReturnType<typeof setTimeout> | null = null;
  private keyCounter = 0;

  readonly state$: Observable<DocumentScreenState> = this.subject.asObservable();

  readonly documentCount$: Observable<number> = this.state$.pipe(
    map((state) => state.documents.length),
    distinctUntilChanged(),
  );

  readonly readyCount$: Observable<number> = this.state$.pipe(
    map((state) => state.documents.filter((document) => document.status === 'processed').length),
    distinctUntilChanged(),
  );

  constructor() {
    this.destroyRef.onDestroy(() => this.stopPolling());
  }

  get snapshot(): DocumentScreenState {
    return this.subject.value;
  }

  load(projectId: string): void {
    if (this.projectId !== projectId) {
      this.stopPolling();
      this.projectId = projectId;
      this.subject.next(INITIAL_DOCUMENT_SCREEN_STATE);
    }
    this.refresh();
  }

  reload(): void {
    this.refresh();
  }

  upload(files: readonly File[]): void {
    const projectId = this.projectId;
    if (projectId === null) {
      return;
    }
    const queued: QueuedUpload[] = [];
    for (const file of files) {
      const problem = validatePdfUpload(file);
      if (problem === null) {
        queued.push({ key: this.nextKey(), file });
      } else {
        this.addFailure(file.name, problem);
      }
    }
    if (queued.length === 0) {
      return;
    }
    this.patch({
      uploads: [
        ...this.snapshot.uploads,
        ...queued.map((item): PendingUpload => ({ key: item.key, filename: item.file.name })),
      ],
    });
    from(queued)
      .pipe(
        mergeMap((item) => this.uploadOne(projectId, item), UPLOAD_CONCURRENCY),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe();
  }

  remove(documentId: string): void {
    const projectId = this.projectId;
    const document = this.snapshot.documents.find((candidate) => candidate.id === documentId);
    if (
      projectId === null ||
      document === undefined ||
      this.snapshot.deleting.includes(documentId)
    ) {
      return;
    }
    this.patch({ deleting: [...this.snapshot.deleting, documentId] });
    this.api
      .delete(projectId, documentId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          if (this.projectId !== projectId) {
            return;
          }
          this.patch({
            documents: this.snapshot.documents.filter((candidate) => candidate.id !== documentId),
            deleting: this.snapshot.deleting.filter((id) => id !== documentId),
          });
        },
        error: (error: unknown) => {
          if (this.projectId !== projectId) {
            return;
          }
          this.patch({ deleting: this.snapshot.deleting.filter((id) => id !== documentId) });
          this.addFailure(document.title, messageFor(error, "Couldn't delete this document."));
        },
      });
  }

  dismissFailure(key: string): void {
    this.patch({ failures: this.snapshot.failures.filter((failure) => failure.key !== key) });
  }

  private uploadOne(projectId: string, item: QueuedUpload): Observable<never> {
    return this.api.upload(projectId, item.file).pipe(
      tap((document) => {
        if (this.projectId !== projectId) {
          return;
        }
        this.patch({
          documents: withDocument(this.snapshot.documents, document),
          uploads: this.snapshot.uploads.filter((upload) => upload.key !== item.key),
        });
        this.schedulePoll();
      }),
      catchError((error: unknown) => {
        if (this.projectId === projectId) {
          this.patch({
            uploads: this.snapshot.uploads.filter((upload) => upload.key !== item.key),
          });
          this.addFailure(item.file.name, messageFor(error, "Couldn't upload this file."));
        }
        return EMPTY;
      }),
      mergeMap(() => EMPTY),
    );
  }

  private refresh(): void {
    const projectId = this.projectId;
    if (projectId === null) {
      return;
    }
    this.api
      .list(projectId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (documents) => {
          if (this.projectId !== projectId) {
            return;
          }
          this.patch({ documents, loaded: true, loadFailed: false });
          this.schedulePoll();
        },
        error: () => {
          if (this.projectId !== projectId) {
            return;
          }
          this.patch({ loaded: true, loadFailed: true });
          this.schedulePoll();
        },
      });
  }

  private schedulePoll(): void {
    if (this.pollTimer !== null || !hasPendingDocuments(this.snapshot.documents)) {
      return;
    }
    this.pollTimer = setTimeout(() => {
      this.pollTimer = null;
      this.refresh();
    }, POLL_INTERVAL_MS);
  }

  private stopPolling(): void {
    if (this.pollTimer !== null) {
      clearTimeout(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private addFailure(filename: string, message: string): void {
    const failure: DocumentFailure = { key: this.nextKey(), filename, message };
    this.patch({ failures: [...this.snapshot.failures, failure] });
  }

  private nextKey(): string {
    this.keyCounter += 1;
    return `document-${this.keyCounter}`;
  }

  private patch(partial: Partial<DocumentScreenState>): void {
    this.subject.next({ ...this.snapshot, ...partial });
  }
}

function withDocument(
  documents: readonly ProjectDocument[],
  document: ProjectDocument,
): readonly ProjectDocument[] {
  return [document, ...documents.filter((candidate) => candidate.id !== document.id)];
}

function messageFor(error: unknown, fallback: string): string {
  if (!(error instanceof HttpErrorResponse)) {
    return fallback;
  }
  if (error.status === 0) {
    return "Can't reach the server. Check your connection and try again.";
  }
  const body = error.error as Partial<ApiError> | null;
  const message = body?.error?.message;
  if (typeof message === 'string' && message.trim().length > 0) {
    return message;
  }
  return fallback;
}
