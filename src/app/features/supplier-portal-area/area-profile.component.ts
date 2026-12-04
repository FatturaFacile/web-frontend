import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AreaRecord, SupplierAreaProfile, SupplierPortalAreaApiService, SupplierProfileChangeRecord, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ibanValidator } from '@shared/utils/iban-validator';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { apiErrorMessage, CHANGE_STATUSES, PROFILE_FIELDS, statusStyle, text, textOrNull } from './supplier-area.utils';

/** Company data and bank details: both change only after the buyer's review. */
@Component({
  selector: 'app-area-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzButtonModule, NzCardModule, NzTagModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <h2>{{ 'SUPPLIER_AREA.PROFILE_TITLE' | translate }}</h2>
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'SUPPLIER_AREA.LOAD_ERROR' | translate" />
    }
    @if (profile(); as p) {
      <nz-card [nzTitle]="'SUPPLIER_AREA.COMPANY_DATA' | translate">
        <p>{{ p.company_name }} · {{ p.vat_number }} {{ p.fiscal_code }}</p>
        <p>IBAN: {{ p.iban_masked ?? '-' }}</p>
        <form [formGroup]="profileForm" class="form">
          @for (field of fields; track field) {
            <label>{{ profileFieldLabel(field) | translate }}<input [formControlName]="field" /></label>
          }
          <label class="wide">{{ 'SUPPLIER_AREA.REASON' | translate }}<textarea rows="2" formControlName="reason"></textarea></label>
        </form>
        <button nz-button nzType="primary" (click)="requestProfileChange()">{{ 'SUPPLIER_AREA.REQUEST_CHANGE' | translate }}</button>
        @for (change of changes(); track change.id) {
          <div class="change">
            <nz-tag [nzColor]="changeStyle(change.status).color">{{ changeStyle(change.status).label | translate }}</nz-tag>
            {{ changeSummary(change) }}
            @if (change.decision_note) {
              <div>{{ change.decision_note }}</div>
            }
          </div>
        }
      </nz-card>
    }

    <nz-card [nzTitle]="'SUPPLIER_AREA.BANK_DETAILS' | translate" class="block">
      <form [formGroup]="bankForm" class="form">
        <label>{{ 'SUPPLIER_AREA.ACCOUNT_HOLDER' | translate }}<input formControlName="account_holder" /></label>
        <label>IBAN<input formControlName="iban" /></label>
        <label>BIC<input formControlName="bic" /></label>
        <label>{{ 'SUPPLIER_AREA.BANK_NAME' | translate }}<input formControlName="bank_name" /></label>
        <label class="wide">{{ 'SUPPLIER_AREA.REASON' | translate }}<textarea rows="2" formControlName="reason"></textarea></label>
      </form>
      <p>{{ 'SUPPLIER_AREA.BANK_CHANGE_HINT' | translate }}</p>
      <button nz-button nzType="primary" [disabled]="bankForm.invalid" (click)="requestBankChange()">{{ 'SUPPLIER_AREA.REQUEST_BANK_CHANGE' | translate }}</button>
      @for (change of bankChanges(); track change['id']) {
        <div class="change">
          <nz-tag [nzColor]="changeStyle(text(change, 'status')).color">{{ changeStyle(text(change, 'status')).label | translate }}</nz-tag>
          {{ text(change, 'account_holder') }} · {{ text(change, 'iban_masked') }}
          @if (text(change, 'rejection_reason')) {
            <div>{{ text(change, 'rejection_reason') }}</div>
          }
        </div>
      }
    </nz-card>
  `,
  styles: `
    .block {
      margin-top: 16px;
    }
    .form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 12px;
      margin-bottom: 12px;
    }
    .form label {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .wide {
      grid-column: 1 / -1;
    }
    .change {
      margin-top: 8px;
    }
  `,
})
export class AreaProfileComponent implements OnInit {
  private readonly api = inject(SupplierPortalAreaApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly profile = signal<SupplierAreaProfile | null>(null);
  readonly changes = signal<SupplierProfileChangeRecord[]>([]);
  readonly bankChanges = signal<AreaRecord[]>([]);
  readonly error = signal(false);
  readonly text = text;
  readonly fields = ['company_name', 'email', 'phone', 'pec', 'sdi_code'] as const;

  readonly profileForm = this.fb.group({ company_name: [''], email: [''], phone: [''], pec: [''], sdi_code: [''], reason: [''] });
  readonly bankForm = this.fb.group({
    account_holder: ['', Validators.required],
    iban: ['', [Validators.required, ibanValidator]],
    bic: [''],
    bank_name: [''],
    reason: [''],
  });

  profileFieldLabel(field: string): string {
    return PROFILE_FIELDS[field] ?? field;
  }

  changeStyle(status: string) {
    return statusStyle(CHANGE_STATUSES, status);
  }

  changeSummary(change: SupplierProfileChangeRecord): string {
    return Object.entries(change.requested_values)
      .map(([field, value]) => `${field}: ${change.current_values[field] ?? '-'} → ${value ?? '-'}`)
      .join(' · ');
  }

  ngOnInit(): void {
    this.api.getProfile().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.profile.set(res.data);
        this.profileForm.patchValue({ company_name: res.data.company_name, email: res.data.email ?? '', phone: res.data.phone ?? '', pec: res.data.pec ?? '', sdi_code: res.data.sdi_code ?? '' });
      },
      error: () => this.error.set(true),
    });
    this.loadChanges();
  }

  requestProfileChange(): void {
    const raw = this.profileForm.getRawValue();
    this.api
      .requestProfileChange({ company_name: raw.company_name, email: textOrNull(raw.email), phone: textOrNull(raw.phone), pec: textOrNull(raw.pec), sdi_code: textOrNull(raw.sdi_code), reason: textOrNull(raw.reason) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.message.success(this.translate.instant('SUPPLIER_AREA.CHANGE_REQUESTED'));
          this.loadChanges();
        },
        error: (err: unknown) => this.message.error(apiErrorMessage(err) ?? this.translate.instant('SUPPLIER_AREA.ACTION_ERROR')),
      });
  }

  requestBankChange(): void {
    const raw = this.bankForm.getRawValue();
    this.api
      .requestBankChange({ account_holder: raw.account_holder, iban: raw.iban, bic: textOrNull(raw.bic), bank_name: textOrNull(raw.bank_name), reason: textOrNull(raw.reason) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.bankForm.reset();
          this.message.success(this.translate.instant('SUPPLIER_AREA.CHANGE_REQUESTED'));
          this.loadChanges();
        },
        error: (err: unknown) => this.message.error(apiErrorMessage(err) ?? this.translate.instant('SUPPLIER_AREA.ACTION_ERROR')),
      });
  }

  private loadChanges(): void {
    this.api.getProfileChanges().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (res) => this.changes.set(res.data), error: () => this.changes.set([]) });
    this.api.getBankChanges().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({ next: (res) => this.bankChanges.set(res.data), error: () => this.bankChanges.set([]) });
  }
}
