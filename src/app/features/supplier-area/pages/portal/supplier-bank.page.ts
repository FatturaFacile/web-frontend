import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTableModule } from 'ng-zorro-antd/table';
import { SupplierErrorFormatter } from '../../core/supplier-api-error';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslator, SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { OwnBankChange } from '../../domain/portal-extras.model';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

const STATUS_COLORS: Record<OwnBankChange['status'], string> = {
  pending: 'gold',
  applied: 'green',
  rejected: 'red',
  cancelled: 'default',
};

/**
 * `/supplier-area/bank`: asks the buyer to pay into another account and shows the earlier requests. Nothing changes until
 * the buyer has confirmed the account by phone and two people have approved it; one request can be open at a time.
 */
@Component({
  selector: 'app-supplier-bank-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzTableModule,
    ReactiveFormsModule,
    SupplierTranslatePipe,
    SupplierStateComponent,
    SupplierTagComponent,
  ],
  template: `
    <h1>{{ 'SUPPLIER_SELF.BANK.TITLE' | st }}</h1>
    <p>{{ 'SUPPLIER_SELF.BANK.INTRO' | st }}</p>

    <app-supplier-state [loading]="loading()" [error]="error()" (retry)="load()">
      @if (open()) {
        <nz-alert nzType="info" nzShowIcon [nzMessage]="'SUPPLIER_SELF.BANK.OPEN_REQUEST' | st" />
      } @else {
        <form [formGroup]="form" (ngSubmit)="submit()" class="bank-form" novalidate>
          <label>
            {{ 'SUPPLIER_SELF.BANK.ACCOUNT_HOLDER' | st }}
            <input formControlName="account_holder" maxlength="150" autocomplete="name" required />
          </label>
          <label>
            {{ 'SUPPLIER_SELF.BANK.IBAN' | st }}
            <input formControlName="iban" maxlength="42" autocomplete="off" spellcheck="false" required />
          </label>
          <label>
            {{ 'SUPPLIER_SELF.BANK.BIC' | st }}
            <input formControlName="bic" maxlength="11" autocomplete="off" />
          </label>
          <label>
            {{ 'SUPPLIER_SELF.BANK.BANK_NAME' | st }}
            <input formControlName="bank_name" maxlength="150" />
          </label>
          <label>
            {{ 'SUPPLIER_SELF.BANK.REASON' | st }}
            <textarea formControlName="reason" rows="2" maxlength="2000"></textarea>
          </label>
          <button nz-button nzType="primary" type="submit" [nzLoading]="saving()" [disabled]="form.invalid">
            {{ 'SUPPLIER_SELF.BANK.SEND' | st }}
          </button>
        </form>
      }

      <h2>{{ 'SUPPLIER_SELF.BANK.REQUESTS' | st }}</h2>
      @if (changes().length === 0) {
        <p class="muted">{{ 'SUPPLIER_SELF.BANK.EMPTY' | st }}</p>
      } @else {
        <nz-table #table [nzData]="changes()" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'SUPPLIER_SELF.BANK.SENT_AT' | st }}</th>
              <th>{{ 'SUPPLIER_SELF.BANK.ACCOUNT_HOLDER' | st }}</th>
              <th>{{ 'SUPPLIER_SELF.BANK.IBAN' | st }}</th>
              <th>{{ 'SUPPLIER_SELF.BANK.STATE' | st }}</th>
            </tr>
          </thead>
          <tbody>
            @for (change of table.data; track change.id) {
              <tr data-testid="bank-change-row">
                <td>{{ fmt.dateTime(change.created_at) }}</td>
                <td>{{ change.account_holder }}</td>
                <td>{{ change.iban_masked }}</td>
                <td>
                  <app-supplier-tag prefix="SUPPLIER_SELF.BANK.STATUS" [value]="change.status" [color]="color(change.status)" />
                  @if (change.rejection_reason) {
                    <small class="muted">{{ change.rejection_reason }}</small>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </app-supplier-state>
  `,
  styles: `
    .bank-form {
      display: grid;
      gap: 8px;
      max-width: 420px;
      margin-bottom: 16px;
    }
    .muted {
      color: #8c8c8c;
    }
    small {
      display: block;
    }
  `,
})
export class SupplierBankPageComponent implements OnInit {
  private readonly repository = inject(SupplierPortalExtrasRepository);
  private readonly errors = inject(SupplierErrorFormatter);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);
  private readonly fb = inject(FormBuilder);
  protected readonly fmt = inject(SupplierFormat);

  protected readonly changes = signal<OwnBankChange[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);
  protected readonly open = computed(() => this.changes().some((change) => change.status === 'pending'));

  protected readonly form = this.fb.nonNullable.group({
    account_holder: ['', [Validators.required, Validators.maxLength(150)]],
    iban: ['', [Validators.required, Validators.pattern(/^\s*[A-Za-z]{2}\d{2}[A-Za-z0-9 ]{11,38}\s*$/)]],
    bic: ['', [Validators.maxLength(11)]],
    bank_name: ['', [Validators.maxLength(150)]],
    reason: ['', [Validators.maxLength(2000)]],
  });

  ngOnInit(): void {
    this.load();
  }

  protected color(status: OwnBankChange['status']): string {
    return STATUS_COLORS[status] ?? 'default';
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.bankChanges().subscribe({
      next: (changes) => {
        this.changes.set(changes);
        this.loading.set(false);
      },
      error: (cause: unknown) => {
        this.error.set(this.errors.message(cause));
        this.loading.set(false);
      },
    });
  }

  protected submit(): void {
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.repository
      .requestBankChange({
        account_holder: value.account_holder.trim(),
        iban: value.iban.replace(/\s+/g, '').toUpperCase(),
        bic: value.bic.trim() || null,
        bank_name: value.bank_name.trim() || null,
        reason: value.reason.trim() || null,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.form.reset();
          this.message.success(this.translator.t('SUPPLIER_SELF.BANK.SENT'));
          this.load();
        },
        error: (cause: unknown) => {
          this.saving.set(false);
          this.message.error(this.errors.message(cause));
        },
      });
  }
}
