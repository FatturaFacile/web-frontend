import { DatePipe, DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EamEnumPipe, EamEventsService } from './eam-catalog.service';
import { EamPlanFormComponent } from './eam-plan-form.component';
import { EamAssetSelectComponent } from './eam-selects.component';
import { EamTPipe, EamTranslationService } from './eam-translation.service';
import { EAM_TRIGGER_TYPES, EamEvaluateResult, EamPlan, EamTriggerType } from './eam.models';
import { EamPlansStore } from './eam.stores';
import { activeFilters } from './eam.util';

interface Feedback {
  type: 'success' | 'error';
  text: string;
}

/** Preventive plan manager: trigger types (calendar, running hours, production strokes, IoT threshold), checklists, spare parts kits and LOTO procedures. */
@Component({
  selector: 'app-eam-plans',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    DecimalPipe,
    EamAssetSelectComponent,
    EamEnumPipe,
    EamPlanFormComponent,
    EamTPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [EamPlansStore],
  styleUrl: './eam.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EAM_PLANS' | translate"
      [subtitle]="'EAM.UI.plans_hint' | eamT"
    >
      <button
        nz-button
        type="button"
        header-actions
        data-test="evaluate-plans"
        [nzLoading]="evaluating()"
        (click)="evaluate()"
      >
        {{ 'EAM.UI.evaluate_now' | eamT }}
      </button>
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-plan"
        (click)="openForm(null)"
      >
        {{ 'EAM.UI.new_plan' | eamT }}
      </button>
    </app-page-header>

    @if (feedback(); as message) {
      <nz-alert
        class="feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="message.type"
        [nzMessage]="message.text"
        (nzOnClose)="feedback.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('EAM.UI.load_error' | eamT)"
      ></nz-alert>
    }

    <div class="toolbar">
      <div class="field">
        <span>{{ 'EAM.UI.col_asset' | eamT }}</span>
        <app-eam-asset-select
          testId="plans-asset"
          [value]="assetId()"
          (valueChange)="assetId.set($event); apply()"
        />
      </div>
      <label class="field">
        <span>{{ 'EAM.UI.trigger_type' | eamT }}</span>
        <nz-select
          nzAllowClear
          data-test="plans-trigger"
          [ngModel]="trigger()"
          (ngModelChange)="trigger.set($event); apply()"
        >
          @for (value of triggers; track value) {
            <nz-option [nzValue]="value" [nzLabel]="value | eamEnum: 'triggerType'"></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'EAM.UI.plans_filter' | eamT }}</span>
        <nz-select
          nzAllowClear
          data-test="plans-state"
          [ngModel]="state()"
          (ngModelChange)="state.set($event); apply()"
        >
          <nz-option nzValue="overdue" [nzLabel]="'EAM.UI.filter_overdue' | eamT"></nz-option>
          <nz-option nzValue="active" [nzLabel]="'EAM.UI.filter_active' | eamT"></nz-option>
          <nz-option nzValue="inactive" [nzLabel]="'EAM.UI.filter_inactive' | eamT"></nz-option>
        </nz-select>
      </label>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        [nzFrontPagination]="false"
        data-test="plans-table"
        [nzData]="store.items()"
        [nzTotal]="store.meta()?.total ?? 0"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzNoResult]="'EAM.UI.empty' | eamT"
        (nzPageIndexChange)="page($event)"
      >
        <thead>
          <tr>
            <th>{{ 'EAM.UI.col_code' | eamT }}</th>
            <th>{{ 'EAM.UI.col_title' | eamT }}</th>
            <th>{{ 'EAM.UI.col_asset' | eamT }}</th>
            <th>{{ 'EAM.UI.trigger_type' | eamT }}</th>
            <th>{{ 'EAM.UI.next_due' | eamT }}</th>
            <th>{{ 'EAM.UI.col_flags' | eamT }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (plan of store.items(); track plan.id) {
            <tr [attr.data-test]="'plan-' + plan.id">
              <td>{{ plan.plan_code }}</td>
              <td>{{ plan.title }}</td>
              <td>{{ plan.asset_code }} — {{ plan.asset_name }}</td>
              <td>
                {{ plan.trigger_type | eamEnum: 'triggerType' }}
                <div class="hint">{{ interval(plan) }}</div>
              </td>
              <td>
                @if (plan.next_due_date) {
                  <div>{{ plan.next_due_date | date: 'mediumDate' }}</div>
                }
                @if (plan.next_due_hours !== null) {
                  <div>{{ plan.next_due_hours | number: '1.0-1' }} h</div>
                }
                @if (plan.next_due_strokes !== null) {
                  <div>
                    {{ plan.next_due_strokes | number: '1.0-0' }} {{ 'EAM.UI.unit_strokes' | eamT }}
                  </div>
                }
              </td>
              <td>
                @if (plan.is_overdue) {
                  <nz-tag nzColor="red">{{ 'EAM.UI.overdue' | eamT }}</nz-tag>
                }
                @if (plan.requires_loto) {
                  <nz-tag nzColor="purple">LOTO</nz-tag>
                }
                @if (!plan.is_active) {
                  <nz-tag>{{ 'EAM.UI.inactive' | eamT }}</nz-tag>
                }
              </td>
              <td>
                <span class="row-actions">
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    data-test="edit-plan"
                    (click)="openForm(plan)"
                  >
                    {{ 'EAM.UI.edit' | eamT }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    data-test="delete-plan"
                    nz-popconfirm
                    [nzPopconfirmTitle]="'EAM.UI.delete_confirm' | eamT"
                    (nzOnConfirm)="remove(plan)"
                  >
                    {{ 'EAM.UI.delete' | eamT }}
                  </button>
                </span>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <app-eam-plan-form [(visible)]="formVisible" [plan]="editing()" (saved)="onSaved($event)" />
  `,
})
export class EamPlansComponent {
  protected readonly store = inject(EamPlansStore);
  private readonly events = inject(EamEventsService);
  private readonly texts = inject(EamTranslationService);

  protected readonly triggers = EAM_TRIGGER_TYPES;
  protected readonly assetId = signal<string | null>(null);
  protected readonly trigger = signal<EamTriggerType | null>(null);
  protected readonly state = signal<'overdue' | 'active' | 'inactive' | null>(null);
  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly formVisible = signal(false);
  protected readonly editing = signal<EamPlan | null>(null);
  protected readonly evaluating = signal(false);

  constructor() {
    effect(() => {
      this.events.changes();
      untracked(() => void this.apply());
    });
  }

  protected apply(): Promise<void> {
    const state = this.state();
    return this.store.load(
      activeFilters({
        asset_id: this.assetId() ?? undefined,
        trigger_type: this.trigger() ?? undefined,
        overdue: state === 'overdue' ? (1 as const) : undefined,
        is_active:
          state === 'active' ? (1 as const) : state === 'inactive' ? (0 as const) : undefined,
      }),
    );
  }

  protected page(page: number): void {
    void this.store.load({ ...this.store.filters(), page });
  }

  protected openForm(plan: EamPlan | null): void {
    this.editing.set(plan);
    this.formVisible.set(true);
  }

  protected onSaved(plan: EamPlan): void {
    this.feedback.set({
      type: 'success',
      text: this.texts.t('EAM.UI.plan_saved', { code: plan.plan_code }),
    });
  }

  protected async remove(plan: EamPlan): Promise<void> {
    const outcome = await this.store.remove(plan.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', text: this.texts.t('EAM.UI.plan_deleted', { code: plan.plan_code }) }
        : { type: 'error', text: outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error') },
    );
  }

  /** Runs the evaluation of every plan: the due ones generate preventive work orders. */
  protected async evaluate(): Promise<void> {
    this.evaluating.set(true);
    const outcome = await this.store.evaluate();
    this.evaluating.set(false);

    if (outcome.ok && outcome.value !== null) {
      const result: EamEvaluateResult = outcome.value;
      this.feedback.set({
        type: 'success',
        text: this.texts.t('EAM.UI.evaluate_result', {
          evaluated: result.evaluated,
          generated: result.generated.length,
          skipped: result.skipped,
        }),
      });
      this.events.notify();
    } else {
      this.feedback.set({
        type: 'error',
        text: outcome.problem?.detail ?? this.texts.t('EAM.UI.save_error'),
      });
    }
  }

  /** The interval of the plan in the unit of its trigger. */
  protected interval(plan: EamPlan): string {
    switch (plan.trigger_type) {
      case 'CalendarDays':
        return this.texts.t('EAM.UI.every_days', { value: plan.calendar_interval_days });
      case 'RunningHoursInterval':
        return this.texts.t('EAM.UI.every_hours', { value: plan.hours_interval });
      case 'ProductionStrokesInterval':
        return this.texts.t('EAM.UI.every_strokes', { value: plan.strokes_interval });
      default:
        return this.texts.t('EAM.UI.iot_rule', {
          metric: plan.iot_metric_key,
          value: plan.iot_threshold_value,
        });
    }
  }
}
