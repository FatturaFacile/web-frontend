import { CdkDragDrop, DragDropModule } from '@angular/cdk/drag-drop';
import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@shared/pipes/translate.pipe';
import { GanttZoomLevel, KanbanStatus, WbsNode } from '@domain/models/project-portfolio.model';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProjectPortfolioStore } from '../state/project-portfolio.store';

@Component({
  selector: 'app-project-workspace',
  imports: [
    DecimalPipe,
    DragDropModule,
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  template: `
    <div class="workspace-page">
      @if (store.activeProject(); as project) {
        <div class="workspace-header">
          <div>
            <h2>{{ project.project_code }} — {{ project.name }}</h2>
            @if (project.cup_code || project.cig_code) {
              <div class="pa-tags">
                @if (project.cup_code) {
                  <nz-tag nzColor="blue">CUP: {{ project.cup_code }}</nz-tag>
                }
                @if (project.cig_code) {
                  <nz-tag nzColor="purple">CIG: {{ project.cig_code }}</nz-tag>
                }
              </div>
            }
          </div>
          <div class="toolbar-actions">
            <button nz-button (click)="addPhase()">{{ 'projects.actions.addPhase' | translate }}</button>
            <button nz-button (click)="addTask()">{{ 'projects.actions.addChild' | translate }}</button>
            <button nz-button (click)="addMilestone()">{{ 'projects.actions.addMilestone' | translate }}</button>
            <button nz-button (click)="recalculateCpm()">{{ 'projects.actions.recalculateCpm' | translate }}</button>
            <button nz-button nzType="primary" (click)="captureBaseline()">
              {{ 'projects.actions.saveBaseline' | translate }}
            </button>
          </div>
        </div>

        <nz-tabs>
          <nz-tab [nzTitle]="'projects.tabs.gantt' | translate">
            <div class="gantt-toolbar">
              <div class="zoom-controls">
                <label for="zoom-select">{{ 'projects.zoom.week' | translate }}</label>
                <nz-select
                  nzId="zoom-select"
                  [ngModel]="store.zoomLevel()"
                  (ngModelChange)="onZoomChange($event)"
                >
                  <nz-option nzValue="day" [nzLabel]="'projects.zoom.day' | translate"></nz-option>
                  <nz-option nzValue="week" [nzLabel]="'projects.zoom.week' | translate"></nz-option>
                  <nz-option nzValue="month" [nzLabel]="'projects.zoom.month' | translate"></nz-option>
                  <nz-option nzValue="quarter" [nzLabel]="'projects.zoom.quarter' | translate"></nz-option>
                </nz-select>
              </div>
              <div class="critical-toggle">
                <label for="critical-only-switch">{{ 'projects.wbs.criticalOnly' | translate }}</label>
                <nz-switch
                  id="critical-only-switch"
                  [ngModel]="store.criticalPathOnly()"
                  (ngModelChange)="store.toggleCriticalPathOnly()"
                ></nz-switch>
              </div>
            </div>

            <div class="split-pane">
              <div class="wbs-pane">
                <table class="wbs-table">
                  <thead>
                    <tr>
                      <th>{{ 'projects.wbs.code' | translate }}</th>
                      <th>{{ 'projects.wbs.title' | translate }}</th>
                      <th>{{ 'projects.wbs.duration' | translate }}</th>
                      <th>{{ 'projects.wbs.float' | translate }}</th>
                      <th>%</th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (node of store.visibleNodes(); track node.id) {
                      <tr [class.critical-row]="node.is_critical">
                        <td>
                          <button
                            type="button"
                            class="collapse-btn"
                            (click)="store.toggleCollapseNode(node.id)"
                          >
                            {{ node.wbs_code }}
                          </button>
                        </td>
                        <td>
                          <input
                            nz-input
                            nzSize="small"
                            [ngModel]="node.title"
                            (blur)="updateNodeTitle(node, $any($event.target).value)"
                          />
                        </td>
                        <td>{{ node.duration_days }}</td>
                        <td>{{ node.total_float_days }}d</td>
                        <td>{{ node.percent_complete | number: '1.0-0' }}%</td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>

              <div class="gantt-pane">
                <div class="gantt-canvas">
                  <svg class="dependency-overlay" [attr.height]="store.visibleNodes().length * 38 + 40" width="100%">
                    @for (dep of store.dependencies(); track dep.id) {
                      <line
                        [attr.x1]="getNodeEndPx(dep.predecessor_node_id)"
                        [attr.y1]="getNodeRowY(dep.predecessor_node_id)"
                        [attr.x2]="getNodeStartPx(dep.successor_node_id)"
                        [attr.y2]="getNodeRowY(dep.successor_node_id)"
                        stroke="#1890ff"
                        stroke-width="1.5"
                        stroke-dasharray="3,2"
                      />
                    }
                  </svg>

                  @for (node of store.visibleNodes(); track node.id) {
                    <div class="gantt-row">
                      @if (node.node_type === 'Milestone') {
                        <div
                          class="gantt-milestone"
                          [class.critical-bar]="node.is_critical"
                          [style.left.px]="node.early_start * dayWidthPx()"
                          [title]="node.title"
                        ></div>
                      } @else {
                        <div
                          class="gantt-bar"
                          [class.critical-bar]="node.is_critical"
                          [class.phase-bar]="node.node_type === 'Phase'"
                          [style.left.px]="node.early_start * dayWidthPx()"
                          [style.width.px]="Math.max(18, node.duration_days * dayWidthPx())"
                        >
                          <div class="gantt-progress" [style.width.%]="node.percent_complete"></div>
                          <span class="gantt-label">{{ node.title }}</span>
                        </div>
                      }
                    </div>
                  }
                </div>
              </div>
            </div>
          </nz-tab>

          <nz-tab [nzTitle]="'projects.tabs.baseline' | translate" (nzSelect)="loadVariance()">
            @if (store.baselineVariance(); as variance) {
              <nz-table [nzData]="variance.rows" nzSize="small">
                <thead>
                  <tr>
                    <th>{{ 'projects.wbs.code' | translate }}</th>
                    <th>{{ 'projects.wbs.title' | translate }}</th>
                    <th>Baseline End</th>
                    <th>Current End</th>
                    <th>Schedule Var (d)</th>
                    <th>Hours Var</th>
                    <th>Cost Var</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of variance.rows; track row.node_id) {
                    <tr>
                      <td>{{ row.wbs_code }}</td>
                      <td>{{ row.title }}</td>
                      <td>{{ row.baseline_end_date ?? '-' }}</td>
                      <td>{{ row.current_end_date ?? '-' }}</td>
                      <td>{{ row.schedule_variance_days }}</td>
                      <td>{{ row.hours_variance }}</td>
                      <td>{{ row.cost_variance }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            }
          </nz-tab>

          <nz-tab [nzTitle]="'projects.tabs.kanban' | translate">
            <div class="kanban-board" cdkDropListGroup>
              @for (col of kanbanColumns; track col) {
                <div
                  class="kanban-column"
                  cdkDropList
                  [cdkDropListData]="nodesByKanban(col)"
                  (cdkDropListDropped)="onKanbanDrop($event, col)"
                >
                  <h4>{{ ('projects.kanban.' + col) | translate }}</h4>
                  @for (item of nodesByKanban(col); track item.id) {
                    <nz-card class="kanban-card" cdkDrag [cdkDragData]="item" nzSize="small">
                      <strong>{{ item.wbs_code }}</strong> {{ item.title }}
                      <div class="kanban-meta">{{ item.percent_complete }}%</div>
                    </nz-card>
                  }
                </div>
              }
            </div>
          </nz-tab>
        </nz-tabs>
      }
    </div>
  `,
  styles: [
    `
      .workspace-page {
        padding: 20px;
      }
      .workspace-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 16px;
      }
      .toolbar-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }
      .gantt-toolbar {
        display: flex;
        gap: 24px;
        align-items: center;
        margin-bottom: 12px;
      }
      .split-pane {
        display: grid;
        grid-template-columns: 460px 1fr;
        border: 1px solid #d9d9d9;
        border-radius: 6px;
        overflow: hidden;
      }
      .wbs-pane {
        border-right: 1px solid #d9d9d9;
        overflow-x: auto;
      }
      .wbs-table {
        width: 100%;
        border-collapse: collapse;
      }
      .wbs-table th,
      .wbs-table td {
        padding: 6px 8px;
        border-bottom: 1px solid #f0f0f0;
        height: 38px;
      }
      .critical-row {
        background-color: #fff1f0;
      }
      .collapse-btn {
        background: none;
        border: none;
        cursor: pointer;
        font-weight: 600;
      }
      .gantt-pane {
        position: relative;
        overflow-x: auto;
        background: #fafafa;
      }
      .gantt-canvas {
        position: relative;
        min-width: 900px;
        padding-top: 38px;
      }
      .dependency-overlay {
        position: absolute;
        top: 0;
        left: 0;
        pointer-events: none;
      }
      .gantt-row {
        position: relative;
        height: 38px;
        border-bottom: 1px solid #f0f0f0;
      }
      .gantt-bar {
        position: absolute;
        top: 8px;
        height: 22px;
        background: #1890ff;
        border-radius: 4px;
        color: #fff;
        font-size: 11px;
        overflow: hidden;
        display: flex;
        align-items: center;
        padding: 0 6px;
      }
      .gantt-bar.phase-bar {
        background: #531dab;
      }
      .gantt-bar.critical-bar {
        background: #cf1322;
      }
      .gantt-progress {
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        background: rgba(255, 255, 255, 0.28);
      }
      .gantt-label {
        position: relative;
        z-index: 1;
        white-space: nowrap;
      }
      .gantt-milestone {
        position: absolute;
        top: 11px;
        width: 14px;
        height: 14px;
        background: #fa8c16;
        transform: rotate(45deg);
      }
      .gantt-milestone.critical-bar {
        background: #cf1322;
      }
      .kanban-board {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 16px;
      }
      .kanban-column {
        background: #f5f5f5;
        padding: 12px;
        border-radius: 6px;
        min-height: 360px;
      }
      .kanban-card {
        margin-bottom: 8px;
        cursor: grab;
      }
      .kanban-meta {
        font-size: 12px;
        color: #8c8c8c;
      }
    `,
  ],
})
export class ProjectWorkspaceComponent implements OnInit {
  readonly store = inject(ProjectPortfolioStore);
  private readonly route = inject(ActivatedRoute);
  readonly Math = Math;

  readonly projectId = signal('');
  readonly kanbanColumns: KanbanStatus[] = ['todo', 'in_progress', 'review', 'done'];

  readonly dayWidthPx = computed(() => {
    switch (this.store.zoomLevel()) {
      case 'day':
        return 32;
      case 'week':
        return 18;
      case 'month':
        return 10;
      case 'quarter':
        return 5;
    }
  });

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.projectId.set(id);
    if (id) {
      void this.store.loadProjectTree(id);
    }
  }

  onZoomChange(level: GanttZoomLevel): void {
    this.store.setZoomLevel(level);
  }

  async addPhase(): Promise<void> {
    await this.store.addWbsNode(this.projectId(), {
      title: 'New Phase',
      node_type: 'Phase',
      duration_days: 5,
    });
  }

  async addTask(): Promise<void> {
    await this.store.addWbsNode(this.projectId(), {
      title: 'New Work Package',
      node_type: 'WorkPackage',
      duration_days: 3,
    });
  }

  async addMilestone(): Promise<void> {
    await this.store.addWbsNode(this.projectId(), {
      title: 'Milestone',
      node_type: 'Milestone',
      duration_days: 0,
    });
  }

  async updateNodeTitle(node: WbsNode, title: string): Promise<void> {
    if (title && title !== node.title) {
      await this.store.updateWbsNode(this.projectId(), node.id, { title });
    }
  }

  async recalculateCpm(): Promise<void> {
    await this.store.recalculateCpm(this.projectId());
  }

  async captureBaseline(): Promise<void> {
    const nextNum = this.store.baselines().length + 1;
    await this.store.captureBaseline(this.projectId(), `Baseline ${nextNum}`);
  }

  async loadVariance(): Promise<void> {
    const baselineId = this.store.selectedBaselineId();
    if (baselineId) {
      await this.store.loadBaselineVariance(this.projectId(), baselineId);
    }
  }

  nodesByKanban(status: KanbanStatus): WbsNode[] {
    return this.store.nodes().filter((n) => n.kanban_status === status);
  }

  async onKanbanDrop(event: CdkDragDrop<WbsNode[]>, targetStatus: KanbanStatus): Promise<void> {
    const node = event.item.data as WbsNode | undefined;
    if (node && node.kanban_status !== targetStatus) {
      await this.store.updateKanbanStatus(this.projectId(), node.id, targetStatus);
    }
  }

  getNodeStartPx(nodeId: string): number {
    const node = this.store.visibleNodes().find((n) => n.id === nodeId);
    return (node?.early_start ?? 0) * this.dayWidthPx();
  }

  getNodeEndPx(nodeId: string): number {
    const node = this.store.visibleNodes().find((n) => n.id === nodeId);
    return (node?.early_finish ?? 0) * this.dayWidthPx();
  }

  getNodeRowY(nodeId: string): number {
    const idx = this.store.visibleNodes().findIndex((n) => n.id === nodeId);
    return (idx >= 0 ? idx : 0) * 38 + 57;
  }
}
