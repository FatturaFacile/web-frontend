import { Component, DestroyRef, effect, inject, input, model, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  IconActionDirective,
  ModalActionsDirective,
  TranslatePipe,
  ViesVerifyComponent,
} from '@shared';
import {
  applyServerErrors,
  ClientApiService,
  ContactPayload,
  contactBillingAddress,
  ContactLegalType,
  ContactResource,
  ContactType,
  I18nService,
  isEuMemberState,
  serverErrorMessage,
} from '@core';
import {
  FISCAL_ERRORS,
  fiscalCodeValidator,
  swissUidValidator,
  vatNumberValidator,
} from './fiscal-validators';
import { nsoEndpointValidator, recipientCodeValidator } from '../../public-administration/pa-codes';
import { buildContactPaPayload, contactPaValues, PaContactControls } from '../../public-administration/pa-contact.form';
import { PaContactSectionComponent } from '../../public-administration/pa-contact-section.component';
import { DynamicCustomFieldsComponent } from '../../custom-fields/dynamic-custom-fields.component';
import { CfValues, valuesToSave } from '../../custom-fields/custom-fields.util';

interface TextField {
  key:
    | 'company_name'
    | 'first_name'
    | 'last_name'
    | 'email'
    | 'phone'
    | 'vat_number'
    | 'fiscal_code'
    | 'uid_number'
    | 'sdi_code'
    | 'pec'
    | 'iban'
    | 'qr_iban';
  label: string;
}

const nullable = (v: string): string | null => v.trim() || null;

@Component({
  selector: 'app-client-form-drawer',
  styleUrl: './client-form-drawer.component.scss',
  imports: [
    ReactiveFormsModule,
    NzModalModule,
    ModalActionsDirective,
    IconActionDirective,
    NzFormModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzButtonModule,
    TranslatePipe,
    ViesVerifyComponent,
    PaContactSectionComponent,
    DynamicCustomFieldsComponent,
  ],
  templateUrl: './client-form-drawer.component.html',
})
export class ClientFormDrawerComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(ClientApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly open = model(false);
  readonly contact = input<ContactResource | null>(null);
  readonly saved = output<void>();
  readonly saving = signal(false);
  readonly lookingUpFiscal = signal(false);
  /** True after the first attempt to save: the errors of the whole form are then shown. */
  readonly submitted = signal(false);
  /** The address is optional, but once one of its fields is filled street, postal code and city are required. */
  readonly addressStarted = signal(false);
  /** Custom fields of the customer (Mod 010): values, display labels, standard fields read by the rules and validity. */
  readonly customFields = signal<CfValues>({});
  readonly customDisplay = signal<Record<string, unknown>>({});
  readonly customContext = signal<CfValues>({});
  readonly customValid = signal(true);
  private readonly destroyRef = inject(DestroyRef);

  readonly legalTypeOptions: { label: string; value: ContactLegalType }[] = [
    { label: 'CRM.CLIENTS.LEGAL_TYPES.COMPANY', value: 'company' },
    { label: 'CRM.CLIENTS.LEGAL_TYPES.PERSON', value: 'person' },
  ];

  readonly typeOptions: { label: string; value: ContactType }[] = [
    { label: 'CRM.CLIENTS.TYPES.CLIENT', value: 'client' },
    { label: 'CRM.CLIENTS.TYPES.SUPPLIER', value: 'supplier' },
    { label: 'CRM.CLIENTS.TYPES.BOTH', value: 'both' },
    { label: 'CRM.CLIENTS.TYPES.LEAD', value: 'lead' },
  ];

  readonly textFields: TextField[] = [
    { key: 'company_name', label: 'CRM.CLIENTS.FORM.COMPANY_NAME' },
    { key: 'first_name', label: 'CRM.CLIENTS.FORM.FIRST_NAME' },
    { key: 'last_name', label: 'CRM.CLIENTS.FORM.LAST_NAME' },
    { key: 'email', label: 'CRM.CLIENTS.FORM.EMAIL' },
    { key: 'phone', label: 'CRM.CLIENTS.FORM.PHONE' },
    { key: 'vat_number', label: 'CRM.CLIENTS.FORM.VAT_NUMBER' },
    { key: 'fiscal_code', label: 'CRM.CLIENTS.FORM.FISCAL_CODE' },
    { key: 'uid_number', label: 'CRM.CLIENTS.FORM.UID' },
    { key: 'sdi_code', label: 'CRM.CLIENTS.FORM.SDI_CODE' },
    { key: 'pec', label: 'CRM.CLIENTS.FORM.PEC' },
    { key: 'iban', label: 'CRM.CLIENTS.FORM.IBAN' },
    { key: 'qr_iban', label: 'CRM.CLIENTS.FORM.QR_IBAN' },
  ];

  readonly addressFields = [
    { key: 'street', label: 'CRM.CLIENTS.FORM.STREET', required: true },
    { key: 'house_number', label: 'CRM.CLIENTS.FORM.HOUSE_NUMBER', required: false },
    { key: 'postal_code', label: 'CRM.CLIENTS.FORM.POSTAL_CODE', required: true },
    { key: 'city', label: 'CRM.CLIENTS.FORM.CITY', required: true },
    { key: 'state_canton', label: 'CRM.CLIENTS.FORM.STATE', required: false },
  ] as const;

  /** The country rules run while the form is still being built, when the control does not exist yet. */
  private readonly country = (): string =>
    (this.form as typeof this.form | undefined)?.controls.country.value ?? '';

  /** Public administration customers have a 6-character recipient code (Codice Univoco Ufficio of IPA). */
  private readonly isPublicAdministration = (): boolean =>
    (this.form as typeof this.form | undefined)?.controls.is_public_administration.value ?? false;

  readonly form = this.fb.group({
    type: this.fb.control<ContactType>('client', Validators.required),
    legal_type: this.fb.control<ContactLegalType>('company', Validators.required),
    country: this.fb.control('CH', [Validators.required, Validators.pattern(/^[A-Za-z]{2}$/)]),
    company_name: this.fb.control('', [Validators.maxLength(255)]),
    first_name: this.fb.control('', [Validators.maxLength(100)]),
    last_name: this.fb.control('', [Validators.maxLength(100)]),
    email: this.fb.control('', [Validators.email, Validators.maxLength(255)]),
    phone: this.fb.control('', [Validators.maxLength(50)]),
    vat_number: this.fb.control('', [Validators.maxLength(30), vatNumberValidator(this.country)]),
    fiscal_code: this.fb.control('', [Validators.maxLength(16), fiscalCodeValidator(this.country)]),
    uid_number: this.fb.control('', [Validators.maxLength(20), swissUidValidator]),
    sdi_code: this.fb.control('', [Validators.maxLength(7), recipientCodeValidator(this.isPublicAdministration)]),
    is_public_administration: this.fb.control(false),
    is_healthcare_entity: this.fb.control(false),
    nso_endpoint_id: this.fb.control('', [Validators.maxLength(60), nsoEndpointValidator]),
    pec: this.fb.control('', [Validators.email, Validators.maxLength(255)]),
    iban: this.fb.control('', [Validators.maxLength(34)]),
    qr_iban: this.fb.control('', [Validators.maxLength(34)]),
    payment_terms_days: new FormControl<number | null>(30, [Validators.min(0)]),
    address: this.fb.group({
      street: this.fb.control(''),
      house_number: this.fb.control(''),
      postal_code: this.fb.control(''),
      city: this.fb.control(''),
      state_canton: this.fb.control(''),
    }),
  });

  /** Controls the public administration section edits. */
  readonly paControls: PaContactControls = {
    sdi_code: this.form.controls.sdi_code,
    is_public_administration: this.form.controls.is_public_administration,
    is_healthcare_entity: this.form.controls.is_healthcare_entity,
    nso_endpoint_id: this.form.controls.nso_endpoint_id,
  };

  constructor() {
    // The recipient code is 6 characters for a public administration and 7 otherwise.
    this.form.controls.is_public_administration.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.sdi_code.updateValueAndValidity({ emitEvent: false }));

    // The VAT number and the fiscal code rules depend on the country.
    this.form.controls.country.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.form.controls.vat_number.updateValueAndValidity({ emitEvent: false });
      this.form.controls.fiscal_code.updateValueAndValidity({ emitEvent: false });
    });

    this.form.controls.address.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncAddressValidators());

    this.form.controls.legal_type.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.syncLegalTypeValidators());
    this.syncLegalTypeValidators();

    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((value) =>
      this.customContext.set({ type: value.type, legal_type: value.legal_type, country: value.country, company_name: value.company_name, first_name: value.first_name, last_name: value.last_name, email: value.email, payment_terms_days: value.payment_terms_days }),
    );

    effect(() => {
      if (!this.open()) {
        return;
      }
      const c = this.contact();
      this.customFields.set({ ...(c?.custom_fields ?? {}) });
      this.customDisplay.set({ ...(c?.custom_fields_display ?? {}) });
      this.submitted.set(false);
      this.form.reset();
      if (c) {
        const billing = contactBillingAddress(c);
        this.form.patchValue({
          type: c.type,
          legal_type: c.legal_type ?? (c.company_name ? 'company' : 'person'),
          country: c.country,
          company_name: c.company_name ?? '',
          first_name: c.first_name ?? '',
          last_name: c.last_name ?? '',
          email: c.email ?? '',
          phone: c.phone ?? '',
          vat_number: c.vat_number ?? '',
          fiscal_code: c.fiscal_code ?? '',
          uid_number: c.uid_number ?? '',
          sdi_code: c.sdi_code ?? '',
          ...contactPaValues(c),
          pec: c.pec ?? '',
          iban: c.iban ?? '',
          qr_iban: c.qr_iban ?? '',
          payment_terms_days: c.payment_terms_days,
          address: {
            street: billing?.street ?? '',
            house_number: billing?.house_number ?? '',
            postal_code: billing?.postal_code ?? '',
            city: billing?.city ?? '',
            state_canton: billing?.state_canton ?? '',
          },
        });
      } else {
        this.form.patchValue({ type: 'client', legal_type: 'company', country: 'CH', payment_terms_days: 30 });
      }
    });
  }

  isCompany(): boolean {
    return this.form.controls.legal_type.value === 'company';
  }

  /** The company name is required for a company, the last name for a person; the other one is optional. */
  private syncLegalTypeValidators(): void {
    const { company_name, last_name } = this.form.controls;
    const company = this.isCompany();
    const base = (max: number) => [Validators.maxLength(max)];
    company_name.setValidators(company ? [Validators.required, ...base(255)] : base(255));
    last_name.setValidators(company ? base(100) : [Validators.required, ...base(100)]);
    company_name.updateValueAndValidity({ emitEvent: false });
    last_name.updateValueAndValidity({ emitEvent: false });
  }

  /** Whether the label of the field shows the required asterisk for the chosen kind of contact. */
  isRequiredField(key: string): boolean {
    return (key === 'company_name' && this.isCompany()) || (key === 'last_name' && !this.isCompany());
  }

  /** The fields shown for the chosen kind: a person has no company name. */
  visibleTextFields(): TextField[] {
    const publicAdministration = this.isPublicAdministration();
    return this.textFields.filter(
      (f) =>
        (f.key !== 'company_name' || this.isCompany()) &&
        // A public administration enters the recipient code in its own section.
        (f.key !== 'sdi_code' || !publicAdministration),
    );
  }

  private syncAddressValidators(): void {
    const address = this.form.controls.address;
    const started = Object.values(address.getRawValue()).some((value) => String(value ?? '').trim() !== '');
    if (started === this.addressStarted()) {
      return;
    }
    this.addressStarted.set(started);
    for (const key of ['street', 'postal_code', 'city'] as const) {
      const control = address.controls[key];
      if (started) {
        control.addValidators(Validators.required);
      } else {
        control.removeValidators(Validators.required);
      }
      control.updateValueAndValidity({ emitEvent: false });
    }
  }

  /** The VIES check only applies to counterparties of an EU Member State. */
  isEuCountry(): boolean {
    return isEuMemberState(this.form.controls.country.value);
  }

  canLookupFiscal(): boolean {
    const country = this.form.controls.country.value.toUpperCase();
    return country === 'IT' || country === 'CH';
  }

  lookupFiscal(): void {
    const country = this.form.controls.country.value.toUpperCase();
    const vat = this.form.controls.vat_number.value.trim();
    const uid = this.form.controls.uid_number.value.trim();
    if (!vat && !uid) {
      return;
    }
    this.lookingUpFiscal.set(true);
    this.api
      .lookupFiscal({
        country,
        vat_number: vat || undefined,
        uid_number: uid || undefined,
      })
      .subscribe({
        next: (res) => {
          this.lookingUpFiscal.set(false);
          const data = res.data?.data;
          if (data) {
            if (data.company_name) {
              this.form.controls.company_name.setValue(data.company_name);
            }
            if (data.vat_number) {
              this.form.controls.vat_number.setValue(data.vat_number);
            }
            if (data.uid_number) {
              this.form.controls.uid_number.setValue(data.uid_number);
            }
            if (data.address) {
              this.form.controls.address.patchValue({
                street: data.address.street ?? this.form.controls.address.controls.street.value,
                postal_code: data.address.postal_code ?? this.form.controls.address.controls.postal_code.value,
                city: data.address.city ?? this.form.controls.address.controls.city.value,
                state_canton: data.address.state_canton ?? this.form.controls.address.controls.state_canton.value,
              });
            }
          }
          this.message.success(this.i18n.translate('CRM.CLIENTS.MESSAGES.FISCAL_VERIFIED'));
        },
        error: () => {
          this.lookingUpFiscal.set(false);
          this.message.error(this.i18n.translate('COMMON.VALIDATION.INVALID_VALUE'));
        },
      });
  }

  errorTip(path: string): string {
    const control = this.form.get(path);
    if (control?.hasError('maxlength') || FISCAL_ERRORS.some((error) => control?.hasError(error)) || control?.hasError('pattern') || control?.hasError('min')) {
      return this.i18n.translate('COMMON.VALIDATION.INVALID_VALUE');
    }
    if (control?.hasError('email')) {
      return this.i18n.translate('COMMON.VALIDATION.INVALID_EMAIL');
    }
    if (control?.hasError('required')) {
      return this.i18n.translate('COMMON.VALIDATION.REQUIRED');
    }
    return serverErrorMessage(this.form, path) ?? '';
  }

  submit(): void {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid || !this.customValid()) {
      return;
    }
    const v = this.form.getRawValue();
    const hasAddress = !!(v.address.street.trim() && v.address.city.trim());
    const payload: ContactPayload = {
      type: v.type,
      legal_type: v.legal_type,
      country: v.country.toUpperCase(),
      company_name: v.legal_type === 'company' ? nullable(v.company_name) : null,
      first_name: nullable(v.first_name),
      last_name: nullable(v.last_name),
      email: nullable(v.email),
      phone: nullable(v.phone),
      vat_number: nullable(v.vat_number),
      fiscal_code: nullable(v.fiscal_code),
      uid_number: nullable(v.uid_number),
      sdi_code: nullable(v.sdi_code)?.toUpperCase() ?? null,
      ...buildContactPaPayload(v),
      pec: nullable(v.pec),
      iban: nullable(v.iban),
      qr_iban: nullable(v.qr_iban),
      payment_terms_days: v.payment_terms_days,
      custom_fields: valuesToSave(this.contact()?.custom_fields, this.customFields()),
      address: hasAddress
        ? {
            street: v.address.street,
            house_number: nullable(v.address.house_number),
            postal_code: v.address.postal_code,
            city: v.address.city,
            state_canton: nullable(v.address.state_canton),
            country: v.country.toUpperCase(),
          }
        : null,
    };

    const current = this.contact();
    const request$ = current ? this.api.update(current.id, payload) : this.api.create(payload);
    this.saving.set(true);
    request$.subscribe({
      next: () => {
        this.saving.set(false);
        this.message.success(
          this.i18n.translate(
            current ? 'CRM.CLIENTS.MESSAGES.UPDATED' : 'CRM.CLIENTS.MESSAGES.CREATED',
          ),
        );
        this.open.set(false);
        this.saved.emit();
      },
      error: (err: unknown) => {
        this.saving.set(false);
        const unmapped = applyServerErrors(this.form, err);
        unmapped.forEach((m) => this.message.error(m));
      },
    });
  }
}
