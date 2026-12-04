import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  I18nService,
  UNI_EXPORT_KINDS,
  UNI_PAYMENT_STATUSES,
  UniAssessPayload,
  UniExportKind,
  UniExportParams,
  UniFee,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { UniCareerPickerComponent } from './university-career-picker.component';
import { UniFeedbackComponent } from './university-feedback.component';
import { UniPersonaStore, UniTuitionStore } from './university.stores';
import {
  academicYearOf,
  academicYearOptions,
  blankToNull,
  feedbackOf,
  formatMoney,
  isAcademicYear,
  isBlockingFee,
  paymentChannelOf,
  paymentStatusColor,
  UniFeedback,
} from './university.util';

export interface AssessDraft {
  academic_year: string;
  study_year: number | null;
  merit_cfu_by_aug10: number | null;
  dsu_scholarship_exempt: boolean;
  installments: number | null;
  isee_u_value: number | null;
  isee_u_protocol_inps: string;
}

export function newAssessDraft(now: Date = new Date()): AssessDraft {
  return {
    academic_year: academicYearOf(now),
    study_year: null,
    merit_cfu_by_aug10: null,
    dsu_scholarship_exempt: false,
    installments: null,
    isee_u_value: null,
    isee_u_protocol_inps: '',
  };
}

export function payloadOfAssess(draft: AssessDraft): UniAssessPayload | null {
  if (!isAcademicYear(draft.academic_year)) {
    return null;
  }
  if (draft.installments !== null && (draft.installments < 1 || draft.installments > 6)) {
    return null;
  }
  if (draft.isee_u_value !== null && draft.isee_u_value < 0) {
    return null;
  }
  return {
    academic_year: draft.academic_year,
    study_year: draft.study_year,
    merit_cfu_by_aug10: draft.merit_cfu_by_aug10,
    dsu_scholarship_exempt: draft.dsu_scholarship_exempt,
    installments: draft.installments,
    isee_u_value: draft.isee_u_value,
    isee_u_protocol_inps: blankToNull(draft.isee_u_protocol_inps),
  };
}

/** The parameters an export needs: the academic year, the tax year of the 730 or the institution code. */
export function exportParamsOf(
  kind: UniExportKind,
  year: string,
  taxYear: number | null,
  institution: string,
  includeReported: boolean,
): UniExportParams | null {
  const code = blankToNull(institution);
  switch (kind) {
    case 'precompilato_730':
      return taxYear === null ? null : { tax_year: taxYear, include_reported: includeReported };
    case 'ciu_invoice':
      return isAcademicYear(year) ? { academic_year: year } : null;
    default:
      return isAcademicYear(year) ? { academic_year: year, institution_code: code } : null;
  }
}

/** Tuition of the registrar office: assessments (ISEE-U with PagoPA, CIU / FHV with QR-bill), installments, the overdue hold and the institutional exports. */
@Component({
  selector: 'app-uni-tuition',
  imports: [
    DatePipe,
    NgTemplateOutlet,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    UniCareerPickerComponent,
    UniFeedbackComponent,
  ],
  providers: [UniTuitionStore],
  styleUrl: './university.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.UNIVERSITY_TUITION' | translate"
      [subtitle]="'UNI.UI.tuition.subtitle' | translate"
    ></app-page-header>
    <app-uni-feedback [feedback]="feedback()" (dismissed)="feedback.set(null)"></app-uni-feedback>

    <nz-card class="feedback" [nzTitle]="'UNI.UI.tuition.exports' | translate">
      <p class="hint">{{ 'UNI.UI.tuition.exportsHint' | translate }}</p>
      <div class="toolbar">
        <label class="field" for="uni-x-year">
          <span>{{ 'UNI.UI.field.academicYear' | translate }}</span>
          <nz-select
            nzId="uni-x-year"
            [ngModel]="exportYear()"
            (ngModelChange)="exportYear.set($event)"
          >
            @for (item of years; track item) {
              <nz-option [nzValue]="item" [nzLabel]="item"></nz-option>
            }
          </nz-select>
        </label>
        <label class="field" for="uni-x-tax">
          <span>{{ 'UNI.UI.field.taxYear' | translate }}</span>
          <input
            nz-input
            id="uni-x-tax"
            type="number"
            [ngModel]="taxYear()"
            (ngModelChange)="taxYear.set($event)"
          />
        </label>
        <label class="field" for="uni-x-code">
          <span>{{ 'UNI.UI.field.institutionCode' | translate }}</span>
          <input
            nz-input
            id="uni-x-code"
            [ngModel]="institutionCode()"
            (ngModelChange)="institutionCode.set($event)"
          />
        </label>
        <label class="field" for="uni-x-reported">
          <span>{{ 'UNI.UI.tuition.includeReported' | translate }}</span>
          <nz-switch
            nzId="uni-x-reported"
            [ngModel]="includeReported()"
            (ngModelChange)="includeReported.set($event)"
          ></nz-switch>
        </label>
      </div>
      <div class="row-actions">
        @for (kind of exportKinds; track kind) {
          <button
            nz-button
            [attr.data-test]="'export-' + kind"
            [disabled]="!exportReady(kind)"
            [nzLoading]="exporting() === kind"
            (click)="runExport(kind)"
          >
            {{ 'UNI.V.EXPORT_KIND.' + kind | translate }}
          </button>
        }
      </div>
    </nz-card>

    <nz-card class="feedback" [nzTitle]="'UNI.UI.tuition.assess' | translate">
      <app-uni-career-picker></app-uni-career-picker>
      @if (persona.careerId() !== null) {
        @if (store.blocked()) {
          <nz-alert
            class="feedback"
            data-test="overdue-block"
            nzType="error"
            nzShowIcon
            [nzMessage]="
              'UNI.UI.tuition.blocked'
                | translate: { count: store.careerFees()?.overdue_installments ?? 0 }
            "
          ></nz-alert>
        }
        <div class="form-grid">
          <label class="field" for="uni-a-year">
            <span>{{ 'UNI.UI.field.academicYear' | translate }}</span>
            <nz-select
              nzId="uni-a-year"
              data-test="a-year"
              [ngModel]="draft().academic_year"
              (ngModelChange)="patch({ academic_year: $event })"
            >
              @for (item of years; track item) {
                <nz-option [nzValue]="item" [nzLabel]="item"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="uni-a-isee"
            ><span>{{ 'UNI.UI.field.iseeU' | translate }}</span
            ><input
              nz-input
              id="uni-a-isee"
              data-test="a-isee"
              type="number"
              step="any"
              [ngModel]="draft().isee_u_value"
              (ngModelChange)="patch({ isee_u_value: $event })"
          /></label>
          <label class="field" for="uni-a-protocol"
            ><span>{{ 'UNI.UI.field.iseeProtocol' | translate }}</span
            ><input
              nz-input
              id="uni-a-protocol"
              [ngModel]="draft().isee_u_protocol_inps"
              (ngModelChange)="patch({ isee_u_protocol_inps: $event })"
          /></label>
          <label class="field" for="uni-a-study"
            ><span>{{ 'UNI.UI.field.studyYear' | translate }}</span
            ><input
              nz-input
              id="uni-a-study"
              type="number"
              min="1"
              [ngModel]="draft().study_year"
              (ngModelChange)="patch({ study_year: $event })"
          /></label>
          <label class="field" for="uni-a-merit"
            ><span>{{ 'UNI.UI.field.meritCfu' | translate }}</span
            ><input
              nz-input
              id="uni-a-merit"
              type="number"
              min="0"
              [ngModel]="draft().merit_cfu_by_aug10"
              (ngModelChange)="patch({ merit_cfu_by_aug10: $event })"
          /></label>
          <label class="field" for="uni-a-installments"
            ><span>{{ 'UNI.UI.field.installments' | translate }}</span
            ><input
              nz-input
              id="uni-a-installments"
              type="number"
              min="1"
              max="6"
              [ngModel]="draft().installments"
              (ngModelChange)="patch({ installments: $event })"
          /></label>
          <label class="field" for="uni-a-dsu"
            ><span>{{ 'UNI.UI.field.dsuScholarship' | translate }}</span
            ><nz-switch
              nzId="uni-a-dsu"
              [ngModel]="draft().dsu_scholarship_exempt"
              (ngModelChange)="patch({ dsu_scholarship_exempt: $event })"
            ></nz-switch
          ></label>
        </div>
        <p class="hint">{{ 'UNI.UI.tuition.assessHint' | translate }}</p>
        <button
          nz-button
          nzType="primary"
          data-test="assess"
          [disabled]="payload() === null"
          [nzLoading]="saving()"
          (click)="assess()"
        >
          {{ 'UNI.UI.tuition.assessAction' | translate }}
        </button>

        <h4 class="section-title">{{ 'UNI.UI.tuition.careerFees' | translate }}</h4>
        <nz-table
          #careerTable
          nzSize="small"
          data-test="career-fees"
          [nzFrontPagination]="false"
          [nzData]="store.careerFees()?.fees ?? []"
        >
          <thead>
            <tr>
              <th>{{ 'UNI.UI.field.academicYear' | translate }}</th>
              <th>{{ 'UNI.UI.field.component' | translate }}</th>
              <th class="num">#</th>
              <th class="num">{{ 'UNI.UI.field.amount' | translate }}</th>
              <th>{{ 'UNI.UI.field.dueDate' | translate }}</th>
              <th>{{ 'UNI.UI.field.status' | translate }}</th>
              <th>{{ 'UNI.UI.field.paymentRef' | translate }}</th>
              <th>{{ 'UNI.UI.field.notes' | translate }}</th>
              <th>{{ 'UNI.UI.field.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (fee of careerTable.data; track fee.id) {
              <ng-container *ngTemplateOutlet="row; context: { $implicit: fee }"></ng-container>
            }
          </tbody>
        </nz-table>
      }
    </nz-card>

    <nz-card [nzTitle]="'UNI.UI.tuition.registry' | translate">
      <div class="toolbar">
        <label class="field" for="uni-r-status">
          <span>{{ 'UNI.UI.field.status' | translate }}</span>
          <nz-select
            nzId="uni-r-status"
            nzAllowClear
            [nzPlaceHolder]="'UNI.UI.filter.all' | translate"
            [ngModel]="statusFilter()"
            (ngModelChange)="onStatus($event)"
          >
            @for (item of statuses; track item) {
              <nz-option
                [nzValue]="item"
                [nzLabel]="'UNI.V.PAYMENT_STATUS.' + item | translate"
              ></nz-option>
            }
          </nz-select>
        </label>
        <span class="spacer"></span>
        <button
          nz-button
          data-test="sweep"
          nz-popconfirm
          [nzPopconfirmTitle]="'UNI.UI.tuition.sweepConfirm' | translate"
          (nzOnConfirm)="sweep()"
        >
          {{ 'UNI.UI.tuition.sweep' | translate }}
        </button>
      </div>
      <nz-table
        #registry
        nzSize="small"
        data-test="registry"
        [nzFrontPagination]="false"
        [nzData]="store.items()"
        [nzLoading]="store.loading()"
      >
        <thead>
          <tr>
            <th>{{ 'UNI.UI.field.academicYear' | translate }}</th>
            <th>{{ 'UNI.UI.field.component' | translate }}</th>
            <th class="num">#</th>
            <th class="num">{{ 'UNI.UI.field.amount' | translate }}</th>
            <th>{{ 'UNI.UI.field.dueDate' | translate }}</th>
            <th>{{ 'UNI.UI.field.status' | translate }}</th>
            <th>{{ 'UNI.UI.field.paymentRef' | translate }}</th>
            <th>{{ 'UNI.UI.field.notes' | translate }}</th>
            <th>{{ 'UNI.UI.field.actions' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (fee of registry.data; track fee.id) {
            <ng-container *ngTemplateOutlet="row; context: { $implicit: fee }"></ng-container>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <ng-template #row let-fee>
      <tr [attr.data-test]="'fee-' + fee.id">
        <td>{{ fee.academic_year }}</td>
        <td>{{ 'UNI.V.FEE_COMPONENT.' + fee.component | translate }}</td>
        <td class="num">{{ fee.installment_number }}/{{ fee.installments_total }}</td>
        <td class="num">
          @if (fee.component === 'ciu_contribution') {
            {{ money(fee.intercantonal_ciu_contribution_amount, fee.currency) }} →
            {{ fee.intercantonal_debtor_canton }}
          } @else {
            {{ money(fee.amount, fee.currency) }}
          }
        </td>
        <td>{{ fee.due_date | date: 'mediumDate' }}</td>
        <td>
          <nz-tag [nzColor]="statusColor(fee.payment_status)">{{
            'UNI.V.PAYMENT_STATUS.' + fee.payment_status | translate
          }}</nz-tag>
          @if (blocking(fee)) {
            <nz-tag nzColor="red">{{ 'UNI.UI.tuition.hold' | translate }}</nz-tag>
          }
        </td>
        <td>
          @if (channel(fee) === 'pagopa') {
            <nz-tag nzColor="blue">PagoPA</nz-tag> {{ fee.pagopa_iuv_reference }}
          } @else if (channel(fee) === 'qr_bill') {
            <nz-tag nzColor="purple">QR-bill</nz-tag> {{ fee.qr_bill_reference }}
          }
        </td>
        <td>
          @if (fee.no_tax_area_applied) {
            <nz-tag nzColor="green">{{ 'UNI.UI.tuition.noTaxArea' | translate }}</nz-tag>
          }
          @if (fee.dsu_scholarship_exempt) {
            <nz-tag nzColor="green">{{ 'UNI.UI.tuition.dsu' | translate }}</nz-tag>
          }
          @if (fee.merit_reduction_amount > 0) {
            <nz-tag nzColor="cyan">{{
              'UNI.UI.tuition.meritReduction'
                | translate: { amount: money(fee.merit_reduction_amount, fee.currency) }
            }}</nz-tag>
          }
          @if (fee.reported_to_730_precompilato_at !== null) {
            <nz-tag>730</nz-tag>
          }
        </td>
        <td>
          @if (fee.payment_status === 'pending' || fee.payment_status === 'overdue') {
            @if (fee.component !== 'ciu_contribution') {
              <button
                nz-button
                nzSize="small"
                [attr.data-test]="'pay-' + fee.id"
                (click)="pay(fee)"
              >
                {{ 'UNI.UI.tuition.markPaid' | translate }}
              </button>
            }
          }
        </td>
      </tr>
    </ng-template>
  `,
})
export class UniTuitionComponent implements OnInit {
  protected readonly store = inject(UniTuitionStore);
  protected readonly persona = inject(UniPersonaStore);
  private readonly i18n = inject(I18nService);
  protected readonly years = academicYearOptions();
  protected readonly exportKinds = UNI_EXPORT_KINDS;
  protected readonly statuses = UNI_PAYMENT_STATUSES;
  protected readonly feedback = signal<UniFeedback | null>(null);
  protected readonly saving = signal(false);
  protected readonly exporting = signal<UniExportKind | null>(null);
  protected readonly statusFilter = signal<string | null>(null);
  protected readonly exportYear = signal(academicYearOf(new Date()));
  protected readonly taxYear = signal<number | null>(new Date().getFullYear() - 1);
  protected readonly institutionCode = signal('');
  protected readonly includeReported = signal(false);
  protected readonly draft = signal<AssessDraft>(newAssessDraft());
  protected readonly payload = computed(() => payloadOfAssess(this.draft()));

  constructor() {
    effect(() => {
      const careerId = this.persona.careerId();
      if (careerId !== null) {
        untracked(() => void this.store.loadCareer(careerId));
      }
    });
  }

  ngOnInit(): void {
    void this.store.load();
  }

  protected patch(partial: Partial<AssessDraft>): void {
    this.draft.set({ ...this.draft(), ...partial });
  }

  protected money(value: number | null, currency: string): string {
    return formatMoney(value, currency, this.i18n.currentLanguage());
  }

  protected statusColor(status: string): string {
    return paymentStatusColor(status);
  }

  protected blocking(fee: UniFee): boolean {
    return isBlockingFee(fee);
  }

  protected channel(fee: UniFee): 'pagopa' | 'qr_bill' | null {
    return paymentChannelOf(fee);
  }

  protected exportReady(kind: UniExportKind): boolean {
    return (
      exportParamsOf(
        kind,
        this.exportYear(),
        this.taxYear(),
        this.institutionCode(),
        this.includeReported(),
      ) !== null
    );
  }

  protected onStatus(value: string | null): void {
    this.statusFilter.set(value);
    void this.store.load({ payment_status: value, page: 1 });
  }

  protected async runExport(kind: UniExportKind): Promise<void> {
    const params = exportParamsOf(
      kind,
      this.exportYear(),
      this.taxYear(),
      this.institutionCode(),
      this.includeReported(),
    );
    if (params === null) {
      return;
    }
    this.exporting.set(kind);
    this.feedback.set(feedbackOf(await this.store.runExport(kind, params), 'UNI.MSG.export_ready'));
    this.exporting.set(null);
    void this.store.load();
  }

  protected async assess(): Promise<void> {
    const careerId = this.persona.careerId();
    const payload = this.payload();
    if (careerId === null || payload === null) {
      return;
    }
    this.saving.set(true);
    this.feedback.set(
      feedbackOf(await this.store.assess(careerId, payload), 'UNI.MSG.fees_assessed'),
    );
    this.saving.set(false);
    void this.store.load();
  }

  protected async pay(fee: UniFee): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.markPaid(fee), 'UNI.MSG.fee_paid'));
  }

  protected async sweep(): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.sweepOverdue(), 'UNI.MSG.overdue_swept'));
  }
}
