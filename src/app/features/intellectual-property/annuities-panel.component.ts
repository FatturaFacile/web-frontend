import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { firstValueFrom } from 'rxjs';
import {
  IntellectualPropertyApiService,
  IP_ANNUITY_STATUSES,
  IpAnnuity,
  IpAnnuityStatus,
  PermissionsService,
  TranslateService,
} from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { EntityPickerComponent } from './entity-picker.component';
import { IpFeedbackService } from './ip-feedback.service';
import { IpLookupsService } from './ip-lookups.service';
import {
  annuityColor,
  graceDaysLeft,
  INTELLECTUAL_PROPERTY_MODULE,
  isOpenAnnuity,
  todayParam,
} from './intellectual-property.util';

/**
 * Annuities and renewals ledger of a family: every fee with its due date and grace period (days left), the payment (optionally
 * linked to the supplier invoice), the waiver of a right and the regeneration of a filing's schedule.
 */
@Component({
  selector: 'app-ip-annuities-panel',
  imports: [
    FormsModule,
    MoneyPipe,
    TranslatePipe,
    EntityPickerComponent,
    NzButtonModule,
    NzEmptyModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  styleUrl: './ip-forms.scss',
  template: `
    <div class="toolbar">
      <label class="field" for="ipa-status">
        <span>{{ 'intellectualProperty.field.status' | translate }}</span>
        <nz-select
          nzId="ipa-status"
          nzAllowClear
          [nzPlaceHolder]="'intellectualProperty.action.all' | translate"
          [ngModel]="status()"
          (ngModelChange)="status.set($event ?? null); load()"
        >
          @for (item of statuses; track item) {
            <nz-option
              [nzValue]="item"
              [nzLabel]="'intellectualProperty.annuityStatus.' + item | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      @if (canWrite && filingOptions().length > 0) {
        <label class="field" for="ipa-filing">
          <span>{{ 'intellectualProperty.column.application' | translate }}</span>
          <nz-select nzId="ipa-filing" [(ngModel)]="scheduleFiling">
            @for (option of filingOptions(); track option.id) {
              <nz-option [nzValue]="option.id" [nzLabel]="option.label"></nz-option>
            }
          </nz-select>
        </label>
        <button nz-button type="button" [disabled]="!scheduleFiling" (click)="regenerate()">
          {{ 'intellectualProperty.action.regenerateSchedule' | translate }}
        </button>
      }
    </div>

    <nz-spin [nzSpinning]="loading()">
      <nz-table #table nzSize="small" [nzData]="rows()" [nzPageSize]="15">
        <thead>
          <tr>
            <th scope="col">{{ 'intellectualProperty.column.application' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.column.feeType' | translate }}</th>
            <th scope="col" class="num">{{ 'intellectualProperty.column.cycle' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.column.dueDate' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.column.grace' | translate }}</th>
            <th scope="col" class="num">{{ 'intellectualProperty.column.amount' | translate }}</th>
            <th scope="col">{{ 'intellectualProperty.column.status' | translate }}</th>
            <th scope="col"></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <td>
                {{ row.filing?.application_number }}
                <small class="muted">{{ row.filing?.country_code }}</small>
              </td>
              <td>{{ 'intellectualProperty.feeType.' + row.fee_type | translate }}</td>
              <td class="num">{{ row.annuity_year_or_cycle }}</td>
              <td>{{ row.due_date }}</td>
              <td>
                {{ row.grace_period_end_date }}
                @let days = graceDays(row);
                @if (days !== null) {
                  <small [class.overdue]="days < 0" class="muted">{{
                    (days < 0
                      ? 'intellectualProperty.annuity.graceOver'
                      : 'intellectualProperty.annuity.graceLeft'
                    ) | translate: { days: days < 0 ? -days : days }
                  }}</small>
                }
              </td>
              <td class="num">
                {{ row.total_due_amount | money: row.currency }}
                @if (row.late_surcharge_amount > 0) {
                  <small class="muted">
                    {{ 'intellectualProperty.annuity.surcharge' | translate }}
                    {{ row.late_surcharge_amount | money: row.currency }}
                  </small>
                }
              </td>
              <td>
                <nz-tag [nzColor]="color(row.payment_status)">{{
                  'intellectualProperty.annuityStatus.' + row.payment_status | translate
                }}</nz-tag>
                @if (row.paid_date) {
                  <small class="muted">{{ row.paid_date }}</small>
                }
              </td>
              <td class="actions">
                @if (canWrite && isOpen(row)) {
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    type="button"
                    (click)="openPay(row)"
                  >
                    {{ 'intellectualProperty.action.recordPayment' | translate }}
                  </button>
                  <button nz-button nzSize="small" type="button" (click)="confirmWaive(row)">
                    {{ 'intellectualProperty.action.waive' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (!loading() && rows().length === 0) {
        <nz-empty [nzNotFoundContent]="'intellectualProperty.annuity.empty' | translate"></nz-empty>
      }
    </nz-spin>

    <nz-modal
      [nzVisible]="paying() !== null"
      [nzFooter]="null"
      [nzTitle]="'intellectualProperty.annuity.payTitle' | translate"
      (nzOnCancel)="paying.set(null)"
    >
      <ng-container *nzModalContent>
        <div class="grid">
          <label class="field" for="ipa-paid-date">
            <span>{{ 'intellectualProperty.field.paidDate' | translate }}</span>
            <input nz-input id="ipa-paid-date" type="date" [max]="today" [(ngModel)]="paidDate" />
          </label>
          <label class="field" for="ipa-invoice">
            <span>{{ 'intellectualProperty.field.expenseInvoice' | translate }}</span>
            <app-ip-entity-picker
              inputId="ipa-invoice"
              [lookup]="lookups.expenseInvoices"
              [value]="invoiceId()"
              (valueChange)="invoiceId.set($event)"
            ></app-ip-entity-picker>
          </label>
        </div>
        <div class="footer">
          <button nz-button type="button" (click)="paying.set(null)">
            {{ 'intellectualProperty.action.cancel' | translate }}
          </button>
          <button
            nz-button
            nzType="primary"
            type="button"
            [disabled]="!paidDate || saving()"
            (click)="pay()"
          >
            {{ 'intellectualProperty.action.recordPayment' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class AnnuitiesPanelComponent {
  private readonly api = inject(IntellectualPropertyApiService);
  private readonly feedback = inject(IpFeedbackService);
  private readonly modal = inject(NzModalService);
  private readonly translate = inject(TranslateService);
  readonly lookups = inject(IpLookupsService);

  readonly familyId = input.required<string>();

  readonly canWrite = inject(PermissionsService).canWrite(INTELLECTUAL_PROPERTY_MODULE);
  readonly statuses = IP_ANNUITY_STATUSES;
  readonly color = annuityColor;
  readonly isOpen = isOpenAnnuity;
  readonly today = todayParam();

  readonly rows = signal<IpAnnuity[]>([]);
  readonly status = signal<IpAnnuityStatus | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly paying = signal<IpAnnuity | null>(null);
  readonly invoiceId = signal<string | null>(null);
  paidDate = todayParam();
  scheduleFiling: string | null = null;

  /** The filings that have a schedule in the ledger. */
  readonly filingOptions = computed(() => {
    const seen = new Map<string, string>();
    for (const row of this.rows()) {
      seen.set(
        row.ip_national_filing_id,
        row.filing?.application_number ?? row.ip_national_filing_id,
      );
    }
    return [...seen].map(([id, label]) => ({ id, label }));
  });

  constructor() {
    effect(() => {
      this.familyId();
      untracked(() => void this.load());
    });
  }

  graceDays(row: IpAnnuity): number | null {
    return graceDaysLeft(row);
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      const response = await firstValueFrom(
        this.api.listAnnuities({ family_id: this.familyId(), status: this.status() }),
      );
      this.rows.set(response.data);
    } catch {
      this.feedback.fail({
        ok: false,
        errorKey: 'intellectualProperty.error.generic',
        detail: null,
        errors: {},
      });
    } finally {
      this.loading.set(false);
    }
  }

  openPay(row: IpAnnuity): void {
    this.paidDate = todayParam();
    this.invoiceId.set(row.expense_invoice_id);
    this.paying.set(row);
  }

  async pay(): Promise<void> {
    const row = this.paying();
    if (row === null) {
      return;
    }
    this.saving.set(true);
    const result = await this.feedback.attempt(
      this.api.payAnnuity(row.id, {
        paid_date: this.paidDate,
        expense_invoice_id: this.invoiceId(),
      }),
      'intellectualProperty.message.annuityPaid',
    );
    this.saving.set(false);
    if (result.data) {
      this.paying.set(null);
      await this.load();
    }
  }

  confirmWaive(row: IpAnnuity): void {
    this.modal.confirm({
      nzTitle: this.translate.instant('intellectualProperty.annuity.waiveTitle'),
      nzContent: this.translate.instant('intellectualProperty.annuity.waiveHint'),
      nzOkText: this.translate.instant('intellectualProperty.action.waive'),
      nzCancelText: this.translate.instant('intellectualProperty.action.cancel'),
      nzOnOk: async () => {
        const result = await this.feedback.attempt(
          this.api.waiveAnnuity(row.id),
          'intellectualProperty.message.annuityWaived',
        );
        if (result.outcome.ok) {
          await this.load();
        }
      },
    });
  }

  async regenerate(): Promise<void> {
    if (this.scheduleFiling === null) {
      return;
    }
    const result = await this.feedback.attempt(
      this.api.regenerateSchedule(this.scheduleFiling),
      'intellectualProperty.message.scheduleRegenerated',
    );
    if (result.data) {
      await this.load();
    }
  }
}
