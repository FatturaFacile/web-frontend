import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import {
  AddressType,
  ADDRESS_TYPES,
  AVS_STATUSES,
  CH_VAT_RATES,
  CONTACT_TYPES,
  ContactType,
  IdentifierCheck,
  IdentifierType,
  MASTER_STATUSES,
  MasterStatus,
  PENSION_FUND_TYPES,
  QR_REFERENCE_TYPES,
  QrReferenceType,
  REGIMI_FISCALI,
  SUPPLIER_COUNTRIES,
  SUPPLIER_TYPES,
  SupplierCountry,
  SupplierProfile,
  SupplierType,
  SUVA_STATUSES,
  ViesResult,
  WITHHOLDING_REASON_CODES,
  ZefixCompany,
  ZefixResult,
} from '@domain/procurement/supplier-master.models';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { SupplierDetailStore } from './supplier-detail.store';
import {
  applyFieldErrors,
  buildProfileInput,
  messageKeyOf,
  profileToFormValue,
  qrReferenceConsistent,
  suggestedQrReference,
  withholdingAmount,
} from './supplier-master.helpers';

const INCOTERMS = ['EXW', 'FCA', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP', 'FAS', 'FOB', 'CFR', 'CIF'];

const ctl = <T>(value: T, validators: ValidatorFn[] = []): FormControl<T> =>
  new FormControl<T>(value, { nonNullable: true, validators });

function addressGroup(): FormGroup<{
  address_type: FormControl<AddressType>;
  street: FormControl<string>;
  postal_code: FormControl<string>;
  city: FormControl<string>;
  province: FormControl<string | null>;
  country_code: FormControl<string>;
  is_primary: FormControl<boolean>;
}> {
  return new FormGroup({
    address_type: ctl<AddressType>('headquarters', [Validators.required]),
    street: ctl('', [Validators.required, Validators.maxLength(255)]),
    postal_code: ctl('', [Validators.required, Validators.maxLength(20)]),
    city: ctl('', [Validators.required, Validators.maxLength(120)]),
    province: ctl<string | null>(null, [Validators.maxLength(60)]),
    country_code: ctl('CH', [Validators.required, Validators.minLength(2), Validators.maxLength(2)]),
    is_primary: ctl(false),
  });
}

function contactGroup(): FormGroup<{
  contact_type: FormControl<ContactType>;
  name: FormControl<string>;
  email: FormControl<string | null>;
  phone: FormControl<string | null>;
  job_title: FormControl<string | null>;
  is_primary: FormControl<boolean>;
}> {
  return new FormGroup({
    contact_type: ctl<ContactType>('commercial', [Validators.required]),
    name: ctl('', [Validators.required, Validators.maxLength(255)]),
    email: ctl<string | null>(null, [Validators.email, Validators.maxLength(255)]),
    phone: ctl<string | null>(null, [Validators.maxLength(50)]),
    job_title: ctl<string | null>(null, [Validators.maxLength(100)]),
    is_primary: ctl(false),
  });
}

type AddressForm = ReturnType<typeof addressGroup>;
type ContactForm = ReturnType<typeof contactGroup>;

/**
 * Master data of the supplier: one reactive form that follows the country (CH or IT). The identifiers are checked live
 * by the API, the registries Zefix (CH) and VIES (IT) can verify and autofill, and the server validation messages
 * (translation keys) are shown on the fields they belong to.
 */
@Component({
  selector: 'app-supplier-profile-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ReactiveFormsModule,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzCheckboxModule,
    NzDatePickerModule,
    NzFormModule,
    NzIconModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    NzTagModule,
  ],
  template: `
    <form nz-form nzLayout="vertical" [formGroup]="form" (ngSubmit)="save()" data-testid="profile-form">
      @if (store.error() && !store.forbidden()) {
        <nz-alert
          nzType="error"
          nzShowIcon
          class="gap"
          [nzMessage]="'supplier_master.profile.saveError' | translate"
          [nzDescription]="store.error()"
        />
      }
      @if (store.forbidden()) {
        <nz-alert
          nzType="warning"
          nzShowIcon
          class="gap"
          [nzMessage]="'supplier_master.forbidden' | translate"
        />
      }

      <nz-card [nzTitle]="'supplier_master.section.general' | translate" class="gap">
        <div class="grid">
          <nz-form-item>
            <nz-form-label nzRequired nzFor="country_code">{{
              'supplier_master.field.country_code' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('country_code')">
              <nz-select nzId="country_code" formControlName="country_code" data-testid="country-select">
                @for (country of countries; track country) {
                  <nz-option
                    [nzValue]="country"
                    [nzLabel]="'supplier_master.country.' + country | translate"
                  />
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="legal_name">{{
              'supplier_master.field.legal_name' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('legal_name')">
              <input nz-input id="legal_name" formControlName="legal_name" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="trade_name">{{ 'supplier_master.field.trade_name' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('trade_name')">
              <input nz-input id="trade_name" formControlName="trade_name" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzRequired nzFor="supplier_type">{{
              'supplier_master.field.supplier_type' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('supplier_type')">
              <nz-select nzId="supplier_type" formControlName="supplier_type">
                @for (type of supplierTypes; track type) {
                  <nz-option
                    [nzValue]="type"
                    [nzLabel]="'supplier_master.supplierType.' + type | translate"
                  />
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="currency">{{ 'supplier_master.field.currency' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('currency')">
              <input nz-input id="currency" formControlName="currency" maxlength="3" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="payment_terms_code">{{
              'supplier_master.field.payment_terms_code' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('payment_terms_code')">
              <input nz-input id="payment_terms_code" formControlName="payment_terms_code" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="default_payment_method">{{
              'supplier_master.field.default_payment_method' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('default_payment_method')">
              <input nz-input id="default_payment_method" formControlName="default_payment_method" />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="incoterms">{{ 'supplier_master.field.incoterms' | translate }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('incoterms')">
              <nz-select nzId="incoterms" formControlName="incoterms" nzAllowClear nzShowSearch>
                @for (code of incoterms; track code) {
                  <nz-option [nzValue]="code" [nzLabel]="code" />
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="minimum_order_value">{{
              'supplier_master.field.minimum_order_value' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('minimum_order_value')">
              <nz-input-number
                nzId="minimum_order_value"
                formControlName="minimum_order_value"
                [nzMin]="0"
                [nzStep]="10"
                class="full"
              />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="lead_time_days">{{
              'supplier_master.field.lead_time_days' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('lead_time_days')">
              <nz-input-number
                nzId="lead_time_days"
                formControlName="lead_time_days"
                [nzMin]="0"
                [nzMax]="3650"
                [nzPrecision]="0"
                class="full"
              />
            </nz-form-control>
          </nz-form-item>
        </div>
      </nz-card>

      @if (country() === 'CH') {
        <nz-card [nzTitle]="'supplier_master.section.switzerland' | translate" class="gap" data-testid="section-ch">
          <div class="grid">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="uid_number">{{
                'supplier_master.field.uid_number' | translate
              }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('uid_number')">
                <input nz-input id="uid_number" formControlName="uid_number" placeholder="CHE-123.456.789" />
                @if (check('uid'); as result) {
                  <div class="check" [class.bad]="!result.valid" data-testid="uid-check">
                    @if (result.valid) {
                      <span nz-icon nzType="check-circle" nzTheme="fill" aria-hidden="true"></span>
                      {{ result.normalized }}
                    } @else {
                      {{ checkMessage(result) }}
                    }
                  </div>
                }
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  (click)="verifyZefix()"
                  [nzLoading]="zefixLoading()"
                  data-testid="verify-zefix"
                >
                  <span nz-icon nzType="cloud-sync" aria-hidden="true"></span>
                  {{ 'supplier_master.lookup.zefix' | translate }}
                </button>
                @if (profile()?.profile?.zefix_verified_at) {
                  <nz-tag nzColor="success">{{ 'supplier_master.lookup.verified' | translate }}</nz-tag>
                }
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="legal_form">{{ 'supplier_master.field.legal_form' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('legal_form')">
                <input nz-input id="legal_form" formControlName="legal_form" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="legal_seat">{{ 'supplier_master.field.legal_seat' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('legal_seat')">
                <input nz-input id="legal_seat" formControlName="legal_seat" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="ch_vat_liable">{{
                'supplier_master.field.ch_vat_liable' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-switch nzId="ch_vat_liable" formControlName="ch_vat_liable" />
              </nz-form-control>
            </nz-form-item>
            @if (chVatLiable()) {
              <nz-form-item>
                <nz-form-label nzFor="ch_vat_rate">{{
                  'supplier_master.field.ch_vat_rate' | translate
                }}</nz-form-label>
                <nz-form-control [nzErrorTip]="tip('ch_vat_rate')">
                  <nz-select nzId="ch_vat_rate" formControlName="ch_vat_rate" nzAllowClear>
                    @for (rate of chVatRates; track rate) {
                      <nz-option [nzValue]="rate" [nzLabel]="rate + ' %'" />
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
            }
            <nz-form-item>
              <nz-form-label nzFor="avs_status">{{ 'supplier_master.field.avs_status' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('avs_status')">
                <nz-select nzId="avs_status" formControlName="avs_status" nzAllowClear>
                  @for (status of avsStatuses; track status) {
                    <nz-option [nzValue]="status" [nzLabel]="'supplier_master.avs.' + status | translate" />
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="suva_number">{{
                'supplier_master.field.suva_number' | translate
              }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('suva_number')">
                <input nz-input id="suva_number" formControlName="suva_number" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="suva_status">{{
                'supplier_master.field.suva_status' | translate
              }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('suva_status')">
                <nz-select nzId="suva_status" formControlName="suva_status" nzAllowClear>
                  @for (status of suvaStatuses; track status) {
                    <nz-option [nzValue]="status" [nzLabel]="'supplier_master.suva.' + status | translate" />
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
          </div>
          @if (zefix(); as result) {
            <nz-alert
              class="gap-top"
              [nzType]="result.status === 'ok' ? 'success' : 'warning'"
              nzShowIcon
              [nzMessage]="'supplier_master.lookup.status.' + result.status | translate"
              [nzDescription]="zefixCandidates"
              data-testid="zefix-result"
            />
            <ng-template #zefixCandidates>
              @if (result.company) {
                <div>
                  <strong>{{ result.company.name }}</strong> · {{ result.company.uid }} ·
                  {{ result.company.legal_seat }} · {{ result.company.legal_form }}
                  @if (!result.company.active) {
                    <nz-tag nzColor="warning">{{ 'supplier_master.lookup.inactive' | translate }}</nz-tag>
                  }
                </div>
              }
              @if (result.candidates.length > 1) {
                <ul class="candidates">
                  @for (candidate of result.candidates; track candidate.uid) {
                    <li>
                      {{ candidate.name }} · {{ candidate.uid }} · {{ candidate.legal_seat }}
                      <button nz-button nzSize="small" nzType="link" type="button" (click)="applyZefix(candidate)">
                        {{ 'supplier_master.lookup.apply' | translate }}
                      </button>
                    </li>
                  }
                </ul>
              }
            </ng-template>
          }
        </nz-card>

        <nz-card [nzTitle]="'supplier_master.section.banking' | translate" class="gap" data-testid="section-banking">
          <div class="grid">
            <nz-form-item>
              <nz-form-label nzFor="iban">{{ 'supplier_master.field.iban' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('iban')">
                <input nz-input id="iban" formControlName="iban" placeholder="CH93 0076 2011 6238 5295 7" />
                @if (check('iban'); as result) {
                  <div class="check" [class.bad]="!result.valid" data-testid="iban-check">
                    @if (result.valid) {
                      <span nz-icon nzType="check-circle" nzTheme="fill" aria-hidden="true"></span>
                      {{ result.normalized }}
                      @if (result.is_qr_iban) {
                        <nz-tag nzColor="blue" data-testid="qr-iban-badge">{{
                          'supplier_master.badge.qrIban' | translate
                        }}</nz-tag>
                      }
                    } @else {
                      {{ checkMessage(result) }}
                    }
                  </div>
                }
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="qr_reference_type">{{
                'supplier_master.field.qr_reference_type' | translate
              }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('qr_reference_type')">
                <nz-select nzId="qr_reference_type" formControlName="qr_reference_type" nzAllowClear>
                  @for (type of qrReferenceTypes; track type) {
                    <nz-option [nzValue]="type" [nzLabel]="'supplier_master.qrReference.' + type | translate" />
                  }
                </nz-select>
                @if (qrMismatch()) {
                  <div class="check bad" data-testid="qr-mismatch">
                    {{ 'supplier_master.validation.qr_reference_mismatch' | translate }}
                  </div>
                }
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="bic">{{ 'supplier_master.field.bic' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('bic')">
                <input nz-input id="bic" formControlName="bic" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="clearing_number">{{
                'supplier_master.field.clearing_number' | translate
              }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('clearing_number')">
                <input nz-input id="clearing_number" formControlName="clearing_number" />
              </nz-form-control>
            </nz-form-item>
          </div>
        </nz-card>
      } @else {
        <nz-card [nzTitle]="'supplier_master.section.italy' | translate" class="gap" data-testid="section-it">
          <div class="grid">
            <nz-form-item>
              <nz-form-label nzRequired nzFor="partita_iva">{{
                'supplier_master.field.partita_iva' | translate
              }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('partita_iva')">
                <input nz-input id="partita_iva" formControlName="partita_iva" />
                @if (check('partita_iva'); as result) {
                  <div class="check" [class.bad]="!result.valid" data-testid="vat-check">
                    @if (result.valid) {
                      <span nz-icon nzType="check-circle" nzTheme="fill" aria-hidden="true"></span>
                      {{ result.normalized }}
                    } @else {
                      {{ checkMessage(result) }}
                    }
                  </div>
                }
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  (click)="verifyVies()"
                  [nzLoading]="viesLoading()"
                  data-testid="verify-vies"
                >
                  <span nz-icon nzType="cloud-sync" aria-hidden="true"></span>
                  {{ 'supplier_master.lookup.vies' | translate }}
                </button>
                @if (profile()?.profile?.vies_verified_at) {
                  <nz-tag nzColor="success">{{ 'supplier_master.lookup.verified' | translate }}</nz-tag>
                }
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="codice_fiscale">{{
                'supplier_master.field.codice_fiscale' | translate
              }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('codice_fiscale')">
                <input nz-input id="codice_fiscale" formControlName="codice_fiscale" />
                @if (check('codice_fiscale'); as result) {
                  <div class="check" [class.bad]="!result.valid" data-testid="cf-check">
                    @if (result.valid) {
                      <span nz-icon nzType="check-circle" nzTheme="fill" aria-hidden="true"></span>
                      {{ result.normalized }}
                    } @else {
                      {{ checkMessage(result) }}
                    }
                  </div>
                }
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="sdi_code">{{ 'supplier_master.field.sdi_code' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('sdi_code')">
                <input nz-input id="sdi_code" formControlName="sdi_code" maxlength="7" />
                @if (check('sdi_code'); as result) {
                  @if (!result.valid) {
                    <div class="check bad">{{ checkMessage(result) }}</div>
                  }
                }
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="pec_email">{{ 'supplier_master.field.pec_email' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('pec_email')">
                <input nz-input id="pec_email" type="email" formControlName="pec_email" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="regime_fiscale">{{
                'supplier_master.field.regime_fiscale' | translate
              }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('regime_fiscale')">
                <nz-select nzId="regime_fiscale" formControlName="regime_fiscale" nzAllowClear nzShowSearch>
                  @for (regime of regimi; track regime) {
                    <nz-option
                      [nzValue]="regime"
                      [nzLabel]="regime + ' — ' + ('supplier_master.regime.' + regime | translate)"
                    />
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="split_payment">{{
                'supplier_master.field.split_payment' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-switch nzId="split_payment" formControlName="split_payment" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="virtual_stamp_duty">{{
                'supplier_master.field.virtual_stamp_duty' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-switch nzId="virtual_stamp_duty" formControlName="virtual_stamp_duty" />
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="iban_it">{{ 'supplier_master.field.iban' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('iban')">
                <input nz-input id="iban_it" formControlName="iban" />
                @if (check('iban'); as result) {
                  <div class="check" [class.bad]="!result.valid">
                    @if (result.valid) {
                      <span nz-icon nzType="check-circle" nzTheme="fill" aria-hidden="true"></span>
                      {{ result.normalized }}
                    } @else {
                      {{ checkMessage(result) }}
                    }
                  </div>
                }
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzFor="bic_it">{{ 'supplier_master.field.bic' | translate }}</nz-form-label>
              <nz-form-control [nzErrorTip]="tip('bic')">
                <input nz-input id="bic_it" formControlName="bic" />
              </nz-form-control>
            </nz-form-item>
          </div>
          @if (vies(); as result) {
            <nz-alert
              class="gap-top"
              [nzType]="result.valid ? 'success' : 'warning'"
              nzShowIcon
              [nzMessage]="
                result.valid === null
                  ? ('supplier_master.lookup.status.' + result.status | translate)
                  : (result.valid ? 'supplier_master.lookup.viesValid' : 'supplier_master.lookup.viesInvalid') | translate
              "
              [nzDescription]="viesDetails"
              data-testid="vies-result"
            />
            <ng-template #viesDetails>
              @if (result.name) {
                <div>
                  <strong>{{ result.name }}</strong>
                  <button nz-button nzSize="small" nzType="link" type="button" (click)="applyVies(result)">
                    {{ 'supplier_master.lookup.apply' | translate }}
                  </button>
                </div>
              }
              @if (result.address) {
                <div>{{ result.address }}</div>
              }
            </ng-template>
          }
        </nz-card>

        <nz-card [nzTitle]="'supplier_master.section.withholding' | translate" class="gap" data-testid="section-withholding">
          <div class="grid">
            <nz-form-item>
              <nz-form-label nzFor="withholding_enabled">{{
                'supplier_master.field.withholding_enabled' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-switch nzId="withholding_enabled" formControlName="withholding_enabled" />
              </nz-form-control>
            </nz-form-item>
            @if (withholdingEnabled()) {
              <nz-form-item>
                <nz-form-label nzRequired nzFor="withholding_rate">{{
                  'supplier_master.field.withholding_rate' | translate
                }}</nz-form-label>
                <nz-form-control [nzErrorTip]="tip('withholding_rate')">
                  <nz-input-number
                    nzId="withholding_rate"
                    formControlName="withholding_rate"
                    [nzMin]="0"
                    [nzMax]="100"
                    [nzStep]="0.5"
                    class="full"
                  />
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzFor="withholding_taxable_base_percent">{{
                  'supplier_master.field.withholding_taxable_base_percent' | translate
                }}</nz-form-label>
                <nz-form-control [nzErrorTip]="tip('withholding_taxable_base_percent')">
                  <nz-input-number
                    nzId="withholding_taxable_base_percent"
                    formControlName="withholding_taxable_base_percent"
                    [nzMin]="0"
                    [nzMax]="100"
                    [nzStep]="5"
                    class="full"
                  />
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzRequired nzFor="withholding_reason_code">{{
                  'supplier_master.field.withholding_reason_code' | translate
                }}</nz-form-label>
                <nz-form-control [nzErrorTip]="tip('withholding_reason_code')">
                  <nz-select nzId="withholding_reason_code" formControlName="withholding_reason_code" nzShowSearch nzAllowClear>
                    @for (code of reasonCodes; track code) {
                      <nz-option
                        [nzValue]="code"
                        [nzLabel]="code + ' — ' + ('supplier_master.reasonCode.' + code | translate)"
                      />
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
            }
            <nz-form-item>
              <nz-form-label nzFor="pension_fund_enabled">{{
                'supplier_master.field.pension_fund_enabled' | translate
              }}</nz-form-label>
              <nz-form-control>
                <nz-switch nzId="pension_fund_enabled" formControlName="pension_fund_enabled" />
              </nz-form-control>
            </nz-form-item>
            @if (pensionEnabled()) {
              <nz-form-item>
                <nz-form-label nzRequired nzFor="pension_fund_type">{{
                  'supplier_master.field.pension_fund_type' | translate
                }}</nz-form-label>
                <nz-form-control [nzErrorTip]="tip('pension_fund_type')">
                  <nz-select nzId="pension_fund_type" formControlName="pension_fund_type" nzShowSearch nzAllowClear>
                    @for (type of pensionTypes; track type) {
                      <nz-option
                        [nzValue]="type"
                        [nzLabel]="type + ' — ' + ('supplier_master.pensionFund.' + type | translate)"
                      />
                    }
                  </nz-select>
                </nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label nzRequired nzFor="pension_fund_rate">{{
                  'supplier_master.field.pension_fund_rate' | translate
                }}</nz-form-label>
                <nz-form-control [nzErrorTip]="tip('pension_fund_rate')">
                  <nz-input-number
                    nzId="pension_fund_rate"
                    formControlName="pension_fund_rate"
                    [nzMin]="0"
                    [nzMax]="100"
                    [nzStep]="0.5"
                    class="full"
                  />
                </nz-form-control>
              </nz-form-item>
            }
          </div>
          @if (withholdingEnabled() && withholdingExample() !== null) {
            <p class="hint" data-testid="withholding-example">
              {{
                'supplier_master.withholding.example'
                  | translate: { gross: 1000, withheld: withholdingExample() ?? 0 }
              }}
            </p>
          }
        </nz-card>
      }

      <nz-card [nzTitle]="'supplier_master.section.qualification' | translate" class="gap">
        <div class="grid">
          <nz-form-item>
            <nz-form-label nzFor="qualification_status">{{
              'supplier_master.field.qualification_status' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('qualification_status')">
              <nz-select nzId="qualification_status" formControlName="qualification_status">
                @for (status of statuses; track status) {
                  <nz-option [nzValue]="status" [nzLabel]="'supplier_master.status.' + status | translate" />
                }
              </nz-select>
            </nz-form-control>
          </nz-form-item>
          <nz-form-item>
            <nz-form-label nzFor="qualification_review_date">{{
              'supplier_master.field.qualification_review_date' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('qualification_review_date')">
              <nz-date-picker
                nzId="qualification_review_date"
                formControlName="qualification_review_date"
                class="full"
              />
            </nz-form-control>
          </nz-form-item>
          <nz-form-item class="wide">
            <nz-form-label nzFor="qualification_notes">{{
              'supplier_master.field.qualification_notes' | translate
            }}</nz-form-label>
            <nz-form-control [nzErrorTip]="tip('qualification_notes')">
              <textarea nz-input id="qualification_notes" formControlName="qualification_notes" rows="3"></textarea>
            </nz-form-control>
          </nz-form-item>
        </div>
      </nz-card>

      <nz-card [nzTitle]="'supplier_master.section.addresses' | translate" class="gap" data-testid="section-addresses">
        <div formArrayName="addresses">
          @for (group of addresses.controls; track group; let i = $index) {
            <div class="row-card" [formGroupName]="i" [attr.data-testid]="'address-' + i">
              <div class="grid">
                <nz-form-item>
                  <nz-form-label nzRequired [nzFor]="'address_type_' + i">{{
                    'supplier_master.field.address_type' | translate
                  }}</nz-form-label>
                  <nz-form-control [nzErrorTip]="tip('addresses.' + i + '.address_type')">
                    <nz-select [nzId]="'address_type_' + i" formControlName="address_type">
                      @for (type of addressTypes; track type) {
                        <nz-option [nzValue]="type" [nzLabel]="'supplier_master.addressType.' + type | translate" />
                      }
                    </nz-select>
                  </nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label nzRequired [nzFor]="'street_' + i">{{
                    'supplier_master.field.street' | translate
                  }}</nz-form-label>
                  <nz-form-control [nzErrorTip]="tip('addresses.' + i + '.street')">
                    <input nz-input [id]="'street_' + i" formControlName="street" />
                  </nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label nzRequired [nzFor]="'postal_code_' + i">{{
                    'supplier_master.field.postal_code' | translate
                  }}</nz-form-label>
                  <nz-form-control [nzErrorTip]="tip('addresses.' + i + '.postal_code')">
                    <input nz-input [id]="'postal_code_' + i" formControlName="postal_code" />
                  </nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label nzRequired [nzFor]="'city_' + i">{{
                    'supplier_master.field.city' | translate
                  }}</nz-form-label>
                  <nz-form-control [nzErrorTip]="tip('addresses.' + i + '.city')">
                    <input nz-input [id]="'city_' + i" formControlName="city" />
                  </nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label [nzFor]="'province_' + i">{{
                    'supplier_master.field.province' | translate
                  }}</nz-form-label>
                  <nz-form-control [nzErrorTip]="tip('addresses.' + i + '.province')">
                    <input nz-input [id]="'province_' + i" formControlName="province" />
                  </nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label nzRequired [nzFor]="'address_country_' + i">{{
                    'supplier_master.field.address_country' | translate
                  }}</nz-form-label>
                  <nz-form-control [nzErrorTip]="tip('addresses.' + i + '.country_code')">
                    <input nz-input [id]="'address_country_' + i" formControlName="country_code" maxlength="2" />
                  </nz-form-control>
                </nz-form-item>
              </div>
              <span nz-checkbox formControlName="is_primary" (nzCheckedChange)="primaryAddress(i, $event)">{{
                'supplier_master.field.is_primary' | translate
              }}</span>
              <button nz-button nzDanger nzType="link" type="button" (click)="removeAddress(i)">
                <span nz-icon nzType="delete" aria-hidden="true"></span>
                {{ 'supplier_master.action.remove' | translate }}
              </button>
            </div>
          }
        </div>
        <button nz-button type="button" (click)="addAddress()" data-testid="add-address">
          <span nz-icon nzType="plus" aria-hidden="true"></span>
          {{ 'supplier_master.action.addAddress' | translate }}
        </button>
      </nz-card>

      <nz-card [nzTitle]="'supplier_master.section.contacts' | translate" class="gap" data-testid="section-contacts">
        <div formArrayName="contacts">
          @for (group of contacts.controls; track group; let i = $index) {
            <div class="row-card" [formGroupName]="i" [attr.data-testid]="'contact-' + i">
              <div class="grid">
                <nz-form-item>
                  <nz-form-label nzRequired [nzFor]="'contact_type_' + i">{{
                    'supplier_master.field.contact_type' | translate
                  }}</nz-form-label>
                  <nz-form-control [nzErrorTip]="tip('contacts.' + i + '.contact_type')">
                    <nz-select [nzId]="'contact_type_' + i" formControlName="contact_type">
                      @for (type of contactTypes; track type) {
                        <nz-option [nzValue]="type" [nzLabel]="'supplier_master.contactType.' + type | translate" />
                      }
                    </nz-select>
                  </nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label nzRequired [nzFor]="'contact_name_' + i">{{
                    'supplier_master.field.contact_name' | translate
                  }}</nz-form-label>
                  <nz-form-control [nzErrorTip]="tip('contacts.' + i + '.name')">
                    <input nz-input [id]="'contact_name_' + i" formControlName="name" />
                  </nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label [nzFor]="'contact_email_' + i">{{
                    'supplier_master.field.contact_email' | translate
                  }}</nz-form-label>
                  <nz-form-control [nzErrorTip]="tip('contacts.' + i + '.email')">
                    <input nz-input type="email" [id]="'contact_email_' + i" formControlName="email" />
                  </nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label [nzFor]="'contact_phone_' + i">{{
                    'supplier_master.field.contact_phone' | translate
                  }}</nz-form-label>
                  <nz-form-control [nzErrorTip]="tip('contacts.' + i + '.phone')">
                    <input nz-input [id]="'contact_phone_' + i" formControlName="phone" />
                  </nz-form-control>
                </nz-form-item>
                <nz-form-item>
                  <nz-form-label [nzFor]="'contact_title_' + i">{{
                    'supplier_master.field.job_title' | translate
                  }}</nz-form-label>
                  <nz-form-control [nzErrorTip]="tip('contacts.' + i + '.job_title')">
                    <input nz-input [id]="'contact_title_' + i" formControlName="job_title" />
                  </nz-form-control>
                </nz-form-item>
              </div>
              <span nz-checkbox formControlName="is_primary" (nzCheckedChange)="primaryContact(i, $event)">{{
                'supplier_master.field.is_primary' | translate
              }}</span>
              <button nz-button nzDanger nzType="link" type="button" (click)="removeContact(i)">
                <span nz-icon nzType="delete" aria-hidden="true"></span>
                {{ 'supplier_master.action.remove' | translate }}
              </button>
            </div>
          }
        </div>
        <button nz-button type="button" (click)="addContact()" data-testid="add-contact">
          <span nz-icon nzType="plus" aria-hidden="true"></span>
          {{ 'supplier_master.action.addContact' | translate }}
        </button>
      </nz-card>

      <div class="actions">
        <button
          nz-button
          nzType="primary"
          type="submit"
          [nzLoading]="store.busy()['saveProfile'] === true"
          data-testid="save-profile"
        >
          {{ 'supplier_master.action.save' | translate }}
        </button>
        <button nz-button type="button" (click)="reset()" [disabled]="form.pristine">
          {{ 'supplier_master.action.reset' | translate }}
        </button>
      </div>
    </form>
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 16px;
    }
    .gap-top {
      display: block;
      margin-top: 8px;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 0 16px;
    }
    .wide {
      grid-column: 1 / -1;
    }
    .full {
      width: 100%;
    }
    .check {
      margin-top: 4px;
      font-size: 12px;
      color: #389e0d;
    }
    .check.bad {
      color: #cf1322;
    }
    .candidates {
      margin: 4px 0 0;
      padding-left: 18px;
    }
    .row-card {
      border: 1px solid rgba(0, 0, 0, 0.08);
      border-radius: 6px;
      padding: 12px 12px 4px;
      margin-bottom: 12px;
    }
    .hint {
      margin: 8px 0 0;
      color: rgba(0, 0, 0, 0.45);
    }
    .actions {
      display: flex;
      gap: 8px;
    }
  `,
})
export class SupplierProfileTabComponent {
  protected readonly store = inject(SupplierDetailStore);
  private readonly api = inject(SupplierMasterApiService);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly countries = SUPPLIER_COUNTRIES;
  protected readonly supplierTypes = SUPPLIER_TYPES;
  protected readonly statuses = MASTER_STATUSES;
  protected readonly addressTypes = ADDRESS_TYPES;
  protected readonly contactTypes = CONTACT_TYPES;
  protected readonly avsStatuses = AVS_STATUSES;
  protected readonly suvaStatuses = SUVA_STATUSES;
  protected readonly chVatRates = CH_VAT_RATES;
  protected readonly qrReferenceTypes = QR_REFERENCE_TYPES;
  protected readonly regimi = REGIMI_FISCALI;
  protected readonly reasonCodes = WITHHOLDING_REASON_CODES;
  protected readonly pensionTypes = PENSION_FUND_TYPES;
  protected readonly incoterms = INCOTERMS;

  protected readonly addresses = new FormArray<AddressForm>([]);
  protected readonly contacts = new FormArray<ContactForm>([]);

  protected readonly form = new FormGroup({
    country_code: ctl<SupplierCountry>('CH', [Validators.required]),
    legal_name: ctl('', [Validators.required, Validators.maxLength(255)]),
    trade_name: ctl('', [Validators.maxLength(255)]),
    supplier_type: ctl<SupplierType | null>('goods', [Validators.required]),
    qualification_status: ctl<MasterStatus>('draft'),
    qualification_review_date: ctl<Date | null>(null),
    qualification_notes: ctl('', [Validators.maxLength(2000)]),
    currency: ctl('CHF', [Validators.minLength(3), Validators.maxLength(3)]),
    payment_terms_code: ctl('', [Validators.maxLength(50)]),
    incoterms: ctl(''),
    default_payment_method: ctl('', [Validators.maxLength(40)]),
    minimum_order_value: ctl<number | null>(null, [Validators.min(0)]),
    lead_time_days: ctl<number | null>(null, [Validators.min(0), Validators.max(3650)]),
    uid_number: ctl('', [Validators.maxLength(30)]),
    ch_vat_liable: ctl(true),
    ch_vat_rate: ctl<number | null>(null),
    avs_status: ctl<string | null>(null),
    suva_number: ctl('', [Validators.maxLength(40)]),
    suva_status: ctl<string | null>(null),
    legal_form: ctl('', [Validators.maxLength(40)]),
    legal_seat: ctl('', [Validators.maxLength(150)]),
    iban: ctl('', [Validators.maxLength(40)]),
    qr_reference_type: ctl<QrReferenceType | null>(null),
    bic: ctl('', [Validators.pattern(/^$|^[A-Za-z]{6}[A-Za-z0-9]{2}([A-Za-z0-9]{3})?$/)]),
    clearing_number: ctl('', [Validators.maxLength(10)]),
    partita_iva: ctl('', [Validators.maxLength(20)]),
    codice_fiscale: ctl('', [Validators.maxLength(20)]),
    sdi_code: ctl('', [Validators.pattern(/^$|^[A-Za-z0-9]{7}$/)]),
    pec_email: ctl('', [Validators.email, Validators.maxLength(255)]),
    regime_fiscale: ctl<string | null>(null),
    split_payment: ctl(false),
    withholding_enabled: ctl(false),
    withholding_rate: ctl<number | null>(null, [Validators.min(0), Validators.max(100)]),
    withholding_taxable_base_percent: ctl<number | null>(null, [Validators.min(0), Validators.max(100)]),
    withholding_reason_code: ctl<string | null>(null),
    pension_fund_enabled: ctl(false),
    pension_fund_type: ctl<string | null>(null),
    pension_fund_rate: ctl<number | null>(null, [Validators.min(0), Validators.max(100)]),
    virtual_stamp_duty: ctl(false),
    addresses: this.addresses,
    contacts: this.contacts,
  });

  protected readonly profile = this.store.profile;
  protected readonly country = this.watch(this.form.controls.country_code);
  protected readonly chVatLiable = this.watch(this.form.controls.ch_vat_liable);
  protected readonly withholdingEnabled = this.watch(this.form.controls.withholding_enabled);
  protected readonly pensionEnabled = this.watch(this.form.controls.pension_fund_enabled);
  private readonly qrReference = this.watch(this.form.controls.qr_reference_type);
  private readonly withholdingRate = this.watch(this.form.controls.withholding_rate);
  private readonly withholdingBase = this.watch(this.form.controls.withholding_taxable_base_percent);

  protected readonly checks = signal<Partial<Record<IdentifierType, IdentifierCheck>>>({});
  protected readonly zefix = signal<ZefixResult | null>(null);
  protected readonly zefixLoading = signal(false);
  protected readonly vies = signal<ViesResult | null>(null);
  protected readonly viesLoading = signal(false);

  /** A QR-IBAN needs the QR reference type and a normal IBAN must not use it. */
  protected readonly qrMismatch = computed(
    () =>
      !qrReferenceConsistent(this.checks().iban?.valid ? this.checks().iban?.is_qr_iban : null, this.qrReference()),
  );

  /** Withholding tax of a gross amount of 1000 with the configured rate and base, for the configurator preview. */
  protected readonly withholdingExample = computed(() => {
    const rate = this.withholdingRate();
    const base = this.withholdingBase() ?? 100;
    return rate === null ? null : withholdingAmount(1000, rate, base);
  });

  constructor() {
    effect(() => {
      const profile = this.store.profile();
      if (profile) {
        untracked(() => this.applyProfile(profile));
      }
    });

    effect(() => {
      const errors = this.store.fieldErrors();
      if (Object.keys(errors).length > 0) {
        untracked(() => applyFieldErrors(this.form, errors));
      }
    });

    this.form.controls.country_code.valueChanges
      .pipe(startWith(this.form.controls.country_code.value), takeUntilDestroyed(this.destroyRef))
      .subscribe((country) => this.syncCountry(country));

    this.form.controls.withholding_enabled.valueChanges
      .pipe(startWith(false), takeUntilDestroyed(this.destroyRef))
      .subscribe((enabled) => {
        this.setRequired(this.form.controls.withholding_rate, enabled);
        this.setRequired(this.form.controls.withholding_reason_code, enabled);
      });

    this.form.controls.pension_fund_enabled.valueChanges
      .pipe(startWith(false), takeUntilDestroyed(this.destroyRef))
      .subscribe((enabled) => {
        this.setRequired(this.form.controls.pension_fund_type, enabled);
        this.setRequired(this.form.controls.pension_fund_rate, enabled);
      });

    this.form.controls.codice_fiscale.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.form.controls.partita_iva.updateValueAndValidity({ emitEvent: false }));

    this.watchIdentifier('uid_number', 'uid');
    this.watchIdentifier('iban', 'iban');
    this.watchIdentifier('partita_iva', 'partita_iva');
    this.watchIdentifier('codice_fiscale', 'codice_fiscale');
    this.watchIdentifier('sdi_code', 'sdi_code');
  }

  private watch<T>(control: FormControl<T>) {
    return toSignal(control.valueChanges.pipe(startWith(control.value)), {
      initialValue: control.value,
    });
  }

  private setRequired(control: AbstractControl, required: boolean): void {
    if (required) {
      control.addValidators(Validators.required);
    } else {
      control.removeValidators(Validators.required);
    }
    control.updateValueAndValidity({ emitEvent: false });
  }

  /** UID is required for CH; P.IVA or CF is required for IT. */
  private syncCountry(country: SupplierCountry): void {
    const { uid_number, partita_iva } = this.form.controls;
    uid_number.removeValidators(Validators.required);
    partita_iva.removeValidators(this.vatOrFiscalCode);
    if (country === 'CH') {
      uid_number.addValidators(Validators.required);
    } else {
      partita_iva.addValidators(this.vatOrFiscalCode);
    }
    uid_number.updateValueAndValidity({ emitEvent: false });
    partita_iva.updateValueAndValidity({ emitEvent: false });
  }

  private readonly vatOrFiscalCode: ValidatorFn = (control): ValidationErrors | null => {
    const vat = String(control.value ?? '').trim();
    const fiscal = this.form.controls.codice_fiscale.value.trim();
    return vat === '' && fiscal === '' ? { required: true } : null;
  };

  /** Live check of an identifier by the API once the user paused typing. */
  private watchIdentifier(
    field: 'uid_number' | 'iban' | 'partita_iva' | 'codice_fiscale' | 'sdi_code',
    type: IdentifierType,
  ): void {
    this.form.controls[field].valueChanges
      .pipe(
        debounceTime(400),
        distinctUntilChanged(),
        switchMap((value) =>
          value.trim() === ''
            ? of(null)
            : this.api.validateIdentifier(type, value.trim()).pipe(catchError(() => of(null))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        this.checks.update((current) => {
          const next = { ...current };
          if (result) {
            next[type] = result;
          } else {
            delete next[type];
          }
          return next;
        });
        if (type === 'iban' && result?.valid) {
          this.onIbanChecked(result);
        }
      });
  }

  private onIbanChecked(result: IdentifierCheck): void {
    const { qr_reference_type, clearing_number } = this.form.controls;
    if (qr_reference_type.value === null && result.is_qr_iban !== undefined) {
      qr_reference_type.setValue(suggestedQrReference(result.is_qr_iban));
    }
    if (this.country() === 'CH' && clearing_number.value.trim() === '' && result.clearing_number) {
      clearing_number.setValue(result.clearing_number);
    }
  }

  protected check(type: IdentifierType): IdentifierCheck | null {
    return this.checks()[type] ?? null;
  }

  protected checkMessage(result: IdentifierCheck): string {
    return result.message_key ? this.i18n.translate(result.message_key) : '';
  }

  /** The error text of a control: the server message first (a translation key or plain text), then the local rules. */
  protected tip(path: string): string {
    this.store.fieldErrors();
    const errors = this.form.get(path)?.errors;
    if (!errors) {
      return '';
    }
    const server: unknown = errors['serverError'];
    if (typeof server === 'string') {
      const key = messageKeyOf(server);
      return key ? this.i18n.translate(key) : server;
    }
    if (errors['required']) {
      return this.i18n.translate('supplier_master.validation.required');
    }
    if (errors['email']) {
      return this.i18n.translate('supplier_master.validation.email');
    }
    if (errors['pattern']) {
      return this.i18n.translate('supplier_master.validation.format');
    }
    if (errors['min'] || errors['max']) {
      return this.i18n.translate('supplier_master.validation.range');
    }
    if (errors['maxlength'] || errors['minlength']) {
      return this.i18n.translate('supplier_master.validation.length');
    }
    return '';
  }

  private applyProfile(profile: SupplierProfile): void {
    const value = profileToFormValue(profile);
    const { addresses, contacts, ...scalars } = value;

    this.addresses.clear({ emitEvent: false });
    for (const address of addresses) {
      const group = addressGroup();
      group.patchValue(address, { emitEvent: false });
      this.addresses.push(group, { emitEvent: false });
    }
    this.contacts.clear({ emitEvent: false });
    for (const contact of contacts) {
      const group = contactGroup();
      group.patchValue(contact, { emitEvent: false });
      this.contacts.push(group, { emitEvent: false });
    }

    this.form.patchValue(scalars);
    this.syncCountry(scalars.country_code);
    this.form.markAsPristine();
    this.form.markAsUntouched();
  }

  protected reset(): void {
    const profile = this.store.profile();
    if (profile) {
      this.applyProfile(profile);
    }
    this.store.clearError();
  }

  protected addAddress(): void {
    const group = addressGroup();
    group.patchValue({
      country_code: this.country(),
      is_primary: this.addresses.length === 0,
    });
    this.addresses.push(group);
    this.form.markAsDirty();
  }

  protected removeAddress(index: number): void {
    this.addresses.removeAt(index);
    this.form.markAsDirty();
  }

  /** Only one address is the primary one. */
  protected primaryAddress(index: number, checked: boolean): void {
    if (!checked) {
      return;
    }
    this.addresses.controls.forEach((group, i) => {
      if (i !== index) {
        group.controls.is_primary.setValue(false, { emitEvent: false });
      }
    });
  }

  protected addContact(): void {
    const group = contactGroup();
    group.patchValue({ is_primary: this.contacts.length === 0 });
    this.contacts.push(group);
    this.form.markAsDirty();
  }

  protected removeContact(index: number): void {
    this.contacts.removeAt(index);
    this.form.markAsDirty();
  }

  /** Only one contact is the primary one. */
  protected primaryContact(index: number, checked: boolean): void {
    if (!checked) {
      return;
    }
    this.contacts.controls.forEach((group, i) => {
      if (i !== index) {
        group.controls.is_primary.setValue(false, { emitEvent: false });
      }
    });
  }

  /** Verifies the UID (or the legal name) at Zefix; a single hit fills the legal data of the form. */
  protected verifyZefix(): void {
    const uid = this.form.controls.uid_number.value.trim();
    const name = this.form.controls.legal_name.value.trim();
    if (uid === '' && name.length < 3) {
      this.zefix.set(null);
      this.message.warning(this.i18n.translate('supplier_master.lookup.needUid'));
      return;
    }
    this.zefixLoading.set(true);
    this.api
      .zefix({
        ...(uid === '' ? { name } : { uid }),
        supplier_id: this.store.supplierId() ?? undefined,
      })
      .pipe(catchError(() => of(null)))
      .subscribe((result) => {
        this.zefixLoading.set(false);
        if (result === null) {
          this.zefix.set({
            status: 'unavailable',
            formal_valid: null,
            company: null,
            candidates: [],
            source: 'zefix',
          });
          return;
        }
        this.zefix.set(result);
        if (result.status === 'ok' && result.company && (uid !== '' || result.candidates.length === 1)) {
          this.applyZefix(result.company);
        }
      });
  }

  protected applyZefix(company: ZefixCompany): void {
    const { legal_name, legal_seat, legal_form, uid_number } = this.form.controls;
    legal_name.setValue(company.name);
    legal_seat.setValue(company.legal_seat ?? '');
    legal_form.setValue(company.legal_form ?? '');
    if (company.uid) {
      uid_number.setValue(company.uid);
    }
    this.form.markAsDirty();
  }

  /** Verifies the P.IVA with VIES. */
  protected verifyVies(): void {
    const number = this.form.controls.partita_iva.value.trim().replace(/^IT/i, '');
    if (number === '') {
      this.vies.set(null);
      this.message.warning(this.i18n.translate('supplier_master.lookup.needVat'));
      return;
    }
    this.viesLoading.set(true);
    this.api
      .vies({
        country_code: 'IT',
        vat_number: number,
        supplier_id: this.store.supplierId() ?? undefined,
      })
      .pipe(catchError(() => of(null)))
      .subscribe((result) => {
        this.viesLoading.set(false);
        this.vies.set(
          result ?? {
            status: 'unavailable',
            formal_valid: null,
            valid: null,
            name: null,
            address: null,
            country_code: 'IT',
            vat_number: number,
            checked_at: null,
            source: 'vies',
          },
        );
      });
  }

  protected applyVies(result: ViesResult): void {
    if (result.name) {
      this.form.controls.legal_name.setValue(result.name);
      this.form.markAsDirty();
    }
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.qrMismatch()) {
      this.message.error(this.i18n.translate('supplier_master.profile.invalid'));
      return;
    }
    this.store.saveProfile(buildProfileInput(this.form.getRawValue()), () => {
      this.message.success(this.i18n.translate('supplier_master.profile.saved'));
    });
  }
}
