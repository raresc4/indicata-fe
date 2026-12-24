import { DatePipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { MatMenuModule } from '@angular/material/menu';
import { RouterLink } from '@angular/router';

import { ProjectSummary } from '../../models/project-summary.model';
import { RelativeTimePipe } from '../../pipes/relative-time.pipe';
import { LEVEL_LABELS, STATUS_PRESENTATION } from '../../services/project-presentation';
import { projectLink } from '../../services/project-selectors';
import { ProjectProgress } from '../project-progress/project-progress';

@Component({
  selector: 'app-project-card',
  imports: [DatePipe, MatMenuModule, RouterLink, RelativeTimePipe, ProjectProgress],
  host: { class: 'flex w-full min-w-0' },
  templateUrl: './project-card.html',
})
export class ProjectCard {
  readonly project = input.required<ProjectSummary>();
  readonly deleting = input(false);
  readonly deleteRequested = output<ProjectSummary>();

  protected readonly documentsLink = computed(() => ['/project', this.project().id, 'documents']);
  protected readonly indicatorsLink = computed(() => ['/project', this.project().id, 'indicators']);
  protected readonly link = computed(() => projectLink(this.project()));
  protected readonly levelLabel = computed(() => LEVEL_LABELS[this.project().level]);
  protected readonly status = computed(() => STATUS_PRESENTATION[this.project().status]);

  protected requestDelete(): void {
    this.deleteRequested.emit(this.project());
  }
}
