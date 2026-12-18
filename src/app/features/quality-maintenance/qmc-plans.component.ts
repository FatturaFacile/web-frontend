import { Component, inject, OnInit, signal } from '@angular/core';
import {
  AbstractControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  QMC_CONDITION_DIRECTIONS,
  QMC_MAINTENANCE_TYPES,
  QMC_PLAN_STRATEGIES,
  QMC_RECURRENCE_UNITS,
  QMC_TRIGGER_TYPES,
  QmcApiService,
  QmcConditionDirection,
  QmcConditionReading,
  QmcConditionRule,
  QmcConditionRulePayload,
  QmcFilters,
  QmcMaintenancePlan,
  QmcMaintenancePlanPayload,
  QmcMaintenanceType,
  QmcPageMeta,
  QmcPlantAsset,
  QmcPlanStrategy,
  QmcRecurrenceUnit,
  QmcTriggerType,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { QmcNotifier } from './qmc-notifier';
import { QMC_PAGE_SIZE } from './qmc.stores';
import {
  attempt,
  colorOf,
  CONDITION_COLORS,
  numberOrNull,
  qmcErrorText,
  qmcLabel,
  splitList,
  textOrNull,
  uuidOrNull,
} from './qmc.util';

type PlanMode = 'create' | 'edit';

/** A meter based plan needs the meter code and the interval. */
export function meterComplete(control: AbstractControl): ValidationErrors | null {
  const trigger = control.get('trigger_type')?.value as QmcTriggerType | undefined;
  if (trigger === 'time') {
    return null;
  }
  const code = textOrNull(control.get('meter_code')?.value as string | null);
  const interval = numberOrNull(control.get('meter_interval_units')?.value as number | null);
  return code === null || interval === null || interval <= 0 ? { meterRequired: true } : null;
}

/** The warning threshold must come before the critical one in the direction of the alarm (above: lower; below: higher). */
export function thresholdsOrdered(control: AbstractControl): ValidationErrors | null {
  const direction = control.get('direction')?.value as QmcConditionDirection | undefined;
  const warning = numberOrNull(control.get('warning_threshold')?.value as number | null);
  const critical = numberOrNull(control.get('critical_threshold')?.value as number | null);
  if (warning === null || critical === null) {
    return null;
  }
  return (direction === 'below' ? warning < critical : warning > critical)
    ? { thresholdOrder: true }
    : null;
}

/** The checklist item of the plan form. */
function checklistGroup(fb: NonNullableFormBuilder, title = '', required = true) {
  return fb.group({
    title: [title, [Validators.required, Validators.maxLength(250)]],
    required: [required],
  });
}

/** Maintenance plans with the schedule configurator and the condition monitoring rules with their readings. */
@Component({
  selector: 'app-qmc-plans',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styleUrl: './qmc.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QMC_PLANS' | translate"
      [subtitle]="'QMC.UI.plansCmms.subtitle' | translate"
    ></app-page-header>

    <nz-tabs>
      <nz-tab [nzTitle]="'QMC.UI.plansCmms.plansTab' | translate">
        <div class="toolbar">
          <label class="field">
            <span>{{ 'QMC.UI.common.search' | translate }}</span>
            <input
              nz-input
              [ngModel]="filters().q ?? ''"
              (ngModelChange)="applyFilters({ q: $event })"
            />
          </label>
          <label class="field">
            <span>{{ 'QMC.UI.plansCmms.strategy' | translate }}</span>
            <nz-select
              nzAllowClear
              [ngModel]="filters().strategy ?? null"
              (ngModelChange)="applyFilters({ strategy: $event })"
              [nzPlaceHolder]="'QMC.UI.common.all' | translate"
            >
              @for (strategy of strategies; track strategy) {
                <nz-option
                  [nzValue]="strategy"
                  [nzLabel]="label('STRATEGY', strategy) | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'QMC.UI.plansCmms.dueOnly' | translate }}</span>
            <nz-select
              nzAllowClear
              [ngModel]="filters().due ?? null"
              (ngModelChange)="applyFilters({ due: $event })"
              [nzPlaceHolder]="'QMC.UI.common.all' | translate"
            >
              <nz-option [nzValue]="true" [nzLabel]="'QMC.UI.common.yes' | translate"></nz-option>
            </nz-select>
          </label>
          <span class="spacer"></span>
          <button nz-button nzType="primary" data-test="new-plan" (click)="openCreatePlan()">
            {{ 'QMC.UI.plansCmms.new' | translate }}
          </button>
        </div>

        @if (error() !== null) {
          <nz-alert
            class="feedback"
            data-test="load-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="error() || ('QMC.UI.common.error' | translate)"
          ></nz-alert>
        }

        <nz-card>
          <nz-table
            #table
            [nzData]="plans()"
            [nzLoading]="loading()"
            nzSize="small"
            [nzFrontPagination]="false"
            [nzTotal]="meta()?.total ?? 0"
            [nzPageIndex]="meta()?.current_page ?? 1"
            [nzPageSize]="pageSize"
            (nzPageIndexChange)="onPageChange($event)"
          >
            <thead>
              <tr>
                <th>{{ 'QMC.UI.common.name' | translate }}</th>
                <th>{{ 'QMC.UI.plansCmms.asset' | translate }}</th>
                <th>{{ 'QMC.UI.plansCmms.strategy' | translate }}</th>
                <th>{{ 'QMC.UI.plansCmms.trigger' | translate }}</th>
                <th>{{ 'QMC.UI.plansCmms.recurrence' | translate }}</th>
                <th>{{ 'QMC.UI.plansCmms.nextDue' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (row of table.data; track row.id) {
                <tr>
                  <td>
                    {{ row.name }}
                    @if (row.loto_required) {
                      <nz-tag nzColor="red">LOTO</nz-tag>
                    }
                    @if (!row.is_active) {
                      <nz-tag>{{ 'QMC.UI.common.inactive' | translate }}</nz-tag>
                    }
                  </td>
                  <td>{{ row.asset_code }} {{ row.asset_name }}</td>
                  <td>{{ label('STRATEGY', row.strategy) | translate }}</td>
                  <td>{{ label('TRIGGER_TYPE', row.trigger_type) | translate }}</td>
                  <td>
                    {{ row.recurrence_interval }}
                    {{ label('RECURRENCE_UNIT', row.recurrence_unit) | translate }}
                  </td>
                  <td>
                    {{ row.next_due_date ?? row.next_due_meter ?? '-' }}
                    @if (row.is_due) {
                      <nz-tag nzColor="red">{{ 'QMC.UI.plansCmms.due' | translate }}</nz-tag>
                    }
                    @if (row.has_open_work_order) {
                      <nz-tag nzColor="blue">{{
                        'QMC.UI.plansCmms.openWorkOrder' | translate
                      }}</nz-tag>
                    }
                  </td>
                  <td>
                    <div class="row-actions">
                      <button nz-button nzType="link" (click)="openPlan(row)">
                        {{ 'QMC.UI.common.edit' | translate }}
                      </button>
                      <button
                        nz-button
                        nzType="link"
                        data-test="generate-wo"
                        nz-popconfirm
                        [nzPopconfirmTitle]="'QMC.UI.plansCmms.generateConfirm' | translate"
                        (nzOnConfirm)="generate(row)"
                      >
                        {{ 'QMC.UI.plansCmms.generate' | translate }}
                      </button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (!loading() && plans().length === 0 && error() === null) {
            <nz-empty
              data-test="empty"
              [nzNotFoundContent]="'QMC.UI.plansCmms.empty' | translate"
            ></nz-empty>
          }
        </nz-card>
      </nz-tab>

      <nz-tab [nzTitle]="'QMC.UI.plansCmms.rulesTab' | translate">
        <div class="toolbar">
          <span class="spacer"></span>
          <button nz-button nzType="primary" data-test="new-rule" (click)="openCreateRule()">
            {{ 'QMC.UI.plansCmms.newRule' | translate }}
          </button>
        </div>
        @if (rulesError() !== null) {
          <nz-alert
            class="feedback"
            nzType="error"
            nzShowIcon
            [nzMessage]="rulesError() || ('QMC.UI.common.error' | translate)"
          ></nz-alert>
        }
        <nz-card>
          <nz-table
            [nzData]="rules()"
            [nzLoading]="rulesLoading()"
            nzSize="small"
            [nzShowPagination]="false"
            data-test="rules"
          >
            <thead>
              <tr>
                <th>{{ 'QMC.UI.common.name' | translate }}</th>
                <th>{{ 'QMC.UI.plansCmms.asset' | translate }}</th>
                <th>{{ 'QMC.UI.plansCmms.parameter' | translate }}</th>
                <th>{{ 'QMC.UI.plansCmms.direction' | translate }}</th>
                <th class="num">{{ 'QMC.UI.plansCmms.warning' | translate }}</th>
                <th class="num">{{ 'QMC.UI.plansCmms.critical' | translate }}</th>
                <th>{{ 'QMC.UI.plansCmms.autoWorkOrder' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (rule of rules(); track rule.id) {
                <tr>
                  <td>
                    {{ rule.name }}
                    @if (!rule.is_active) {
                      <nz-tag>{{ 'QMC.UI.common.inactive' | translate }}</nz-tag>
                    }
                  </td>
                  <td>{{ rule.asset_code }} {{ rule.asset_name }}</td>
                  <td>{{ rule.parameter_code }} {{ rule.unit ?? '' }}</td>
                  <td>{{ label('DIRECTION', rule.direction) | translate }}</td>
                  <td class="num">{{ rule.warning_threshold }}</td>
                  <td class="num">{{ rule.critical_threshold }}</td>
                  <td>
                    {{
                      (rule.auto_work_order ? 'QMC.UI.common.yes' : 'QMC.UI.common.no') | translate
                    }}
                  </td>
                  <td>
                    <div class="row-actions">
                      <button nz-button nzType="link" (click)="openRule(rule)">
                        {{ 'QMC.UI.common.edit' | translate }}
                      </button>
                      <button
                        nz-button
                        nzType="link"
                        nzDanger
                        nz-popconfirm
                        [nzPopconfirmTitle]="'QMC.UI.common.deleteConfirm' | translate"
                        (nzOnConfirm)="deleteRule(rule)"
                      >
                        {{ 'QMC.UI.common.delete' | translate }}
                      </button>
                    </div>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (!rulesLoading() && rules().length === 0) {
            <nz-empty
              data-test="no-rules"
              [nzNotFoundContent]="'QMC.UI.plansCmms.noRules' | translate"
            ></nz-empty>
          }
        </nz-card>

        <h3 class="section-title">{{ 'QMC.UI.plansCmms.readings' | translate }}</h3>
        <form
          class="panel stack"
          [formGroup]="readingForm"
          (ngSubmit)="saveReading()"
          data-test="reading-form"
        >
          <div class="form-grid">
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.rule' | translate }} *</span>
              <nz-select
                formControlName="rule_id"
                nzShowSearch
                [nzPlaceHolder]="'QMC.UI.plansCmms.selectRule' | translate"
              >
                @for (rule of rules(); track rule.id) {
                  <nz-option
                    [nzValue]="rule.id"
                    [nzLabel]="rule.name + ' (' + rule.parameter_code + ')'"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.value' | translate }} *</span>
              <input
                nz-input
                type="number"
                step="any"
                formControlName="value"
                data-test="reading-value"
              />
            </label>
          </div>
          <div class="inline-row">
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="save-reading"
              [nzLoading]="saving()"
              [disabled]="readingForm.invalid || saving()"
            >
              {{ 'QMC.UI.plansCmms.recordReading' | translate }}
            </button>
          </div>
        </form>
        <nz-table
          [nzData]="readings()"
          nzSize="small"
          [nzShowPagination]="false"
          data-test="readings"
        >
          <thead>
            <tr>
              <th>{{ 'QMC.UI.common.date' | translate }}</th>
              <th>{{ 'QMC.UI.plansCmms.rule' | translate }}</th>
              <th class="num">{{ 'QMC.UI.plansCmms.value' | translate }}</th>
              <th>{{ 'QMC.UI.common.status' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (reading of readings(); track reading.id) {
              <tr>
                <td>{{ reading.read_at ?? '-' }}</td>
                <td>{{ reading.rule_name ?? '-' }}</td>
                <td class="num">{{ reading.value ?? '-' }} {{ reading.unit ?? '' }}</td>
                <td>
                  <nz-tag [nzColor]="conditionColor(reading.status)">{{
                    label('READING_STATUS', reading.status) | translate
                  }}</nz-tag>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <nz-drawer
      [nzVisible]="planDrawerOpen()"
      [nzWidth]="820"
      [nzTitle]="
        (planMode() === 'create' ? 'QMC.UI.plansCmms.new' : 'QMC.UI.plansCmms.edit') | translate
      "
      (nzOnClose)="planDrawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form class="stack" [formGroup]="planForm" (ngSubmit)="savePlan()" data-test="plan-form">
          <div class="form-grid">
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.asset' | translate }} *</span>
              <nz-select
                formControlName="asset_id"
                nzShowSearch
                [nzPlaceHolder]="'QMC.UI.plansCmms.selectAsset' | translate"
                data-test="plan-asset"
              >
                @for (asset of assetOptions(); track asset.asset_id) {
                  <nz-option
                    [nzValue]="asset.asset_id"
                    [nzLabel]="asset.code + ' - ' + asset.name"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.common.name' | translate }} *</span>
              <input nz-input formControlName="name" maxlength="200" data-test="plan-name" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.common.code' | translate }}</span>
              <input nz-input formControlName="plan_code" maxlength="60" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.maintenanceType' | translate }}</span>
              <nz-select formControlName="maintenance_type">
                @for (type of maintenanceTypes; track type) {
                  <nz-option
                    [nzValue]="type"
                    [nzLabel]="label('MAINTENANCE_TYPE', type) | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.strategy' | translate }}</span>
              <nz-select formControlName="strategy">
                @for (strategy of strategies; track strategy) {
                  <nz-option
                    [nzValue]="strategy"
                    [nzLabel]="label('STRATEGY', strategy) | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.trigger' | translate }}</span>
              <nz-select formControlName="trigger_type" data-test="plan-trigger">
                @for (trigger of triggers; track trigger) {
                  <nz-option
                    [nzValue]="trigger"
                    [nzLabel]="label('TRIGGER_TYPE', trigger) | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            @if (planForm.controls.trigger_type.value !== 'meter') {
              <label class="field">
                <span>{{ 'QMC.UI.plansCmms.recurrenceUnit' | translate }}</span>
                <nz-select formControlName="recurrence_unit">
                  @for (unit of units; track unit) {
                    <nz-option
                      [nzValue]="unit"
                      [nzLabel]="label('RECURRENCE_UNIT', unit) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.plansCmms.recurrenceInterval' | translate }}</span>
                <input
                  nz-input
                  type="number"
                  min="1"
                  max="3650"
                  formControlName="recurrence_interval"
                />
              </label>
            }
            @if (planForm.controls.trigger_type.value !== 'time') {
              <label class="field">
                <span>{{ 'QMC.UI.plansCmms.meterCode' | translate }} *</span>
                <input
                  nz-input
                  formControlName="meter_code"
                  maxlength="40"
                  data-test="plan-meter-code"
                />
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.plansCmms.meterInterval' | translate }} *</span>
                <input
                  nz-input
                  type="number"
                  min="0"
                  step="any"
                  formControlName="meter_interval_units"
                  data-test="plan-meter-interval"
                />
              </label>
            }
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.leadTime' | translate }}</span>
              <input nz-input type="number" min="0" max="365" formControlName="lead_time_days" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.nextDueDate' | translate }}</span>
              <input nz-input type="date" formControlName="next_due_date" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.estimatedHours' | translate }}</span>
              <input
                nz-input
                type="number"
                min="0"
                step="any"
                formControlName="estimated_duration_hours"
              />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.estimatedCost' | translate }}</span>
              <input nz-input type="number" min="0" step="any" formControlName="estimated_cost" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.common.active' | translate }}</span>
              <nz-switch formControlName="is_active"></nz-switch>
            </label>
          </div>
          @if (planForm.hasError('meterRequired')) {
            <p class="error-text" data-test="meter-error">
              {{ 'QMC.UI.plansCmms.meterRequired' | translate }}
            </p>
          }

          <h4>{{ 'QMC.UI.plansCmms.safety' | translate }}</h4>
          <label class="inline-row">
            <nz-switch formControlName="loto_required" data-test="plan-loto"></nz-switch>
            <span>{{ 'QMC.UI.plansCmms.loto' | translate }}</span>
          </label>
          <label class="field">
            <span>{{ 'QMC.UI.plansCmms.safetyInstructions' | translate }}</span>
            <textarea
              nz-input
              rows="3"
              formControlName="safety_instructions"
              maxlength="10000"
            ></textarea>
          </label>
          <label class="field">
            <span>{{ 'QMC.UI.plansCmms.skills' | translate }}</span>
            <input nz-input formControlName="required_skills" />
            <span class="hint">{{ 'QMC.UI.plansCmms.skillsHint' | translate }}</span>
          </label>

          <h4>{{ 'QMC.UI.plansCmms.checklist' | translate }}</h4>
          <div formArrayName="checklist">
            @for (item of planForm.controls.checklist.controls; track item; let i = $index) {
              <div class="inline-row" [formGroupName]="i">
                <label class="field">
                  <span>{{ 'QMC.UI.plansCmms.task' | translate }}</span>
                  <input
                    nz-input
                    formControlName="title"
                    maxlength="250"
                    data-test="checklist-title"
                  />
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.plansCmms.requiredTask' | translate }}</span>
                  <nz-switch formControlName="required"></nz-switch>
                </label>
                <button
                  nz-button
                  nzType="link"
                  nzDanger
                  type="button"
                  (click)="planForm.controls.checklist.removeAt(i)"
                >
                  {{ 'QMC.UI.common.remove' | translate }}
                </button>
              </div>
            }
          </div>
          <button nz-button type="button" data-test="add-task" (click)="addChecklistItem()">
            {{ 'QMC.UI.plansCmms.addTask' | translate }}
          </button>

          @if (formError() !== null) {
            <nz-alert
              data-test="form-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="formError() || ('QMC.UI.common.error' | translate)"
            ></nz-alert>
          }
          <div class="inline-row">
            <button nz-button type="button" (click)="planDrawerOpen.set(false)">
              {{ 'QMC.UI.common.cancel' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="save-plan"
              [nzLoading]="saving()"
              [disabled]="planForm.invalid || saving()"
            >
              {{ 'QMC.UI.common.save' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>

    <nz-drawer
      [nzVisible]="ruleDrawerOpen()"
      [nzWidth]="560"
      [nzTitle]="
        (editingRule() ? 'QMC.UI.plansCmms.editRule' : 'QMC.UI.plansCmms.newRule') | translate
      "
      (nzOnClose)="ruleDrawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form class="stack" [formGroup]="ruleForm" (ngSubmit)="saveRule()" data-test="rule-form">
          <div class="form-grid">
            @if (!editingRule()) {
              <label class="field wide">
                <span>{{ 'QMC.UI.plansCmms.asset' | translate }} *</span>
                <nz-select
                  formControlName="asset_id"
                  nzShowSearch
                  [nzPlaceHolder]="'QMC.UI.plansCmms.selectAsset' | translate"
                >
                  @for (asset of assetOptions(); track asset.asset_id) {
                    <nz-option
                      [nzValue]="asset.asset_id"
                      [nzLabel]="asset.code + ' - ' + asset.name"
                    ></nz-option>
                  }
                </nz-select>
              </label>
            }
            <label class="field">
              <span>{{ 'QMC.UI.common.name' | translate }} *</span>
              <input nz-input formControlName="name" maxlength="200" data-test="rule-name" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.parameter' | translate }} *</span>
              <input nz-input formControlName="parameter_code" maxlength="60" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.unit' | translate }}</span>
              <input nz-input formControlName="unit" maxlength="20" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.direction' | translate }}</span>
              <nz-select formControlName="direction">
                @for (direction of directions; track direction) {
                  <nz-option
                    [nzValue]="direction"
                    [nzLabel]="label('DIRECTION', direction) | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.warning' | translate }} *</span>
              <input
                nz-input
                type="number"
                step="any"
                formControlName="warning_threshold"
                data-test="rule-warning"
              />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.critical' | translate }} *</span>
              <input
                nz-input
                type="number"
                step="any"
                formControlName="critical_threshold"
                data-test="rule-critical"
              />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.cooldown' | translate }}</span>
              <input nz-input type="number" min="0" max="8760" formControlName="cooldown_hours" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.linkedPlan' | translate }}</span>
              <nz-select formControlName="plan_id" nzAllowClear nzShowSearch>
                @for (plan of plans(); track plan.id) {
                  <nz-option [nzValue]="plan.id" [nzLabel]="plan.name"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.plansCmms.autoWorkOrder' | translate }}</span>
              <nz-switch formControlName="auto_work_order"></nz-switch>
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.common.active' | translate }}</span>
              <nz-switch formControlName="is_active"></nz-switch>
            </label>
          </div>
          @if (ruleForm.hasError('thresholdOrder')) {
            <p class="error-text" data-test="threshold-error">
              {{ 'QMC.UI.plansCmms.thresholdOrder' | translate }}
            </p>
          }
          @if (formError() !== null) {
            <nz-alert
              nzType="error"
              nzShowIcon
              [nzMessage]="formError() || ('QMC.UI.common.error' | translate)"
            ></nz-alert>
          }
          <div class="inline-row">
            <button nz-button type="button" (click)="ruleDrawerOpen.set(false)">
              {{ 'QMC.UI.common.cancel' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="save-rule"
              [nzLoading]="saving()"
              [disabled]="ruleForm.invalid || saving()"
            >
              {{ 'QMC.UI.common.save' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
})
export class QmcPlansComponent implements OnInit {
  private readonly api = inject(QmcApiService);
  private readonly notifier = inject(QmcNotifier);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);

  readonly pageSize = QMC_PAGE_SIZE;
  readonly strategies = QMC_PLAN_STRATEGIES;
  readonly maintenanceTypes = QMC_MAINTENANCE_TYPES;
  readonly triggers = QMC_TRIGGER_TYPES;
  readonly units = QMC_RECURRENCE_UNITS;
  readonly directions = QMC_CONDITION_DIRECTIONS;
  readonly label = qmcLabel;

  readonly plans = signal<QmcMaintenancePlan[]>([]);
  readonly meta = signal<QmcPageMeta | null>(null);
  readonly filters = signal<QmcFilters>({ per_page: QMC_PAGE_SIZE, page: 1 });
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);
  readonly assetOptions = signal<QmcPlantAsset[]>([]);

  readonly planDrawerOpen = signal(false);
  readonly planMode = signal<PlanMode>('create');
  readonly editingPlan = signal<QmcMaintenancePlan | null>(null);

  readonly rules = signal<QmcConditionRule[]>([]);
  readonly rulesLoading = signal(false);
  readonly rulesError = signal<string | null>(null);
  readonly readings = signal<QmcConditionReading[]>([]);
  readonly ruleDrawerOpen = signal(false);
  readonly editingRule = signal<QmcConditionRule | null>(null);

  readonly planForm = this.fb.group(
    {
      asset_id: ['', [Validators.required]],
      name: ['', [Validators.required, Validators.maxLength(200)]],
      plan_code: ['', [Validators.pattern(/^$|^[A-Za-z0-9_.-]+$/)]],
      maintenance_type: ['preventive' as QmcMaintenanceType],
      strategy: ['preventive' as QmcPlanStrategy],
      trigger_type: ['time' as QmcTriggerType],
      meter_code: ['', [Validators.pattern(/^$|^[A-Za-z0-9_.-]+$/)]],
      meter_interval_units: this.fb.control<number | null>(null, [Validators.min(0)]),
      recurrence_unit: ['monthly' as QmcRecurrenceUnit],
      recurrence_interval: this.fb.control<number | null>(1, [
        Validators.min(1),
        Validators.max(3650),
      ]),
      lead_time_days: this.fb.control<number | null>(0, [Validators.min(0), Validators.max(365)]),
      next_due_date: [''],
      estimated_duration_hours: this.fb.control<number | null>(null, [Validators.min(0)]),
      estimated_cost: this.fb.control<number | null>(null, [Validators.min(0)]),
      is_active: [true],
      loto_required: [false],
      safety_instructions: [''],
      required_skills: [''],
      checklist: this.fb.array<ReturnType<typeof checklistGroup>>([]),
    },
    { validators: meterComplete },
  );

  readonly ruleForm = this.fb.group(
    {
      asset_id: [''],
      name: ['', [Validators.required, Validators.maxLength(200)]],
      parameter_code: [
        '',
        [Validators.required, Validators.pattern(/^[A-Za-z0-9_.-]+$/), Validators.maxLength(60)],
      ],
      unit: [''],
      direction: ['above' as QmcConditionDirection],
      warning_threshold: this.fb.control<number | null>(null, [Validators.required]),
      critical_threshold: this.fb.control<number | null>(null, [Validators.required]),
      plan_id: this.fb.control<string | null>(null),
      auto_work_order: [false],
      cooldown_hours: this.fb.control<number | null>(24, [Validators.min(0), Validators.max(8760)]),
      is_active: [true],
    },
    { validators: thresholdsOrdered },
  );

  readonly readingForm = this.fb.group({
    rule_id: ['', [Validators.required]],
    value: this.fb.control<number | null>(null, [Validators.required]),
  });

  ngOnInit(): void {
    this.load();
    this.loadRules();
    this.loadReadings();
    this.api.listAssets({ per_page: 100 }).subscribe({
      next: (page) => this.assetOptions.set(page.items),
      error: () => this.assetOptions.set([]),
    });
  }

  conditionColor(status: string): string {
    return colorOf(CONDITION_COLORS, status);
  }

  // --- Plans ---

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listPlans(this.filters()).subscribe({
      next: (page) => {
        this.plans.set(page.items);
        this.meta.set(page.meta);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.error.set(qmcErrorText(error) ?? '');
      },
    });
  }

  onPageChange(page: number): void {
    if (page === (this.meta()?.current_page ?? this.filters().page ?? 1)) {
      return;
    }
    this.applyFilters({ page });
  }

  applyFilters(patch: QmcFilters): void {
    this.filters.update((current) => ({
      ...current,
      ...(patch.page === undefined ? { page: 1 } : {}),
      ...patch,
    }));
    this.load();
  }

  addChecklistItem(title = '', required = true): void {
    this.planForm.controls.checklist.push(checklistGroup(this.fb, title, required));
  }

  openCreatePlan(): void {
    this.planMode.set('create');
    this.editingPlan.set(null);
    this.formError.set(null);
    this.planForm.controls.checklist.clear();
    this.planForm.reset({
      asset_id: '',
      name: '',
      plan_code: '',
      maintenance_type: 'preventive',
      strategy: 'preventive',
      trigger_type: 'time',
      meter_code: '',
      meter_interval_units: null,
      recurrence_unit: 'monthly',
      recurrence_interval: 1,
      lead_time_days: 0,
      next_due_date: '',
      estimated_duration_hours: null,
      estimated_cost: null,
      is_active: true,
      loto_required: false,
      safety_instructions: '',
      required_skills: '',
    });
    this.planForm.controls.asset_id.enable();
    this.planDrawerOpen.set(true);
  }

  openPlan(plan: QmcMaintenancePlan): void {
    this.planMode.set('edit');
    this.editingPlan.set(plan);
    this.formError.set(null);
    this.planForm.controls.checklist.clear();
    for (const item of plan.checklist) {
      this.addChecklistItem(item.title, item.required ?? false);
    }
    this.planForm.reset({
      asset_id: plan.asset_id,
      name: plan.name,
      plan_code: plan.plan_code ?? '',
      maintenance_type: plan.maintenance_type,
      strategy: plan.strategy,
      trigger_type: plan.trigger_type,
      meter_code: plan.meter_code ?? '',
      meter_interval_units: plan.meter_interval_units,
      recurrence_unit: plan.recurrence_unit,
      recurrence_interval: plan.recurrence_interval,
      lead_time_days: plan.lead_time_days,
      next_due_date: plan.next_due_date ?? '',
      estimated_duration_hours: plan.estimated_duration_hours,
      estimated_cost: plan.estimated_cost,
      is_active: plan.is_active,
      loto_required: plan.loto_required,
      safety_instructions: plan.safety_instructions ?? '',
      required_skills: plan.required_skills.join(', '),
    });
    this.planForm.controls.asset_id.disable();
    this.planDrawerOpen.set(true);
  }

  /** The body of the plan save, as the API validates it. */
  planPayload(): QmcMaintenancePlanPayload {
    const value = this.planForm.getRawValue();
    const meterBased = value.trigger_type !== 'time';
    const payload: QmcMaintenancePlanPayload = {
      name: value.name.trim(),
      maintenance_type: value.maintenance_type,
      strategy: value.strategy,
      trigger_type: value.trigger_type,
      meter_code: meterBased ? textOrNull(value.meter_code) : null,
      meter_interval_units: meterBased ? numberOrNull(value.meter_interval_units) : null,
      recurrence_unit: value.recurrence_unit,
      recurrence_interval: numberOrNull(value.recurrence_interval) ?? 1,
      lead_time_days: numberOrNull(value.lead_time_days) ?? 0,
      next_due_date: textOrNull(value.next_due_date),
      estimated_duration_hours: numberOrNull(value.estimated_duration_hours),
      estimated_cost: numberOrNull(value.estimated_cost),
      is_active: value.is_active,
      loto_required: value.loto_required,
      safety_instructions: textOrNull(value.safety_instructions),
      required_skills: splitList(value.required_skills),
      checklist: value.checklist.map((item, index) => ({
        title: item.title.trim(),
        required: item.required,
        sort: index,
      })),
    };
    if (this.planMode() === 'create') {
      payload.asset_id = value.asset_id;
      const code = textOrNull(value.plan_code);
      if (code !== null) {
        payload.plan_code = code;
      }
    }
    return payload;
  }

  async savePlan(): Promise<void> {
    this.planForm.markAllAsTouched();
    if (this.planForm.invalid) {
      return;
    }
    const editing = this.editingPlan();
    const payload = this.planPayload();
    this.saving.set(true);
    this.formError.set(null);
    const outcome = await attempt(() =>
      firstValueFrom(
        editing ? this.api.updatePlan(editing.id, payload) : this.api.createPlan(payload),
      ),
    );
    this.saving.set(false);
    if (this.notifier.outcome(outcome)) {
      this.planDrawerOpen.set(false);
      this.load();
    } else {
      this.formError.set(outcome.error);
    }
  }

  /** "Generate work order now": the API creates the work order of the plan and the screen opens the work orders. */
  async generate(plan: QmcMaintenancePlan): Promise<void> {
    const outcome = await attempt(() => firstValueFrom(this.api.generateWorkOrder(plan.id)));
    if (this.notifier.outcome(outcome)) {
      this.load();
      await this.router.navigate(['/qmc/work-orders']);
    }
  }

  // --- Condition rules and readings ---

  loadRules(): void {
    this.rulesLoading.set(true);
    this.rulesError.set(null);
    this.api.listConditionRules({ per_page: 100 }).subscribe({
      next: (page) => {
        this.rules.set(page.items);
        this.rulesLoading.set(false);
      },
      error: (error: unknown) => {
        this.rulesLoading.set(false);
        this.rulesError.set(qmcErrorText(error) ?? '');
      },
    });
  }

  loadReadings(): void {
    this.api.listConditionReadings({ per_page: 25 }).subscribe({
      next: (page) => this.readings.set(page.items),
      error: () => this.readings.set([]),
    });
  }

  openCreateRule(): void {
    this.editingRule.set(null);
    this.formError.set(null);
    this.ruleForm.reset({
      asset_id: '',
      name: '',
      parameter_code: '',
      unit: '',
      direction: 'above',
      warning_threshold: null,
      critical_threshold: null,
      plan_id: null,
      auto_work_order: false,
      cooldown_hours: 24,
      is_active: true,
    });
    this.ruleDrawerOpen.set(true);
  }

  openRule(rule: QmcConditionRule): void {
    this.editingRule.set(rule);
    this.formError.set(null);
    this.ruleForm.reset({
      asset_id: rule.asset_id,
      name: rule.name,
      parameter_code: rule.parameter_code,
      unit: rule.unit ?? '',
      direction: rule.direction,
      warning_threshold: rule.warning_threshold,
      critical_threshold: rule.critical_threshold,
      plan_id: rule.plan_id,
      auto_work_order: rule.auto_work_order,
      cooldown_hours: rule.cooldown_hours,
      is_active: rule.is_active,
    });
    this.ruleDrawerOpen.set(true);
  }

  /** The body of the rule save (the asset is chosen on creation only). */
  rulePayload(): QmcConditionRulePayload {
    const value = this.ruleForm.getRawValue();
    const payload: QmcConditionRulePayload = {
      name: value.name.trim(),
      parameter_code: value.parameter_code.trim(),
      unit: textOrNull(value.unit),
      direction: value.direction,
      warning_threshold: numberOrNull(value.warning_threshold) ?? 0,
      critical_threshold: numberOrNull(value.critical_threshold) ?? 0,
      plan_id: uuidOrNull(value.plan_id),
      auto_work_order: value.auto_work_order,
      cooldown_hours: numberOrNull(value.cooldown_hours) ?? 0,
      is_active: value.is_active,
    };
    if (this.editingRule() === null) {
      payload.asset_id = value.asset_id;
    }
    return payload;
  }

  async saveRule(): Promise<void> {
    const editing = this.editingRule();
    if (
      this.ruleForm.invalid ||
      (editing === null && this.ruleForm.controls.asset_id.value === '')
    ) {
      this.ruleForm.markAllAsTouched();
      return;
    }
    const payload = this.rulePayload();
    this.saving.set(true);
    this.formError.set(null);
    const outcome = await attempt(() =>
      firstValueFrom(
        editing
          ? this.api.updateConditionRule(editing.id, payload)
          : this.api.createConditionRule(payload),
      ),
    );
    this.saving.set(false);
    if (this.notifier.outcome(outcome)) {
      this.ruleDrawerOpen.set(false);
      this.loadRules();
    } else {
      this.formError.set(outcome.error);
    }
  }

  deleteRule(rule: QmcConditionRule): void {
    this.api.deleteConditionRule(rule.id).subscribe({
      next: (message) => {
        this.notifier.success(message);
        this.loadRules();
      },
      error: (error: unknown) => this.notifier.failure(error),
    });
  }

  async saveReading(): Promise<void> {
    const value = this.readingForm.getRawValue();
    if (this.readingForm.invalid || value.value === null) {
      return;
    }
    this.saving.set(true);
    const outcome = await attempt(() =>
      firstValueFrom(
        this.api.recordConditionReadings([{ rule_id: value.rule_id, value: Number(value.value) }]),
      ),
    );
    this.saving.set(false);
    if (this.notifier.outcome(outcome)) {
      this.readingForm.reset({ rule_id: value.rule_id, value: null });
      this.loadReadings();
      this.loadRules();
    }
  }
}
