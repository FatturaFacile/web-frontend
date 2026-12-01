import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  JOBCOST_COST_TIERS,
  JOBCOST_DRIVER_TYPES,
  JobCostAllocationApiService,
  JobCostJob,
  JobCostPool,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { JobCostWeightsEditorComponent } from './job-cost-weights-editor.component';
import { createPoolForm, poolFormValueOf } from './job-cost-pool-form';
import { JobCostPoolsStore } from './job-cost.stores';
import { isManualDriver, poolFormOf, poolPayloadOf, tierColor } from './job-cost.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

/**
 * Cost pool and allocation key configurator: the pools of the technical / industrial overhead (2nd margin) and of the general and administrative
 * overhead (3rd margin), their GL account and cost centre filters, the allocation key with its fallback, and the period weights of the manual keys.
 */
@Component({
  selector: 'app-job-cost-pools',
  imports: [
    JobCostWeightsEditorComponent,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  providers: [JobCostPoolsStore],
  styleUrl: './job-cost-allocation.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.JOBCOST_POOLS' | translate"
      [subtitle]="'JOBCOST.UI.pools_hint' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-pool"
        (click)="openNew()"
      >
        {{ 'JOBCOST.UI.new_pool' | translate }}
      </button>
    </app-page-header>

    @if (feedback(); as notice) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="notice.type"
        [nzMessage]="notice.text ?? (notice.key | translate)"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('JOBCOST.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="pools-table"
        [nzData]="store.items()"
        [nzShowPagination]="false"
        [nzNoResult]="'JOBCOST.UI.empty' | translate"
      >
        <thead>
          <tr>
            <th>{{ 'JOBCOST.UI.col_code' | translate }}</th>
            <th>{{ 'JOBCOST.UI.col_name' | translate }}</th>
            <th>{{ 'JOBCOST.UI.col_tier' | translate }}</th>
            <th>{{ 'JOBCOST.UI.col_driver' | translate }}</th>
            <th>{{ 'JOBCOST.UI.col_fallback' | translate }}</th>
            <th>{{ 'JOBCOST.UI.col_accounts' | translate }}</th>
            <th>{{ 'JOBCOST.UI.col_status' | translate }}</th>
            <th>{{ 'JOBCOST.UI.col_actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (pool of store.items(); track pool.id) {
            <tr>
              <td>{{ pool.code }}</td>
              <td>{{ pool.name }}</td>
              <td>
                <nz-tag [nzColor]="tierColor(pool.cost_tier)" data-test="tier-badge">
                  {{ 'JOBCOST.V.TIER.' + pool.cost_tier | translate }}
                </nz-tag>
              </td>
              <td>
                {{ 'JOBCOST.V.DRIVER.' + pool.driver_type | translate }}
                @if (pool.driver_is_manual) {
                  <nz-tag nzColor="orange">{{ 'JOBCOST.UI.manual' | translate }}</nz-tag>
                }
              </td>
              <td>
                @if (pool.fallback_driver_type; as fallback) {
                  {{ 'JOBCOST.V.DRIVER.' + fallback | translate }}
                }
              </td>
              <td>{{ pool.source_account_codes.join(', ') }}</td>
              <td>
                <nz-tag [nzColor]="pool.is_active ? 'green' : 'default'">
                  {{ (pool.is_active ? 'JOBCOST.UI.active' : 'JOBCOST.UI.inactive') | translate }}
                </nz-tag>
              </td>
              <td class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="edit"
                  (click)="openEdit(pool)"
                >
                  {{ 'JOBCOST.UI.edit' | translate }}
                </button>
                @if (pool.driver_is_manual) {
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="weights"
                    (click)="openWeights(pool)"
                  >
                    {{ 'JOBCOST.UI.weights' | translate }}
                  </button>
                }
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  data-test="delete"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'JOBCOST.UI.delete_confirm' | translate"
                  (nzOnConfirm)="remove(pool)"
                >
                  {{ 'JOBCOST.UI.delete' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-drawer
      nzPlacement="right"
      [nzWidth]="640"
      [nzVisible]="formOpen()"
      [nzTitle]="(editing() ? 'JOBCOST.UI.edit_pool' : 'JOBCOST.UI.new_pool') | translate"
      (nzOnClose)="closeForm()"
    >
      <ng-container *nzDrawerContent>
        @if (formError(); as failure) {
          <nz-alert
            class="feedback"
            data-test="form-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="failure.text ?? ('JOBCOST.UI.save_error' | translate)"
          ></nz-alert>
        }
        <form [formGroup]="form" data-test="pool-form" (ngSubmit)="save()">
          <div class="form-grid">
            <div class="field">
              <label for="jobcost-pool-code">{{ 'JOBCOST.UI.col_code' | translate }}</label>
              <input nz-input id="jobcost-pool-code" formControlName="code" data-test="pool-code" />
              @if (form.controls.code.touched && form.controls.code.invalid) {
                <span class="error-text" data-test="code-error">
                  {{ 'JOBCOST.UI.code_invalid' | translate }}
                </span>
              }
            </div>
            <div class="field">
              <label for="jobcost-pool-name">{{ 'JOBCOST.UI.col_name' | translate }}</label>
              <input nz-input id="jobcost-pool-name" formControlName="name" data-test="pool-name" />
              @if (form.controls.name.touched && form.controls.name.invalid) {
                <span class="error-text" data-test="name-error">
                  {{ 'JOBCOST.UI.name_required' | translate }}
                </span>
              }
            </div>
            <div class="field wide">
              <label for="jobcost-pool-description">
                {{ 'JOBCOST.UI.description' | translate }}
              </label>
              <textarea
                nz-input
                id="jobcost-pool-description"
                rows="2"
                formControlName="description"
              ></textarea>
            </div>
            <div class="field">
              <label for="jobcost-pool-tier">{{ 'JOBCOST.UI.col_tier' | translate }}</label>
              <nz-select nzId="jobcost-pool-tier" formControlName="cost_tier" data-test="pool-tier">
                @for (tier of tiers; track tier) {
                  <nz-option
                    [nzValue]="tier"
                    [nzLabel]="'JOBCOST.V.TIER.' + tier | translate"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="jobcost-pool-active">{{ 'JOBCOST.UI.col_status' | translate }}</label>
              <nz-switch
                nzId="jobcost-pool-active"
                formControlName="is_active"
                data-test="pool-active"
              ></nz-switch>
            </div>
            <div class="field">
              <label for="jobcost-pool-driver">{{ 'JOBCOST.UI.col_driver' | translate }}</label>
              <nz-select
                nzId="jobcost-pool-driver"
                formControlName="driver_type"
                data-test="pool-driver"
              >
                @for (driver of drivers(); track driver) {
                  <nz-option
                    [nzValue]="driver"
                    [nzLabel]="'JOBCOST.V.DRIVER.' + driver | translate"
                  ></nz-option>
                }
              </nz-select>
              @if (manualDriver()) {
                <span class="hint" data-test="manual-hint">
                  {{ 'JOBCOST.UI.manual_driver_hint' | translate }}
                </span>
              }
            </div>
            <div class="field">
              <label for="jobcost-pool-fallback">{{ 'JOBCOST.UI.col_fallback' | translate }}</label>
              <nz-select
                nzAllowClear
                nzId="jobcost-pool-fallback"
                formControlName="fallback_driver_type"
                data-test="pool-fallback"
              >
                @for (driver of drivers(); track driver) {
                  <nz-option
                    [nzValue]="driver"
                    [nzLabel]="'JOBCOST.V.DRIVER.' + driver | translate"
                  ></nz-option>
                }
              </nz-select>
              @if (form.hasError('fallbackSameAsDriver')) {
                <span class="error-text" data-test="fallback-error">
                  {{ 'JOBCOST.UI.fallback_same' | translate }}
                </span>
              }
            </div>
            <div class="field wide">
              <label for="jobcost-pool-accounts">
                {{ 'JOBCOST.UI.account_filters' | translate }}
              </label>
              <textarea
                nz-input
                id="jobcost-pool-accounts"
                rows="3"
                formControlName="account_codes"
                data-test="pool-accounts"
              ></textarea>
              <span class="hint">{{ 'JOBCOST.UI.account_filters_hint' | translate }}</span>
              @if (form.controls.account_codes.invalid) {
                <span class="error-text" data-test="accounts-error">
                  {{ 'JOBCOST.UI.account_filters_invalid' | translate }}
                </span>
              }
            </div>
            <div class="field wide">
              <label for="jobcost-pool-centers">{{ 'JOBCOST.UI.cost_centers' | translate }}</label>
              <nz-select
                nzMode="multiple"
                nzShowSearch
                nzId="jobcost-pool-centers"
                formControlName="source_cost_center_ids"
                data-test="pool-centers"
              >
                @for (center of store.lookups()?.cost_centers ?? []; track center.id) {
                  <nz-option
                    [nzValue]="center.id"
                    [nzLabel]="center.code + ' · ' + center.name"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div class="field">
              <label for="jobcost-pool-types">{{ 'JOBCOST.UI.eligible_types' | translate }}</label>
              <nz-select
                nzMode="tags"
                nzId="jobcost-pool-types"
                formControlName="project_types"
              ></nz-select>
            </div>
            <div class="field">
              <label for="jobcost-pool-statuses">
                {{ 'JOBCOST.UI.eligible_statuses' | translate }}
              </label>
              <nz-select
                nzMode="tags"
                nzId="jobcost-pool-statuses"
                formControlName="statuses"
              ></nz-select>
            </div>
            <div class="field wide">
              <label for="jobcost-pool-excluded">
                {{ 'JOBCOST.UI.excluded_jobs' | translate }}
              </label>
              <nz-select
                nzMode="multiple"
                nzShowSearch
                nzId="jobcost-pool-excluded"
                formControlName="excluded_project_ids"
              >
                @for (job of jobs(); track job.id) {
                  <nz-option
                    [nzValue]="job.id"
                    [nzLabel]="job.number + ' · ' + job.name"
                  ></nz-option>
                }
              </nz-select>
            </div>
          </div>
          <div class="actions">
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="save-pool"
              [disabled]="form.invalid"
              [nzLoading]="store.saving()"
            >
              {{ 'JOBCOST.UI.save' | translate }}
            </button>
            <button nz-button type="button" data-test="cancel-pool" (click)="closeForm()">
              {{ 'JOBCOST.UI.cancel' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>

    <nz-drawer
      nzPlacement="right"
      [nzWidth]="720"
      [nzVisible]="weightsPool() !== null"
      [nzTitle]="'JOBCOST.UI.weights_title' | translate"
      (nzOnClose)="weightsPool.set(null)"
    >
      <ng-container *nzDrawerContent>
        @if (weightsPool(); as pool) {
          <p class="hint">
            {{ pool.code }} · {{ pool.name }} ·
            {{ 'JOBCOST.V.DRIVER.' + pool.driver_type | translate }}
          </p>
          <app-job-cost-weights-editor
            [pool]="pool"
            (closed)="weightsPool.set(null)"
            (weightsSaved)="notify('success', 'JOBCOST.UI.weights_saved', null)"
          />
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class JobCostPoolsComponent implements OnInit {
  protected readonly store = inject(JobCostPoolsStore);
  private readonly api = inject(JobCostAllocationApiService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly tiers = JOBCOST_COST_TIERS;
  protected readonly tierColor = tierColor;
  protected readonly form = createPoolForm(this.fb);

  protected readonly formOpen = signal(false);
  protected readonly editing = signal<JobCostPool | null>(null);
  protected readonly formError = signal<{ text: string | null } | null>(null);
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly weightsPool = signal<JobCostPool | null>(null);
  protected readonly jobs = signal<JobCostJob[]>([]);
  private readonly driverValue = toSignal(this.form.controls.driver_type.valueChanges, {
    initialValue: this.form.controls.driver_type.value,
  });
  protected readonly manualDriver = computed(() => isManualDriver(this.driverValue()));

  protected readonly drivers = computed(
    () => this.store.lookups()?.drivers.map((driver) => driver.value) ?? [...JOBCOST_DRIVER_TYPES],
  );

  ngOnInit(): void {
    void this.store.load();
  }

  protected openNew(): void {
    this.editing.set(null);
    this.form.reset(poolFormOf(null));
    this.formError.set(null);
    this.formOpen.set(true);
    void this.loadJobs();
  }

  protected openEdit(pool: JobCostPool): void {
    this.editing.set(pool);
    this.form.reset(poolFormOf(pool));
    this.formError.set(null);
    this.formOpen.set(true);
    void this.loadJobs();
  }

  protected openWeights(pool: JobCostPool): void {
    this.weightsPool.set(pool);
  }

  protected closeForm(): void {
    this.formOpen.set(false);
  }

  protected notify(type: Feedback['type'], key: string, text: string | null): void {
    this.feedback.set({ type, key, text });
  }

  protected async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const current = this.editing();
    const outcome = await this.store.save(
      poolPayloadOf(poolFormValueOf(this.form)),
      current?.id ?? null,
    );
    if (outcome.ok) {
      this.formOpen.set(false);
      this.notify('success', 'JOBCOST.UI.saved', null);
    } else {
      this.formError.set({ text: outcome.problem?.detail ?? null });
    }
  }

  protected async remove(pool: JobCostPool): Promise<void> {
    const outcome = await this.store.remove(pool.id);
    this.notify(
      outcome.ok ? 'success' : 'error',
      outcome.ok ? 'JOBCOST.UI.deleted' : 'JOBCOST.UI.save_error',
      outcome.problem?.detail ?? null,
    );
  }

  private async loadJobs(): Promise<void> {
    if (this.jobs().length > 0) {
      return;
    }
    const now = new Date();
    try {
      this.jobs.set(
        (await firstValueFrom(this.api.listJobs(now.getFullYear(), now.getMonth() + 1))).data,
      );
    } catch {
      this.jobs.set([]);
    }
  }
}
