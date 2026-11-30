import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NonProfitApiService, NonProfitJurisdiction, ResourceRow, TranslateService } from '@core';
import { AssociationsExtraApiService } from '@core/api/associations-extra-api.service';
import { ResourceApiService } from '@core/api/resource-api.service';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { toIsoDate } from '@shared/utils/iso-date';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';

export const DONATION_CHANNELS = [
  'bank_transfer',
  'qr_bill',
  'twint',
  'card',
  'sepa_sdd',
  'cash',
] as const;
export type DonationChannel = (typeof DONATION_CHANNELS)[number];

/** True when the Italian traceability rule (art. 83 D.Lgs. 117/2017) takes the gift out of the deduction: cash, in Italy. */
export function isCashNotDeductible(
  jurisdiction: NonProfitJurisdiction,
  channel: DonationChannel | null,
  kind: 'money' | 'in_kind',
): boolean {
  return jurisdiction === 'IT' && kind === 'money' && channel === 'cash';
}

interface Option {
  id: string;
  label: string;
}

/**
 * Donations of the association: the register with the tax treatment of each gift, and the form that records one with its payment channel and the fund it is
 * earmarked for. Selecting cash in an Italian body shows at once that the gift is recorded but not deductible.
 */
@Component({
  selector: 'app-nonprofit-donations-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzFormModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'NONPROFIT.DONATIONS.TITLE' | translate"
      [subtitle]="'NONPROFIT.DONATIONS.SUBTITLE' | translate"
    />

    <nz-card>
      <div class="toolbar">
        <button nz-button nzType="primary" (click)="open()">
          {{ 'NONPROFIT.DONATIONS.NEW' | translate }}
        </button>
      </div>
      <nz-table #table [nzData]="rows()" [nzLoading]="loading()" nzSize="small" [nzPageSize]="20">
        <thead>
          <tr>
            <th>{{ 'NONPROFIT.COL.date' | translate }}</th>
            <th>{{ 'NONPROFIT.COL.donor' | translate }}</th>
            <th class="amount">{{ 'NONPROFIT.COL.amount' | translate }}</th>
            <th>{{ 'NONPROFIT.COL.channel' | translate }}</th>
            <th>{{ 'NONPROFIT.COL.fund' | translate }}</th>
            <th>{{ 'NONPROFIT.COL.tax' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row['id']) {
            <tr>
              <td>{{ row['received_on'] }}</td>
              <td>{{ donorName(row['donor_id']) }}</td>
              <td class="amount">{{ amountOf(row) | money: currency() }}</td>
              <td>{{ channelKey(row) ? (channelKey(row) | translate) : '' }}</td>
              <td>{{ fundName(row['fund_project_id']) }}</td>
              <td>
                @if (row['is_tax_deductible']) {
                  <nz-tag nzColor="success">{{
                    'NONPROFIT.DONATIONS.DEDUCTIBLE' | translate
                  }}</nz-tag>
                } @else {
                  <nz-tag nzColor="warning">{{ reasonKey(row) | translate }}</nz-tag>
                }
              </td>
              <td>
                @if (row['donor_id']) {
                  <button nz-button nzSize="small" (click)="issueReceipt(row)">
                    {{ 'NONPROFIT.DONATIONS.RECEIPT' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <nz-modal
      [(nzVisible)]="visible"
      [nzTitle]="'NONPROFIT.DONATIONS.NEW' | translate"
      [nzOkDisabled]="form.invalid || saving()"
      [nzOkLoading]="saving()"
      (nzOnOk)="save()"
      (nzOnCancel)="visible.set(false)"
    >
      <ng-container *nzModalContent>
        <form nz-form nzLayout="vertical" [formGroup]="form">
          <nz-form-item>
            <nz-form-label>{{ 'NONPROFIT.COL.donor' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select formControlName="donor_id" nzAllowClear nzShowSearch>
                @for (donor of donors(); track donor.id) {
                  <nz-option [nzValue]="donor.id" [nzLabel]="donor.label" />
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'NONPROFIT.DONATIONS.KIND' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-select formControlName="kind">
                <nz-option
                  nzValue="money"
                  [nzLabel]="'NONPROFIT.DONATIONS.KIND_MONEY' | translate"
                />
                <nz-option
                  nzValue="in_kind"
                  [nzLabel]="'NONPROFIT.DONATIONS.KIND_IN_KIND' | translate"
                />
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'NONPROFIT.COL.amount' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="'NONPROFIT.DONATIONS.AMOUNT_INVALID' | translate">
              <input nz-input formControlName="amount" inputmode="decimal" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired>{{ 'NONPROFIT.COL.date' | translate }}</nz-form-label>
            <nz-form-control>
              <nz-date-picker formControlName="received_on" />
            </nz-form-control>
          </nz-form-item>
          @if (form.controls.kind.value === 'money') {
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'NONPROFIT.COL.channel' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="payment_channel">
                  @for (channel of channels; track channel) {
                    <nz-option
                      [nzValue]="channel"
                      [nzLabel]="'NONPROFIT.DONATION_CHANNEL.' + channel | translate"
                    />
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            @if (cashWarning()) {
              <nz-alert
                nzType="warning"
                nzShowIcon
                [nzMessage]="'NONPROFIT.DONATIONS.CASH_WARNING' | translate"
              />
            }
          } @else {
            <nz-form-item>
              <nz-form-label nzRequired>{{
                'NONPROFIT.DONATIONS.IN_KIND_DESCRIPTION' | translate
              }}</nz-form-label>
              <nz-form-control>
                <input nz-input formControlName="in_kind_description" maxlength="2000" />
              </nz-form-control>
            </nz-form-item>
          }
          <nz-form-item>
            <nz-form-label>{{ 'NONPROFIT.COL.fund' | translate }}</nz-form-label>
            <nz-form-control [nzExtra]="'NONPROFIT.DONATIONS.FUND_HINT' | translate">
              <nz-select formControlName="fund_project_id" nzAllowClear>
                @for (fund of funds(); track fund.id) {
                  <nz-option [nzValue]="fund.id" [nzLabel]="fund.label" />
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label>{{ 'NONPROFIT.DONATIONS.PURPOSE' | translate }}</nz-form-label>
            <nz-form-control>
              <input nz-input formControlName="purpose" maxlength="500" />
            </nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    :host {
      display: block;
    }

    .toolbar {
      display: flex;
      justify-content: flex-end;
      margin-bottom: var(--space-3);
    }

    .amount {
      text-align: right;
    }
  `,
})
export class NonProfitDonationsPageComponent implements OnInit {
  private readonly resources = inject(ResourceApiService);
  private readonly catalogs = inject(AssociationsExtraApiService);
  private readonly nonprofit = inject(NonProfitApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly channels = DONATION_CHANNELS;
  protected readonly rows = signal<ResourceRow[]>([]);
  protected readonly donors = signal<Option[]>([]);
  protected readonly funds = signal<Option[]>([]);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly visible = signal(false);
  protected readonly jurisdiction = signal<NonProfitJurisdiction>('IT');
  protected readonly currency = signal('EUR');

  protected readonly form = this.fb.group({
    donor_id: this.fb.control<string | null>(null),
    kind: this.fb.control<'money' | 'in_kind'>('money'),
    amount: this.fb.control('', [
      Validators.required,
      Validators.pattern(/^\d{1,12}(\.\d{1,2})?$/),
    ]),
    received_on: this.fb.control<Date | null>(new Date(), [Validators.required]),
    payment_channel: this.fb.control<DonationChannel>('bank_transfer'),
    in_kind_description: this.fb.control(''),
    fund_project_id: this.fb.control<string | null>(null),
    purpose: this.fb.control(''),
  });

  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  /** The cash warning follows the form: it appears as soon as cash is chosen in an Italian body. */
  protected readonly cashWarning = computed(() => {
    const value = this.formValue();
    return isCashNotDeductible(
      this.jurisdiction(),
      value.payment_channel ?? null,
      value.kind ?? 'money',
    );
  });

  ngOnInit(): void {
    this.nonprofit
      .dashboard(new Date().getFullYear())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response) => {
        this.jurisdiction.set(response.data.jurisdiction);
        this.currency.set(response.data.currency);
      });

    this.catalogs
      .listCatalog('donors', { per_page: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((response) =>
        this.donors.set(
          response.data.map((donor) => ({
            id: donor.id,
            label: String(donor['name'] ?? donor.id),
          })),
        ),
      );

    this.resources
      .list('/associations/nonprofit/funds', { per_page: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) =>
        this.funds.set(
          result.rows.map((fund) => ({
            id: String(fund['id']),
            label: `${String(fund['code'])} ${String(fund['name'])}`,
          })),
        ),
      );

    this.reload();
  }

  protected open(): void {
    this.form.reset({
      kind: 'money',
      payment_channel: 'bank_transfer',
      received_on: new Date(),
      amount: '',
    });
    this.visible.set(true);
  }

  protected amountOf(row: ResourceRow): string {
    return String(row['amount'] ?? '');
  }

  protected channelKey(row: ResourceRow): string {
    return row['payment_channel']
      ? `NONPROFIT.DONATION_CHANNEL.${String(row['payment_channel'])}`
      : '';
  }

  protected reasonKey(row: ResourceRow): string {
    return `NONPROFIT.REASON.${String(row['non_deductible_reason'] ?? 'other')}`;
  }

  protected donorName(id: unknown): string {
    return this.donors().find((donor) => donor.id === id)?.label ?? '';
  }

  protected fundName(id: unknown): string {
    return (
      this.funds().find((fund) => fund.id === id)?.label ??
      this.i18n.instant('NONPROFIT.DASH.UNRESTRICTED')
    );
  }

  protected save(): void {
    const value = this.form.getRawValue();

    if (this.form.invalid || !value.received_on) {
      return;
    }

    const body: Record<string, unknown> = {
      kind: value.kind,
      amount: value.amount,
      received_on: toIsoDate(value.received_on),
      donor_id: value.donor_id,
      fund_project_id: value.fund_project_id,
      purpose: value.purpose || null,
    };

    if (value.kind === 'money') {
      body['payment_channel'] = value.payment_channel;
    } else {
      body['in_kind_description'] = value.in_kind_description;
    }

    this.saving.set(true);
    this.resources
      .request('POST', '/associations/donations', body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.visible.set(false);
          this.message.success(this.i18n.instant('NONPROFIT.DONATIONS.SAVED'));
          this.reload();
        },
        error: () => {
          this.saving.set(false);
          this.message.error(this.i18n.instant('NONPROFIT.DONATIONS.SAVE_ERROR'));
        },
      });
  }

  protected issueReceipt(row: ResourceRow): void {
    this.resources
      .request('POST', `/associations/donations/${String(row['id'])}/receipt`)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.message.success(this.i18n.instant('NONPROFIT.DONATIONS.RECEIPT_ISSUED')),
        error: () => this.message.error(this.i18n.instant('NONPROFIT.DONATIONS.RECEIPT_ERROR')),
      });
  }

  private reload(): void {
    this.loading.set(true);
    this.resources
      .list('/associations/donations', { per_page: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (result) => {
          this.rows.set(result.rows);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }
}
