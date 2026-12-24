import { Component, input } from '@angular/core';
import { FormGroup, ReactiveFormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { ProjectFilterControls } from '../../models/project-summary.model';
import {
  LEVEL_FILTER_OPTIONS,
  SORT_OPTIONS,
  STATUS_FILTER_OPTIONS,
} from '../../services/project-presentation';

@Component({
  selector: 'app-project-filters',
  imports: [ReactiveFormsModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './project-filters.html',
})
export class ProjectFilters {
  readonly form = input.required<FormGroup<ProjectFilterControls>>();

  protected readonly levelOptions = LEVEL_FILTER_OPTIONS;
  protected readonly statusOptions = STATUS_FILTER_OPTIONS;
  protected readonly sortOptions = SORT_OPTIONS;
}
