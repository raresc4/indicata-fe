import { Component, computed, input } from '@angular/core';

import { ProjectIndicatorCounts } from '../../models/project-summary.model';
import { progressPercent, progressSegments } from '../../services/project-selectors';

interface LegendEntry {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly dot: string;
}

@Component({
  selector: 'app-project-progress',
  templateUrl: './project-progress.html',
})
export class ProjectProgress {
  readonly counts = input.required<ProjectIndicatorCounts>();

  protected readonly percent = computed(() => progressPercent(this.counts()));
  protected readonly segments = computed(() => progressSegments(this.counts()));

  protected readonly legend = computed<readonly LegendEntry[]>(() => {
    const counts = this.counts();
    const entries: readonly LegendEntry[] = [
      { key: 'ready', label: 'ready', count: counts.ready, dot: 'bg-success' },
      { key: 'generating', label: 'generating', count: counts.generating, dot: 'bg-primary' },
      { key: 'failed', label: 'failed', count: counts.failed, dot: 'bg-error' },
      { key: 'empty', label: 'empty', count: counts.empty, dot: 'bg-outline' },
    ];
    return entries.filter((entry) => entry.count > 0);
  });
}
