import { AsyncPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { combineLatest, map } from 'rxjs';

import { ConfirmDialogData } from '../../models/confirm-dialog.model';
import {
  ProjectFilterValues,
  ProjectScreenState,
  ProjectSummary,
} from '../../models/project-summary.model';
import {
  clearProjectFilters,
  createProjectFilterForm,
  projectFilterValues$,
} from '../../services/project-filter-form';
import { hasActiveFilters, selectVisibleProjects } from '../../services/project-selectors';
import { ProjectStateService } from '../../services/project-state.service';
import { ConfirmDialog } from '../confirm-dialog/confirm-dialog';
import { ProjectCard } from '../project-card/project-card';
import { ProjectFilters } from '../project-filters/project-filters';
import { SidebarNav } from '../sidebar-nav/sidebar-nav';

interface ProjectsViewModel {
  readonly state: ProjectScreenState;
  readonly visible: readonly ProjectSummary[];
  readonly isLoading: boolean;
  readonly showLoadFailure: boolean;
  readonly isEmpty: boolean;
  readonly hasProjects: boolean;
  readonly noResults: boolean;
  readonly countText: string;
}

function describeCount(total: number, shown: number, filtered: boolean): string {
  const noun = total === 1 ? 'project' : 'projects';
  return filtered ? `Showing ${shown} of ${total} ${noun}` : `${total} ${noun}`;
}

function toViewModel(state: ProjectScreenState, filters: ProjectFilterValues): ProjectsViewModel {
  const total = state.projects.length;
  const hasProjects = total > 0;
  const visible = selectVisibleProjects(state.projects, filters);
  return {
    state,
    visible,
    isLoading: !state.loaded,
    showLoadFailure: state.loaded && state.loadFailed && !hasProjects,
    isEmpty: state.loaded && !state.loadFailed && !hasProjects,
    hasProjects,
    noResults: hasProjects && visible.length === 0,
    countText: describeCount(total, visible.length, hasActiveFilters(filters)),
  };
}

@Component({
  selector: 'app-projects-page',
  imports: [AsyncPipe, RouterLink, ProjectCard, ProjectFilters, SidebarNav],
  templateUrl: './projects-page.html',
})
export class ProjectsPage {
  private readonly state = inject(ProjectStateService);
  private readonly dialog = inject(MatDialog);

  protected readonly filterForm = createProjectFilterForm();
  protected readonly vm$ = combineLatest([
    this.state.state$,
    projectFilterValues$(this.filterForm),
  ]).pipe(map(([state, filters]) => toViewModel(state, filters)));

  constructor() {
    this.state.load();
  }

  protected retryLoad(): void {
    this.state.reload();
  }

  protected clearFilters(): void {
    clearProjectFilters(this.filterForm);
  }

  protected isDeleting(state: ProjectScreenState, projectId: string): boolean {
    return state.deleting.includes(projectId);
  }

  protected confirmDelete(project: ProjectSummary): void {
    const data: ConfirmDialogData = {
      title: 'Delete this project?',
      message: `"${project.name}" and everything in it will be removed: its indicators, their versions and sources, and all uploaded documents. This can't be undone.`,
      confirmLabel: 'Delete',
    };
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(ConfirmDialog, { data })
      .afterClosed()
      .subscribe((confirmed) => {
        if (confirmed === true) {
          this.state.remove(project.id);
        }
      });
  }

  protected dismissFailure(key: string): void {
    this.state.dismissFailure(key);
  }
}
