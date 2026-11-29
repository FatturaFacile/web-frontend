import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CutDemandPayload,
  CutExportFormat,
  CutImportSource,
  CutJobParameters,
  CutLabel,
  CutPattern,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CuttingDemandPanelComponent } from './cutting-demand-panel.component';
import { CuttingExecutionPanelComponent } from './cutting-execution-panel.component';
import { CuttingKpiStripComponent } from './cutting-kpi-strip.component';
import { CuttingParamsPanelComponent } from './cutting-params-panel.component';
import { CuttingPatternViewerComponent } from './cutting-pattern-viewer.component';
import { CuttingWorkspaceStore } from './cutting.stores';
import {
  CutFeedback,
  CutOutcome,
  executionColor,
  feedbackOf,
  isLinear,
  jobStatusColor,
  percent,
} from './cutting.util';

/**
 * Planner workspace of one cutting job: the KPI strip, the technological parameters drawer, the demand (manual entry and batch import from
 * production orders / quotes), the solved patterns drawn to scale with the interactive viewer, and the shop-floor execution with the CNC exports.
 */
@Component({
  selector: 'app-cutting-workspace',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CuttingDemandPanelComponent,
    CuttingExecutionPanelComponent,
    CuttingKpiStripComponent,
    CuttingParamsPanelComponent,
    CuttingPatternViewerComponent,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [CuttingWorkspaceStore],
  styleUrl: './cutting.scss',
  template: `
    @if (store.job(); as job) {
      <app-page-header [title]="job.job_code + ' — ' + job.name" [subtitle]="subtitle()">
        <a nz-button header-actions [routerLink]="['/cutting']">{{
          'CUTTING.UI.action.back' | translate
        }}</a>
        <button
          nz-button
          header-actions
          type="button"
          data-test="open-params"
          (click)="paramsOpen.set(true)"
        >
          {{ 'CUTTING.UI.workspace.parameters' | translate }}
        </button>
        <button
          nz-button
          header-actions
          type="button"
          data-test="simulate"
          [disabled]="!store.editable() || store.solving()"
          (click)="solve(true)"
        >
          {{ 'CUTTING.UI.workspace.simulate' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          header-actions
          type="button"
          data-test="solve"
          [disabled]="!store.editable() || store.solving()"
          [nzLoading]="store.solving()"
          (click)="solve(false)"
        >
          {{ 'CUTTING.UI.workspace.solve' | translate }}
        </button>
        @if (store.editable() || job.status === 'PartiallyExecuted') {
          <button
            nz-button
            nzDanger
            header-actions
            type="button"
            data-test="cancel-job"
            nz-popconfirm
            [nzPopconfirmTitle]="'CUTTING.UI.confirm.cancel' | translate"
            (nzOnConfirm)="cancel()"
          >
            {{ 'CUTTING.UI.action.cancel_job' | translate }}
          </button>
        }
      </app-page-header>

      <div class="toolbar">
        <nz-tag [nzColor]="statusColor(job.status)" data-test="job-status">{{
          'CUTTING.V.' + job.status | translate
        }}</nz-tag>
        <nz-tag>{{ 'CUTTING.V.' + job.optimization_type | translate }}</nz-tag>
        <nz-tag
          >{{ job.material }}
          @if (job.thickness_mm > 0) {
            · {{ job.thickness_mm }} mm
          }
        </nz-tag>
        @if (job.simulation) {
          <nz-tag nzColor="purple" data-test="simulation-tag">{{
            'CUTTING.UI.jobs.simulation' | translate
          }}</nz-tag>
        }
        @for (reference of job.source_references; track reference) {
          <nz-tag nzColor="geekblue">{{ reference }}</nz-tag>
        }
      </div>
    }

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.message ?? ('CUTTING.UI.error.unknown' | translate)"
      ></nz-alert>
    }
    @if (feedback(); as f) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        [nzType]="f.type"
        nzShowIcon
        nzCloseable
        [nzMessage]="f.text ?? (f.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.job(); as job) {
        <app-cutting-kpi-strip [job]="job"></app-cutting-kpi-strip>

        <nz-tabs [nzSelectedIndex]="tab()" (nzSelectedIndexChange)="tab.set($event)">
          <nz-tab [nzTitle]="'CUTTING.UI.tab.demand' | translate">
            <app-cutting-demand-panel
              [job]="job"
              [items]="store.items()"
              [editable]="store.editable()"
              [busy]="busy()"
              (added)="addItems($event)"
              (imported)="importSources($event)"
              (removed)="removeItem($event)"
            ></app-cutting-demand-panel>
          </nz-tab>

          <nz-tab [nzTitle]="'CUTTING.UI.tab.patterns' | translate">
            @if (store.patterns().length === 0) {
              <p class="hint" data-test="no-patterns">
                {{ 'CUTTING.UI.workspace.no_patterns' | translate }}
              </p>
            } @else {
              <div class="workspace-layout">
                <nav class="pattern-list" [attr.aria-label]="'CUTTING.UI.tab.patterns' | translate">
                  @for (pattern of store.patterns(); track pattern.id) {
                    <button
                      type="button"
                      data-test="pattern-item"
                      [class.active]="pattern.id === selected()?.id"
                      [attr.aria-current]="pattern.id === selected()?.id"
                      (click)="selectedId.set(pattern.id)"
                    >
                      <strong
                        >#{{ pattern.sequence }} ·
                        {{ 'CUTTING.V.' + pattern.stock_source | translate }}</strong
                      >
                      <small
                        >{{ pct(pattern.yield_percent) }} · {{ pattern.placements?.length ?? 0 }}
                        {{ 'CUTTING.UI.demand.pieces' | translate }}</small
                      >
                      <nz-tag [nzColor]="execColor(pattern)">{{
                        'CUTTING.V.' + pattern.execution_status | translate
                      }}</nz-tag>
                    </button>
                  }
                </nav>
                <div>
                  @if (selected(); as pattern) {
                    <app-cutting-pattern-viewer
                      [pattern]="pattern"
                      [linear]="linear()"
                      [parameters]="job.parameters"
                    ></app-cutting-pattern-viewer>
                    <app-cutting-execution-panel
                      [pattern]="pattern"
                      [executable]="store.executable()"
                      [busy]="busy()"
                      [labels]="labels()"
                      (exported)="download($event)"
                      (stepConfirmed)="confirmStep(pattern, $event)"
                      (patternConfirmed)="confirmPattern(pattern, $event)"
                    ></app-cutting-execution-panel>
                  }
                </div>
              </div>
            }
          </nz-tab>
        </nz-tabs>

        <nz-drawer
          [nzVisible]="paramsOpen()"
          nzPlacement="right"
          nzWidth="420"
          [nzTitle]="'CUTTING.UI.workspace.parameters' | translate"
          (nzOnClose)="paramsOpen.set(false)"
        >
          <ng-container *nzDrawerContent>
            <app-cutting-params-panel
              [job]="job"
              [disabled]="!store.editable()"
              [busy]="busy()"
              (saved)="saveParameters($event)"
            ></app-cutting-params-panel>
          </ng-container>
        </nz-drawer>
      }
    </nz-spin>
  `,
})
export class CuttingWorkspaceComponent implements OnInit {
  protected readonly store = inject(CuttingWorkspaceStore);
  private readonly route = inject(ActivatedRoute);

  protected readonly tab = signal(0);
  protected readonly paramsOpen = signal(false);
  protected readonly busy = signal(false);
  protected readonly feedback = signal<CutFeedback | null>(null);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly labels = signal<readonly CutLabel[]>([]);

  protected readonly linear = computed(() => {
    const job = this.store.job();
    return job ? isLinear(job.optimization_type) : true;
  });
  protected readonly selected = computed<CutPattern | null>(() => {
    const patterns = this.store.patterns();
    return patterns.find((pattern) => pattern.id === this.selectedId()) ?? patterns[0] ?? null;
  });
  protected readonly subtitle = computed(() => {
    const job = this.store.job();
    return job ? `${this.store.allocatedCount()} / ${this.store.pieceCount()}` : '';
  });

  protected readonly statusColor = jobStatusColor;
  protected readonly execColor = (pattern: CutPattern): string =>
    executionColor(pattern.execution_status);
  protected readonly pct = percent;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      void this.store.open(id);
    }
  }

  private async run(work: () => Promise<CutOutcome>, successKey: string): Promise<CutOutcome> {
    this.busy.set(true);
    const outcome = await work();
    this.busy.set(false);
    this.feedback.set(feedbackOf(outcome, successKey));
    return outcome;
  }

  protected async solve(simulate: boolean): Promise<void> {
    const outcome = await this.run(
      () => this.store.solve({ simulate: simulate || undefined }),
      'CUTTING.UI.workspace.solved',
    );
    if (outcome.ok) {
      this.selectedId.set(null);
      this.labels.set([]);
      this.tab.set(1);
    }
  }

  protected cancel(): Promise<CutOutcome> {
    return this.run(() => this.store.cancel(), 'CUTTING.UI.jobs.cancelled');
  }

  protected addItems(items: CutDemandPayload[]): Promise<CutOutcome> {
    return this.run(() => this.store.addItems(items), 'CUTTING.UI.demand.saved');
  }

  protected importSources(sources: CutImportSource[]): Promise<CutOutcome> {
    return this.run(() => this.store.importSources(sources), 'CUTTING.UI.demand.imported');
  }

  protected removeItem(id: string): Promise<CutOutcome> {
    return this.run(() => this.store.removeItem(id), 'CUTTING.UI.demand.deleted');
  }

  protected async saveParameters(parameters: CutJobParameters): Promise<void> {
    const job = this.store.job();
    if (!job) {
      return;
    }
    const outcome = await this.run(
      () => this.store.saveSettings({ name: job.name, material: job.material, ...parameters }),
      'CUTTING.UI.workspace.parameters_saved',
    );
    if (outcome.ok) {
      this.paramsOpen.set(false);
    }
  }

  protected download(format: CutExportFormat): Promise<CutOutcome> {
    return this.run(() => this.store.download(format), 'CUTTING.UI.export.done');
  }

  protected async confirmStep(pattern: CutPattern, step: number): Promise<void> {
    this.busy.set(true);
    const result = await this.store.confirmStep(pattern.id, step);
    this.busy.set(false);
    this.feedback.set(feedbackOf(result, 'CUTTING.UI.exec.step_confirmed'));
    if (result.ok) {
      this.labels.set(result.labels);
    }
  }

  protected async confirmPattern(pattern: CutPattern, location: string | null): Promise<void> {
    this.busy.set(true);
    const result = await this.store.confirmPattern(
      pattern.id,
      location && location.trim() !== '' ? location.trim() : null,
    );
    this.busy.set(false);
    this.feedback.set(feedbackOf(result, 'CUTTING.UI.exec.pattern_executed'));
    if (result.ok && result.result) {
      this.labels.set(result.result.piece_labels);
    }
  }
}
