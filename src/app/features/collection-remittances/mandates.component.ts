import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CR_MANDATE_STATUSES,
  CR_SCHEME_TYPES,
  CR_SEQUENCE_TYPES,
  CrMandate,
  CrMandatePayload,
  CrSchemeType,
  TranslateService,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import {
  blankToNull,
  isValidBic,
  isValidIban,
  mandateStatusColor,
  normalizeIban,
} from './collection-remittances.util';
import { MandatesStore } from './mandates.store';

interface MandateForm {
  customer_id: string;
  scheme_type: CrSchemeType;
  creditor_identifier: string;
  debtor_iban: string;
  debtor_bic: string;
  debtor_name: string;
  debtor_address: string;
  signed_at: string;
  esr_qrr_reference_prefix: string;
  bank_mandate_registered: boolean;
  debtor_is_business: boolean;
  ebill_direct_debit_active: boolean;
  company_bank_account_id: string | null;
}

const EMPTY_FORM: MandateForm = {
  customer_id: '',
  scheme_type: 'SEPA_SDD_CORE',
  creditor_identifier: '',
  debtor_iban: '',
  debtor_bic: '',
  debtor_name: '',
  debtor_address: '',
  signed_at: '',
  esr_qrr_reference_prefix: '',
  bank_mandate_registered: false,
  debtor_is_business: false,
  ebill_direct_debit_active: false,
  company_bank_account_id: null,
};

/**
 * Mandate archive (Mod 146): SEPA SDD Core / B2B, LSV+ and BDD mandates with the scheme badge, the UMR, the debtor IBAN, the sequence type, the eBill transition
 * flag and the status; a drawer creates and changes a mandate (IBAN check, automatic UMR, signed document) and the row actions activate, suspend and revoke it
 * or download the printable PDF.
 */
@Component({
  selector: 'app-cr-mandates',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzEmptyModule,
    NzInputModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [MandatesStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.COLLECTION_REMITTANCES_MANDATES' | translate"></app-page-header>

    @if (store.error(); as key) {
      <nz-alert nzType="error" nzShowIcon nzCloseable [nzMessage]="key | translate" (nzOnClose)="store.clearError()"></nz-alert>
    }

    <div class="toolbar">
      <input
        nz-input
        type="search"
        [placeholder]="'collections.mandates.search' | translate"
        [ngModel]="store.filters().q ?? ''"
        (ngModelChange)="store.setFilters({ q: $event })"
      />
      <nz-select nzAllowClear [nzPlaceHolder]="'collections.field.scheme' | translate" [ngModel]="store.filters().scheme_type ?? null" (ngModelChange)="store.setFilters({ scheme_type: $event ?? null })">
        @for (scheme of schemes; track scheme) {
          <nz-option [nzValue]="scheme" [nzLabel]="'collections.scheme.' + scheme | translate"></nz-option>
        }
      </nz-select>
      <nz-select nzAllowClear [nzPlaceHolder]="'collections.field.status' | translate" [ngModel]="store.filters().status ?? null" (ngModelChange)="store.setFilters({ status: $event ?? null })">
        @for (status of statuses; track status) {
          <nz-option [nzValue]="status" [nzLabel]="'collections.mandateStatus.' + status | translate"></nz-option>
        }
      </nz-select>
      <nz-select nzAllowClear [nzPlaceHolder]="'collections.field.sequence' | translate" [ngModel]="store.filters().sequence_type ?? null" (ngModelChange)="store.setFilters({ sequence_type: $event ?? null })">
        @for (sequence of sequences; track sequence) {
          <nz-option [nzValue]="sequence" [nzLabel]="'collections.sequence.' + sequence | translate"></nz-option>
        }
      </nz-select>
      <button nz-button nzType="primary" (click)="openNew()">{{ 'collections.action.newMandate' | translate }}</button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.rows().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'collections.mandates.empty' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzSize="small"
          [nzData]="store.rows()"
          [nzFrontPagination]="false"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          [nzPageSize]="store.meta()?.per_page ?? 20"
          (nzPageIndexChange)="store.setPage($event)"
        >
          <thead>
            <tr>
              <th scope="col">{{ 'collections.field.scheme' | translate }}</th>
              <th scope="col">{{ 'collections.field.umr' | translate }}</th>
              <th scope="col">{{ 'collections.field.customer' | translate }}</th>
              <th scope="col">{{ 'collections.field.debtorIban' | translate }}</th>
              <th scope="col">{{ 'collections.field.sequence' | translate }}</th>
              <th scope="col">{{ 'collections.field.ebill' | translate }}</th>
              <th scope="col">{{ 'collections.field.status' | translate }}</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            @for (mandate of table.data; track mandate.id) {
              <tr>
                <td><nz-tag>{{ 'collections.scheme.' + mandate.scheme_type | translate }}</nz-tag></td>
                <td>{{ mandate.unique_mandate_reference }}</td>
                <td>{{ mandate.customer_name ?? mandate.debtor_name }}</td>
                <td>{{ mandate.debtor_iban }}</td>
                <td>{{ 'collections.sequence.' + mandate.sequence_type | translate }}</td>
                <td>
                  @if (isSwiss(mandate.scheme_type)) {
                    @if (mandate.ebill_direct_debit_active) {
                      <nz-tag nzColor="purple">{{ 'collections.ebill.active' | translate }}</nz-tag>
                    } @else if (mandate.ebill_transition_status) {
                      <nz-tag nzColor="geekblue">{{ 'collections.ebill.' + mandate.ebill_transition_status | translate }}</nz-tag>
                    }
                  }
                </td>
                <td><nz-tag [nzColor]="statusColor(mandate.status)">{{ 'collections.mandateStatus.' + mandate.status | translate }}</nz-tag></td>
                <td class="row-actions">
                  <button nz-button nzSize="small" (click)="openEdit(mandate)">{{ 'collections.action.edit' | translate }}</button>
                  @if (mandate.status !== 'ACTIVE' && mandate.status !== 'REVOKED' && mandate.status !== 'EXPIRED') {
                    <button nz-button nzSize="small" nzType="primary" [disabled]="!mandate.has_signed_document" (click)="run(store.activate(mandate.id))">
                      {{ 'collections.action.activate' | translate }}
                    </button>
                  }
                  @if (mandate.status === 'ACTIVE') {
                    <button nz-button nzSize="small" nz-popconfirm [nzPopconfirmTitle]="'collections.confirm.suspend' | translate" (nzOnConfirm)="run(store.suspend(mandate.id))">
                      {{ 'collections.action.suspend' | translate }}
                    </button>
                  }
                  @if (mandate.status !== 'REVOKED' && mandate.status !== 'EXPIRED') {
                    <button nz-button nzSize="small" nzDanger (click)="askRevoke(mandate)">{{ 'collections.action.revoke' | translate }}</button>
                  }
                  <button nz-button nzSize="small" (click)="store.downloadPdf(mandate)">{{ 'collections.action.downloadPdf' | translate }}</button>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>

    <nz-drawer
      [nzVisible]="drawerOpen()"
      nzPlacement="right"
      [nzWidth]="560"
      [nzTitle]="(editingId() === null ? 'collections.mandates.new' : 'collections.mandates.edit') | translate"
      (nzOnClose)="drawerOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <form class="form" (ngSubmit)="save()">
          <label class="field" for="m-scheme">
            <span>{{ 'collections.field.scheme' | translate }}</span>
            <nz-select nzId="m-scheme" [ngModel]="form().scheme_type" name="scheme" (ngModelChange)="patch({ scheme_type: $event })">
              @for (scheme of schemes; track scheme) {
                <nz-option [nzValue]="scheme" [nzLabel]="'collections.scheme.' + scheme | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="m-customer">
            <span>{{ 'collections.field.customerId' | translate }}</span>
            <input id="m-customer" nz-input name="customer" [ngModel]="form().customer_id" (ngModelChange)="patch({ customer_id: $event })" />
          </label>
          <label class="field" for="m-name">
            <span>{{ 'collections.field.debtorName' | translate }}</span>
            <input id="m-name" nz-input name="name" [ngModel]="form().debtor_name" (ngModelChange)="patch({ debtor_name: $event })" />
          </label>
          <label class="field" for="m-iban">
            <span>{{ 'collections.field.debtorIban' | translate }}</span>
            <input id="m-iban" nz-input name="iban" [ngModel]="form().debtor_iban" (ngModelChange)="patch({ debtor_iban: $event })" />
            @if (form().debtor_iban !== '' && !ibanValid()) {
              <small class="err">{{ 'collections.error.invalid_iban' | translate }}</small>
            }
          </label>
          <label class="field" for="m-bic">
            <span>{{ 'collections.field.bic' | translate }}</span>
            <input id="m-bic" nz-input name="bic" [ngModel]="form().debtor_bic" (ngModelChange)="patch({ debtor_bic: $event })" />
            @if (form().debtor_bic !== '' && !bicValid()) {
              <small class="err">{{ 'collections.error.invalid_bic' | translate }}</small>
            }
          </label>
          <label class="field" for="m-address">
            <span>{{ 'collections.field.debtorAddress' | translate }}</span>
            <input id="m-address" nz-input name="address" [ngModel]="form().debtor_address" (ngModelChange)="patch({ debtor_address: $event })" />
          </label>
          <label class="field" for="m-creditor">
            <span>{{ 'collections.field.creditorIdentifier' | translate }}</span>
            <input id="m-creditor" nz-input name="creditor" [ngModel]="form().creditor_identifier" (ngModelChange)="patch({ creditor_identifier: $event })" />
          </label>
          <label class="field" for="m-signed">
            <span>{{ 'collections.field.signedAt' | translate }}</span>
            <input id="m-signed" nz-input type="date" name="signed" [ngModel]="form().signed_at" (ngModelChange)="patch({ signed_at: $event })" />
          </label>
          @if (isSwiss(form().scheme_type)) {
            <label class="field" for="m-prefix">
              <span>{{ 'collections.field.qrrPrefix' | translate }}</span>
              <input id="m-prefix" nz-input name="prefix" [ngModel]="form().esr_qrr_reference_prefix" (ngModelChange)="patch({ esr_qrr_reference_prefix: $event })" />
            </label>
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label nz-checkbox name="ebill" [ngModel]="form().ebill_direct_debit_active" (ngModelChange)="patch({ ebill_direct_debit_active: $event })">
              {{ 'collections.field.ebillActive' | translate }}
            </label>
          }
          @if (form().scheme_type === 'SEPA_SDD_B2B') {
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label nz-checkbox name="business" [ngModel]="form().debtor_is_business" (ngModelChange)="patch({ debtor_is_business: $event })">
              {{ 'collections.field.debtorIsBusiness' | translate }}
            </label>
            <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
            <label nz-checkbox name="registered" [ngModel]="form().bank_mandate_registered" (ngModelChange)="patch({ bank_mandate_registered: $event })">
              {{ 'collections.field.bankMandateRegistered' | translate }}
            </label>
          }
          <label class="field" for="m-doc">
            <span>{{ 'collections.field.signedDocument' | translate }}</span>
            <input id="m-doc" type="file" accept=".pdf,.png,.jpg,.jpeg" (change)="onFile($event)" />
          </label>
          <div class="actions">
            <button nz-button type="button" (click)="drawerOpen.set(false)">{{ 'collections.action.cancel' | translate }}</button>
            <button nz-button nzType="primary" type="submit" [disabled]="!formValid()" [nzLoading]="store.saving()">
              {{ 'collections.action.save' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>

    <nz-drawer [nzVisible]="revoking() !== null" nzPlacement="right" [nzWidth]="420" [nzTitle]="'collections.action.revoke' | translate" (nzOnClose)="revoking.set(null)">
      <ng-container *nzDrawerContent>
        <label class="field" for="m-reason">
          <span>{{ 'collections.field.revocationReason' | translate }}</span>
          <input id="m-reason" nz-input [ngModel]="reason()" (ngModelChange)="reason.set($event)" />
        </label>
        <div class="actions">
          <button nz-button nzDanger [disabled]="reason().trim() === ''" (click)="confirmRevoke()">{{ 'collections.action.revoke' | translate }}</button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      margin-bottom: 16px;
    }
    .toolbar nz-select,
    .toolbar input {
      min-width: 180px;
      width: auto;
    }
    .row-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 12px;
    }
    .err {
      color: #cf1322;
    }
  `,
})
export class MandatesComponent implements OnInit {
  protected readonly store = inject(MandatesStore);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly route = inject(ActivatedRoute);

  protected readonly schemes = CR_SCHEME_TYPES;
  protected readonly statuses = CR_MANDATE_STATUSES;
  protected readonly sequences = CR_SEQUENCE_TYPES;
  protected readonly statusColor = mandateStatusColor;

  protected readonly drawerOpen = signal(false);
  protected readonly editingId = signal<string | null>(null);
  protected readonly form = signal<MandateForm>({ ...EMPTY_FORM });
  protected readonly document = signal<File | null>(null);
  protected readonly revoking = signal<CrMandate | null>(null);
  protected readonly reason = signal('');

  protected readonly ibanValid = computed(() => isValidIban(this.form().debtor_iban));
  protected readonly bicValid = computed(() => isValidBic(this.form().debtor_bic));
  protected readonly formValid = computed(() => {
    const form = this.form();
    return (
      form.customer_id.trim() !== '' &&
      form.debtor_name.trim() !== '' &&
      form.creditor_identifier.trim() !== '' &&
      this.ibanValid() &&
      (form.debtor_bic === '' || this.bicValid())
    );
  });

  ngOnInit(): void {
    const customerId = this.route.snapshot.queryParamMap.get('customer_id');
    void this.store.init().then(() => {
      if (customerId) {
        void this.store.setFilters({ customer_id: customerId });
      }
    });
  }

  protected isSwiss(scheme: CrSchemeType): boolean {
    return scheme === 'CH_LSV_PLUS' || scheme === 'CH_POSTFINANCE_BDD';
  }

  protected patch(change: Partial<MandateForm>): void {
    this.form.update((form) => ({ ...form, ...change }));
  }

  protected onFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.document.set(input.files?.item(0) ?? null);
  }

  protected openNew(): void {
    this.editingId.set(null);
    this.document.set(null);
    this.form.set({ ...EMPTY_FORM });
    this.drawerOpen.set(true);
  }

  protected openEdit(mandate: CrMandate): void {
    this.editingId.set(mandate.id);
    this.document.set(null);
    this.form.set({
      customer_id: mandate.customer_id,
      scheme_type: mandate.scheme_type,
      creditor_identifier: mandate.creditor_identifier,
      debtor_iban: mandate.debtor_iban,
      debtor_bic: mandate.debtor_bic ?? '',
      debtor_name: mandate.debtor_name,
      debtor_address: mandate.debtor_address ?? '',
      signed_at: mandate.signed_at ?? '',
      esr_qrr_reference_prefix: mandate.esr_qrr_reference_prefix ?? '',
      bank_mandate_registered: mandate.bank_mandate_registered,
      debtor_is_business: mandate.debtor_is_business,
      ebill_direct_debit_active: mandate.ebill_direct_debit_active,
      company_bank_account_id: mandate.company_bank_account_id,
    });
    this.drawerOpen.set(true);
  }

  protected async save(): Promise<void> {
    if (!this.formValid()) {
      return;
    }
    const form = this.form();
    const payload: CrMandatePayload = {
      customer_id: form.customer_id,
      company_bank_account_id: form.company_bank_account_id,
      scheme_type: form.scheme_type,
      creditor_identifier: form.creditor_identifier.trim(),
      debtor_iban: normalizeIban(form.debtor_iban),
      debtor_bic: blankToNull(form.debtor_bic),
      debtor_name: form.debtor_name.trim(),
      debtor_address: blankToNull(form.debtor_address),
      signed_at: blankToNull(form.signed_at),
      esr_qrr_reference_prefix: blankToNull(form.esr_qrr_reference_prefix),
      bank_mandate_registered: form.bank_mandate_registered,
      debtor_is_business: form.debtor_is_business,
      ebill_direct_debit_active: form.ebill_direct_debit_active,
    };
    const outcome = await this.store.save(this.editingId(), payload, this.document());
    if (outcome.ok) {
      this.message.success(this.translate.instant('collections.message.mandateSaved'));
      this.drawerOpen.set(false);
    } else {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'collections.error.generic'));
    }
  }

  protected askRevoke(mandate: CrMandate): void {
    this.reason.set('');
    this.revoking.set(mandate);
  }

  protected async confirmRevoke(): Promise<void> {
    const mandate = this.revoking();
    if (mandate === null) {
      return;
    }
    await this.run(this.store.revoke(mandate.id, this.reason().trim()));
    this.revoking.set(null);
  }

  protected async run(action: Promise<{ ok: boolean; errorKey: string | null }>): Promise<void> {
    const outcome = await action;
    if (!outcome.ok) {
      this.message.error(this.translate.instant(outcome.errorKey ?? 'collections.error.generic'));
    }
  }
}
