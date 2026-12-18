import { Component, inject, OnInit, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  AbstractControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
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
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  QMC_INSPECTION_SCOPES,
  QMC_INSPECTION_TYPES,
  QMC_PLAN_STATUSES,
  QMC_SAMPLING_METHODS,
  QMC_SEVERITIES,
  QmcApiService,
  QmcFilters,
  QmcInspectionPlan,
  QmcInspectionPlanItem,
  QmcInspectionPlanItemPayload,
  QmcInspectionPlanPayload,
  QmcInspectionScope,
  QmcInspectionType,
  QmcPageMeta,
  QmcPlanStatus,
  QmcSamplingMethod,
  QmcSeverity,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { QmcNotifier } from './qmc-notifier';
import { QMC_PAGE_SIZE } from './qmc.stores';
import {
  attempt,
  colorOf,
  numberOrNull,
  qmcErrorText,
  qmcLabel,
  textOrNull,
  uuidOrNull,
} from './qmc.util';

type PlanMode = 'create' | 'edit' | 'view';

const STATUS_COLORS: Record<string, string> = {
  draft: 'default',
  active: 'green',
  obsolete: 'red',
};

/** The limits of a characteristic must be ordered: the lower specification limit cannot be above the upper one. */
function limitsOrdered(control: AbstractControl): ValidationErrors | null {
  const lsl = numberOrNull(control.get('lsl')?.value as number | null);
  const usl = numberOrNull(control.get('usl')?.value as number | null);
  return lsl !== null && usl !== null && lsl > usl ? { limitsOrder: true } : null;
}

/** AQL sampling needs the level and fixed sampling the sample size. */
function samplingComplete(control: AbstractControl): ValidationErrors | null {
  const method = control.get('sampling_method')?.value as QmcSamplingMethod | undefined;
  const aql = textOrNull(control.get('aql_level')?.value as string | null);
  const size = numberOrNull(control.get('sample_size')?.value as number | null);
  if (method === 'aql' && aql === null) {
    return { aqlLevel: true };
  }
  if (method === 'fixed' && (size === null || size < 1)) {
    return { sampleSize: true };
  }
  return null;
}

/** One characteristic of the plan: the controls depend on the inspection type. */
function characteristicGroup(fb: NonNullableFormBuilder, item?: QmcInspectionPlanItem) {
  return fb.group(
    {
      characteristic_code: [
        item?.characteristic_code ?? '',
        [Validators.required, Validators.maxLength(60)],
      ],
      name: [item?.name ?? '', [Validators.required, Validators.maxLength(200)]],
      inspection_type: [
        (item?.inspection_type ?? 'quantitative') as QmcInspectionType,
        [Validators.required],
      ],
      unit: [item?.unit ?? ''],
      nominal: fb.control<number | null>(item?.nominal ?? null),
      lsl: fb.control<number | null>(item?.lsl ?? null),
      usl: fb.control<number | null>(item?.usl ?? null),
      warning_margin_pct: fb.control<number | null>(item?.warning_margin_pct ?? 10, [
        Validators.min(0),
        Validators.max(100),
      ]),
      severity: fb.control<QmcSeverity | null>(item?.severity ?? null),
      instrument_type: [item?.instrument_type ?? ''],
      is_mandatory: [item?.is_mandatory ?? true],
      max_defects: fb.control<number | null>(item?.max_defects ?? null, [Validators.min(0)]),
    },
    { validators: limitsOrdered },
  );
}

type CharacteristicGroup = ReturnType<typeof characteristicGroup>;

/** Inspection plans: the list, and the master-detail builder of the characteristics with ISO 9001, IATF 16949 and GMP standards. */
@Component({
  selector: 'app-qmc-inspection-plans',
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
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styleUrl: './qmc.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QMC_INSPECTION_PLANS' | translate"
      [subtitle]="'QMC.UI.plans.subtitle' | translate"
    >
      <button nz-button nzType="primary" data-test="new-plan" (click)="openCreate()">
        {{ 'QMC.UI.plans.new' | translate }}
      </button>
    </app-page-header>

    <div class="toolbar">
      <label class="field">
        <span>{{ 'QMC.UI.common.search' | translate }}</span>
        <input
          nz-input
          data-test="filter-q"
          [ngModel]="filters().q ?? ''"
          (ngModelChange)="applyFilters({ q: $event })"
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
              [nzLabel]="label('PLAN_STATUS', status) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.plans.scope' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="filters().scope ?? null"
          (ngModelChange)="applyFilters({ scope: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          @for (scope of scopes; track scope) {
            <nz-option
              [nzValue]="scope"
              [nzLabel]="label('PLAN_SCOPE', scope) | translate"
            ></nz-option>
          }
        </nz-select>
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
            <th>{{ 'QMC.UI.common.code' | translate }}</th>
            <th>{{ 'QMC.UI.common.name' | translate }}</th>
            <th>{{ 'QMC.UI.plans.revision' | translate }}</th>
            <th>{{ 'QMC.UI.plans.scope' | translate }}</th>
            <th>{{ 'QMC.UI.plans.standards' | translate }}</th>
            <th>{{ 'QMC.UI.plans.characteristics' | translate }}</th>
            <th>{{ 'QMC.UI.common.status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (plan of table.data; track plan.id) {
            <tr>
              <td>{{ plan.code }}</td>
              <td>{{ plan.name }}</td>
              <td>{{ plan.revision }}</td>
              <td>{{ label('PLAN_SCOPE', plan.scope) | translate }}</td>
              <td>
                <div class="badges">
                  @if (plan.standards?.iso_9001) {
                    <nz-tag nzColor="blue">ISO 9001</nz-tag>
                  }
                  @if (plan.standards?.iatf_16949) {
                    <nz-tag nzColor="geekblue">IATF 16949</nz-tag>
                  }
                  @if (plan.standards?.gmp) {
                    <nz-tag nzColor="purple">GMP</nz-tag>
                  }
                </div>
              </td>
              <td class="num">{{ plan.items_count ?? '-' }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(plan.status)">{{
                  label('PLAN_STATUS', plan.status) | translate
                }}</nz-tag>
              </td>
              <td>
                <div class="row-actions">
                  <button nz-button nzType="link" (click)="openPlan(plan)">
                    {{
                      (plan.status === 'draft' ? 'QMC.UI.common.edit' : 'QMC.UI.common.view')
                        | translate
                    }}
                  </button>
                  @if (plan.status === 'draft') {
                    <button
                      nz-button
                      nzType="link"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'QMC.UI.plans.activateConfirm' | translate"
                      (nzOnConfirm)="activate(plan)"
                    >
                      {{ 'QMC.UI.plans.activate' | translate }}
                    </button>
                  }
                  @if (plan.status === 'active') {
                    <button
                      nz-button
                      nzType="link"
                      nz-popconfirm
                      [nzPopconfirmTitle]="'QMC.UI.plans.reviseConfirm' | translate"
                      (nzOnConfirm)="revise(plan)"
                    >
                      {{ 'QMC.UI.plans.newRevision' | translate }}
                    </button>
                  }
                  @if (plan.status === 'draft') {
                    <button
                      nz-button
                      nzType="link"
                      nzDanger
                      nz-popconfirm
                      [nzPopconfirmTitle]="'QMC.UI.common.deleteConfirm' | translate"
                      (nzOnConfirm)="remove(plan)"
                    >
                      {{ 'QMC.UI.common.delete' | translate }}
                    </button>
                  }
                </div>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && plans().length === 0 && error() === null) {
        <nz-empty
          data-test="empty"
          [nzNotFoundContent]="'QMC.UI.plans.empty' | translate"
        ></nz-empty>
      }
    </nz-card>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      [nzWidth]="880"
      [nzTitle]="drawerTitle() | translate"
      (nzOnClose)="closeDrawer()"
    >
      <ng-container *nzDrawerContent>
        <form [formGroup]="form" (ngSubmit)="save()" data-test="plan-form">
          <fieldset class="stack" [disabled]="mode() === 'view'">
            <div class="form-grid">
              <label class="field">
                <span>{{ 'QMC.UI.common.code' | translate }} *</span>
                <input nz-input formControlName="code" maxlength="60" data-test="plan-code" />
                @if (form.controls.code.touched && form.controls.code.invalid) {
                  <span class="error-text">{{ 'QMC.UI.plans.codeInvalid' | translate }}</span>
                }
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.common.name' | translate }} *</span>
                <input nz-input formControlName="name" maxlength="200" data-test="plan-name" />
                @if (form.controls.name.touched && form.controls.name.invalid) {
                  <span class="error-text">{{ 'QMC.UI.common.required' | translate }}</span>
                }
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.plans.scope' | translate }} *</span>
                <nz-select formControlName="scope">
                  @for (scope of scopes; track scope) {
                    <nz-option
                      [nzValue]="scope"
                      [nzLabel]="label('PLAN_SCOPE', scope) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.plans.itemCategory' | translate }}</span>
                <input nz-input formControlName="item_category" maxlength="120" />
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.plans.itemId' | translate }}</span>
                <input nz-input formControlName="item_id" maxlength="36" />
                @if (form.controls.item_id.invalid) {
                  <span class="error-text">{{ 'QMC.UI.common.invalidId' | translate }}</span>
                }
              </label>
              <label class="field">
                <span>{{ 'QMC.UI.plans.productionOrder' | translate }}</span>
                <input nz-input formControlName="production_order_reference" maxlength="80" />
              </label>
            </div>

            <div class="inline-row" data-test="standards">
              <span>{{ 'QMC.UI.plans.standards' | translate }}</span>
              <label><input type="checkbox" formControlName="iso_9001" /> ISO 9001</label>
              <label><input type="checkbox" formControlName="iatf_16949" /> IATF 16949</label>
              <label><input type="checkbox" formControlName="gmp" /> GMP</label>
            </div>

            <div class="form-grid">
              <label class="field">
                <span>{{ 'QMC.UI.plans.sampling' | translate }}</span>
                <nz-select formControlName="sampling_method" data-test="plan-sampling">
                  @for (method of samplingMethods; track method) {
                    <nz-option
                      [nzValue]="method"
                      [nzLabel]="label('SAMPLING_METHOD', method) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              @if (form.controls.sampling_method.value === 'aql') {
                <label class="field">
                  <span>{{ 'QMC.UI.plans.aqlLevel' | translate }} *</span>
                  <input nz-input formControlName="aql_level" maxlength="20" />
                  @if (form.hasError('aqlLevel')) {
                    <span class="error-text">{{ 'QMC.UI.plans.aqlRequired' | translate }}</span>
                  }
                </label>
              }
              @if (form.controls.sampling_method.value === 'fixed') {
                <label class="field">
                  <span>{{ 'QMC.UI.plans.sampleSize' | translate }} *</span>
                  <input nz-input type="number" min="1" formControlName="sample_size" />
                  @if (form.hasError('sampleSize')) {
                    <span class="error-text">{{
                      'QMC.UI.plans.sampleSizeRequired' | translate
                    }}</span>
                  }
                </label>
              }
              <label class="field wide">
                <span>{{ 'QMC.UI.common.description' | translate }}</span>
                <textarea
                  nz-input
                  rows="2"
                  formControlName="description"
                  maxlength="5000"
                ></textarea>
              </label>
            </div>

            <h3 class="section-title">{{ 'QMC.UI.plans.characteristics' | translate }}</h3>
            @if (form.controls.items.length === 0) {
              <nz-alert
                nzType="info"
                nzShowIcon
                [nzMessage]="'QMC.UI.plans.noCharacteristics' | translate"
              ></nz-alert>
            }
            <div formArrayName="items">
              @for (group of form.controls.items.controls; track group; let i = $index) {
                <div class="characteristic" [formGroupName]="i" data-test="characteristic">
                  <div class="form-grid">
                    <label class="field">
                      <span>{{ 'QMC.UI.common.code' | translate }} *</span>
                      <input nz-input formControlName="characteristic_code" maxlength="60" />
                    </label>
                    <label class="field">
                      <span>{{ 'QMC.UI.common.name' | translate }} *</span>
                      <input nz-input formControlName="name" maxlength="200" />
                    </label>
                    <label class="field">
                      <span>{{ 'QMC.UI.plans.type' | translate }} *</span>
                      <nz-select formControlName="inspection_type">
                        @for (type of types; track type) {
                          <nz-option
                            [nzValue]="type"
                            [nzLabel]="label('INSPECTION_TYPE', type) | translate"
                          ></nz-option>
                        }
                      </nz-select>
                    </label>
                    <label class="field">
                      <span>{{ 'QMC.UI.plans.severity' | translate }}</span>
                      <nz-select formControlName="severity" nzAllowClear>
                        @for (severity of severities; track severity) {
                          <nz-option
                            [nzValue]="severity"
                            [nzLabel]="label('SEVERITY', severity) | translate"
                          ></nz-option>
                        }
                      </nz-select>
                    </label>
                    @if (group.controls.inspection_type.value === 'quantitative') {
                      <label class="field">
                        <span>{{ 'QMC.UI.plans.unit' | translate }}</span>
                        <input nz-input formControlName="unit" maxlength="20" />
                      </label>
                      <label class="field">
                        <span>{{ 'QMC.UI.plans.nominal' | translate }}</span>
                        <input nz-input type="number" step="any" formControlName="nominal" />
                      </label>
                      <label class="field">
                        <span>LSL</span>
                        <input nz-input type="number" step="any" formControlName="lsl" />
                      </label>
                      <label class="field">
                        <span>USL</span>
                        <input nz-input type="number" step="any" formControlName="usl" />
                      </label>
                      <label class="field">
                        <span>{{ 'QMC.UI.plans.warningMargin' | translate }} (%)</span>
                        <input
                          nz-input
                          type="number"
                          min="0"
                          max="100"
                          step="any"
                          formControlName="warning_margin_pct"
                        />
                      </label>
                    }
                    @if (group.controls.inspection_type.value === 'attribute') {
                      <label class="field">
                        <span>{{ 'QMC.UI.plans.maxDefects' | translate }}</span>
                        <input nz-input type="number" min="0" formControlName="max_defects" />
                      </label>
                    }
                    <label class="field">
                      <span>{{ 'QMC.UI.plans.instrumentType' | translate }}</span>
                      <input nz-input formControlName="instrument_type" maxlength="80" />
                    </label>
                    <label class="field">
                      <span>{{ 'QMC.UI.plans.mandatory' | translate }}</span>
                      <nz-switch formControlName="is_mandatory"></nz-switch>
                    </label>
                  </div>
                  @if (group.hasError('limitsOrder')) {
                    <p class="error-text" data-test="limits-error">
                      {{ 'QMC.UI.plans.limitsOrder' | translate }}
                    </p>
                  }
                  @if (mode() !== 'view') {
                    <button
                      nz-button
                      nzType="link"
                      nzDanger
                      type="button"
                      (click)="removeCharacteristic(i)"
                    >
                      {{ 'QMC.UI.plans.removeCharacteristic' | translate }}
                    </button>
                  }
                </div>
              }
            </div>
            @if (mode() !== 'view') {
              <button
                nz-button
                type="button"
                data-test="add-characteristic"
                (click)="addCharacteristic()"
              >
                {{ 'QMC.UI.plans.addCharacteristic' | translate }}
              </button>
            }
          </fieldset>

          @if (formError() !== null) {
            <nz-alert
              class="feedback"
              data-test="form-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="formError() || ('QMC.UI.common.error' | translate)"
            ></nz-alert>
          }

          <div class="inline-row section-title">
            <button nz-button type="button" (click)="closeDrawer()">
              {{ 'QMC.UI.common.close' | translate }}
            </button>
            @if (mode() !== 'view') {
              <button
                nz-button
                nzType="primary"
                type="submit"
                data-test="save-plan"
                [nzLoading]="saving()"
                [disabled]="form.invalid || saving() || form.controls.items.length === 0"
              >
                {{ 'QMC.UI.common.save' | translate }}
              </button>
            }
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
})
export class QmcInspectionPlansComponent implements OnInit {
  private readonly api = inject(QmcApiService);
  private readonly notifier = inject(QmcNotifier);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly pageSize = QMC_PAGE_SIZE;
  readonly statuses = QMC_PLAN_STATUSES;
  readonly scopes = QMC_INSPECTION_SCOPES;
  readonly samplingMethods = QMC_SAMPLING_METHODS;
  readonly types = QMC_INSPECTION_TYPES;
  readonly severities = QMC_SEVERITIES;
  readonly label = qmcLabel;

  readonly plans = signal<QmcInspectionPlan[]>([]);
  readonly meta = signal<QmcPageMeta | null>(null);
  readonly filters = signal<QmcFilters>({ per_page: QMC_PAGE_SIZE, page: 1 });
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly drawerOpen = signal(false);
  readonly mode = signal<PlanMode>('create');
  readonly editing = signal<QmcInspectionPlan | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);

  readonly form = this.fb.group(
    {
      code: [
        '',
        [Validators.required, Validators.maxLength(60), Validators.pattern(/^[A-Za-z0-9_.\-/]+$/)],
      ],
      name: ['', [Validators.required, Validators.maxLength(200)]],
      scope: ['incoming' as QmcInspectionScope, [Validators.required]],
      item_id: ['', [Validators.pattern(/^$|^[0-9a-fA-F-]{36}$/)]],
      item_category: [''],
      production_order_reference: [''],
      iso_9001: [true],
      iatf_16949: [false],
      gmp: [false],
      sampling_method: ['full' as QmcSamplingMethod],
      aql_level: [''],
      sample_size: this.fb.control<number | null>(null),
      description: [''],
      items: this.fb.array<CharacteristicGroup>([]),
    },
    { validators: samplingComplete },
  );

  ngOnInit(): void {
    this.load();
  }

  statusColor(status: QmcPlanStatus): string {
    return colorOf(STATUS_COLORS, status);
  }

  drawerTitle(): string {
    const mode = this.mode();
    return mode === 'create'
      ? 'QMC.UI.plans.new'
      : mode === 'edit'
        ? 'QMC.UI.plans.edit'
        : 'QMC.UI.plans.view';
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listInspectionPlans(this.filters()).subscribe({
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

  addCharacteristic(item?: QmcInspectionPlanItem): void {
    this.form.controls.items.push(characteristicGroup(this.fb, item));
  }

  removeCharacteristic(index: number): void {
    this.form.controls.items.removeAt(index);
  }

  openCreate(): void {
    this.editing.set(null);
    this.mode.set('create');
    this.formError.set(null);
    this.resetForm();
    this.addCharacteristic();
    this.form.enable();
    this.form.controls.code.enable();
    this.drawerOpen.set(true);
  }

  /** Opens a plan with its characteristics: a draft is edited, the other statuses are read only (a new revision is the way to change them). */
  openPlan(plan: QmcInspectionPlan): void {
    this.formError.set(null);
    this.api.getInspectionPlan(plan.id).subscribe({
      next: (full) => {
        this.editing.set(full);
        this.mode.set(full.status === 'draft' ? 'edit' : 'view');
        this.resetForm(full);
        for (const item of full.items ?? []) {
          this.addCharacteristic(item);
        }
        this.drawerOpen.set(true);
      },
      error: (error: unknown) => this.notifier.failure(error),
    });
  }

  closeDrawer(): void {
    this.drawerOpen.set(false);
  }

  private resetForm(plan?: QmcInspectionPlan): void {
    this.form.controls.items.clear();
    this.form.reset({
      code: plan?.code ?? '',
      name: plan?.name ?? '',
      scope: plan?.scope ?? 'incoming',
      item_id: plan?.item_id ?? '',
      item_category: plan?.item_category ?? '',
      production_order_reference: plan?.production_order_reference ?? '',
      iso_9001: plan?.standards?.iso_9001 ?? (plan ? false : true),
      iatf_16949: plan?.standards?.iatf_16949 ?? false,
      gmp: plan?.standards?.gmp ?? false,
      sampling_method: plan?.sampling_method ?? 'full',
      aql_level: plan?.aql_level ?? '',
      sample_size: plan?.sample_size ?? null,
      description: plan?.description ?? '',
    });
    if (plan) {
      this.form.controls.code.disable();
    }
  }

  /** The body of the save, as the API validates it. */
  buildPayload(): QmcInspectionPlanPayload {
    const value = this.form.getRawValue();
    const items: QmcInspectionPlanItemPayload[] = value.items.map((item, index) => {
      const quantitative = item.inspection_type === 'quantitative';
      return {
        characteristic_code: item.characteristic_code.trim(),
        name: item.name.trim(),
        inspection_type: item.inspection_type,
        unit: quantitative ? textOrNull(item.unit) : null,
        nominal: quantitative ? numberOrNull(item.nominal) : null,
        lsl: quantitative ? numberOrNull(item.lsl) : null,
        usl: quantitative ? numberOrNull(item.usl) : null,
        warning_margin_pct: quantitative ? numberOrNull(item.warning_margin_pct) : null,
        severity: item.severity,
        instrument_type: textOrNull(item.instrument_type),
        is_mandatory: item.is_mandatory,
        sort_order: index,
        max_defects: item.inspection_type === 'attribute' ? numberOrNull(item.max_defects) : null,
      };
    });

    const payload: QmcInspectionPlanPayload = {
      name: value.name.trim(),
      scope: value.scope,
      item_id: uuidOrNull(value.item_id),
      item_category: textOrNull(value.item_category),
      production_order_reference: textOrNull(value.production_order_reference),
      standards: { iso_9001: value.iso_9001, iatf_16949: value.iatf_16949, gmp: value.gmp },
      sampling_method: value.sampling_method,
      aql_level: value.sampling_method === 'aql' ? textOrNull(value.aql_level) : null,
      sample_size: value.sampling_method === 'fixed' ? numberOrNull(value.sample_size) : null,
      description: textOrNull(value.description),
      items,
    };
    if (this.editing() === null) {
      payload.code = value.code.trim();
    }
    return payload;
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    this.saving.set(true);
    this.formError.set(null);
    const editing = this.editing();
    const payload = this.buildPayload();
    const outcome = await attempt(() =>
      firstValueFrom(
        editing
          ? this.api.updateInspectionPlan(editing.id, payload)
          : this.api.createInspectionPlan(payload),
      ),
    );
    this.saving.set(false);
    if (this.notifier.outcome(outcome)) {
      this.drawerOpen.set(false);
      this.load();
    } else {
      this.formError.set(outcome.error);
    }
  }

  activate(plan: QmcInspectionPlan): void {
    this.api.activateInspectionPlan(plan.id).subscribe({
      next: (result) => {
        this.notifier.success(result.message);
        this.load();
      },
      error: (error: unknown) => this.notifier.failure(error),
    });
  }

  revise(plan: QmcInspectionPlan): void {
    this.api.reviseInspectionPlan(plan.id).subscribe({
      next: (result) => {
        this.notifier.success(result.message);
        this.load();
        this.openPlan(result.data);
      },
      error: (error: unknown) => this.notifier.failure(error),
    });
  }

  remove(plan: QmcInspectionPlan): void {
    this.api.deleteInspectionPlan(plan.id).subscribe({
      next: (message) => {
        this.notifier.success(message);
        this.load();
      },
      error: (error: unknown) => this.notifier.failure(error),
    });
  }
}
