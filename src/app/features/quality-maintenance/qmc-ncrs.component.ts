import { Component, computed, inject, OnInit, signal } from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  QMC_DISPOSITIONS,
  QMC_EIGHT_D_KINDS,
  QMC_NCR_SOURCES,
  QMC_NCR_STATUSES,
  QMC_SEVERITIES,
  QmcApiService,
  QmcContainmentPayload,
  QmcDisposition,
  QmcEightDKind,
  QmcEightDPayload,
  QmcFilters,
  QmcNcr,
  QmcNcrPayload,
  QmcNcrSource,
  QmcNcrStatus,
  QmcPageMeta,
  QmcSeverity,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { QmcNotifier } from './qmc-notifier';
import { QMC_PAGE_SIZE } from './qmc.stores';
import {
  attempt,
  colorOf,
  isNcrOpen,
  NCR_WORKFLOW,
  ncrStepIndex,
  numberOrNull,
  qmcErrorText,
  qmcLabel,
  SEVERITY_COLORS,
  textOrNull,
  todayIso,
  uuidOrNull,
} from './qmc.util';

type NcrMode = 'create' | 'edit';

/** Statuses a user can set by hand on an NCR (the API moves the others: containment, CAPA, closure). */
const EDITABLE_STATUSES: readonly QmcNcrStatus[] = [
  'draft',
  'open',
  'under_investigation',
  'containment_applied',
  'verification',
];

/** Non-conformities: the filterable table, the workflow, the containment and disposition panel, the costs and the escalation to 8D. */
@Component({
  selector: 'app-qmc-ncrs',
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
    NzStepsModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  styleUrl: './qmc.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.QMC_NCRS' | translate"
      [subtitle]="'QMC.UI.ncrs.subtitle' | translate"
    >
      <button nz-button nzType="primary" data-test="new-ncr" (click)="openCreate()">
        {{ 'QMC.UI.ncrs.new' | translate }}
      </button>
    </app-page-header>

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
        <span>{{ 'QMC.UI.ncrs.severity' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="filters().severity ?? null"
          (ngModelChange)="applyFilters({ severity: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          @for (severity of severities; track severity) {
            <nz-option
              [nzValue]="severity"
              [nzLabel]="label('SEVERITY', severity) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.ncrs.source' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="filters().source ?? null"
          (ngModelChange)="applyFilters({ source: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          @for (source of sources; track source) {
            <nz-option
              [nzValue]="source"
              [nzLabel]="'QMC.UI.ncrSource.' + source | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.common.status' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="filters().extended_status ?? null"
          (ngModelChange)="applyFilters({ extended_status: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          @for (status of statuses; track status) {
            <nz-option
              [nzValue]="status"
              [nzLabel]="label('NCR_STATUS', status) | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'QMC.UI.common.overdue' | translate }}</span>
        <nz-select
          nzAllowClear
          [ngModel]="filters().overdue ?? null"
          (ngModelChange)="applyFilters({ overdue: $event })"
          [nzPlaceHolder]="'QMC.UI.common.all' | translate"
        >
          <nz-option [nzValue]="true" [nzLabel]="'QMC.UI.common.yes' | translate"></nz-option>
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
        [nzData]="ncrs()"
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
            <th>{{ 'QMC.UI.ncrs.titleField' | translate }}</th>
            <th>{{ 'QMC.UI.ncrs.severity' | translate }}</th>
            <th>{{ 'QMC.UI.ncrs.source' | translate }}</th>
            <th>{{ 'QMC.UI.common.status' | translate }}</th>
            <th>{{ 'QMC.UI.common.dueDate' | translate }}</th>
            <th class="num">{{ 'QMC.UI.ncrs.cost' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <td>{{ row.number }}</td>
              <td>{{ row.title }}</td>
              <td>
                <nz-tag [nzColor]="severityColor(row.severity)">{{
                  label('SEVERITY', row.severity) | translate
                }}</nz-tag>
              </td>
              <td>{{ 'QMC.UI.ncrSource.' + row.source | translate }}</td>
              <td>
                {{ label('NCR_STATUS', row.extended_status ?? row.effective_status) | translate }}
              </td>
              <td>
                {{ row.due_date ?? '-' }}
                @if (row.is_overdue) {
                  <nz-tag nzColor="red">{{ 'QMC.UI.common.overdue' | translate }}</nz-tag>
                }
              </td>
              <td class="num">{{ row.actual_cost || row.estimated_cost }}</td>
              <td>
                <button nz-button nzType="link" data-test="open-ncr" (click)="openNcr(row.id)">
                  {{ 'QMC.UI.common.open' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && ncrs().length === 0 && error() === null) {
        <nz-empty
          data-test="empty"
          [nzNotFoundContent]="'QMC.UI.ncrs.empty' | translate"
        ></nz-empty>
      }
    </nz-card>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      [nzWidth]="860"
      [nzTitle]="drawerTitle()"
      (nzOnClose)="closeDrawer()"
    >
      <ng-container *nzDrawerContent>
        @if (current(); as ncr) {
          <div class="workflow" data-test="workflow">
            <nz-steps
              [nzCurrent]="stepIndex()"
              nzSize="small"
              [nzStatus]="ncr.extended_status === 'cancelled' ? 'error' : 'process'"
            >
              @for (step of workflow; track step) {
                <nz-step [nzTitle]="label('NCR_STATUS', step) | translate"></nz-step>
              }
            </nz-steps>
          </div>
          <div class="inline-row drawer-section">
            <nz-tag [nzColor]="severityColor(ncr.severity)">{{
              label('SEVERITY', ncr.severity) | translate
            }}</nz-tag>
            <strong>{{ ncr.number }}</strong>
            @if (ncr.inspection_number) {
              <span
                >{{ 'QMC.UI.ncrs.fromInspection' | translate }} {{ ncr.inspection_number }}</span
              >
            }
            @if (ncr.is_overdue) {
              <nz-tag nzColor="red">{{ 'QMC.UI.common.overdue' | translate }}</nz-tag>
            }
          </div>
        }

        <form
          class="stack drawer-section"
          [formGroup]="form"
          (ngSubmit)="save()"
          data-test="ncr-form"
        >
          <div class="form-grid">
            <label class="field wide">
              <span>{{ 'QMC.UI.ncrs.titleField' | translate }} *</span>
              <input nz-input formControlName="title" maxlength="250" data-test="ncr-title" />
              @if (form.controls.title.touched && form.controls.title.invalid) {
                <span class="error-text">{{ 'QMC.UI.common.required' | translate }}</span>
              }
            </label>
            <label class="field wide">
              <span>{{ 'QMC.UI.common.description' | translate }}</span>
              <textarea
                nz-input
                rows="2"
                formControlName="description"
                maxlength="10000"
              ></textarea>
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.ncrs.source' | translate }}</span>
              <nz-select formControlName="source">
                @for (source of sources; track source) {
                  <nz-option
                    [nzValue]="source"
                    [nzLabel]="'QMC.UI.ncrSource.' + source | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.ncrs.severity' | translate }}</span>
              <nz-select formControlName="severity">
                @for (severity of severities; track severity) {
                  <nz-option
                    [nzValue]="severity"
                    [nzLabel]="label('SEVERITY', severity) | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.ncrs.detectedAt' | translate }}</span>
              <input nz-input type="date" formControlName="detected_at" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.common.dueDate' | translate }}</span>
              <input nz-input type="date" formControlName="due_date" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.common.ownerId' | translate }}</span>
              <input nz-input formControlName="owner_id" maxlength="36" />
              @if (form.controls.owner_id.invalid) {
                <span class="error-text">{{ 'QMC.UI.common.invalidId' | translate }}</span>
              }
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.ncrs.productId' | translate }}</span>
              <input nz-input formControlName="product_id" maxlength="36" />
              @if (form.controls.product_id.invalid) {
                <span class="error-text">{{ 'QMC.UI.common.invalidId' | translate }}</span>
              }
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.ncrs.lot' | translate }}</span>
              <input nz-input formControlName="lot_number" maxlength="80" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.ncrs.defectCode' | translate }}</span>
              <input nz-input formControlName="defect_code" maxlength="60" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.ncrs.quantityAffected' | translate }}</span>
              <input
                nz-input
                type="number"
                min="0"
                step="any"
                formControlName="quantity_affected"
              />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.ncrs.quantityDefective' | translate }}</span>
              <input
                nz-input
                type="number"
                min="0"
                step="any"
                formControlName="quantity_defective"
              />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.ncrs.estimatedCost' | translate }}</span>
              <input nz-input type="number" min="0" step="any" formControlName="estimated_cost" />
            </label>
            <label class="field">
              <span>{{ 'QMC.UI.ncrs.actualCost' | translate }}</span>
              <input nz-input type="number" min="0" step="any" formControlName="actual_cost" />
            </label>
            @if (mode() === 'edit') {
              <label class="field">
                <span>{{ 'QMC.UI.common.status' | translate }}</span>
                <nz-select formControlName="extended_status">
                  @for (status of editableStatuses(); track status) {
                    <nz-option
                      [nzValue]="status"
                      [nzLabel]="label('NCR_STATUS', status) | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
            }
            <label class="field wide">
              <span>{{ 'QMC.UI.ncrs.rootCause' | translate }}</span>
              <textarea nz-input rows="2" formControlName="root_cause" maxlength="10000"></textarea>
            </label>
          </div>
          @if (formError() !== null) {
            <nz-alert
              data-test="form-error"
              nzType="error"
              nzShowIcon
              [nzMessage]="formError() || ('QMC.UI.common.error' | translate)"
            ></nz-alert>
          }
          <div class="inline-row">
            <button
              nz-button
              nzType="primary"
              type="submit"
              data-test="save-ncr"
              [nzLoading]="saving()"
              [disabled]="form.invalid || saving() || (mode() === 'edit' && !isOpen())"
            >
              {{ 'QMC.UI.common.save' | translate }}
            </button>
          </div>
        </form>

        @if (current(); as ncr) {
          @if (isOpen()) {
            <form
              class="panel stack drawer-section"
              [formGroup]="containmentForm"
              (ngSubmit)="containment()"
              data-test="containment-form"
            >
              <h3>{{ 'QMC.UI.ncrs.containmentTitle' | translate }}</h3>
              @if (ncr.containment_applied_at) {
                <p class="hint">
                  {{ 'QMC.UI.ncrs.containmentApplied' | translate }}:
                  {{ ncr.containment_applied_at }}
                </p>
              }
              <div class="form-grid">
                <label class="field">
                  <span>{{ 'QMC.UI.ncrs.disposition' | translate }} *</span>
                  <nz-select formControlName="disposition" data-test="disposition">
                    @for (disposition of dispositions; track disposition) {
                      <nz-option
                        [nzValue]="disposition"
                        [nzLabel]="label('DISPOSITION', disposition) | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.ncrs.quantityAffected' | translate }}</span>
                  <input
                    nz-input
                    type="number"
                    min="0"
                    step="any"
                    formControlName="quantity_affected"
                  />
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.ncrs.quantityDefective' | translate }}</span>
                  <input
                    nz-input
                    type="number"
                    min="0"
                    step="any"
                    formControlName="quantity_defective"
                  />
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.ncrs.estimatedCost' | translate }}</span>
                  <input
                    nz-input
                    type="number"
                    min="0"
                    step="any"
                    formControlName="estimated_cost"
                  />
                </label>
                <label class="field wide">
                  <span>{{ 'QMC.UI.ncrs.containmentAction' | translate }} *</span>
                  <textarea
                    nz-input
                    rows="2"
                    formControlName="action"
                    maxlength="10000"
                    data-test="containment-action"
                  ></textarea>
                </label>
              </div>
              <div class="inline-row">
                <button
                  nz-button
                  type="submit"
                  data-test="apply-containment"
                  [nzLoading]="saving()"
                  [disabled]="containmentForm.invalid || saving()"
                >
                  {{ 'QMC.UI.ncrs.applyContainment' | translate }}
                </button>
              </div>
            </form>

            <form
              class="panel stack drawer-section"
              [formGroup]="escalateForm"
              (ngSubmit)="escalate()"
              data-test="escalate-form"
            >
              <h3>{{ 'QMC.UI.ncrs.escalateTitle' | translate }}</h3>
              <div class="form-grid">
                <label class="field">
                  <span>{{ 'QMC.UI.eightD.titleField' | translate }}</span>
                  <input nz-input formControlName="title" maxlength="250" />
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.eightD.kind' | translate }}</span>
                  <nz-select formControlName="kind">
                    @for (kind of kinds; track kind) {
                      <nz-option
                        [nzValue]="kind"
                        [nzLabel]="label('EIGHTD_KIND', kind) | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.eightD.leaderId' | translate }}</span>
                  <input nz-input formControlName="leader_id" maxlength="36" />
                  @if (escalateForm.controls.leader_id.invalid) {
                    <span class="error-text">{{ 'QMC.UI.common.invalidId' | translate }}</span>
                  }
                </label>
                <label class="field">
                  <span>{{ 'QMC.UI.common.targetDate' | translate }}</span>
                  <input nz-input type="date" formControlName="target_date" />
                </label>
              </div>
              <div class="inline-row">
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  data-test="escalate"
                  [nzLoading]="saving()"
                  [disabled]="escalateForm.invalid || saving()"
                >
                  {{ 'QMC.UI.ncrs.escalate' | translate }}
                </button>
              </div>
            </form>
          }

          @if (ncr.eight_d_reports.length > 0) {
            <h3>{{ 'QMC.UI.ncrs.eightDReports' | translate }}</h3>
            <ul>
              @for (report of ncr.eight_d_reports; track report.id) {
                <li>
                  <a [routerLink]="['/qmc/eight-d', report.id]"
                    >{{ report.number }} - {{ report.title }}</a
                  >
                  (D{{ report.current_discipline }},
                  {{ label('EIGHTD_STATUS', report.status) | translate }})
                </li>
              }
            </ul>
          }
          @if (ncr.capa_actions.length > 0) {
            <h3>{{ 'QMC.UI.ncrs.capaActions' | translate }}</h3>
            <ul>
              @for (action of ncr.capa_actions; track action.id) {
                <li>
                  {{ action.number }} - {{ action.title }} ({{ action.status }})
                  {{ action.due_date ?? '' }}
                </li>
              }
            </ul>
          }
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class QmcNcrsComponent implements OnInit {
  private readonly api = inject(QmcApiService);
  private readonly notifier = inject(QmcNotifier);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly pageSize = QMC_PAGE_SIZE;
  readonly severities = QMC_SEVERITIES;
  readonly sources = QMC_NCR_SOURCES;
  readonly statuses = QMC_NCR_STATUSES;
  readonly dispositions = QMC_DISPOSITIONS;
  readonly kinds = QMC_EIGHT_D_KINDS;
  readonly workflow = NCR_WORKFLOW;
  readonly label = qmcLabel;

  readonly ncrs = signal<QmcNcr[]>([]);
  readonly meta = signal<QmcPageMeta | null>(null);
  readonly filters = signal<QmcFilters>({ per_page: QMC_PAGE_SIZE, page: 1 });
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  readonly formError = signal<string | null>(null);

  readonly drawerOpen = signal(false);
  readonly mode = signal<NcrMode>('create');
  readonly current = signal<QmcNcr | null>(null);

  readonly stepIndex = computed(() => ncrStepIndex(this.current()?.extended_status));
  /** The NCR can still be worked on (neither closed nor cancelled). */
  readonly isOpen = computed(
    () =>
      this.current() !== null &&
      isNcrOpen(this.current()?.extended_status ?? this.current()?.effective_status),
  );

  readonly form = this.fb.group({
    title: ['', [Validators.required, Validators.maxLength(250)]],
    description: [''],
    source: ['internal' as QmcNcrSource],
    severity: ['minor' as QmcSeverity],
    detected_at: [todayIso()],
    due_date: [''],
    owner_id: ['', [Validators.pattern(/^$|^[0-9a-fA-F-]{36}$/)]],
    product_id: ['', [Validators.pattern(/^$|^[0-9a-fA-F-]{36}$/)]],
    lot_number: [''],
    defect_code: [''],
    quantity_affected: this.fb.control<number | null>(0, [Validators.min(0)]),
    quantity_defective: this.fb.control<number | null>(0, [Validators.min(0)]),
    estimated_cost: this.fb.control<number | null>(0, [Validators.min(0)]),
    actual_cost: this.fb.control<number | null>(0, [Validators.min(0)]),
    root_cause: [''],
    extended_status: ['open' as QmcNcrStatus],
  });

  readonly containmentForm = this.fb.group({
    disposition: ['quarantine' as QmcDisposition, [Validators.required]],
    action: ['', [Validators.required, Validators.maxLength(10000)]],
    quantity_affected: this.fb.control<number | null>(null, [Validators.min(0)]),
    quantity_defective: this.fb.control<number | null>(null, [Validators.min(0)]),
    estimated_cost: this.fb.control<number | null>(null, [Validators.min(0)]),
  });

  readonly escalateForm = this.fb.group({
    title: [''],
    kind: ['corrective' as QmcEightDKind],
    leader_id: ['', [Validators.pattern(/^$|^[0-9a-fA-F-]{36}$/)]],
    target_date: [''],
  });

  ngOnInit(): void {
    this.load();
    const query = this.route.snapshot.queryParamMap;
    if (query.get('id')) {
      this.openNcr(query.get('id') as string);
    } else if (query.get('new')) {
      this.openCreate();
    }
  }

  severityColor(severity: string): string {
    return colorOf(SEVERITY_COLORS, severity);
  }

  drawerTitle(): string {
    const ncr = this.current();
    return ncr ? `${ncr.number} - ${ncr.title}` : '';
  }

  editableStatuses(): readonly QmcNcrStatus[] {
    return EDITABLE_STATUSES;
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.listNcrs(this.filters()).subscribe({
      next: (page) => {
        this.ncrs.set(page.items);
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

  openCreate(): void {
    this.mode.set('create');
    this.current.set(null);
    this.formError.set(null);
    this.form.reset({
      title: '',
      description: '',
      source: 'internal',
      severity: 'minor',
      detected_at: todayIso(),
      due_date: '',
      owner_id: '',
      product_id: '',
      lot_number: '',
      defect_code: '',
      quantity_affected: 0,
      quantity_defective: 0,
      estimated_cost: 0,
      actual_cost: 0,
      root_cause: '',
      extended_status: 'open',
    });
    this.drawerOpen.set(true);
  }

  /** Opens an NCR by id (the table button and the links of the other screens). */
  openNcr(id: string): void {
    this.api.getNcr(id).subscribe({
      next: (ncr) => {
        this.show(ncr);
        this.drawerOpen.set(true);
      },
      error: (error: unknown) => this.notifier.failure(error),
    });
  }

  private show(ncr: QmcNcr): void {
    this.mode.set('edit');
    this.current.set(ncr);
    this.formError.set(null);
    this.form.reset({
      title: ncr.title,
      description: ncr.description ?? '',
      source: ncr.source,
      severity: ncr.severity,
      detected_at: ncr.detected_at ?? todayIso(),
      due_date: ncr.due_date ?? '',
      owner_id: ncr.owner_id ?? '',
      product_id: ncr.product_id ?? '',
      lot_number: ncr.lot_number ?? '',
      defect_code: ncr.defect_code ?? '',
      quantity_affected: ncr.quantity_affected,
      quantity_defective: ncr.quantity_defective,
      estimated_cost: ncr.estimated_cost,
      actual_cost: ncr.actual_cost,
      root_cause: ncr.root_cause ?? '',
      extended_status: ncr.extended_status ?? 'open',
    });
    this.containmentForm.reset({
      disposition: ncr.containment_disposition ?? 'quarantine',
      action: ncr.containment_action ?? '',
      quantity_affected: ncr.quantity_affected,
      quantity_defective: ncr.quantity_defective,
      estimated_cost: ncr.estimated_cost,
    });
    this.escalateForm.reset({
      title: ncr.title,
      kind: 'corrective',
      leader_id: '',
      target_date: '',
    });
  }

  closeDrawer(): void {
    this.drawerOpen.set(false);
    this.current.set(null);
  }

  /** The body of the create and update calls. */
  buildPayload(): QmcNcrPayload {
    const value = this.form.getRawValue();
    const payload: QmcNcrPayload = {
      title: value.title.trim(),
      description: textOrNull(value.description),
      source: value.source,
      severity: value.severity,
      detected_at: value.detected_at || todayIso(),
      owner_id: uuidOrNull(value.owner_id),
      root_cause: textOrNull(value.root_cause),
      product_id: uuidOrNull(value.product_id),
      lot_number: textOrNull(value.lot_number),
      quantity_affected: numberOrNull(value.quantity_affected) ?? 0,
      quantity_defective: numberOrNull(value.quantity_defective) ?? 0,
      defect_code: textOrNull(value.defect_code),
      estimated_cost: numberOrNull(value.estimated_cost) ?? 0,
      actual_cost: numberOrNull(value.actual_cost) ?? 0,
      due_date: textOrNull(value.due_date),
    };
    if (this.mode() === 'edit') {
      payload.extended_status = value.extended_status;
    }
    return payload;
  }

  async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const current = this.current();
    const payload = this.buildPayload();
    this.saving.set(true);
    this.formError.set(null);
    const outcome = await attempt(() =>
      firstValueFrom(
        current ? this.api.updateNcrDetails(current.id, payload) : this.api.createNcr(payload),
      ),
    );
    this.saving.set(false);
    if (this.notifier.outcome(outcome) && outcome.data) {
      this.show(outcome.data);
      this.load();
    } else {
      this.formError.set(outcome.error);
    }
  }

  async containment(): Promise<void> {
    const current = this.current();
    if (current === null || this.containmentForm.invalid) {
      return;
    }
    const value = this.containmentForm.getRawValue();
    const payload: QmcContainmentPayload = {
      disposition: value.disposition,
      action: value.action.trim(),
    };
    for (const key of ['quantity_affected', 'quantity_defective', 'estimated_cost'] as const) {
      const number = numberOrNull(value[key]);
      if (number !== null) {
        payload[key] = number;
      }
    }
    this.saving.set(true);
    const outcome = await attempt(() =>
      firstValueFrom(this.api.applyContainment(current.id, payload)),
    );
    this.saving.set(false);
    if (this.notifier.outcome(outcome) && outcome.data) {
      this.show(outcome.data);
      this.load();
    } else {
      this.formError.set(outcome.error);
    }
  }

  async escalate(): Promise<void> {
    const current = this.current();
    if (current === null || this.escalateForm.invalid) {
      return;
    }
    const value = this.escalateForm.getRawValue();
    const payload: QmcEightDPayload = {
      kind: value.kind,
      leader_id: uuidOrNull(value.leader_id),
      target_date: textOrNull(value.target_date),
    };
    const title = textOrNull(value.title);
    if (title !== null) {
      payload.title = title;
    }
    this.saving.set(true);
    const outcome = await attempt(() =>
      firstValueFrom(this.api.escalateNcrToEightD(current.id, payload)),
    );
    this.saving.set(false);
    if (this.notifier.outcome(outcome) && outcome.data) {
      await this.router.navigate(['/qmc/eight-d', outcome.data.id]);
    } else {
      this.formError.set(outcome.error);
    }
  }
}
