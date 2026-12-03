import { computed, inject } from '@angular/core';
import { signalStore, withComputed, withMethods, withState, patchState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import { ProjectPortfolioRepository } from '@data-access/repositories/project-portfolio.repository';
import {
  BaselineVarianceResult,
  DependencyType,
  GanttZoomLevel,
  KanbanStatus,
  PortfolioKpis,
  Project,
  ProjectBaseline,
  TaskDependency,
  WbsNode,
} from '@domain/models/project-portfolio.model';

export interface ProjectPortfolioState {
  kpis: PortfolioKpis;
  projects: Project[];
  templates: Project[];
  activeProject: Project | null;
  nodes: WbsNode[];
  dependencies: TaskDependency[];
  baselines: ProjectBaseline[];
  selectedBaselineId: string | null;
  baselineVariance: BaselineVarianceResult | null;
  zoomLevel: GanttZoomLevel;
  criticalPathOnly: boolean;
  collapsedNodeIds: string[];
  loading: boolean;
  error: string | null;
}

const initialState: ProjectPortfolioState = {
  kpis: {
    total_projects: 0,
    active_projects: 0,
    total_planned_revenue: 0,
    total_planned_cost: 0,
    total_actual_cost: 0,
    average_percent_complete: 0,
  },
  projects: [],
  templates: [],
  activeProject: null,
  nodes: [],
  dependencies: [],
  baselines: [],
  selectedBaselineId: null,
  baselineVariance: null,
  zoomLevel: 'week',
  criticalPathOnly: false,
  collapsedNodeIds: [],
  loading: false,
  error: null,
};

export const ProjectPortfolioStore = signalStore(
  { providedIn: 'root' },
  withState(initialState),
  withComputed((store) => ({
    visibleNodes: computed(() => {
      const all = store.nodes();
      const collapsed = new Set(store.collapsedNodeIds());
      const criticalOnly = store.criticalPathOnly();

      const hiddenIds = new Set<string>();
      for (const node of all) {
        if (node.parent_node_id && (collapsed.has(node.parent_node_id) || hiddenIds.has(node.parent_node_id))) {
          hiddenIds.add(node.id);
        }
      }

      return all.filter((n) => {
        if (hiddenIds.has(n.id)) return false;
        if (criticalOnly && !n.is_critical) return false;
        return true;
      });
    }),
    selectedBaseline: computed(() => {
      const id = store.selectedBaselineId();
      if (!id) return null;
      return store.baselines().find((b) => b.id === id) ?? null;
    }),
  })),
  withMethods((store, repo = inject(ProjectPortfolioRepository)) => ({
    async loadPortfolio(filters?: { status?: string; project_type?: string; search?: string }): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const res = await firstValueFrom(repo.getPortfolio(filters));
        patchState(store, {
          kpis: res.data.kpis,
          projects: res.data.projects,
          loading: false,
        });
      } catch (err) {
        patchState(store, {
          loading: false,
          error: err instanceof Error ? err.message : 'Failed to load portfolio',
        });
      }
    },

    async loadTemplates(): Promise<void> {
      const res = await firstValueFrom(repo.getTemplates());
      patchState(store, { templates: res.data });
    },

    async createProject(payload: Partial<Project>): Promise<Project> {
      const res = await firstValueFrom(repo.createProject(payload));
      patchState(store, { projects: [res.data, ...store.projects()] });
      return res.data;
    },

    async instantiateFromTemplate(templateId: string, payload: Partial<Project>): Promise<Project> {
      const res = await firstValueFrom(repo.instantiateTemplate(templateId, payload));
      patchState(store, { projects: [res.data, ...store.projects()] });
      return res.data;
    },

    async loadProjectTree(projectId: string): Promise<void> {
      patchState(store, { loading: true, error: null });
      try {
        const res = await firstValueFrom(repo.getProjectTree(projectId));
        patchState(store, {
          activeProject: res.data.project,
          nodes: res.data.nodes,
          dependencies: res.data.dependencies,
          baselines: res.data.baselines,
          selectedBaselineId: res.data.baselines[0]?.id ?? null,
          loading: false,
        });
      } catch (err) {
        patchState(store, {
          loading: false,
          error: err instanceof Error ? err.message : 'Failed to load project workspace',
        });
      }
    },

    async addWbsNode(projectId: string, payload: Partial<WbsNode>): Promise<void> {
      await firstValueFrom(repo.createWbsNode(projectId, payload));
      await this.loadProjectTree(projectId);
    },

    async updateWbsNode(projectId: string, nodeId: string, payload: Partial<WbsNode>): Promise<void> {
      await firstValueFrom(repo.updateWbsNode(projectId, nodeId, payload));
      await this.loadProjectTree(projectId);
    },

    async moveWbsNode(projectId: string, nodeId: string, parentNodeId: string | null, sortOrder: number): Promise<void> {
      await firstValueFrom(repo.moveWbsNode(projectId, nodeId, parentNodeId, sortOrder));
      await this.loadProjectTree(projectId);
    },

    async deleteWbsNode(projectId: string, nodeId: string): Promise<void> {
      await firstValueFrom(repo.deleteWbsNode(projectId, nodeId));
      await this.loadProjectTree(projectId);
    },

    async linkDependency(
      projectId: string,
      predecessorId: string,
      successorId: string,
      type: DependencyType = 'FS',
      lagDays = 0,
    ): Promise<void> {
      await firstValueFrom(repo.linkDependency(projectId, predecessorId, successorId, type, lagDays));
      await this.loadProjectTree(projectId);
    },

    async recalculateCpm(projectId: string): Promise<void> {
      await firstValueFrom(repo.recalculateCpm(projectId));
      await this.loadProjectTree(projectId);
    },

    async captureBaseline(projectId: string, name: string): Promise<void> {
      const res = await firstValueFrom(repo.captureBaseline(projectId, name));
      patchState(store, {
        baselines: [res.data, ...store.baselines()],
        selectedBaselineId: res.data.id,
      });
    },

    async loadBaselineVariance(projectId: string, baselineId: string): Promise<void> {
      const res = await firstValueFrom(repo.getBaselineVariance(projectId, baselineId));
      patchState(store, { baselineVariance: res.data, selectedBaselineId: baselineId });
    },

    async updateKanbanStatus(projectId: string, nodeId: string, status: KanbanStatus): Promise<void> {
      const percent = status === 'done' ? 100 : status === 'review' ? 80 : status === 'in_progress' ? 50 : 0;
      await firstValueFrom(repo.updateWbsNode(projectId, nodeId, { kanban_status: status, percent_complete: percent }));
      await this.loadProjectTree(projectId);
    },

    setZoomLevel(zoomLevel: GanttZoomLevel): void {
      patchState(store, { zoomLevel });
    },

    toggleCriticalPathOnly(): void {
      patchState(store, { criticalPathOnly: !store.criticalPathOnly() });
    },

    toggleCollapseNode(nodeId: string): void {
      const current = store.collapsedNodeIds();
      const next = current.includes(nodeId) ? current.filter((id) => id !== nodeId) : [...current, nodeId];
      patchState(store, { collapsedNodeIds: next });
    },
  })),
);
