import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import {
  FormArray,
  FormBuilder,
  FormControl,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStepsModule } from 'ng-zorro-antd/steps';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CONSIGNMENT_AGREEMENT_STATUSES,
  CONSIGNMENT_AGREEMENT_TYPES,
  CONSIGNMENT_DIRECTIONS,
  CONSIGNMENT_JURISDICTIONS,
  ConsignmentStockAgreement,
  ConsignmentStockAgreementPayload,
  ConsignmentStockDirection,
  ConsignmentDocumentResult,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import {
  ConsignmentPartnerSelectComponent,
  ConsignmentProductSelectComponent,
  ConsignmentWarehouseSelectComponent,
} from './consignment-selects.component';
import { ConsignmentAgreementsStore } from './consignment-stock.stores';
import { activeFilters, ddtRoute, isoDate, thresholdsValid } from './consignment-stock.util';

interface Feedback {
  type: 'success' | 'error';
  key: string;
  text: string | null;
}

function lineGroup(fb: NonNullableFormBuilder) {
  return fb.group({
    product_id: ['', Validators.required],
    quantity: [1, [Validators.required, Validators.min(0.001)]],
    batch_or_serial_number: [''],
    unit_price: new FormControl<number | null>(null),
    tax_rate: new FormControl<number | null>(null),
  });
}

type LineGroup = ReturnType<typeof lineGroup>;

/** Agreements list and the agreement / dispatch wizard: step 1 the agreement, step 2 the lines and the DDT of the dispatch, step 3 the result. */
@Component({
  selector: 'app-consignment-agreements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ConsignmentPartnerSelectComponent,
    ConsignmentProductSelectComponent,
    ConsignmentWarehouseSelectComponent,
    DecimalPipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzStepsModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [ConsignmentAgreementsStore],
  styleUrl: './consignment-stock.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CONSIGNMENT_AGREEMENTS' | translate"
      [subtitle]="'CONSIGNMENT.UI.agreements_hint' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="new-agreement"
        (click)="openNew()"
      >
        {{ 'CONSIGNMENT.UI.new_agreement' | translate }}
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
        [nzMessage]="error.detail ?? ('CONSIGNMENT.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field">
        <span>{{ 'CONSIGNMENT.UI.f_direction' | translate }}</span>
        <nz-select nzAllowClear data-test="filter-direction" [(ngModel)]="filterDirection">
          @for (value of directions; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'CONSIGNMENT.V.DIRECTION.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'CONSIGNMENT.UI.f_status' | translate }}</span>
        <nz-select nzAllowClear data-test="filter-status" [(ngModel)]="filterStatus">
          @for (value of statuses; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'CONSIGNMENT.V.AGREEMENT_STATUS.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button type="button" data-test="apply" (click)="reload(1)">
        {{ 'CONSIGNMENT.UI.search' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="agreements-table"
        [nzData]="store.items()"
        [nzFrontPagination]="false"
        [nzTotal]="store.meta()?.total ?? store.items().length"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzNoResult]="'CONSIGNMENT.UI.empty' | translate"
        (nzPageIndexChange)="reload($event)"
      >
        <thead>
          <tr>
            <th>{{ 'CONSIGNMENT.UI.col_partner' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_direction' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_type' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_jurisdiction' | translate }}</th>
            <th class="num">{{ 'CONSIGNMENT.UI.col_max_days' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_auto_invoice' | translate }}</th>
            <th class="num">{{ 'CONSIGNMENT.UI.col_open_qty' | translate }}</th>
            <th class="num">{{ 'CONSIGNMENT.UI.col_open_value' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_status' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (agreement of store.items(); track agreement.id) {
            <tr>
              <td>{{ agreement.partner_name }}</td>
              <td>{{ 'CONSIGNMENT.V.DIRECTION.' + agreement.direction | translate }}</td>
              <td>{{ 'CONSIGNMENT.V.AGREEMENT_TYPE.' + agreement.agreement_type | translate }}</td>
              <td>{{ agreement.fiscal_jurisdiction }}</td>
              <td class="num">{{ agreement.statutory_max_days_limit }}</td>
              <td>
                {{
                  (agreement.auto_invoice_on_expiry ? 'CONSIGNMENT.UI.yes' : 'CONSIGNMENT.UI.no')
                    | translate
                }}
              </td>
              <td class="num">{{ agreement.open_qty | number: '1.0-3' }}</td>
              <td class="num">{{ agreement.open_value | number: '1.2-2' }}</td>
              <td>
                <nz-tag
                  [nzColor]="
                    agreement.status === 'active'
                      ? 'green'
                      : agreement.status === 'suspended'
                        ? 'orange'
                        : 'default'
                  "
                >
                  {{ 'CONSIGNMENT.V.AGREEMENT_STATUS.' + agreement.status | translate }}
                </nz-tag>
              </td>
              <td class="row-actions">
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="dispatch"
                  (click)="openDispatch(agreement)"
                >
                  {{ 'CONSIGNMENT.UI.dispatch' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  data-test="edit"
                  (click)="openEdit(agreement)"
                >
                  {{ 'CONSIGNMENT.UI.edit' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  nzDanger
                  type="button"
                  data-test="delete"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'CONSIGNMENT.UI.delete_confirm' | translate"
                  (nzOnConfirm)="remove(agreement)"
                >
                  {{ 'CONSIGNMENT.UI.delete' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <nz-modal
      nzWidth="860px"
      [nzVisible]="open()"
      [nzTitle]="'CONSIGNMENT.UI.wizard_title' | translate"
      [nzFooter]="footerTpl"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        <nz-steps nzSize="small" [nzCurrent]="step()" class="wizard-steps">
          <nz-step [nzTitle]="'CONSIGNMENT.UI.step_agreement' | translate"></nz-step>
          <nz-step [nzTitle]="'CONSIGNMENT.UI.step_dispatch' | translate"></nz-step>
          <nz-step [nzTitle]="'CONSIGNMENT.UI.step_done' | translate"></nz-step>
        </nz-steps>

        @if (modalError(); as text) {
          <nz-alert
            class="feedback"
            data-test="wizard-error"
            nzType="error"
            nzShowIcon
            [nzMessage]="text"
          ></nz-alert>
        }

        @switch (step()) {
          @case (0) {
            <form class="form-grid" [formGroup]="agreementForm" data-test="agreement-form">
              <div class="field wide">
                <span>{{ 'CONSIGNMENT.UI.col_partner' | translate }}</span>
                <app-consignment-partner-select
                  testId="agreement-partner"
                  [value]="agreementForm.controls.partner_id.value"
                  (valueChange)="agreementForm.controls.partner_id.setValue($event ?? '')"
                />
              </div>
              <label class="field">
                <span>{{ 'CONSIGNMENT.UI.col_direction' | translate }}</span>
                <nz-select formControlName="direction" data-test="agreement-direction">
                  @for (value of directions; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'CONSIGNMENT.V.DIRECTION.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ 'CONSIGNMENT.UI.col_type' | translate }}</span>
                <nz-select formControlName="agreement_type" data-test="agreement-type">
                  @for (value of types; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'CONSIGNMENT.V.AGREEMENT_TYPE.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ 'CONSIGNMENT.UI.col_jurisdiction' | translate }}</span>
                <nz-select formControlName="fiscal_jurisdiction">
                  @for (value of jurisdictions; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'CONSIGNMENT.V.JURISDICTION.' + value | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field">
                <span>{{ 'CONSIGNMENT.UI.col_max_days' | translate }}</span>
                <nz-input-number
                  formControlName="statutory_max_days_limit"
                  [nzMin]="1"
                  [nzMax]="365"
                ></nz-input-number>
              </label>
              <label class="field">
                <span>{{ 'CONSIGNMENT.UI.min_threshold' | translate }}</span>
                <nz-input-number
                  formControlName="min_stock_threshold"
                  [nzMin]="0"
                  data-test="min-threshold"
                ></nz-input-number>
              </label>
              <label class="field">
                <span>{{ 'CONSIGNMENT.UI.max_threshold' | translate }}</span>
                <nz-input-number
                  formControlName="max_stock_threshold"
                  [nzMin]="0"
                  data-test="max-threshold"
                ></nz-input-number>
              </label>
              @if (editing()) {
                <label class="field">
                  <span>{{ 'CONSIGNMENT.UI.col_status' | translate }}</span>
                  <nz-select formControlName="status">
                    @for (value of statuses; track value) {
                      <nz-option
                        [nzValue]="value"
                        [nzLabel]="'CONSIGNMENT.V.AGREEMENT_STATUS.' + value | translate"
                      ></nz-option>
                    }
                  </nz-select>
                </label>
              }
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label
                class="field wide"
                nz-checkbox
                formControlName="auto_invoice_on_expiry"
                data-test="auto-invoice"
              >
                {{ 'CONSIGNMENT.UI.auto_invoice_on_expiry' | translate }}
              </label>
              @if (thresholdsInvalid()) {
                <div class="error-text wide" data-test="threshold-error">
                  {{ 'CONSIGNMENT.UI.threshold_error' | translate }}
                </div>
              }
            </form>
          }
          @case (1) {
            <form class="form-grid" [formGroup]="dispatchForm" data-test="dispatch-form">
              <div class="field">
                <span>{{ 'CONSIGNMENT.UI.warehouse' | translate }}</span>
                <app-consignment-warehouse-select
                  testId="dispatch-warehouse"
                  [value]="dispatchForm.controls.origin_warehouse_id.value"
                  (valueChange)="dispatchForm.controls.origin_warehouse_id.setValue($event ?? '')"
                />
              </div>
              <label class="field">
                <span>{{ 'CONSIGNMENT.UI.delivery_date' | translate }}</span>
                <nz-date-picker formControlName="delivery_date"></nz-date-picker>
              </label>
              @if (direction() === 'inbound_from_supplier') {
                <label class="field">
                  <span>{{ 'CONSIGNMENT.UI.supplier_ddt_number' | translate }}</span>
                  <input nz-input formControlName="supplier_ddt_number" data-test="supplier-ddt" />
                </label>
              }
              <label class="field wide">
                <span>{{ 'CONSIGNMENT.UI.notes' | translate }}</span>
                <input nz-input formControlName="notes" />
              </label>
            </form>

            <nz-table
              nzSize="small"
              data-test="dispatch-lines"
              [nzData]="lines.controls"
              [nzShowPagination]="false"
            >
              <thead>
                <tr>
                  <th>{{ 'CONSIGNMENT.UI.col_product' | translate }}</th>
                  <th class="num">{{ 'CONSIGNMENT.UI.col_qty' | translate }}</th>
                  <th>{{ 'CONSIGNMENT.UI.col_batch' | translate }}</th>
                  <th class="num">{{ 'CONSIGNMENT.UI.col_unit_price' | translate }}</th>
                  <th class="num">{{ 'CONSIGNMENT.UI.col_tax_rate' | translate }}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                @for (line of lines.controls; track line; let i = $index) {
                  <tr [formGroup]="line">
                    <td>
                      <app-consignment-product-select
                        [testId]="'line-product-' + i"
                        [value]="line.controls.product_id.value"
                        (valueChange)="line.controls.product_id.setValue($event ?? '')"
                      />
                    </td>
                    <td class="num">
                      <nz-input-number formControlName="quantity" [nzMin]="0"></nz-input-number>
                    </td>
                    <td><input nz-input formControlName="batch_or_serial_number" /></td>
                    <td class="num">
                      <nz-input-number formControlName="unit_price" [nzMin]="0"></nz-input-number>
                    </td>
                    <td class="num">
                      <nz-input-number
                        formControlName="tax_rate"
                        [nzMin]="0"
                        [nzMax]="100"
                      ></nz-input-number>
                    </td>
                    <td>
                      <button nz-button nzSize="small" type="button" (click)="removeLine(i)">
                        {{ 'CONSIGNMENT.UI.remove_line' | translate }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <button
              nz-button
              type="button"
              class="add-line"
              data-test="add-line"
              (click)="addLine()"
            >
              {{ 'CONSIGNMENT.UI.add_line' | translate }}
            </button>
          }
          @case (2) {
            @if (result(); as done) {
              <nz-alert
                data-test="dispatch-done"
                nzType="success"
                nzShowIcon
                [nzMessage]="'CONSIGNMENT.UI.dispatch_done' | translate: { ddt: done.ddt_number }"
                [nzDescription]="doneTpl"
              ></nz-alert>
              <ng-template #doneTpl>
                <a [routerLink]="ddtLink(done.delivery_note_id)" data-test="ddt-link">{{
                  done.ddt_number
                }}</a>
                · {{ 'CONSIGNMENT.UI.lots_created' | translate: { count: done.lots.length } }}
              </ng-template>
            }
          }
        }
      </ng-container>
    </nz-modal>

    <ng-template #footerTpl>
      <button nz-button type="button" data-test="cancel" (click)="close()">
        {{ (step() === 2 ? 'CONSIGNMENT.UI.close' : 'CONSIGNMENT.UI.cancel') | translate }}
      </button>
      @if (step() === 0) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="save-agreement"
          [disabled]="!agreementValid()"
          [nzLoading]="busy()"
          (click)="saveAgreement()"
        >
          {{ 'CONSIGNMENT.UI.save_and_continue' | translate }}
        </button>
      }
      @if (step() === 1) {
        <button
          nz-button
          nzType="primary"
          type="button"
          data-test="create-ddt"
          [disabled]="!dispatchValid()"
          [nzLoading]="busy()"
          (click)="dispatch()"
        >
          {{ 'CONSIGNMENT.UI.create_ddt' | translate }}
        </button>
      }
    </ng-template>
  `,
})
export class ConsignmentAgreementsComponent implements OnInit {
  protected readonly store = inject(ConsignmentAgreementsStore);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly directions = CONSIGNMENT_DIRECTIONS;
  protected readonly types = CONSIGNMENT_AGREEMENT_TYPES;
  protected readonly jurisdictions = CONSIGNMENT_JURISDICTIONS;
  protected readonly statuses = CONSIGNMENT_AGREEMENT_STATUSES;

  protected filterDirection: ConsignmentStockDirection | null = null;
  protected filterStatus: ConsignmentStockAgreement['status'] | null = null;

  protected readonly feedback = signal<Feedback | null>(null);
  protected readonly open = signal(false);
  protected readonly step = signal(0);
  protected readonly busy = signal(false);
  protected readonly modalError = signal<string | null>(null);
  protected readonly editing = signal<ConsignmentStockAgreement | null>(null);
  protected readonly agreementId = signal<string | null>(null);
  protected readonly direction = signal<ConsignmentStockDirection>('outbound_at_customer');
  protected readonly result = signal<ConsignmentDocumentResult | null>(null);
  /** Bumped on every form change so the validity of the footer buttons follows the reactive forms. */
  private readonly revision = signal(0);

  protected readonly agreementForm = this.fb.group({
    partner_id: ['', Validators.required],
    direction: ['outbound_at_customer' as ConsignmentStockDirection],
    agreement_type: ['consignment_call_off_stock' as ConsignmentStockAgreement['agreement_type']],
    fiscal_jurisdiction: ['IT_EU' as ConsignmentStockAgreement['fiscal_jurisdiction']],
    statutory_max_days_limit: [365],
    auto_invoice_on_expiry: [true],
    min_stock_threshold: new FormControl<number | null>(null),
    max_stock_threshold: new FormControl<number | null>(null),
    status: ['active' as ConsignmentStockAgreement['status']],
  });

  protected readonly dispatchForm = this.fb.group({
    origin_warehouse_id: ['', Validators.required],
    delivery_date: new FormControl<Date | null>(null),
    supplier_ddt_number: [''],
    notes: [''],
    lines: this.fb.array<LineGroup>([]),
  });

  protected get lines(): FormArray<LineGroup> {
    return this.dispatchForm.controls.lines;
  }

  constructor() {
    this.agreementForm.valueChanges.subscribe(() => this.revision.update((n) => n + 1));
    this.dispatchForm.valueChanges.subscribe(() => this.revision.update((n) => n + 1));
  }

  ngOnInit(): void {
    void this.reload(1);
  }

  protected newLine(): LineGroup {
    return lineGroup(this.fb);
  }

  protected thresholdsInvalid(): boolean {
    this.revision();
    const { min_stock_threshold: min, max_stock_threshold: max } = this.agreementForm.getRawValue();
    return !thresholdsValid(min, max);
  }

  protected agreementValid(): boolean {
    this.revision();
    return this.agreementForm.valid && !this.thresholdsInvalid();
  }

  protected dispatchValid(): boolean {
    this.revision();
    return this.dispatchForm.valid && this.lines.length > 0;
  }

  protected reload(page = 1): Promise<void> {
    return this.store.load(
      activeFilters({
        direction: this.filterDirection ?? undefined,
        status: this.filterStatus ?? undefined,
        page,
      }),
    );
  }

  protected ddtLink(id: string): string[] {
    return ddtRoute(id);
  }

  protected openNew(): void {
    this.begin(null, 0);
    this.agreementForm.reset();
  }

  protected openEdit(agreement: ConsignmentStockAgreement): void {
    this.begin(agreement, 0);
    this.agreementForm.reset({
      partner_id: agreement.partner_id,
      direction: agreement.direction,
      agreement_type: agreement.agreement_type,
      fiscal_jurisdiction: agreement.fiscal_jurisdiction,
      statutory_max_days_limit: agreement.statutory_max_days_limit,
      auto_invoice_on_expiry: agreement.auto_invoice_on_expiry,
      min_stock_threshold: agreement.min_stock_threshold,
      max_stock_threshold: agreement.max_stock_threshold,
      status: agreement.status,
    });
  }

  protected openDispatch(agreement: ConsignmentStockAgreement): void {
    this.begin(agreement, 1);
  }

  private begin(agreement: ConsignmentStockAgreement | null, step: number): void {
    this.editing.set(agreement);
    this.agreementId.set(agreement?.id ?? null);
    this.direction.set(agreement?.direction ?? 'outbound_at_customer');
    this.result.set(null);
    this.modalError.set(null);
    this.dispatchForm.reset({
      origin_warehouse_id: '',
      delivery_date: null,
      supplier_ddt_number: '',
      notes: '',
    });
    this.lines.clear();
    this.lines.push(this.newLine());
    this.step.set(step);
    this.open.set(true);
  }

  protected close(): void {
    this.open.set(false);
  }

  protected addLine(): void {
    this.lines.push(this.newLine());
  }

  protected removeLine(index: number): void {
    this.lines.removeAt(index);
  }

  protected async saveAgreement(): Promise<void> {
    const value = this.agreementForm.getRawValue();
    const editing = this.editing();
    const payload: Partial<ConsignmentStockAgreementPayload> = {
      partner_id: value.partner_id,
      direction: value.direction,
      agreement_type: value.agreement_type,
      fiscal_jurisdiction: value.fiscal_jurisdiction,
      statutory_max_days_limit: value.statutory_max_days_limit,
      auto_invoice_on_expiry: value.auto_invoice_on_expiry,
      min_stock_threshold: value.min_stock_threshold,
      max_stock_threshold: value.max_stock_threshold,
      ...(editing ? { status: value.status } : {}),
    };
    this.busy.set(true);
    const outcome = await this.store.save(payload, editing?.id ?? null);
    this.busy.set(false);
    if (!outcome.ok || outcome.value === null) {
      this.modalError.set(outcome.problem?.detail ?? null);
      return;
    }
    this.modalError.set(null);
    this.editing.set(outcome.value);
    this.agreementId.set(outcome.value.id);
    this.direction.set(outcome.value.direction);
    this.step.set(1);
  }

  protected async dispatch(): Promise<void> {
    const agreementId = this.agreementId();
    if (agreementId === null) {
      return;
    }
    const value = this.dispatchForm.getRawValue();
    this.busy.set(true);
    const outcome = await this.store.dispatch(agreementId, {
      origin_warehouse_id: value.origin_warehouse_id,
      delivery_date: value.delivery_date ? isoDate(value.delivery_date) : null,
      notes: value.notes.trim() === '' ? null : value.notes.trim(),
      supplier_ddt_number:
        this.direction() === 'inbound_from_supplier' && value.supplier_ddt_number.trim() !== ''
          ? value.supplier_ddt_number.trim()
          : null,
      lines: value.lines.map((line) => ({
        product_id: line.product_id,
        quantity: line.quantity,
        batch_or_serial_number:
          line.batch_or_serial_number.trim() === '' ? null : line.batch_or_serial_number.trim(),
        unit_price: line.unit_price,
        tax_rate: line.tax_rate,
      })),
    });
    this.busy.set(false);
    if (!outcome.ok) {
      this.modalError.set(outcome.problem?.detail ?? null);
      return;
    }
    this.modalError.set(null);
    this.result.set(outcome.value);
    this.step.set(2);
    void this.reload(this.store.filters().page ?? 1);
  }

  protected async remove(agreement: ConsignmentStockAgreement): Promise<void> {
    const outcome = await this.store.remove(agreement.id);
    this.feedback.set(
      outcome.ok
        ? { type: 'success', key: 'CONSIGNMENT.UI.deleted', text: null }
        : {
            type: 'error',
            key: 'CONSIGNMENT.UI.save_error',
            text: outcome.problem?.detail ?? null,
          },
    );
  }
}
