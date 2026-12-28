import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '@env';
import { Observable } from 'rxjs';
import {
  BaselineVarianceResult,
  DependencyType,
  PortfolioKpis,
  Project,
  ProjectBaseline,
  TaskDependency,
  WbsNode,
} from '@domain/models/project-portfolio.model';

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class ProjectPortfolioRepository {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/project-portfolio`;

  getPortfolio(filters?: {
    status?: string;
    project_type?: string;
    search?: string;
  }): Observable<ApiEnvelope<{ kpis: PortfolioKpis; projects: Project[] }>> {
    let params = new HttpParams();
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.project_type) params = params.set('project_type', filters.project_type);
    if (filters?.search) params = params.set('search', filters.search);
    return this.http.get<ApiEnvelope<{ kpis: PortfolioKpis; projects: Project[] }>>(this.baseUrl, { params });
  }

  getTemplates(): Observable<ApiEnvelope<Project[]>> {
    return this.http.get<ApiEnvelope<Project[]>>(`${this.baseUrl}/templates`);
  }

  createProject(payload: Partial<Project>): Observable<ApiEnvelope<Project>> {
    return this.http.post<ApiEnvelope<Project>>(this.baseUrl, payload);
  }

  updateProject(projectId: string, payload: Partial<Project>): Observable<ApiEnvelope<Project>> {
    return this.http.put<ApiEnvelope<Project>>(`${this.baseUrl}/${projectId}`, payload);
  }

  instantiateTemplate(templateId: string, payload: Partial<Project>): Observable<ApiEnvelope<Project>> {
    return this.http.post<ApiEnvelope<Project>>(`${this.baseUrl}/templates/${templateId}/instantiate`, payload);
  }

  getProjectTree(projectId: string): Observable<
    ApiEnvelope<{
      project: Project;
      nodes: WbsNode[];
      dependencies: TaskDependency[];
      baselines: ProjectBaseline[];
    }>
  > {
    return this.http.get<
      ApiEnvelope<{
        project: Project;
        nodes: WbsNode[];
        dependencies: TaskDependency[];
        baselines: ProjectBaseline[];
      }>
    >(`${this.baseUrl}/${projectId}`);
  }

  createWbsNode(projectId: string, payload: Partial<WbsNode>): Observable<ApiEnvelope<WbsNode>> {
    return this.http.post<ApiEnvelope<WbsNode>>(`${this.baseUrl}/${projectId}/wbs-nodes`, payload);
  }

  updateWbsNode(projectId: string, nodeId: string, payload: Partial<WbsNode>): Observable<ApiEnvelope<WbsNode>> {
    return this.http.put<ApiEnvelope<WbsNode>>(`${this.baseUrl}/${projectId}/wbs-nodes/${nodeId}`, payload);
  }

  moveWbsNode(
    projectId: string,
    nodeId: string,
    parentNodeId: string | null,
    sortOrder: number,
  ): Observable<ApiEnvelope<WbsNode>> {
    return this.http.post<ApiEnvelope<WbsNode>>(`${this.baseUrl}/${projectId}/wbs-nodes/${nodeId}/move`, {
      parent_node_id: parentNodeId,
      sort_order: sortOrder,
    });
  }

  deleteWbsNode(projectId: string, nodeId: string): Observable<ApiEnvelope<null>> {
    return this.http.delete<ApiEnvelope<null>>(`${this.baseUrl}/${projectId}/wbs-nodes/${nodeId}`);
  }

  linkDependency(
    projectId: string,
    predecessorNodeId: string,
    successorNodeId: string,
    dependencyType: DependencyType = 'FS',
    lagDays = 0,
  ): Observable<ApiEnvelope<TaskDependency>> {
    return this.http.post<ApiEnvelope<TaskDependency>>(`${this.baseUrl}/${projectId}/dependencies`, {
      predecessor_node_id: predecessorNodeId,
      successor_node_id: successorNodeId,
      dependency_type: dependencyType,
      lag_days: lagDays,
    });
  }

  unlinkDependency(projectId: string, dependencyId: string): Observable<ApiEnvelope<null>> {
    return this.http.delete<ApiEnvelope<null>>(`${this.baseUrl}/${projectId}/dependencies/${dependencyId}`);
  }

  recalculateCpm(projectId: string): Observable<ApiEnvelope<null>> {
    return this.http.post<ApiEnvelope<null>>(`${this.baseUrl}/${projectId}/recalculate-cpm`, {});
  }

  captureBaseline(projectId: string, name: string): Observable<ApiEnvelope<ProjectBaseline>> {
    return this.http.post<ApiEnvelope<ProjectBaseline>>(`${this.baseUrl}/${projectId}/baselines`, { name });
  }

  getBaselineVariance(projectId: string, baselineId: string): Observable<ApiEnvelope<BaselineVarianceResult>> {
    return this.http.get<ApiEnvelope<BaselineVarianceResult>>(
      `${this.baseUrl}/${projectId}/baselines/${baselineId}/variance`,
    );
  }
}
