import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { ProjectCreateRequest, ProjectResponse } from '../models/project.model';
import { ProjectSummary, RawProjectSummary } from '../models/project-summary.model';
import { environment } from '../../environments/environment';
import { toProjectSummary } from './project-api.mapper';

@Injectable({ providedIn: 'root' })
export class ProjectApiService {
  private readonly http = inject(HttpClient);
  private readonly projectsUrl = `${environment.apiBaseUrl}/projects`;

  createProject(request: ProjectCreateRequest): Observable<ProjectResponse> {
    return this.http.post<ProjectResponse>(this.projectsUrl, request);
  }

  list(): Observable<readonly ProjectSummary[]> {
    return this.http
      .get<readonly RawProjectSummary[]>(this.projectsUrl)
      .pipe(map((projects) => projects.map(toProjectSummary)));
  }

  delete(projectId: string): Observable<void> {
    return this.http.delete<void>(`${this.projectsUrl}/${projectId}`);
  }
}
