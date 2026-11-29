import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CUT_JOB_STATUSES,
  CUT_OPTIMIZATION_TYPES,
  CutJob,
  CutJobStatus,
  CutOptimizationType,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { CuttingJobsStore, CuttingLookupStore } from './cutting.stores';
import {
  blankJob,
  CutFeedback,
  feedbackOf,
  isJobEditable,
  isJobValid,
  JobDraft,
  jobPayload,
  jobStatusColor,
  percent,
} from './cutting.util';

/**
 * Cutting jobs: the optimization sessions with their type, material group, status and yield, a filter, and the creation of a new job that
 * opens straight in the planner workspace.
 */
@Component({
  selector: 'app-cutting-jobs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [CuttingJobsStore],
  styleUrl: './cutting.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CUTTING_JOBS' | translate"
      [subtitle]="'CUTTING.UI.jobs.subtitle' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-job"
        (click)="openNew()"
      >
        {{ 'CUTTING.UI.jobs.new' | translate }}
      </button>
    </app-page-header>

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
        [nzMessage]="f.text ?? (f.key | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field grow" for="cut-search">
        <span>{{ 'CUTTING.UI.filter.search' | translate }}</span>
        <input
          nz-input
          id="cut-search"
          data-test="search"
          [ngModel]="search()"
          (ngModelChange)="search.set($event)"
          (keydown.enter)="reload()"
        />
      </label>
      <label class="field" for="cut-status">
        <span>{{ 'CUTTING.UI.column.status' | translate }}</span>
        <nz-select
          nzAllowClear
          nzId="cut-status"
          [nzPlaceHolder]="'CUTTING.UI.filter.all' | translate"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null); reload()"
        >
          @for (value of statuses; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'CUTTING.V.' + value | translate"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field" for="cut-type">
        <span>{{ 'CUTTING.UI.field.optimization_type' | translate }}</span>
        <nz-select
          nzAllowClear
          nzId="cut-type"
          [nzPlaceHolder]="'CUTTING.UI.filter.all' | translate"
          [ngModel]="type()"
          (ngModelChange)="type.set($event ?? null); reload()"
        >
          @for (value of types; track value) {
            <nz-option [nzValue]="value" [nzLabel]="'CUTTING.V.' + value | translate"></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button type="button" data-test="search-go" (click)="reload()">
        {{ 'CUTTING.UI.action.search' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        #table
        [nzData]="store.items()"
        [nzShowPagination]="false"
        [nzFrontPagination]="false"
        nzSize="small"
      >
        <thead>
          <tr>
            <th>{{ 'CUTTING.UI.column.code' | translate }}</th>
            <th>{{ 'CUTTING.UI.column.name' | translate }}</th>
            <th>{{ 'CUTTING.UI.field.optimization_type' | translate }}</th>
            <th>{{ 'CUTTING.UI.field.material' | translate }}</th>
            <th>{{ 'CUTTING.UI.column.status' | translate }}</th>
            <th>{{ 'CUTTING.UI.kpi.yield' | translate }}</th>
            <th>{{ 'CUTTING.UI.kpi.stock_used' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (job of table.data; track job.id) {
            <tr data-test="job-row">
              <td>
                <a [routerLink]="['/cutting', job.id]">{{ job.job_code }}</a>
              </td>
              <td>
                {{ job.name }}
                @if (job.simulation) {
                  <nz-tag nzColor="purple">{{ 'CUTTING.UI.jobs.simulation' | translate }}</nz-tag>
                }
              </td>
              <td>{{ 'CUTTING.V.' + job.optimization_type | translate }}</td>
              <td>
                {{ job.material }}
                @if (job.thickness_mm > 0) {
                  · {{ job.thickness_mm }} mm
                }
              </td>
              <td>
                <nz-tag [nzColor]="statusColor(job.status)">{{
                  'CUTTING.V.' + job.status | translate
                }}</nz-tag>
              </td>
              <td>{{ job.status === 'Draft' ? '—' : pct(job.metrics.yield_percent) }}</td>
              <td>{{ job.metrics.total_stock_used }} + {{ job.metrics.existing_remnants_used }}</td>
              <td>
                <a nz-button nzSize="small" [routerLink]="['/cutting', job.id]">{{
                  'CUTTING.UI.action.open' | translate
                }}</a>
                @if (editable(job)) {
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    data-test="job-delete"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'CUTTING.UI.confirm.delete' | translate"
                    (nzOnConfirm)="remove(job)"
                  >
                    {{ 'CUTTING.UI.action.delete' | translate }}
                  </button>
                }
              </td>
            </tr>
          } @empty {
            <tr>
              <td colspan="8" class="hint">{{ 'CUTTING.UI.jobs.empty' | translate }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'CUTTING.UI.jobs.new' | translate"
      [nzOkText]="'CUTTING.UI.action.create' | translate"
      [nzCancelText]="'CUTTING.UI.action.cancel' | translate"
      [nzOkDisabled]="!valid() || saving()"
      [nzOkLoading]="saving()"
      (nzOnOk)="create()"
      (nzOnCancel)="open.set(false)"
    >
      <ng-container *nzModalContent>
        @if (dialogError(); as f) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate)"
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field wide" for="cut-name">
            <span>{{ 'CUTTING.UI.column.name' | translate }} *</span>
            <input
              nz-input
              id="cut-name"
              data-test="job-name"
              [ngModel]="draft().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>
          <label class="field" for="cut-new-type">
            <span>{{ 'CUTTING.UI.field.optimization_type' | translate }}</span>
            <nz-select
              nzId="cut-new-type"
              [ngModel]="draft().optimization_type"
              (ngModelChange)="patch({ optimization_type: $event })"
            >
              @for (value of types; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'CUTTING.V.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="cut-material">
            <span>{{ 'CUTTING.UI.field.material' | translate }} *</span>
            <input
              nz-input
              id="cut-material"
              data-test="job-material"
              list="cut-materials"
              [ngModel]="draft().material"
              (ngModelChange)="patch({ material: $event })"
            />
            <datalist id="cut-materials">
              @for (material of lookup.materials(); track material) {
                <option [value]="material"></option>
              }
            </datalist>
          </label>
          <label class="field" for="cut-alloy">
            <span>{{ 'CUTTING.UI.field.alloy' | translate }}</span>
            <input
              nz-input
              id="cut-alloy"
              [ngModel]="draft().alloy"
              (ngModelChange)="patch({ alloy: $event })"
            />
          </label>
          <label class="field" for="cut-thickness">
            <span>{{ 'CUTTING.UI.field.thickness_mm' | translate }}</span>
            <nz-input-number
              nzId="cut-thickness"
              [nzMin]="0"
              [ngModel]="draft().thickness_mm"
              (ngModelChange)="patch({ thickness_mm: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="cut-finish">
            <span>{{ 'CUTTING.UI.field.finish' | translate }}</span>
            <input
              nz-input
              id="cut-finish"
              [ngModel]="draft().finish"
              (ngModelChange)="patch({ finish: $event })"
            />
          </label>
          <label class="field" for="cut-color">
            <span>{{ 'CUTTING.UI.field.color' | translate }}</span>
            <input
              nz-input
              id="cut-color"
              [ngModel]="draft().color"
              (ngModelChange)="patch({ color: $event })"
            />
          </label>
          <div class="switch-row wide">
            <nz-switch
              [ngModel]="draft().simulation"
              (ngModelChange)="patch({ simulation: $event })"
              data-test="job-simulation"
            ></nz-switch>
            <span>{{ 'CUTTING.UI.jobs.simulation_hint' | translate }}</span>
          </div>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class CuttingJobsComponent implements OnInit {
  protected readonly store = inject(CuttingJobsStore);
  protected readonly lookup = inject(CuttingLookupStore);
  private readonly router = inject(Router);

  protected readonly statuses: readonly CutJobStatus[] = CUT_JOB_STATUSES;
  protected readonly types: readonly CutOptimizationType[] = CUT_OPTIMIZATION_TYPES;
  protected readonly search = signal('');
  protected readonly status = signal<CutJobStatus | null>(null);
  protected readonly type = signal<CutOptimizationType | null>(null);
  protected readonly open = signal(false);
  protected readonly saving = signal(false);
  protected readonly draft = signal<JobDraft>(blankJob());
  protected readonly feedback = signal<CutFeedback | null>(null);
  protected readonly dialogError = signal<CutFeedback | null>(null);
  protected readonly valid = computed(() => isJobValid(this.draft()));

  protected readonly statusColor = jobStatusColor;
  protected readonly editable = (job: CutJob): boolean => isJobEditable(job);
  protected readonly pct = percent;

  ngOnInit(): void {
    void this.lookup.load();
    void this.reload();
  }

  protected reload(): Promise<void> {
    return this.store.load({
      search: this.search().trim() || undefined,
      status: this.status() ?? undefined,
      optimization_type: this.type() ?? undefined,
    });
  }

  protected openNew(): void {
    this.draft.set(blankJob());
    this.dialogError.set(null);
    this.open.set(true);
  }

  protected patch(change: Partial<JobDraft>): void {
    this.draft.update((current) => ({ ...current, ...change }));
  }

  protected async create(): Promise<void> {
    this.saving.set(true);
    const result = await this.store.create(jobPayload(this.draft()));
    this.saving.set(false);

    if (!result.ok || result.id === null) {
      this.dialogError.set(feedbackOf(result, ''));
      return;
    }

    this.open.set(false);
    await this.router.navigate(['/cutting', result.id]);
  }

  protected async remove(job: CutJob): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.remove(job.id), 'CUTTING.UI.jobs.deleted'));
  }
}
