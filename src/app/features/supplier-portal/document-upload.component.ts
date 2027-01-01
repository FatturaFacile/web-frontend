import { Component, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  ProcurementApiService,
  ProcurementSupplier,
  SupplierDocumentRequirement,
  TranslateService,
} from '@core';
import { SupplierPortalExtraApiService } from '@core/api/supplier-portal-extra-api.service';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';

/** Files a document on behalf of a supplier (one received by mail, for example). */
@Component({
  selector: 'app-supplier-document-upload',
  imports: [ModalActionsDirective, NzInputModule, NzModalModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <nz-modal
      appModalActions
      okAction="save"
      [nzVisible]="true"
      [nzTitle]="'SUPPLIER_PORTAL.UPLOAD_DOCUMENT' | translate"
      [nzOkDisabled]="form.invalid || file() === null || saving()"
      (nzOnCancel)="closed.emit()"
      (nzOnOk)="save()"
    >
      <ng-container *nzModalContent>
        <form [formGroup]="form" class="form">
          <label for="upload-supplier">{{ 'SUPPLIER_PORTAL.SUPPLIER' | translate }}</label>
          <select id="upload-supplier" formControlName="supplier_id">
            <option value="">-</option>
            @for (supplier of suppliers(); track supplier.id) {
              <option [value]="supplier.id">{{ supplier.company_name }}</option>
            }
          </select>
          <label for="upload-requirement">{{ 'SUPPLIER_PORTAL.DOCUMENT' | translate }}</label>
          <select id="upload-requirement" formControlName="requirement_id">
            <option value="">-</option>
            @for (requirement of requirements(); track requirement.id) {
              <option [value]="requirement.id">{{ requirement.name }}</option>
            }
          </select>
          <label for="upload-reference">{{ 'SUPPLIER_PORTAL.REFERENCE' | translate }}</label>
          <input nz-input id="upload-reference" formControlName="reference" maxlength="100" />
          <label for="upload-issued">{{ 'SUPPLIER_PORTAL.ISSUED_AT' | translate }}</label>
          <input nz-input id="upload-issued" type="date" formControlName="issued_at" />
          <label for="upload-expires">{{ 'SUPPLIER_PORTAL.EXPIRES_AT' | translate }}</label>
          <input nz-input id="upload-expires" type="date" formControlName="expires_at" />
          <label for="upload-notes">{{ 'SUPPLIER_PORTAL.NOTES' | translate }}</label>
          <textarea nz-input id="upload-notes" rows="2" formControlName="notes" maxlength="2000"></textarea>
          <label for="upload-file">{{ 'SUPPLIER_PORTAL.FILE' | translate }}</label>
          <input id="upload-file" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="pick($event)" />
        </form>
        @if (error(); as message) {
          <p class="error" role="alert">{{ message }}</p>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .form {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .error {
      color: var(--ant-color-error, #cf1322);
    }
  `,
})
export class SupplierDocumentUploadComponent implements OnInit {
  private readonly api = inject(SupplierPortalExtraApiService);
  private readonly procurement = inject(ProcurementApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  readonly requirements = input.required<SupplierDocumentRequirement[]>();
  readonly saved = output<void>();
  readonly closed = output<void>();

  protected readonly suppliers = signal<ProcurementSupplier[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  readonly file = signal<File | null>(null);

  readonly form = this.fb.group({
    supplier_id: ['', Validators.required],
    requirement_id: ['', Validators.required],
    reference: ['', [Validators.maxLength(100)]],
    issued_at: [''],
    expires_at: [''],
    notes: ['', [Validators.maxLength(2000)]],
  });

  ngOnInit(): void {
    this.procurement
      .getSuppliers({ per_page: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (response) => this.suppliers.set(response.data) });
  }

  pick(event: Event): void {
    this.file.set((event.target as HTMLInputElement).files?.item(0) ?? null);
  }

  save(): void {
    const file = this.file();
    if (file === null || this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    this.api
      .submitDocument({
        supplier_id: value.supplier_id,
        requirement_id: value.requirement_id,
        reference: value.reference || null,
        issued_at: value.issued_at || null,
        expires_at: value.expires_at || null,
        notes: value.notes || null,
        file,
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.message.success(this.translate.instant('SUPPLIER_PORTAL.DOCUMENT_FILED'));
          this.saved.emit();
        },
        error: (cause: unknown) => {
          this.saving.set(false);
          const body = (cause as { error?: { detail?: string; message?: string } }).error;
          this.error.set(body?.detail ?? body?.message ?? this.translate.instant('SUPPLIER_PORTAL.ACTION_ERROR'));
        },
      });
  }
}
