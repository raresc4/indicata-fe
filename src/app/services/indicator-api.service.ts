import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, defer, of } from 'rxjs';
import { map } from 'rxjs/operators';

import { environment } from '../../environments/environment';
import {
  IndicatorDetailDto,
  IndicatorListItemDto,
  IndicatorSourceDto,
  RawIndicatorDetail,
  RawIndicatorSource,
  RawIndicatorVersionCurrent,
} from '../models/indicator-api.model';
import { IndicatorContent } from '../models/indicator-content.model';
import { IndicatorSource } from '../models/indicator-source.model';
import { IndicatorDomain } from '../models/indicator-tree.model';
import { IndicatorVersion } from '../models/indicator-version.model';
import { Indicator } from '../models/indicator.model';
import { buildIndicatorTree, mapIndicatorDetail, mapSources } from './indicator-api.mapper';
import { htmlToIndicatorContent, indicatorContentToHtml } from './indicator-html';

export interface IndicatorDetail {
  readonly indicator: Indicator;
  readonly content: IndicatorContent;
  readonly sources: readonly IndicatorSource[];
  readonly versions: readonly IndicatorVersion[];
  readonly currentVersionId: string | null;
  readonly currentVersionContent: IndicatorContent | null;
}

export interface LoadedVersion {
  readonly versionId: string;
  readonly content: IndicatorContent;
  readonly sources: readonly IndicatorSource[];
}

export interface VersionDiffSegment {
  readonly kind: 'added' | 'removed' | 'unchanged';
  readonly text: string;
}

export interface VersionDiff {
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly segments: readonly VersionDiffSegment[];
}

@Injectable({ providedIn: 'root' })
export class IndicatorApiService {
  private readonly http = inject(HttpClient);
  private readonly indicatorsUrl = `${environment.apiBaseUrl}/indicators`;
  private readonly projectsUrl = `${environment.apiBaseUrl}/projects`;

  getProjectIndicators(projectId: string): Observable<readonly IndicatorListItemDto[]> {
    return this.http.get<readonly IndicatorListItemDto[]>(this.projectIndicatorsUrl(projectId));
  }

  getTree(projectId: string): Observable<readonly IndicatorDomain[]> {
    return this.getProjectIndicators(projectId).pipe(map(buildIndicatorTree));
  }

  getIndicatorDetail(projectId: string, indicatorId: string): Observable<IndicatorDetail> {
    return this.http
      .get<RawIndicatorDetail>(`${this.projectIndicatorsUrl(projectId)}/${indicatorId}`)
      .pipe(map(toIndicatorDetailDto), map(mapIndicatorDetail));
  }

  getVersion(projectId: string, indicatorId: string, versionId: string): Observable<LoadedVersion> {
    return this.http
      .get<RawIndicatorVersionCurrent>(
        `${this.projectIndicatorsUrl(projectId)}/${indicatorId}/versions/${versionId}`,
      )
      .pipe(
        map((raw): LoadedVersion => ({
          versionId: raw.id,
          content: htmlToIndicatorContent(raw.content),
          sources: mapSources(raw.sources.map(toSourceDto)),
        })),
      );
  }

  generate(projectId: string, indicatorId: string): Observable<IndicatorDetail> {
    return this.http
      .post<RawIndicatorDetail>(
        `${this.projectIndicatorsUrl(projectId)}/${indicatorId}/generate`,
        null,
      )
      .pipe(map(toIndicatorDetailDto), map(mapIndicatorDetail));
  }

  saveVersion(
    projectId: string,
    indicatorId: string,
    versionId: string,
    content: IndicatorContent,
  ): Observable<IndicatorDetail> {
    return defer(() =>
      this.http.put<RawIndicatorDetail>(
        `${this.projectIndicatorsUrl(projectId)}/${indicatorId}/versions/${versionId}`,
        { content: indicatorContentToHtml(content) },
      ),
    ).pipe(map(toIndicatorDetailDto), map(mapIndicatorDetail));
  }

  createVersion(
    projectId: string,
    indicatorId: string,
    content: IndicatorContent,
  ): Observable<IndicatorDetail> {
    return defer(() =>
      this.http.post<RawIndicatorDetail>(
        `${this.projectIndicatorsUrl(projectId)}/${indicatorId}/versions`,
        { content: indicatorContentToHtml(content) },
      ),
    ).pipe(map(toIndicatorDetailDto), map(mapIndicatorDetail));
  }

  rewrite(code: string, selection: string): Observable<string> {
    return this.mock(`${this.indicatorsUrl}/${code}/rewrite`, selection);
  }

  private projectIndicatorsUrl(projectId: string): string {
    return `${this.projectsUrl}/${projectId}/indicators`;
  }

  private endpoint(url: string): string {
    return url;
  }

  private mock<T>(url: string, value: T): Observable<T> {
    this.endpoint(url);
    return of(value);
  }
}

function toSourceDto(raw: RawIndicatorSource): IndicatorSourceDto {
  return {
    documentId: raw.document_id,
    title: raw.title,
    sourceType: raw.source_type,
    sourceUrl: raw.source_url,
    excerpt: raw.excerpt,
  };
}

function toIndicatorDetailDto(raw: RawIndicatorDetail): IndicatorDetailDto {
  return {
    id: raw.id,
    code: raw.code,
    title: raw.title,
    position: raw.position,
    status: raw.status,
    currentVersion:
      raw.current_version === null
        ? null
        : {
            id: raw.current_version.id,
            versionNumber: raw.current_version.version_number,
            origin: raw.current_version.origin,
            createdAt: raw.current_version.created_at,
            content: raw.current_version.content,
            sources: raw.current_version.sources.map(toSourceDto),
          },
    versions: raw.versions.map((version) => ({
      id: version.id,
      versionNumber: version.version_number,
      origin: version.origin,
      createdAt: version.created_at,
    })),
  };
}
