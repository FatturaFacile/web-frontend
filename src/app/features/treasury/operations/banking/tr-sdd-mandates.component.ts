import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TreasuryApiService } from '@core/api/treasury-api.service';
import { TreasurySddApiService } from '@core/api/treasury-sdd-api.service';
import { BankAccountResource } from '@core/models/banking.model';
import {
  SddMandate,
  SddMandatePayload,
  SddMandateStatus,
  SddScheme,
  SddSequenceMode,
} from '@core/models/treasury-sdd.model';
import { TranslatePipe } from '@shared';
import {
  ArCustomerOption,
  ArCustomerSelectComponent,
} from '../../../receivables/ar-customer-select.component';
import { TrSddMandateDetailComponent } from './tr-sdd-mandate-detail.component';
import { apiErrorMessages, toIsoDate } from './treasury-banking.util';

export const SDD_MANDATE_COLORS: Record<SddMandateStatus, string> = {
  active: 'green',
  suspended: 'orange',
  revoked: 'red',
  expired: 'default',
};

interface MandateForm {
  customer: ArCustomerOption | null;
  bank_account_id: string | null;
  mandate_reference: string;
  scheme: SddScheme;
  sequence_mode: SddSequenceMode;
  signature_date: Date | null;
  valid_until: Date | null;
  debtor_name: string;
  debtor_iban: string;
  debtor_bic: string;
  creditor_identifier: string;
  notice_days: number;
}

const blankForm = (): MandateForm => ({
  customer: null,
  bank_account_id: null,
  mandate_reference: '',
  scheme: 'CORE',
  sequence_mode: 'RECURRENT',
  signature_date: null,
  valid_until: null,
  debtor_name: '',
  debtor_iban: '',
  debtor_bic: '',
  creditor_identifier: '',
  notice_days: 14,
});

/**
 * SEPA Direct Debit mandate registry (CORE and B2B): the mandates of the customers with their status, SEDA alignment state
 * and the sequence type their next collection will carry. A mandate opens in a drawer with its consent log and actions.
 */
@Component({
  selector: 'app-tr-sdd-mandates',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    ArCustomerSelectComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDatePickerModule,
    NzDrawerModule,
    NzGridModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
    TrSddMandateDetailComponent,
  ],
  template: `
    <nz-card [nzTitle]="'tsdd.mandates.title' | translate">
      <div class="toolbar">
        <button
          nz-button
          nzType="primary"
          type="button"
          (click)="openCreate()"
          data-testid="new-mandate"
        >
          {{ 'tsdd.mandates.new' | translate }}
        </button>
        <nz-select
          class="filter"
          nzAllowClear
          [nzPlaceHolder]="'tsdd.filter.status' | translate"
          [ngModel]="statusFilter()"
          (ngModelChange)="setStatus($event)"
        >
          @for (status of statuses; track status) {
            <nz-option [nzValue]="status" [nzLabel]="'tsdd.status.' + status | translate" />
          }
        </nz-select>
        <nz-select
          class="filter"
          nzAllowClear
          [nzPlaceHolder]="'tsdd.filter.scheme' | translate"
          [ngModel]="schemeFilter()"
          (ngModelChange)="setScheme($event)"
        >
          <nz-option nzValue="CORE" nzLabel="CORE" />
          <nz-option nzValue="B2B" nzLabel="B2B" />
        </nz-select>
        <button nz-button type="button" (click)="expire()">
          {{ 'tsdd.mandates.expire' | translate }}
        </button>
      </div>

      @if (notice(); as message) {
        <nz-alert class="gap" nzType="success" nzShowIcon [nzMessage]="message" nzCloseable />
      }
      @if (expired() !== null) {
        <nz-alert
          class="gap"
          nzType="info"
          nzShowIcon
          [nzMessage]="('tsdd.mandates.expired' | translate) + ': ' + expired()"
          nzCloseable
          data-testid="expired-count"
        />
      }

      <nz-table #list [nzData]="mandates()" nzSize="small" class="gap" [nzLoading]="loading()">
        <thead>
          <tr>
            <th>{{ 'tsdd.mandate.reference' | translate }}</th>
            <th>{{ 'tsdd.mandate.debtor' | translate }}</th>
            <th>IBAN</th>
            <th>{{ 'tsdd.mandate.scheme' | translate }}</th>
            <th>{{ 'tsdd.mandate.nextSequence' | translate }}</th>
            <th>{{ 'tsdd.mandate.sedaStatus' | translate }}</th>
            <th>{{ 'tbk.common.status' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of list.data; track row.id) {
            <tr>
              <td>{{ row.mandate_reference }}</td>
              <td>{{ row.debtor_name }}</td>
              <td>{{ row.debtor_iban }}</td>
              <td>{{ row.scheme }}</td>
              <td>{{ row.next_sequence_type }}</td>
              <td>{{ 'tsdd.seda.status.' + row.seda_status | translate }}</td>
              <td>
                <nz-tag [nzColor]="color(row.status)">{{
                  'tsdd.status.' + row.status | translate
                }}</nz-tag>
              </td>
              <td>
                <button nz-button nzType="link" type="button" (click)="openDetail(row.id)">
                  {{ 'tbk.common.open' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <nz-drawer
      [nzVisible]="createOpen()"
      nzWidth="720"
      [nzTitle]="'tsdd.mandates.new' | translate"
      (nzOnClose)="createOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        @if (errors().length > 0) {
          <nz-alert
            class="gap"
            nzType="error"
            nzShowIcon
            [nzMessage]="errors().join(' ')"
            data-testid="mandate-errors"
          />
        }
        <div nz-row [nzGutter]="16">
          <div nz-col [nzXs]="24">
            <span class="label">{{ 'tsdd.mandate.customer' | translate }}</span>
            <app-ar-customer-select
              [customerId]="form().customer?.id ?? null"
              (customerChange)="pickCustomer($event)"
            />
          </div>
          <div nz-col [nzXs]="24" [nzMd]="12">
            <label class="field" for="sdd-ref"
              ><span>{{ 'tsdd.mandate.reference' | translate }}</span>
              <input
                nz-input
                id="sdd-ref"
                maxlength="35"
                [ngModel]="form().mandate_reference"
                (ngModelChange)="set({ mandate_reference: ($event ?? '').toUpperCase() })"
                data-testid="mandate-reference"
            /></label>
          </div>
          <div nz-col [nzXs]="24" [nzMd]="6">
            <label class="field" for="sdd-scheme"
              ><span>{{ 'tsdd.mandate.scheme' | translate }}</span>
              <nz-select
                id="sdd-scheme"
                [ngModel]="form().scheme"
                (ngModelChange)="set({ scheme: $event })"
              >
                <nz-option nzValue="CORE" nzLabel="CORE" />
                <nz-option nzValue="B2B" nzLabel="B2B" />
              </nz-select>
            </label>
          </div>
          <div nz-col [nzXs]="24" [nzMd]="6">
            <label class="field" for="sdd-mode"
              ><span>{{ 'tsdd.mandate.sequenceMode' | translate }}</span>
              <nz-select
                id="sdd-mode"
                [ngModel]="form().sequence_mode"
                (ngModelChange)="set({ sequence_mode: $event })"
              >
                <nz-option nzValue="RECURRENT" [nzLabel]="'tsdd.mandate.recurrent' | translate" />
                <nz-option nzValue="ONE_OFF" [nzLabel]="'tsdd.mandate.oneOff' | translate" />
              </nz-select>
            </label>
          </div>
          <div nz-col [nzXs]="24" [nzMd]="12">
            <label class="field" for="sdd-signed"
              ><span>{{ 'tsdd.mandate.signatureDate' | translate }}</span>
              <nz-date-picker
                id="sdd-signed"
                [ngModel]="form().signature_date"
                (ngModelChange)="set({ signature_date: $event })"
            /></label>
          </div>
          <div nz-col [nzXs]="24" [nzMd]="12">
            <label class="field" for="sdd-until"
              ><span>{{ 'tsdd.mandate.validUntil' | translate }}</span>
              <nz-date-picker
                id="sdd-until"
                [ngModel]="form().valid_until"
                (ngModelChange)="set({ valid_until: $event })"
            /></label>
          </div>
          <div nz-col [nzXs]="24" [nzMd]="12">
            <label class="field" for="sdd-debtor"
              ><span>{{ 'tsdd.mandate.debtor' | translate }}</span>
              <input
                nz-input
                id="sdd-debtor"
                maxlength="70"
                [ngModel]="form().debtor_name"
                (ngModelChange)="set({ debtor_name: $event })"
            /></label>
          </div>
          <div nz-col [nzXs]="24" [nzMd]="12">
            <label class="field" for="sdd-iban"
              ><span>IBAN</span>
              <input
                nz-input
                id="sdd-iban"
                maxlength="42"
                [ngModel]="form().debtor_iban"
                (ngModelChange)="set({ debtor_iban: ($event ?? '').toUpperCase() })"
                data-testid="mandate-iban"
            /></label>
          </div>
          <div nz-col [nzXs]="24" [nzMd]="8">
            <label class="field" for="sdd-bic"
              ><span>BIC</span>
              <input
                nz-input
                id="sdd-bic"
                maxlength="11"
                [ngModel]="form().debtor_bic"
                (ngModelChange)="set({ debtor_bic: ($event ?? '').toUpperCase() })"
            /></label>
          </div>
          <div nz-col [nzXs]="24" [nzMd]="8">
            <label class="field" for="sdd-cid"
              ><span>{{ 'tsdd.mandate.creditorId' | translate }}</span>
              <input
                nz-input
                id="sdd-cid"
                maxlength="35"
                [ngModel]="form().creditor_identifier"
                (ngModelChange)="set({ creditor_identifier: ($event ?? '').toUpperCase() })"
            /></label>
          </div>
          <div nz-col [nzXs]="24" [nzMd]="8">
            <label class="field" for="sdd-notice"
              ><span>{{ 'tsdd.mandate.noticeDays' | translate }}</span>
              <nz-input-number
                id="sdd-notice"
                [nzMin]="1"
                [nzMax]="60"
                [ngModel]="form().notice_days"
                (ngModelChange)="set({ notice_days: $event })"
            /></label>
          </div>
          <div nz-col [nzXs]="24">
            <label class="field" for="sdd-account"
              ><span>{{ 'tsdd.mandate.bankAccount' | translate }}</span>
              <nz-select
                id="sdd-account"
                nzAllowClear
                [ngModel]="form().bank_account_id"
                (ngModelChange)="set({ bank_account_id: $event })"
              >
                @for (account of accounts(); track account.id) {
                  <nz-option [nzValue]="account.id" [nzLabel]="account.iban" />
                }
              </nz-select>
            </label>
          </div>
        </div>
        <button
          nz-button
          nzType="primary"
          type="button"
          [nzLoading]="busy()"
          [disabled]="!canCreate()"
          (click)="create()"
          data-testid="save-mandate"
        >
          {{ 'tbk.common.save' | translate }}
        </button>
      </ng-container>
    </nz-drawer>

    <nz-drawer
      [nzVisible]="selectedId() !== null"
      nzWidth="960"
      [nzTitle]="'tsdd.mandate.detail' | translate"
      (nzOnClose)="closeDetail()"
    >
      <ng-container *nzDrawerContent>
        @if (selectedId(); as id) {
          <app-tr-sdd-mandate-detail [mandateId]="id" (changed)="reload()" />
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    :host {
      display: block;
    }
    .toolbar {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
    }
    .filter {
      min-width: 160px;
    }
    .gap {
      display: block;
      margin-top: 16px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
    }
    .label {
      display: block;
      margin-bottom: 4px;
    }
  `,
})
export class TrSddMandatesComponent implements OnInit {
  private readonly api = inject(TreasurySddApiService);
  private readonly treasury = inject(TreasuryApiService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses: SddMandateStatus[] = ['active', 'suspended', 'revoked', 'expired'];
  protected readonly mandates = signal<SddMandate[]>([]);
  protected readonly accounts = signal<BankAccountResource[]>([]);
  protected readonly statusFilter = signal<SddMandateStatus | null>(null);
  protected readonly schemeFilter = signal<SddScheme | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly createOpen = signal(false);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly form = signal<MandateForm>(blankForm());
  protected readonly errors = signal<string[]>([]);
  protected readonly notice = signal<string | null>(null);
  protected readonly expired = signal<number | null>(null);

  protected readonly canCreate = computed(() => {
    const form = this.form();

    return (
      form.customer !== null &&
      form.mandate_reference.trim() !== '' &&
      form.signature_date !== null &&
      form.debtor_name.trim() !== '' &&
      form.debtor_iban.trim() !== ''
    );
  });

  ngOnInit(): void {
    this.treasury
      .getBankAccounts()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => this.accounts.set(res.data.filter((account) => account.is_active)));
    this.reload();
  }

  protected color(status: SddMandateStatus): string {
    return SDD_MANDATE_COLORS[status];
  }

  protected setStatus(status: SddMandateStatus | null): void {
    this.statusFilter.set(status);
    this.reload();
  }

  protected setScheme(scheme: SddScheme | null): void {
    this.schemeFilter.set(scheme);
    this.reload();
  }

  protected set(change: Partial<MandateForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected pickCustomer(customer: ArCustomerOption | null): void {
    this.form.update((form) => ({
      ...form,
      customer,
      debtor_name: form.debtor_name || customer?.name || '',
    }));
  }

  protected openCreate(): void {
    this.errors.set([]);
    this.form.set(blankForm());
    this.createOpen.set(true);
  }

  protected openDetail(id: string): void {
    this.selectedId.set(id);
  }

  protected closeDetail(): void {
    this.selectedId.set(null);
  }

  protected reload(): void {
    this.loading.set(true);
    this.api
      .getMandates({
        status: this.statusFilter() ?? undefined,
        scheme: this.schemeFilter() ?? undefined,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.mandates.set(res.data);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }

  protected create(): void {
    const form = this.form();

    if (!form.customer || !form.signature_date) {
      return;
    }

    const payload: SddMandatePayload = {
      customer_id: form.customer.id,
      bank_account_id: form.bank_account_id,
      mandate_reference: form.mandate_reference.trim(),
      scheme: form.scheme,
      sequence_mode: form.sequence_mode,
      signature_date: toIsoDate(form.signature_date),
      valid_until: form.valid_until ? toIsoDate(form.valid_until) : null,
      debtor_name: form.debtor_name.trim(),
      debtor_iban: form.debtor_iban.trim(),
      debtor_bic: form.debtor_bic.trim() || null,
      creditor_identifier: form.creditor_identifier.trim() || null,
      notice_days: form.notice_days,
    };

    this.busy.set(true);
    this.errors.set([]);
    this.api
      .createMandate(payload)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.busy.set(false);
          this.createOpen.set(false);
          this.notice.set(res.message);
          this.reload();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errors.set(apiErrorMessages(error));
        },
      });
  }

  protected expire(): void {
    this.api
      .expireMandates()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((res) => {
        this.expired.set(res.data.expired);
        this.reload();
      });
  }
}
