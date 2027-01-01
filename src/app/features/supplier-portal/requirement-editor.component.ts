import { Component, DestroyRef, inject, input, OnInit, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import {
  applyServerErrors,
  serverErrorMessage,
  SupplierDocumentRequirement,
  TranslateService,
} from '@core';
import { SupplierDocumentRequirementPayload, SupplierPortalExtraApiService } from '@core/api/supplier-portal-extra-api.service';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';

const CRITICALITIES = ['low', 'medium', 'high', 'critical'] as const;

/** Defines or changes a required document type. Empty optional fields are sent as null, which clears them. */
@Component({
  selector: 'app-requirement-editor',
  imports: [ModalActionsDirective, NzInputModule, NzModalModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <nz-modal
      appModalActions
      okAction="save"
      [nzVisible]="true"
      [nzTitle]="(requirement() ? 'SUPPLIER_PORTAL.EDIT_REQUIREMENT' : 'SUPPLIER_PORTAL.NEW_REQUIREMENT') | translate"
      [nzOkDisabled]="form.invalid || saving()"
      (nzOnCancel)="closed.emit()"
      (nzOnOk)="save()"
    >
      <ng-container *nzModalContent>
        <form [formGroup]="form" class="form">
          <label for="requirement-code">{{ 'SUPPLIER_PORTAL.CODE' | translate }}</label>
          <input nz-input id="requirement-code" formControlName="code" maxlength="40" />
          <label for="requirement-name">{{ 'SUPPLIER_PORTAL.DOCUMENT' | translate }}</label>
          <input nz-input id="requirement-name" formControlName="name" maxlength="150" />
          <label for="requirement-country">{{ 'SUPPLIER_PORTAL.COUNTRY' | translate }}</label>
          <select id="requirement-country" formControlName="country">
            <option value="">{{ 'SUPPLIER_PORTAL.ALL_COUNTRIES' | translate }}</option>
            <option value="IT">{{ 'SUPPLIER_PORTAL.COUNTRY_IT' | translate }}</option>
            <option value="CH">{{ 'SUPPLIER_PORTAL.COUNTRY_CH' | translate }}</option>
          </select>
          <label for="requirement-criticality">{{ 'SUPPLIER_PORTAL.CRITICALITY' | translate }}</label>
          <select id="requirement-criticality" formControlName="criticality">
            @for (level of criticalities; track level) {
              <option [value]="level">{{ 'SUPPLIER_PORTAL.CRITICALITY_' + level.toUpperCase() | translate }}</option>
            }
          </select>
          <label class="check"><input type="checkbox" formControlName="is_mandatory" /> {{ 'SUPPLIER_PORTAL.MANDATORY' | translate }}</label>
          <label class="check"><input type="checkbox" formControlName="requires_expiry" /> {{ 'SUPPLIER_PORTAL.REQUIRES_EXPIRY' | translate }}</label>
          <label class="check"><input type="checkbox" formControlName="is_active" /> {{ 'SUPPLIER_PORTAL.REQUIREMENT_ACTIVE' | translate }}</label>
          <label for="requirement-validity">{{ 'SUPPLIER_PORTAL.VALIDITY_DAYS' | translate }}</label>
          <input nz-input id="requirement-validity" type="number" min="1" max="3650" formControlName="validity_days" />
          <label for="requirement-alert">{{ 'SUPPLIER_PORTAL.ALERT_DAYS' | translate }}</label>
          <input nz-input id="requirement-alert" type="number" min="1" max="365" formControlName="alert_days" />
          <label for="requirement-order">{{ 'SUPPLIER_PORTAL.SORT_ORDER' | translate }}</label>
          <input nz-input id="requirement-order" type="number" min="0" max="65000" formControlName="sort_order" />
          <label for="requirement-legal">{{ 'SUPPLIER_PORTAL.LEGAL_REFERENCE' | translate }}</label>
          <input nz-input id="requirement-legal" formControlName="legal_reference" maxlength="255" />
          <label for="requirement-authority">{{ 'SUPPLIER_PORTAL.ISSUING_AUTHORITY' | translate }}</label>
          <input nz-input id="requirement-authority" formControlName="issuing_authority" maxlength="150" />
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
    .check {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .error {
      color: var(--ant-color-error, #cf1322);
    }
  `,
})
export class RequirementEditorComponent implements OnInit {
  private readonly api = inject(SupplierPortalExtraApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly destroyRef = inject(DestroyRef);

  /** The type to change; null defines a new one. */
  readonly requirement = input<SupplierDocumentRequirement | null>(null);
  readonly saved = output<void>();
  readonly closed = output<void>();

  protected readonly criticalities = CRITICALITIES;
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  readonly form = this.fb.group({
    code: ['', [Validators.required, Validators.maxLength(40), Validators.pattern(/^[A-Z0-9_]+$/)]],
    name: ['', [Validators.required, Validators.maxLength(150)]],
    country: this.fb.control<'' | 'IT' | 'CH'>(''),
    criticality: this.fb.control<(typeof CRITICALITIES)[number]>('medium'),
    is_mandatory: [true],
    requires_expiry: [false],
    is_active: [true],
    validity_days: this.fb.control<number | string>('', [Validators.min(1), Validators.max(3650)]),
    alert_days: this.fb.control<number | string>(30, [Validators.required, Validators.min(1), Validators.max(365)]),
    sort_order: this.fb.control<number | string>(0, [Validators.required, Validators.min(0), Validators.max(65000)]),
    legal_reference: ['', [Validators.maxLength(255)]],
    issuing_authority: ['', [Validators.maxLength(150)]],
  });

  ngOnInit(): void {
    const requirement = this.requirement();
    if (requirement) {
      this.form.reset({
        code: requirement.code,
        name: requirement.name,
        country: requirement.country ?? '',
        criticality: requirement.criticality ?? 'medium',
        is_mandatory: requirement.is_mandatory,
        requires_expiry: requirement.requires_expiry,
        is_active: requirement.is_active,
        validity_days: requirement.validity_days ?? '',
        alert_days: requirement.alert_days,
        sort_order: requirement.sort_order,
        legal_reference: requirement.legal_reference ?? '',
        issuing_authority: requirement.issuing_authority ?? '',
      });
    }
  }

  save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      return;
    }
    const value = this.form.getRawValue();
    const payload: SupplierDocumentRequirementPayload = {
      ...value,
      country: value.country || null,
      validity_days: value.validity_days === '' ? null : Number(value.validity_days),
      alert_days: Number(value.alert_days),
      sort_order: Number(value.sort_order),
      legal_reference: value.legal_reference.trim() || null,
      issuing_authority: value.issuing_authority.trim() || null,
    };
    const current = this.requirement();
    const request$ = current
      ? this.api.updateDocumentRequirement(current.id, payload)
      : this.api.createDocumentRequirement(payload);
    this.saving.set(true);
    this.error.set(null);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.message.success(this.translate.instant('SUPPLIER_PORTAL.REQUIREMENT_SAVED'));
        this.saved.emit();
      },
      error: (cause: unknown) => {
        this.saving.set(false);
        applyServerErrors(this.form, cause);
        this.error.set(serverErrorMessage(this.form, 'code') ?? this.translate.instant('SUPPLIER_PORTAL.ACTION_ERROR'));
      },
    });
  }
}
