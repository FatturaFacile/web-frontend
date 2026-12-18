import { Component, computed, inject, OnInit, signal } from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  QMC_FINAL_INSPECTION_STATUSES,
  QMC_INSPECTION_STATUSES,
  QMC_REFERENCE_TYPES,
  QmcApiService,
  QmcCompleteInspectionPayload,
  QmcFilters,
  QmcFinalInspectionStatus,
  QmcInspection,
  QmcInspectionPlan,
  QmcInspectionResult,
  QmcInstrumentStatus,
  QmcNcr,
  QmcPageMeta,
  QmcQualitativeResult,
  QmcRecordResultsPayload,
  QmcReferenceType,
  QmcResultInput,
  QmcStartInspectionPayload,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { QmcNotifier } from './qmc-notifier';
import {
  evaluateCharacteristic,
  toleranceBar,
  ToleranceBar,
  ToleranceVerdict,
} from './qmc-tolerance.util';
import { QMC_PAGE_SIZE } from './qmc.stores';
import {
  attempt,
  colorOf,
  INSPECTION_STATUS_COLORS,
  numberOrNull,
  OUTCOME_COLORS,
  qmcErrorText,
  qmcLabel,
  textOrNull,
  uuidOrNull,
} from './qmc.util';

/** What the operator typed for one characteristic. */
export interface QmcEntry {
  measured: number | null;
  defects: number | null;
  qualitative: QmcQualitativeResult | null;
}

/** One characteristic of the execution drawer with its live verdict and tolerance bar. */
export interface QmcExecutionRow {
  result: QmcInspectionResult;
  entry: QmcEntry;
  verdict: ToleranceVerdict | null;
  bar: ToleranceBar | null;
}

const EMPTY_ENTRY: QmcEntry = { measured: null, defects: null, qualitative: null };

/** The entries typed in the form start from the values already stored on the results. */
export function entriesOf(results: readonly QmcInspectionResult[]): Record<string, QmcEntry> {
  const entries: Record<string, QmcEntry> = {};
  for (const result of results) {
    entries[result.characteristic_code] = {
      measured: result.measured_value,
      defects: result.defect_count,
      qualitative: result.qualitative_result,
    };
  }
  return entries;
}

/** The rows of the execution drawer: the verdict is evaluated client-side with the rule of the API. */
export function executionRows(
  results: readonly QmcInspectionResult[],
  entries: Record<string, QmcEntry>,
): QmcExecutionRow[] {
  return results.map((result) => {
    const entry = entries[result.characteristic_code] ?? EMPTY_ENTRY;
    return {
      result,
      entry,
      verdict: evaluateCharacteristic(
        result.inspection_type,
        result,
        entry.measured,
        entry.defects,
        entry.qualitative,
      ),
      bar: result.inspection_type === 'quantitative' ? toleranceBar(result, entry.measured) : null,
    };
  });
}

/** The results the operator filled in, as the API receives them. */
export function resultInputs(rows: readonly QmcExecutionRow[]): QmcResultInput[] {
  return rows
    .filter(
      (row) =>
        row.entry.measured !== null || row.entry.defects !== null || row.entry.qualitative !== null,
    )
    .map((row) => {
      switch (row.result.inspection_type) {
        case 'quantitative':
          return {
            characteristic_code: row.result.characteristic_code,
            measured_value: row.entry.measured,
          };
        case 'attribute':
          return {
            characteristic_code: row.result.characteristic_code,
            defect_count: row.entry.defects,
          };
        case 'qualitative':
          return {
            characteristic_code: row.result.characteristic_code,
            qualitative_result: row.entry.qualitative,
          };
      }
    });
}

/**
 * The status the inspection gets on completion with the verdicts typed so far (the rule of the API): every mandatory characteristic needs a
 * result; a failed critical or major characteristic rejects, any other failure or a reading near a limit conditionally approves.
 */
export function suggestedStatus(rows: readonly QmcExecutionRow[]): QmcFinalInspectionStatus | null {
  if (rows.length === 0 || rows.some((row) => row.result.is_mandatory && row.verdict === null)) {
    return null;
  }
  if (
    rows.some(
      (row) =>
        row.verdict === 'fail' &&
        (row.result.severity === 'critical' || row.result.severity === 'major'),
    )
  ) {
    return 'rejected';
  }
  return rows.some((row) => row.verdict === 'fail' || row.verdict === 'warning_near_limit')
    ? 'conditionally_approved'
    : 'passed';
}

/** Inspections: the list, the start of an inspection from a plan and the execution drawer with live tolerance evaluation. */
@Component({
  selector: 'app-qmc-inspections',
  imports: [
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styleUrl: './qmc.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QMC_INSPECTIONS' | translate"
      [subtitle]="'QMC.UI.inspections.subtitle' | translate"
    >
      <button nz-button nzType="primary" data-test="new-inspection" (click)="openStart()">
        {{ 'QMC.UI.inspections.new' | translate }}
      </button>
    </app-page-header>

    <div class="toolbar">
      <label class="field">
        <span>{{ 'QMC.UI.inspections.lot' | translate }}</span>
        <input
          nz-input
          [ngModel]="filters().lot_number ?? ''"
          (ngModelChange)="applyFilters({ lot_number: $event })"
        />
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.common.status' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="filters().status ?? null"
          (ngModelChange)="applyFilters({ status: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="label('INSPECTION_STATUS', status) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.common.from' | translate }}</span>
        <input
          nz-input
          type="date"
          [ngModel]="filters().from ?? ''"
          (ngModelChange)="applyFilters({ from: $event })"
        />
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.common.to' | translate }}</span>
        <input
          nz-input
          type="date"
          [ngModel]="filters().to ?? ''"
          (ngModelChange)="applyFilters({ to: $event })"
        />
      </label>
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
        [nzData]="inspections()"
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
            <th>{{ 'QMC.UI.common.number' | translate }}</th>
            <th>{{ 'QMC.UI.inspections.plan' | translate }}</th>
            <th>{{ 'QMC.UI.inspections.lot' | translate }}</th>
            <th>{{ 'QMC.UI.inspections.reference' | translate }}</th>
            <th>{{ 'QMC.UI.common.status' | translate }}</th>
            <th>{{ 'QMC.UI.inspections.inspectedAt' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <td>{{ row.number }}</td>
              <td>
                {{ row.plan_code }} {{ row.plan_name }}
                @if (row.plan_revision !== null) {
                  (r{{ row.plan_revision }})
                }
              </td>
              <td>{{ row.lot_number ?? '-' }}</td>
              <td>{{ row.reference_label ?? '-' }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(row.status)">{{
                  label('INSPECTION_STATUS', row.status) | translate
                }}</nz-tag>
              </td>
              <td>{{ row.inspected_at ?? '-' }}</td>
              <td>
                <button nz-button nzType="link" data-test="open-inspection" (click)="open(row)">
                  {{
                    (isFinal(row) ? 'QMC.UI.common.view' : 'QMC.UI.inspections.execute') | translate
                  }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && inspections().length === 0 && error() === null) {
        <nz-empty
          data-test="empty"
          [nzNotFoundContent]="'QMC.UI.inspections.empty' | translate"
        ></nz-empty>
      }
    </nz-card>

    <nz-drawer
      [nzVisible]="startOpen()"
      [nzWidth]="560"
      [nzTitle]="'QMC.UI.inspections.new' | translate"
      (nzOnClose)="startOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form class="stack" [formGroup]="startForm" (ngSubmit)="start()" data-test="start-form">
          <label class="field">
            <span>{{ 'QMC.UI.inspections.plan' | translate }} *</span>
            <nz-select
              formControlName="plan_id"
              nzShowSearch
              [nzPlaceHolder]="'QMC.UI.inspections.selectPlan' | translate"
              data-test="start-plan"
            >
              @for (plan of activePlans(); track plan.id) {
                <nz-option
                  [nzValue]="plan.id"
                  [nzLabel]="plan.code + ' - ' + plan.name + ' (r' + plan.revision + ')'"
                ></nz-option>
              }
            </nz-select>
          </label>
          <div class="form-grid">
            <label class="field">
              <span>{{ 'QMC.UI.inspections.lot' | translate }}</span>
              <input nz-input formControlName="lot_number" maxlength="80" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.inspections.serial' | translate }}</span>
              <input nz-input formControlName="serial_number" maxlength="80" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.inspections.referenceType' | translate }}</span>
              <nz-select formControlName="reference_type" nzAllowClear>
                @for (type of referenceTypes; track type) {
                  <nz-option
                    [nzValue]="type"
                    [nzLabel]="label('REFERENCE_TYPE', type) | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.inspections.reference' | translate }}</span>
              <input nz-input formControlName="reference_label" maxlength="200" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.inspections.quantity' | translate }}</span>
              <input
                nz-input
                type="number"
                min="0"
                step="any"
                formControlName="quantity_inspected"
              />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.inspections.inspectorId' | translate }}</span>
              <input nz-input formControlName="inspector_id" maxlength="36" />
              @if (startForm.controls.inspector_id.invalid) {
                <span class="error-text">{{ 'QMC.UI.common.invalidId' | translate }}</span>
              }
            </label>
          </div>
          <label class="inline-row">
            <nz-switch formControlName="auto_ncr"></nz-switch>
            <span>{{ 'QMC.UI.inspections.autoNcr' | translate }}</span>
          </label>
          @if (startError() !== null) {
            <nz-alert
              data-test="start-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="startError() || ('QMC.UI.common.error' | translate)"
            ></nz-alert>
          }
          <div class="inline-row">
            <button nz-button type="button" (click)="startOpen.set(false)">
              {{ 'QMC.UI.common.cancel' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="start"
              [nzLoading]="saving()"
              [disabled]="startForm.invalid || saving()"
            >
              {{ 'QMC.UI.inspections.start' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>

    <nz-drawer
      [nzVisible]="current() !== null"
      [nzWidth]="860"
      [nzTitle]="drawerTitle()"
      (nzOnClose)="closeDrawer()"
    >
      <ng-container *nzDrawerContent>
        @if (current(); as inspection) {
          <div class="inline-row drawer-section" data-test="execution-header">
            <nz-tag [nzColor]="statusColor(inspection.status)">{{
              label('INSPECTION_STATUS', inspection.status) | translate
            }}</nz-tag>
            <span>{{ inspection.plan_code }} {{ inspection.plan_name }}</span>
            @if (inspection.lot_number) {
              <span>{{ 'QMC.UI.inspections.lot' | translate }}: {{ inspection.lot_number }}</span>
            }
            <span class="spacer"></span>
            @if (suggested(); as status) {
              <span data-test="suggested">
                {{ 'QMC.UI.inspections.suggested' | translate }}:
                <nz-tag [nzColor]="statusColor(status)">{{
                  label('INSPECTION_STATUS', status) | translate
                }}</nz-tag>
              </span>
            }
          </div>

          @if (drawerError() !== null) {
            <nz-alert
              class="feedback"
              data-test="drawer-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="drawerError() || ('QMC.UI.common.error' | translate)"
            ></nz-alert>
          }

          @if (!locked()) {
            <label class="field drawer-section">
              <span>{{ 'QMC.UI.inspections.instrument' | translate }}</span>
              <nz-select
                nzAllowClear
                nzShowSearch
                [ngModel]="instrumentId()"
                (ngModelChange)="instrumentId.set($event)"
                [nzPlaceHolder]="'QMC.UI.inspections.selectInstrument' | translate"
              >
                @for (instrument of instruments(); track instrument.id) {
                  <nz-option
                    [nzValue]="instrument.id"
                    [nzLabel]="instrument.code + ' - ' + instrument.name"
                  ></nz-option>
                }
              </nz-select>
            </label>
          }

          @for (row of rows(); track row.result.characteristic_code) {
            <div
              [class]="'tolerance tolerance-' + (row.verdict ?? 'none')"
              data-test="characteristic"
            >
              <div class="inline-row">
                <strong>{{ row.result.name }}</strong>
                <span class="hint">{{ row.result.characteristic_code }}</span>
                @if (row.result.is_mandatory) {
                  <nz-tag>{{ 'QMC.UI.plans.mandatory' | translate }}</nz-tag>
                }
                @if (row.result.severity) {
                  <nz-tag [nzColor]="severityColor(row.result.severity)">{{
                    label('SEVERITY', row.result.severity) | translate
                  }}</nz-tag>
                }
                <span class="spacer"></span>
                @if (row.verdict; as verdict) {
                  <nz-tag [nzColor]="verdictColor(verdict)" data-test="verdict">{{
                    'QMC.UI.tolerance.' + verdict | translate
                  }}</nz-tag>
                } @else {
                  <nz-tag>{{ 'QMC.UI.tolerance.notMeasured' | translate }}</nz-tag>
                }
              </div>

              @switch (row.result.inspection_type) {
                @case ('quantitative') {
                  <label class="field">
                    <span
                      >{{ 'QMC.UI.inspections.measured' | translate }}
                      @if (row.result.unit) {
                        ({{ row.result.unit }})
                      }
                    </span>
                    <input
                      nz-input
                      type="number"
                      step="any"
                      data-test="measured"
                      [disabled]="locked()"
                      [ngModel]="row.entry.measured"
                      (ngModelChange)="setMeasured(row.result.characteristic_code, $event)"
                    />
                  </label>
                  @if (row.bar; as bar) {
                    <div
                      class="tolerance-bar"
                      role="img"
                      [attr.aria-label]="
                        'QMC.UI.tolerance.' + (row.verdict ?? 'notMeasured') | translate
                      "
                    >
                      <div
                        class="tolerance-band"
                        [style.left.%]="bar.bandStart"
                        [style.width.%]="bar.bandEnd - bar.bandStart"
                      ></div>
                      <div
                        class="tolerance-warn"
                        [style.left.%]="bar.bandStart"
                        [style.width.%]="bar.warnLowEnd - bar.bandStart"
                      ></div>
                      <div
                        class="tolerance-warn"
                        [style.left.%]="bar.warnHighStart"
                        [style.width.%]="bar.bandEnd - bar.warnHighStart"
                      ></div>
                      @if (bar.nominal !== null) {
                        <div class="tolerance-nominal" [style.left.%]="bar.nominal"></div>
                      }
                      @if (bar.marker !== null) {
                        <div class="tolerance-marker" [style.left.%]="bar.marker"></div>
                      }
                    </div>
                  }
                  <div class="tolerance-limits">
                    <span>LSL {{ row.result.lsl ?? '-' }}</span>
                    <span
                      >{{ 'QMC.UI.plans.nominal' | translate }}
                      {{ row.result.nominal ?? '-' }}</span
                    >
                    <span>USL {{ row.result.usl ?? '-' }}</span>
                  </div>
                }
                @case ('qualitative') {
                  <div class="inline-row">
                    <span>{{ 'QMC.UI.inspections.verdict' | translate }}</span>
                    <button
                      nz-button
                      type="button"
                      data-test="qualitative-pass"
                      [nzType]="row.entry.qualitative === 'pass' ? 'primary' : 'default'"
                      [attr.aria-pressed]="row.entry.qualitative === 'pass'"
                      [disabled]="locked()"
                      (click)="setQualitative(row.result.characteristic_code, 'pass')"
                    >
                      {{ 'QMC.UI.tolerance.pass' | translate }}
                    </button>
                    <button
                      nz-button
                      type="button"
                      data-test="qualitative-fail"
                      [nzType]="row.entry.qualitative === 'fail' ? 'primary' : 'default'"
                      [nzDanger]="row.entry.qualitative === 'fail'"
                      [attr.aria-pressed]="row.entry.qualitative === 'fail'"
                      [disabled]="locked()"
                      (click)="setQualitative(row.result.characteristic_code, 'fail')"
                    >
                      {{ 'QMC.UI.tolerance.fail' | translate }}
                    </button>
                  </div>
                }
                @case ('attribute') {
                  <label class="field">
                    <span
                      >{{ 'QMC.UI.inspections.defects' | translate }} ({{
                        'QMC.UI.plans.maxDefects' | translate
                      }}: {{ row.result.max_defects ?? 0 }})</span
                    >
                    <input
                      nz-input
                      type="number"
                      min="0"
                      step="1"
                      data-test="defects"
                      [disabled]="locked()"
                      [ngModel]="row.entry.defects"
                      (ngModelChange)="setDefects(row.result.characteristic_code, $event)"
                    />
                  </label>
                }
              }
            </div>
          }

          <div class="inline-row drawer-section">
            @if (!locked()) {
              <button
                nz-button
                data-test="save-results"
                [nzLoading]="saving()"
                [disabled]="saving()"
                (click)="saveResults()"
              >
                {{ 'QMC.UI.inspections.saveResults' | translate }}
              </button>
            }
            @if (canRaiseNcr()) {
              <button
                nz-button
                nzDanger
                data-test="raise-ncr"
                [nzLoading]="saving()"
                [disabled]="saving()"
                (click)="raiseNcr()"
              >
                {{ 'QMC.UI.inspections.createNcr' | translate }}
              </button>
            }
            @if (inspection.ncr_id) {
              <a
                nz-button
                nzType="link"
                routerLink="/qmc/ncrs"
                [queryParams]="{ id: inspection.ncr_id }"
                >{{ 'QMC.UI.inspections.openNcr' | translate }}</a
              >
            }
          </div>

          @if (createdNcr(); as ncr) {
            <nz-alert
              class="feedback"
              data-test="ncr-created"
              nzType="success"
              nzShowIcon
              [nzMessage]="ncr.number + ' - ' + ncr.title"
            ></nz-alert>
          }

          @if (!locked()) {
            <form class="panel stack" [formGroup]="completeForm" data-test="complete-form">
              <h3>{{ 'QMC.UI.inspections.completeTitle' | translate }}</h3>
              <div class="form-grid">
                <label class="field">
                  <span>{{ 'QMC.UI.inspections.quantity' | translate }}</span>
                  <input
                    nz-input
                    type="number"
                    min="0"
                    step="any"
                    formControlName="quantity_inspected"
                  />
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.inspections.rejected' | translate }}</span>
                  <input
                    nz-input
                    type="number"
                    min="0"
                    step="any"
                    formControlName="quantity_rejected"
                  />
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.inspections.override' | translate }}</span>
                  <nz-select
                    formControlName="override_status"
                    nzAllowClear
                    [nzPlaceHolder]="'QMC.UI.inspections.noOverride' | translate"
                  >
                    @for (status of finalStatuses; track status) {
                      <nz-option
                        [nzValue]="status"
                        [nzLabel]="label('INSPECTION_STATUS', status) | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field wide">
                  <span>{{ 'QMC.UI.inspections.dispositionNotes' | translate }}</span>
                  <textarea
                    nz-input
                    rows="2"
                    formControlName="disposition_notes"
                    maxlength="5000"
                  ></textarea>
                </label>
              </div>
              <label class="inline-row">
                <nz-switch formControlName="auto_ncr"></nz-switch>
                <span>{{ 'QMC.UI.inspections.autoNcr' | translate }}</span>
              </label>
              <div class="inline-row">
                <button
                  nz-button
                  nzType="primary"
                  data-test="complete"
                  [nzLoading]="saving()"
                  [disabled]="saving()"
                  (click)="complete()"
                >
                  {{ 'QMC.UI.inspections.complete' | translate }}
                </button>
              </div>
            </form>
          } @else if (inspection.disposition_notes) {
            <p>{{ inspection.disposition_notes }}</p>
          }
        } @else if (drawerLoading()) {
          <p>{{ 'QMC.UI.common.loading' | translate }}</p>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class QmcInspectionsComponent implements OnInit {
  private readonly api = inject(QmcApiService);
  private readonly notifier = inject(QmcNotifier);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly route = inject(ActivatedRoute);

  readonly pageSize = QMC_PAGE_SIZE;
  readonly statuses = QMC_INSPECTION_STATUSES;
  readonly finalStatuses = QMC_FINAL_INSPECTION_STATUSES;
  readonly referenceTypes = QMC_REFERENCE_TYPES;
  readonly label = qmcLabel;

  readonly inspections = signal<QmcInspection[]>([]);
  readonly meta = signal<QmcPageMeta | null>(null);
  readonly filters = signal<QmcFilters>({ per_page: QMC_PAGE_SIZE, page: 1 });
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);

  readonly startOpen = signal(false);
  readonly startError = signal<string | null>(null);
  readonly activePlans = signal<QmcInspectionPlan[]>([]);
  readonly instruments = signal<QmcInstrumentStatus[]>([]);

  readonly current = signal<QmcInspection | null>(null);
  readonly drawerLoading = signal(false);
  readonly drawerError = signal<string | null>(null);
  readonly entries = signal<Record<string, QmcEntry>>({});
  readonly instrumentId = signal<string | null>(null);
  readonly createdNcr = signal<QmcNcr | null>(null);

  readonly rows = computed(() => executionRows(this.current()?.results ?? [], this.entries()));
  readonly suggested = computed(() => (this.locked() ? null : suggestedStatus(this.rows())));
  readonly locked = computed(() => {
    const status = this.current()?.status;
    return status === 'passed' || status === 'conditionally_approved' || status === 'rejected';
  });
  readonly canRaiseNcr = computed(() => {
    const inspection = this.current();
    return (
      inspection !== null &&
      inspection.ncr_id === null &&
      (this.locked() || this.rows().some((row) => row.verdict === 'fail'))
    );
  });

  readonly startForm = this.fb.group({
    plan_id: ['', [Validators.required]],
    lot_number: [''],
    serial_number: [''],
    reference_type: this.fb.control<QmcReferenceType | null>(null),
    reference_label: [''],
    quantity_inspected: this.fb.control<number | null>(null, [Validators.min(0)]),
    inspector_id: ['', [Validators.pattern(/^$|^[0-9a-fA-F-]{36}$/)]],
    auto_ncr: [true],
  });

  readonly completeForm = this.fb.group({
    quantity_inspected: this.fb.control<number | null>(null, [Validators.min(0)]),
    quantity_rejected: this.fb.control<number | null>(null, [Validators.min(0)]),
    override_status: this.fb.control<QmcFinalInspectionStatus | null>(null),
    disposition_notes: [''],
    auto_ncr: [true],
  });

  ngOnInit(): void {
    this.load();
    if (this.route.snapshot.queryParamMap.get('new')) {
      this.openStart();
    }
  }

  statusColor(status: string | null): string {
    return colorOf(INSPECTION_STATUS_COLORS, status);
  }

  severityColor(severity: string): string {
    return colorOf({ minor: 'gold', major: 'orange', critical: 'red' }, severity);
  }

  verdictColor(verdict: ToleranceVerdict): string {
    return colorOf(OUTCOME_COLORS, verdict);
  }

  isFinal(inspection: QmcInspection): boolean {
    return (QMC_FINAL_INSPECTION_STATUSES as readonly string[]).includes(inspection.status);
  }

  drawerTitle(): string {
    return this.current()?.number ?? '';
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listInspections(this.filters()).subscribe({
      next: (page) => {
        this.inspections.set(page.items);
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

  // --- Start ---

  openStart(): void {
    this.startError.set(null);
    this.startForm.reset({
      plan_id: '',
      lot_number: '',
      serial_number: '',
      reference_type: null,
      reference_label: '',
      quantity_inspected: null,
      inspector_id: '',
      auto_ncr: true,
    });
    this.startOpen.set(true);
    this.api.listInspectionPlans({ status: 'active', per_page: 100 }).subscribe({
      next: (page) => this.activePlans.set(page.items),
      error: (error: unknown) => this.notifier.failure(error),
    });
  }

  async start(): Promise<void> {
    if (this.startForm.invalid) {
      this.startForm.markAllAsTouched();
      return;
    }
    const value = this.startForm.getRawValue();
    const payload: QmcStartInspectionPayload = {
      plan_id: value.plan_id,
      lot_number: textOrNull(value.lot_number),
      serial_number: textOrNull(value.serial_number),
      reference_type: value.reference_type,
      reference_label: textOrNull(value.reference_label),
      inspector_id: uuidOrNull(value.inspector_id),
      quantity_inspected: numberOrNull(value.quantity_inspected),
      auto_ncr: value.auto_ncr,
    };
    this.saving.set(true);
    this.startError.set(null);
    const outcome = await attempt(() => firstValueFrom(this.api.startInspection(payload)));
    this.saving.set(false);
    if (this.notifier.outcome(outcome)) {
      this.startOpen.set(false);
      this.load();
      if (outcome.data) {
        this.open(outcome.data);
      }
    } else {
      this.startError.set(outcome.error);
    }
  }

  // --- Execution ---

  open(inspection: QmcInspection): void {
    this.drawerLoading.set(true);
    this.drawerError.set(null);
    this.createdNcr.set(null);
    this.api.getInspection(inspection.id).subscribe({
      next: (full) => {
        this.show(full);
        this.drawerLoading.set(false);
        if (this.instruments().length === 0) {
          this.api
            .listInstrumentStatus({ per_page: 100 })
            .subscribe({ next: (page) => this.instruments.set(page.items) });
        }
      },
      error: (error: unknown) => {
        this.drawerLoading.set(false);
        this.notifier.failure(error);
      },
    });
  }

  /** Shows an inspection; the completion form is refilled only when the inspection is opened or completed, not when its results are saved. */
  private show(inspection: QmcInspection, resetCompletion = true): void {
    this.current.set(inspection);
    this.entries.set(entriesOf(inspection.results ?? []));
    this.instrumentId.set(inspection.instrument_id);
    if (!resetCompletion) {
      return;
    }
    this.completeForm.reset({
      quantity_inspected: inspection.quantity_inspected,
      quantity_rejected: inspection.quantity_rejected,
      override_status: null,
      disposition_notes: inspection.disposition_notes ?? '',
      auto_ncr: inspection.auto_ncr,
    });
  }

  closeDrawer(): void {
    this.current.set(null);
    this.load();
  }

  setMeasured(code: string, value: number | string | null): void {
    this.patchEntry(code, { measured: numberOrNull(value) });
  }

  setDefects(code: string, value: number | string | null): void {
    this.patchEntry(code, { defects: numberOrNull(value) });
  }

  setQualitative(code: string, value: QmcQualitativeResult | null): void {
    this.patchEntry(code, { qualitative: value });
  }

  private patchEntry(code: string, patch: Partial<QmcEntry>): void {
    this.entries.update((entries) => ({
      ...entries,
      [code]: { ...(entries[code] ?? EMPTY_ENTRY), ...patch },
    }));
  }

  /** The body of the results save. */
  resultsPayload(): QmcRecordResultsPayload {
    return { instrument_id: this.instrumentId(), results: resultInputs(this.rows()) };
  }

  /** Saves the typed results; the API answers the stored outcomes, which replace the local verdicts. */
  async saveResults(): Promise<boolean> {
    const inspection = this.current();
    const payload = this.resultsPayload();
    if (inspection === null || payload.results.length === 0) {
      return true;
    }
    this.saving.set(true);
    this.drawerError.set(null);
    const outcome = await attempt(() =>
      firstValueFrom(this.api.recordInspectionResults(inspection.id, payload)),
    );
    this.saving.set(false);
    if (outcome.ok && outcome.data) {
      this.show({ ...outcome.data, results: outcome.data.results ?? inspection.results }, false);
      this.notifier.success(outcome.message ?? '');
      return true;
    }
    this.drawerError.set(outcome.error);
    return false;
  }

  async complete(): Promise<void> {
    const inspection = this.current();
    if (inspection === null || this.completeForm.invalid) {
      return;
    }
    if (!(await this.saveResults())) {
      return;
    }
    const value = this.completeForm.getRawValue();
    const payload: QmcCompleteInspectionPayload = {
      auto_ncr: value.auto_ncr,
      override_status: value.override_status,
      disposition_notes: textOrNull(value.disposition_notes),
      quantity_inspected: numberOrNull(value.quantity_inspected),
      quantity_rejected: numberOrNull(value.quantity_rejected),
    };
    this.saving.set(true);
    const outcome = await attempt(() =>
      firstValueFrom(this.api.completeInspection(inspection.id, payload)),
    );
    this.saving.set(false);
    if (this.notifier.outcome(outcome) && outcome.data) {
      this.show({ ...outcome.data, results: outcome.data.results ?? inspection.results });
      this.load();
    } else {
      this.drawerError.set(outcome.error);
    }
  }

  /** One-click NCR from the failed characteristics of the inspection. */
  async raiseNcr(): Promise<void> {
    const inspection = this.current();
    if (inspection === null) {
      return;
    }
    if (!this.locked() && !(await this.saveResults())) {
      return;
    }
    this.saving.set(true);
    const outcome = await attempt(() =>
      firstValueFrom(this.api.raiseNcrFromInspection(inspection.id)),
    );
    this.saving.set(false);
    if (this.notifier.outcome(outcome) && outcome.data) {
      this.createdNcr.set(outcome.data);
      this.current.update((current) =>
        current ? { ...current, ncr_id: outcome.data?.id ?? current.ncr_id } : current,
      );
    } else {
      this.drawerError.set(outcome.error);
    }
  }
}
