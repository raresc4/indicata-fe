import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { ProjectDocument, RawProjectDocument } from '../models/document.model';
import { toProjectDocument } from './document-api.mapper';

@Injectable({ providedIn: 'root' })
export class DocumentApiService {
  private readonly http = inject(HttpClient);
  private readonly projectsUrl = `${environment.apiBaseUrl}/projects`;

  list(projectId: string): Observable<readonly ProjectDocument[]> {
    return this.http
      .get<readonly RawProjectDocument[]>(this.documentsUrl(projectId))
      .pipe(map((documents) => documents.map(toProjectDocument)));
  }

  get(projectId: string, documentId: string): Observable<ProjectDocument> {
    return this.http
      .get<RawProjectDocument>(`${this.documentsUrl(projectId)}/${documentId}`)
      .pipe(map(toProjectDocument));
  }

  upload(projectId: string, file: File): Observable<ProjectDocument> {
    const body = new FormData();
    body.append('file', file, file.name);
    return this.http
      .post<RawProjectDocument>(this.documentsUrl(projectId), body)
      .pipe(map(toProjectDocument));
  }

  delete(projectId: string, documentId: string): Observable<void> {
    return this.http.delete<void>(`${this.documentsUrl(projectId)}/${documentId}`);
  }

  private documentsUrl(projectId: string): string {
    return `${this.projectsUrl}/${projectId}/documents`;
  }
}
