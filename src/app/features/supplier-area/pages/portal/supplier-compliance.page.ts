import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzMessageService } from 'ng-zorro-antd/message';
import { SupplierErrorFormatter } from '../../core/supplier-api-error';
import { SUPPLIER_UPLOAD_EXTENSIONS, SUPPLIER_UPLOAD_MAX_BYTES } from '../../core/supplier-area.config';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslator, SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { ComplianceRow, ComplianceState } from '../../domain/portal-extras.model';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

const STATE_COLORS: Record<ComplianceState, string> = {
  missing: 'red',
  pending_verification: 'blue',
  valid: 'green',
  expiring: 'orange',
  expired: 'red',
  rejected: 'red',
};

/**
 * `/supplier-area/compliance`: every document the buyer requires with the state of the latest one sent (missing, waiting
 * for verification, valid, expiring, expired, rejected) and the upload of a new or renewed certificate with its number
 * and dates. The buyer verifies it before it counts as valid.
 */
@Component({
  selector: 'app-supplier-compliance-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzButtonModule, NzTableModule, ReactiveFormsModule, SupplierTranslatePipe, SupplierStateComponent, SupplierTagComponent],
  template: `
    <h1>{{ 'SUPPLIER_SELF.COMPLIANCE.TITLE' | st }}</h1>
    <app-supplier-state [loading]="loading()" [error]="error()" [empty]="rows().length === 0" (retry)="load()">
      <nz-table #table [nzData]="rows()" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'SUPPLIER_SELF.COMPLIANCE.DOCUMENT' | st }}</th>
            <th>{{ 'SUPPLIER_SELF.COMPLIANCE.STATE' | st }}</th>
            <th>{{ 'SUPPLIER_SELF.COMPLIANCE.NUMBER' | st }}</th>
            <th>{{ 'SUPPLIER_SELF.COMPLIANCE.EXPIRES' | st }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.requirement_id) {
            <tr>
              <td>
                {{ row.name }}
                @if (row.is_mandatory) {
                  <small class="muted">({{ 'SUPPLIER_SELF.COMPLIANCE.MANDATORY' | st }})</small>
                }
              </td>
              <td><app-supplier-tag prefix="SUPPLIER_SELF.COMPLIANCE.STATES" [value]="row.state" [color]="color(row.state)" /></td>
              <td>{{ row.document_number }}</td>
              <td>
                {{ fmt.date(row.expires_at) }}
                @if (row.days_to_expiry !== null && row.state === 'expiring') {
                  <small class="muted">{{ 'SUPPLIER_SELF.COMPLIANCE.DAYS_LEFT' | st: { days: row.days_to_expiry } }}</small>
                }
                @if (row.rejection_reason) {
                  <small class="muted">{{ row.rejection_reason }}</small>
                }
              </td>
              <td>
                <button nz-button nzSize="small" type="button" (click)="select(row)">{{ 'SUPPLIER_SELF.COMPLIANCE.UPLOAD' | st }}</button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </app-supplier-state>

    @if (selected(); as target) {
      <form [formGroup]="form" (ngSubmit)="upload(target)" class="upload" novalidate>
        <h2>{{ target.name }}</h2>
        <label>
          {{ 'SUPPLIER_SELF.COMPLIANCE.NUMBER' | st }}
          <input formControlName="reference" maxlength="100" />
        </label>
        <label>
          {{ 'SUPPLIER_SELF.COMPLIANCE.ISSUED' | st }}
          <input type="date" formControlName="issued_at" />
        </label>
        <label>
          {{ 'SUPPLIER_SELF.COMPLIANCE.EXPIRES' | st }}
          <input type="date" formControlName="expires_at" />
        </label>
        <label>
          {{ 'SUPPLIER_SELF.COMPLIANCE.FILE' | st }}
          <input type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="pick($event)" />
        </label>
        @if (fileError()) {
          <p class="error" role="alert">{{ fileError() }}</p>
        }
        <button nz-button nzType="primary" type="submit" [nzLoading]="saving()" [disabled]="form.invalid || file() === null">
          {{ 'SUPPLIER_SELF.COMPLIANCE.SEND' | st }}
        </button>
      </form>
    }
  `,
  styles: `
    .muted {
      display: block;
      color: #8c8c8c;
    }
    .upload {
      display: grid;
      gap: 8px;
      max-width: 420px;
      margin-top: 16px;
    }
    .error {
      color: #cf1322;
    }
  `,
})
export class SupplierCompliancePageComponent implements OnInit {
  private readonly repository = inject(SupplierPortalExtrasRepository);
  private readonly errors = inject(SupplierErrorFormatter);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);
  private readonly fb = inject(FormBuilder);
  protected readonly fmt = inject(SupplierFormat);

  protected readonly rows = signal<ComplianceRow[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly selected = signal<ComplianceRow | null>(null);
  protected readonly saving = signal(false);
  protected readonly file = signal<File | null>(null);
  protected readonly fileError = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    reference: ['', [Validators.maxLength(100)]],
    issued_at: [''],
    expires_at: [''],
  });

  ngOnInit(): void {
    this.load();
  }

  protected color(state: ComplianceState): string {
    return STATE_COLORS[state];
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.compliance().subscribe({
      next: (rows) => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: (cause: unknown) => {
        this.error.set(this.errors.message(cause));
        this.loading.set(false);
      },
    });
  }

  protected select(row: ComplianceRow): void {
    this.selected.set(row);
    this.file.set(null);
    this.fileError.set(null);
    this.form.reset({ reference: '', issued_at: '', expires_at: '' });
  }

  protected pick(event: Event): void {
    const picked = (event.target as HTMLInputElement).files?.item(0) ?? null;
    this.fileError.set(null);
    if (picked === null) {
      this.file.set(null);
      return;
    }
    const extension = picked.name.split('.').pop()?.toLowerCase() ?? '';
    if (!SUPPLIER_UPLOAD_EXTENSIONS.includes(extension) || picked.size > SUPPLIER_UPLOAD_MAX_BYTES) {
      this.file.set(null);
      this.fileError.set(this.translator.t('SUPPLIER_SELF.COMPLIANCE.FILE_INVALID'));
      return;
    }
    this.file.set(picked);
  }

  protected upload(target: ComplianceRow): void {
    const file = this.file();
    if (file === null || this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.repository
      .uploadDocument({
        requirement_id: target.requirement_id,
        reference: value.reference || null,
        issued_at: value.issued_at || null,
        expires_at: value.expires_at || null,
        file,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.selected.set(null);
          this.message.success(this.translator.t('SUPPLIER_SELF.COMPLIANCE.SENT'));
          this.load();
        },
        error: (cause: unknown) => {
          this.saving.set(false);
          this.message.error(this.errors.message(cause));
        },
      });
  }
}
