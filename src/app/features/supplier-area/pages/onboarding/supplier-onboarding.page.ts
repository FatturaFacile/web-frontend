import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { applyFieldErrors, SupplierErrorFormatter } from '../../core/supplier-api-error';
import { SupplierFormErrors } from '../../core/supplier-form-errors';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslatePipe, SupplierTranslator } from '../../core/supplier-translator.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import {
  latestSubmission,
  missingMandatory,
  PortalOnboardingStatus,
  PortalRequirement,
  PortalSelfView,
  PortalSubmission,
} from '../../domain/portal-extras.model';
import { checkUploadFile, isExpiryBeforeIssue } from '../../domain/qualification.model';
import { SupplierStateComponent } from '../../ui/supplier-ui.components';

const ONBOARDING_COLORS: Readonly<Record<PortalOnboardingStatus, string>> = {
  invited: 'default',
  registration_submitted: 'blue',
  documents_required: 'orange',
  under_review: 'gold',
  approved: 'green',
  rejected: 'red',
  blocked: 'volcano',
};

const DOCUMENT_COLORS: Readonly<Record<PortalSubmission['status'], string>> = {
  submitted: 'blue',
  accepted: 'green',
  rejected: 'red',
  superseded: 'default',
};

interface RequirementRow {
  requirement: PortalRequirement;
  latest: PortalSubmission | null;
}

/**
 * `/supplier-area/onboarding`: where the onboarding stands, the registration of the company data, the documents the buyer
 * requires and the hand-over for review. The supplier can change things only while the API says so (`can_edit`).
 */
@Component({
  selector: 'app-supplier-onboarding-page',
  imports: [
    ReactiveFormsModule,
    NzAlertModule,
    NzButtonModule,
    NzPopconfirmModule,
    NzTableModule,
    NzTagModule,
    SupplierTranslatePipe,
    SupplierStateComponent,
  ],
  template: `
    <h1>{{ 'SUPPLIER_SELF.ONBOARDING.TITLE' | st }}</h1>
    <app-supplier-state [loading]="loading()" [error]="error()" (retry)="load()">
      @if (view(); as data) {
        <p class="status">
          <strong>{{ data.company_name }}</strong>
          @if (data.onboarding_status; as status) {
            <nz-tag [nzColor]="onboardingColor(status)">{{ 'SUPPLIER_PORTAL.STATUS_' + status.toUpperCase() | st }}</nz-tag>
          }
        </p>
        @if (data.status_reason) {
          <nz-alert nzType="warning" nzShowIcon [nzMessage]="data.status_reason" role="alert" />
        }
        @if (data.onboarding_status === null) {
          <nz-alert nzType="info" nzShowIcon [nzMessage]="'SUPPLIER_SELF.ONBOARDING.NONE' | st" />
        } @else if (!data.can_edit) {
          <nz-alert nzType="info" nzShowIcon [nzMessage]="'SUPPLIER_SELF.ONBOARDING.LOCKED' | st" />
        }

        @if (data.can_edit) {
          <form [formGroup]="registrationForm" (ngSubmit)="register()" class="grid-form" novalidate>
            <h2>{{ 'SUPPLIER_SELF.ONBOARDING.REGISTRATION' | st }}</h2>
            @for (field of textFields; track field.name) {
              <label [for]="'registration-' + field.name">
                {{ 'SUPPLIER_SELF.ONBOARDING.FIELD.' + field.key | st }}
                <input [id]="'registration-' + field.name" [type]="field.type" [formControlName]="field.name" [maxlength]="field.max" />
                @if (formErrors.of(registrationForm.get(field.name)); as message) {
                  <span class="error" role="alert">{{ message }}</span>
                }
              </label>
            }
            <label for="registration-country">
              {{ 'SUPPLIER_SELF.ONBOARDING.FIELD.country' | st }}
              <select id="registration-country" formControlName="country">
                @for (country of countries; track country) {
                  <option [value]="country">{{ country }}</option>
                }
              </select>
            </label>
            <button nz-button nzType="primary" type="submit" [nzLoading]="registering()">
              {{ 'SUPPLIER_SELF.ONBOARDING.SAVE_REGISTRATION' | st }}
            </button>
          </form>
        }

        <h2>{{ 'SUPPLIER_SELF.ONBOARDING.DOCUMENTS' | st }}</h2>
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
            @for (row of table.data; track row.requirement.id) {
              <tr>
                <td>
                  {{ row.requirement.name }}
                  @if (row.requirement.is_mandatory) {
                    <small class="muted">({{ 'SUPPLIER_SELF.COMPLIANCE.MANDATORY' | st }})</small>
                  }
                  @if (row.requirement.issuing_authority) {
                    <small class="muted block">{{ row.requirement.issuing_authority }}</small>
                  }
                </td>
                <td>
                  @if (row.latest; as latest) {
                    <nz-tag [nzColor]="documentColor(latest.status)">{{ 'SUPPLIER_PORTAL.DOC_STATUS_' + latest.status.toUpperCase() | st }}</nz-tag>
                    @if (latest.rejection_reason) {
                      <small class="muted block">{{ latest.rejection_reason }}</small>
                    }
                  } @else {
                    <nz-tag>{{ 'SUPPLIER_SELF.COMPLIANCE.STATES.missing' | st }}</nz-tag>
                  }
                </td>
                <td>{{ row.latest?.reference }}</td>
                <td>{{ fmt.date(row.latest?.expires_at) }}</td>
                <td>
                  @if (data.can_edit) {
                    <button nz-button nzSize="small" type="button" (click)="select(row.requirement)">
                      {{ 'SUPPLIER_SELF.COMPLIANCE.UPLOAD' | st }}
                    </button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>

        @if (selected(); as target) {
          <form [formGroup]="documentForm" (ngSubmit)="upload(target)" class="grid-form" novalidate>
            <h2>{{ target.name }}</h2>
            <label for="document-reference">
              {{ 'SUPPLIER_SELF.COMPLIANCE.NUMBER' | st }}
              <input id="document-reference" formControlName="reference" maxlength="100" />
            </label>
            <label for="document-issued">
              {{ 'SUPPLIER_SELF.COMPLIANCE.ISSUED' | st }}
              <input id="document-issued" type="date" formControlName="issuedAt" />
            </label>
            <label for="document-expires">
              {{ 'SUPPLIER_SELF.COMPLIANCE.EXPIRES' | st }}
              <input id="document-expires" type="date" formControlName="expiresAt" />
              @if (formErrors.of(documentForm.controls.expiresAt); as message) {
                <span class="error" role="alert">{{ message }}</span>
              }
            </label>
            <label for="document-notes">
              {{ 'SUPPLIER_SELF.ONBOARDING.NOTES' | st }}
              <textarea id="document-notes" formControlName="notes" rows="2" maxlength="2000"></textarea>
            </label>
            <label for="document-file">
              {{ 'SUPPLIER_SELF.COMPLIANCE.FILE' | st }}
              <input id="document-file" type="file" accept=".pdf,.jpg,.jpeg,.png" (change)="pick($event)" />
            </label>
            @if (fileError(); as message) {
              <p class="error" role="alert">{{ message }}</p>
            }
            <button nz-button nzType="primary" type="submit" [nzLoading]="uploading()" [disabled]="documentForm.invalid || file() === null">
              {{ 'SUPPLIER_SELF.COMPLIANCE.SEND' | st }}
            </button>
          </form>
        }

        @if (data.can_edit) {
          <section class="review">
            @if (missing().length > 0) {
              <p class="muted">{{ 'SUPPLIER_SELF.ONBOARDING.MISSING_MANDATORY' | st: { count: missing().length } }}</p>
            }
            <button
              nz-button
              nzType="primary"
              type="button"
              nz-popconfirm
              [nzPopconfirmTitle]="'SUPPLIER_SELF.ONBOARDING.SUBMIT_CONFIRM' | st"
              (nzOnConfirm)="submitForReview()"
              [nzLoading]="submitting()"
              [disabled]="missing().length > 0"
            >
              {{ 'SUPPLIER_SELF.ONBOARDING.SUBMIT' | st }}
            </button>
          </section>
        }
      }
    </app-supplier-state>
  `,
  styles: `
    .status {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .grid-form {
      display: grid;
      gap: 8px;
      max-width: 460px;
      margin: 16px 0;
    }
    .grid-form label {
      display: grid;
      gap: 2px;
    }
    .muted {
      color: #595959;
    }
    .block {
      display: block;
    }
    .error {
      color: #cf1322;
    }
    .review {
      margin-top: 16px;
    }
  `,
})
export class SupplierOnboardingPageComponent implements OnInit {
  private readonly repository = inject(SupplierPortalExtrasRepository);
  private readonly errors = inject(SupplierErrorFormatter);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);
  private readonly fb = inject(FormBuilder);
  protected readonly formErrors = inject(SupplierFormErrors);
  protected readonly fmt = inject(SupplierFormat);

  protected readonly countries = ['IT', 'CH'] as const;
  protected readonly textFields = [
    { name: 'legalName', key: 'legal_name', type: 'text', max: 255 },
    { name: 'vatNumber', key: 'vat_number', type: 'text', max: 50 },
    { name: 'taxCode', key: 'tax_code', type: 'text', max: 50 },
    { name: 'addressLine', key: 'address_line', type: 'text', max: 255 },
    { name: 'postalCode', key: 'postal_code', type: 'text', max: 20 },
    { name: 'city', key: 'city', type: 'text', max: 120 },
    { name: 'contactName', key: 'contact_name', type: 'text', max: 150 },
    { name: 'contactEmail', key: 'contact_email', type: 'email', max: 255 },
    { name: 'contactPhone', key: 'contact_phone', type: 'tel', max: 40 },
  ] as const;

  protected readonly view = signal<PortalSelfView | null>(null);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly registering = signal(false);
  protected readonly uploading = signal(false);
  protected readonly submitting = signal(false);
  protected readonly selected = signal<PortalRequirement | null>(null);
  protected readonly file = signal<File | null>(null);
  protected readonly fileError = signal<string | null>(null);

  protected readonly rows = computed<RequirementRow[]>(() => {
    const data = this.view();
    return data === null
      ? []
      : data.requirements.map((requirement) => ({ requirement, latest: latestSubmission(data, requirement.id) }));
  });
  protected readonly missing = computed(() => {
    const data = this.view();
    return data === null ? [] : missingMandatory(data);
  });

  protected readonly registrationForm = this.fb.nonNullable.group({
    legalName: ['', [Validators.required, Validators.maxLength(255)]],
    country: this.fb.nonNullable.control<'IT' | 'CH'>('IT', Validators.required),
    vatNumber: ['', [Validators.required, Validators.maxLength(50)]],
    taxCode: ['', [Validators.maxLength(50)]],
    addressLine: ['', [Validators.required, Validators.maxLength(255)]],
    postalCode: ['', [Validators.required, Validators.maxLength(20)]],
    city: ['', [Validators.required, Validators.maxLength(120)]],
    contactName: ['', [Validators.required, Validators.maxLength(150)]],
    contactEmail: ['', [Validators.required, Validators.email, Validators.maxLength(255)]],
    contactPhone: ['', [Validators.maxLength(40)]],
  });

  protected readonly documentForm = this.fb.nonNullable.group({
    reference: ['', [Validators.maxLength(100)]],
    issuedAt: [''],
    expiresAt: [''],
    notes: ['', [Validators.maxLength(2000)]],
  });

  ngOnInit(): void {
    this.load();
  }

  protected onboardingColor(status: PortalOnboardingStatus): string {
    return ONBOARDING_COLORS[status];
  }

  protected documentColor(status: PortalSubmission['status']): string {
    return DOCUMENT_COLORS[status];
  }

  protected load(): void {
    this.loading.set(this.view() === null);
    this.error.set(null);
    this.repository.me().subscribe({
      next: (view) => {
        this.view.set(view);
        this.prefill(view);
        this.loading.set(false);
      },
      error: (cause: unknown) => {
        this.error.set(this.errors.message(cause));
        this.loading.set(false);
      },
    });
  }

  protected register(): void {
    this.registrationForm.markAllAsTouched();
    if (this.registrationForm.invalid) {
      return;
    }
    const value = this.registrationForm.getRawValue();
    this.registering.set(true);
    this.repository
      .register({
        legal_name: value.legalName.trim(),
        country: value.country,
        vat_number: value.vatNumber.trim(),
        tax_code: value.taxCode.trim() || null,
        address_line: value.addressLine.trim(),
        postal_code: value.postalCode.trim(),
        city: value.city.trim(),
        contact_name: value.contactName.trim(),
        contact_email: value.contactEmail.trim(),
        contact_phone: value.contactPhone.trim() || null,
      })
      .subscribe({
        next: () => {
          this.registering.set(false);
          this.message.success(this.translator.t('SUPPLIER_SELF.ONBOARDING.REGISTERED'));
          this.load();
        },
        error: (cause: unknown) => {
          this.registering.set(false);
          applyFieldErrors(this.registrationForm, cause);
          this.message.error(this.errors.message(cause));
        },
      });
  }

  protected select(requirement: PortalRequirement): void {
    this.selected.set(requirement);
    this.file.set(null);
    this.fileError.set(null);
    this.documentForm.reset();
  }

  protected pick(event: Event): void {
    const picked = (event.target as HTMLInputElement).files?.item(0) ?? null;
    this.fileError.set(null);
    this.file.set(null);
    if (picked === null) {
      return;
    }
    if (checkUploadFile(picked) !== null) {
      this.fileError.set(this.translator.t('SUPPLIER_SELF.COMPLIANCE.FILE_INVALID'));
      return;
    }
    this.file.set(picked);
  }

  protected upload(target: PortalRequirement): void {
    const file = this.file();
    if (file === null || this.documentForm.invalid) {
      return;
    }
    const value = this.documentForm.getRawValue();
    if (isExpiryBeforeIssue(value.issuedAt || null, value.expiresAt || null)) {
      this.documentForm.controls.expiresAt.setErrors({ expiryBeforeIssue: true });
      this.documentForm.controls.expiresAt.markAsTouched();
      return;
    }
    this.uploading.set(true);
    this.repository
      .uploadDocument({
        requirement_id: target.id,
        reference: value.reference || null,
        issued_at: value.issuedAt || null,
        expires_at: value.expiresAt || null,
        notes: value.notes || null,
        file,
      })
      .subscribe({
        next: () => {
          this.uploading.set(false);
          this.selected.set(null);
          this.message.success(this.translator.t('SUPPLIER_SELF.COMPLIANCE.SENT'));
          this.load();
        },
        error: (cause: unknown) => {
          this.uploading.set(false);
          applyFieldErrors(this.documentForm, cause);
          this.message.error(this.errors.message(cause));
        },
      });
  }

  protected submitForReview(): void {
    this.submitting.set(true);
    this.repository.submitForReview().subscribe({
      next: () => {
        this.submitting.set(false);
        this.selected.set(null);
        this.message.success(this.translator.t('SUPPLIER_SELF.ONBOARDING.SUBMITTED'));
        this.load();
      },
      error: (cause: unknown) => {
        this.submitting.set(false);
        this.message.error(this.errors.message(cause));
      },
    });
  }

  /** Starts the registration from what the buyer already holds, without overwriting what the supplier typed. */
  private prefill(view: PortalSelfView): void {
    if (!this.registrationForm.pristine) {
      return;
    }
    this.registrationForm.patchValue({
      legalName: view.company_name,
      country: view.country === 'CH' ? 'CH' : 'IT',
      vatNumber: view.vat_number ?? '',
      taxCode: view.fiscal_code ?? '',
      contactEmail: view.email ?? '',
      contactPhone: view.phone ?? '',
    });
  }
}
