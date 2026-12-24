import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BehaviorSubject, EMPTY, Observable, Subject, of } from 'rxjs';
import { catchError, distinctUntilChanged, map, switchMap } from 'rxjs/operators';

import {
  ProjectFailure,
  ProjectScreenState,
  ProjectSummary,
} from '../models/project-summary.model';
import { apiErrorMessage } from './api-error-message';
import { ProjectApiService } from './project-api.service';

const INITIAL_PROJECT_SCREEN_STATE: ProjectScreenState = Object.freeze({
  projects: [],
  loaded: false,
  loadFailed: false,
  failures: [],
  deleting: [],
});

const DELETE_FAILURE_MESSAGE = "Couldn't delete this project.";

@Injectable({ providedIn: 'root' })
export class ProjectStateService {
  private readonly api = inject(ProjectApiService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly subject = new BehaviorSubject<ProjectScreenState>(INITIAL_PROJECT_SCREEN_STATE);
  private readonly loadTrigger = new Subject<void>();
  private keyCounter = 0;

  readonly state$: Observable<ProjectScreenState> = this.subject.asObservable();

  readonly projectCount$: Observable<number | null> = this.state$.pipe(
    map((state) => (state.loaded && !state.loadFailed ? state.projects.length : null)),
    distinctUntilChanged(),
  );

  constructor() {
    this.loadTrigger
      .pipe(
        switchMap(() =>
          this.api.list().pipe(
            map((projects): Partial<ProjectScreenState> => ({
              projects,
              loaded: true,
              loadFailed: false,
            })),
            catchError(() => of<Partial<ProjectScreenState>>({ loaded: true, loadFailed: true })),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((partial) => this.patch(partial));
  }

  get snapshot(): ProjectScreenState {
    return this.subject.value;
  }

  load(): void {
    this.loadTrigger.next();
  }

  reload(): void {
    this.loadTrigger.next();
  }

  remove(projectId: string): void {
    const project = this.snapshot.projects.find((candidate) => candidate.id === projectId);
    if (project === undefined || this.snapshot.deleting.includes(projectId)) {
      return;
    }
    this.patch({ deleting: [...this.snapshot.deleting, projectId] });
    this.api
      .delete(projectId)
      .pipe(
        catchError((error: unknown) => {
          this.handleDeleteError(project, error);
          return EMPTY;
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.patch({
          projects: withoutProject(this.snapshot.projects, projectId),
          deleting: withoutId(this.snapshot.deleting, projectId),
        });
      });
  }

  dismissFailure(key: string): void {
    this.patch({ failures: this.snapshot.failures.filter((failure) => failure.key !== key) });
  }

  private handleDeleteError(project: ProjectSummary, error: unknown): void {
    const gone =
      error instanceof HttpErrorResponse && (error.status === 403 || error.status === 404);
    const failure: ProjectFailure = {
      key: this.nextKey(),
      projectName: project.name,
      message: apiErrorMessage(error, DELETE_FAILURE_MESSAGE),
    };
    this.patch({
      projects: gone ? withoutProject(this.snapshot.projects, project.id) : this.snapshot.projects,
      deleting: withoutId(this.snapshot.deleting, project.id),
      failures: [...this.snapshot.failures, failure],
    });
    if (gone) {
      this.reload();
    }
  }

  private nextKey(): string {
    this.keyCounter += 1;
    return `project-${this.keyCounter}`;
  }

  private patch(partial: Partial<ProjectScreenState>): void {
    this.subject.next({ ...this.snapshot, ...partial });
  }
}

function withoutProject(
  projects: readonly ProjectSummary[],
  projectId: string,
): readonly ProjectSummary[] {
  return projects.filter((project) => project.id !== projectId);
}

function withoutId(ids: readonly string[], id: string): readonly string[] {
  return ids.filter((candidate) => candidate !== id);
}
