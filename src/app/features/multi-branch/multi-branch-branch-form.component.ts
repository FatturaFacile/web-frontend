import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  BRANCH_LANGUAGES,
  BRANCH_TYPES,
  CANTON_CODES,
  CompanyBranch,
  CompanyBranchPayload,
  IT_PROVINCES,
  VatActivity,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  MultiBranchBankAccountSelectComponent,
  MultiBranchWarehouseSelectComponent,
} from './multi-branch.selects.component';
import {
  BranchIssue,
  branchIssues,
  cantonLanguages,
  cleanBranchPayload,
} from './multi-branch.util';

/**
 * Form of a branch / local unit. The registry fields follow the jurisdiction of the company: Switzerland (BUR / REE, ZEFIX UID, canton, cantonal language,
 * QR-IBAN) or Italy (REA province and local unit number, linked Art. 36 activity). The letterhead is common.
 */
@Component({
  selector: 'app-multi-branch-branch-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MultiBranchBankAccountSelectComponent,
    MultiBranchWarehouseSelectComponent,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="mb-form" data-test="branch-form">
      <section>
        <h4>{{ 'BRANCH.UI.section_general' | translate }}</h4>
        <div class="grid">
          <label class="field">
            <span>{{ 'BRANCH.UI.f_branch_code' | translate }}</span>
            <input nz-input formControlName="branch_code" data-test="f-branch-code" />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_name' | translate }}</span>
            <input nz-input formControlName="name" data-test="f-name" />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_branch_type' | translate }}</span>
            <nz-select formControlName="branch_type" data-test="f-branch-type">
              @for (type of types; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'BRANCH.V.BRANCH_TYPE.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_default_language' | translate }}</span>
            <nz-select formControlName="default_language" data-test="f-language">
              @for (language of languages(); track language) {
                <nz-option
                  [nzValue]="language"
                  [nzLabel]="'BRANCH.V.LANGUAGE.' + language | translate"
                ></nz-option>
              }
            </nz-select>
            @if (errorOf('default_language'); as code) {
              <small class="error" data-test="e-default_language">{{
                'BRANCH.UI.err_' + code | translate
              }}</small>
            }
          </label>
        </div>
        <div class="flags">
          <label nz-checkbox for="mb-branch-headquarters" nzId="mb-branch-headquarters" formControlName="is_headquarters" data-test="f-headquarters">{{
            'BRANCH.UI.f_is_headquarters' | translate
          }}</label>
          <label nz-checkbox for="mb-branch-active" nzId="mb-branch-active" formControlName="is_active" data-test="f-active">{{
            'BRANCH.UI.f_is_active' | translate
          }}</label>
        </div>
      </section>

      @if (isCh()) {
        <section data-test="section-ch">
          <h4>{{ 'BRANCH.UI.section_ch' | translate }}</h4>
          <p class="hint">{{ 'BRANCH.UI.hint_ch' | translate }}</p>
          <div class="grid">
            <label class="field">
              <span>{{ 'BRANCH.UI.f_bur_ree' | translate }}</span>
              <input nz-input formControlName="bur_ree_establishment_id" data-test="f-bur-ree" />
              @if (errorOf('bur_ree_establishment_id'); as code) {
                <small class="error" data-test="e-bur_ree_establishment_id">{{
                  'BRANCH.UI.err_' + code | translate
                }}</small>
              }
            </label>
            <label class="field">
              <span>{{ 'BRANCH.UI.f_zefix_uid' | translate }}</span>
              <input
                nz-input
                formControlName="zefix_branch_uid"
                placeholder="CHE-123.456.789"
                data-test="f-zefix-uid"
              />
              @if (errorOf('zefix_branch_uid'); as code) {
                <small class="error" data-test="e-zefix_branch_uid">{{
                  'BRANCH.UI.err_' + code | translate
                }}</small>
              }
            </label>
            <label class="field">
              <span>{{ 'BRANCH.UI.f_canton' | translate }}</span>
              <nz-select nzShowSearch formControlName="canton_code" data-test="f-canton">
                @for (canton of cantons; track canton) {
                  <nz-option [nzValue]="canton" [nzLabel]="canton"></nz-option>
                }
              </nz-select>
              @if (errorOf('canton_code'); as code) {
                <small class="error" data-test="e-canton_code">{{
                  'BRANCH.UI.err_' + code | translate
                }}</small>
              }
            </label>
            <label class="field">
              <span>{{ 'BRANCH.UI.f_qr_iban' | translate }}</span>
              <input nz-input formControlName="qr_iban" data-test="f-qr-iban" />
              @if (errorOf('qr_iban'); as code) {
                <small class="error" data-test="e-qr_iban">{{
                  'BRANCH.UI.err_' + code | translate
                }}</small>
              }
            </label>
            <label class="field">
              <span>{{ 'BRANCH.UI.f_qr_bank_account' | translate }}</span>
              <app-mb-bank-account-select
                [value]="form.controls.bank_account_id.value"
                (valueChange)="form.controls.bank_account_id.setValue($event ?? '')"
                testId="f-qr-bank-account"
              />
            </label>
          </div>
        </section>
      } @else {
        <section data-test="section-it">
          <h4>{{ 'BRANCH.UI.section_it' | translate }}</h4>
          <p class="hint">{{ 'BRANCH.UI.hint_it' | translate }}</p>
          <div class="grid">
            <label class="field">
              <span>{{ 'BRANCH.UI.f_rea_province' | translate }}</span>
              <nz-select
                nzShowSearch
                nzAllowClear
                formControlName="rea_office_province"
                data-test="f-rea-province"
              >
                @for (province of provinces; track province) {
                  <nz-option [nzValue]="province" [nzLabel]="province"></nz-option>
                }
              </nz-select>
              @if (errorOf('rea_office_province'); as code) {
                <small class="error" data-test="e-rea_office_province">{{
                  'BRANCH.UI.err_' + code | translate
                }}</small>
              }
            </label>
            <label class="field">
              <span>{{ 'BRANCH.UI.f_rea_unit' | translate }}</span>
              <input nz-input formControlName="rea_local_unit_number" data-test="f-rea-unit" />
              @if (errorOf('rea_local_unit_number'); as code) {
                <small class="error" data-test="e-rea_local_unit_number">{{
                  'BRANCH.UI.err_' + code | translate
                }}</small>
              }
            </label>
            <label class="field">
              <span>{{ 'BRANCH.UI.f_art36_activity' | translate }}</span>
              <nz-select
                nzAllowClear
                formControlName="separate_vat_activity_art36_id"
                data-test="f-art36-activity"
              >
                @for (activity of activities(); track activity.id) {
                  <nz-option
                    [nzValue]="activity.id"
                    [nzLabel]="activity.activity_code + ' — ' + activity.description"
                  ></nz-option>
                }
              </nz-select>
            </label>
          </div>
        </section>
      }

      <section>
        <h4>{{ 'BRANCH.UI.section_address' | translate }}</h4>
        <div class="grid">
          <label class="field wide">
            <span>{{ 'BRANCH.UI.f_address_street' | translate }}</span>
            <input nz-input formControlName="address_street" />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_address_postal_code' | translate }}</span>
            <input nz-input formControlName="address_postal_code" />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_address_city' | translate }}</span>
            <input nz-input formControlName="address_city" />
          </label>
        </div>
      </section>

      <section>
        <h4>{{ 'BRANCH.UI.section_operations' | translate }}</h4>
        <div class="grid">
          <label class="field">
            <span>{{ 'BRANCH.UI.f_default_warehouse' | translate }}</span>
            <app-mb-warehouse-select
              [value]="form.controls.default_warehouse_id.value"
              (valueChange)="form.controls.default_warehouse_id.setValue($event ?? '')"
              testId="f-default-warehouse"
            />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_default_bank_account' | translate }}</span>
            <app-mb-bank-account-select
              [value]="form.controls.default_bank_account_id.value"
              (valueChange)="form.controls.default_bank_account_id.setValue($event ?? '')"
              testId="f-default-bank-account"
            />
          </label>
        </div>
      </section>

      <section>
        <h4>{{ 'BRANCH.UI.section_letterhead' | translate }}</h4>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_letterhead_header' | translate }}</span>
          <textarea
            nz-input
            rows="4"
            formControlName="letterhead_header_html"
            data-test="f-letterhead-header"
          ></textarea>
        </label>
        <label class="field">
          <span>{{ 'BRANCH.UI.f_letterhead_footer' | translate }}</span>
          <textarea
            nz-input
            rows="3"
            formControlName="letterhead_footer_html"
            data-test="f-letterhead-footer"
          ></textarea>
        </label>
        <p class="hint">{{ 'BRANCH.UI.hint_letterhead' | translate }}</p>
      </section>

      @if (serverError(); as detail) {
        <p class="error" data-test="server-error">{{ detail }}</p>
      }

      <div class="actions">
        <button nz-button type="button" (click)="cancelled.emit()" data-test="cancel">
          {{ 'BRANCH.UI.cancel' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          type="submit"
          [disabled]="saving() || form.invalid || issues().length > 0"
          data-test="save"
        >
          {{ 'BRANCH.UI.save' | translate }}
        </button>
      </div>
    </form>
  `,
  styleUrl: './multi-branch.scss',
})
export class MultiBranchBranchFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly branch = input<CompanyBranch | null>(null);
  readonly jurisdiction = input<'IT' | 'CH'>('IT');
  readonly activities = input<readonly VatActivity[]>([]);
  readonly saving = input(false);
  readonly serverError = input<string | null>(null);
  readonly saved = output<CompanyBranchPayload>();
  readonly cancelled = output<void>();

  protected readonly types = BRANCH_TYPES;
  protected readonly cantons = CANTON_CODES;
  protected readonly provinces = IT_PROVINCES;
  protected readonly isCh = computed(() => this.jurisdiction() === 'CH');
  private readonly value = signal<Record<string, unknown>>({});

  readonly form = this.fb.group({
    branch_code: [
      '',
      [Validators.required, Validators.maxLength(30), Validators.pattern(/^[A-Za-z0-9._-]+$/)],
    ],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    branch_type: ['RetailStore', Validators.required],
    default_language: ['it', Validators.required],
    is_headquarters: [false],
    is_active: [true],
    bur_ree_establishment_id: [''],
    zefix_branch_uid: [''],
    canton_code: [''],
    qr_iban: [''],
    bank_account_id: [''],
    rea_office_province: [''],
    rea_local_unit_number: [''],
    separate_vat_activity_art36_id: [''],
    address_street: [''],
    address_city: [''],
    address_postal_code: [''],
    address_country: ['IT'],
    default_warehouse_id: [''],
    default_bank_account_id: [''],
    letterhead_header_html: [''],
    letterhead_footer_html: [''],
  });

  protected readonly issues = computed<BranchIssue[]>(() =>
    branchIssues(this.value(), this.jurisdiction()),
  );
  protected readonly languages = computed(() => {
    if (!this.isCh()) {
      return BRANCH_LANGUAGES as readonly string[];
    }
    const cantonal = cantonLanguages(String(this.value()['canton_code'] ?? ''));
    return cantonal.length > 0 ? cantonal : (BRANCH_LANGUAGES as readonly string[]);
  });

  constructor() {
    this.form.valueChanges.subscribe(() => this.value.set(this.form.getRawValue()));

    effect(() => {
      const branch = this.branch();
      const jurisdiction = this.jurisdiction();
      this.form.reset();
      this.form.patchValue({
        address_country: jurisdiction === 'CH' ? 'CH' : 'IT',
        default_language: jurisdiction === 'CH' ? 'de' : 'it',
      });

      if (branch) {
        this.form.patchValue(
          Object.fromEntries(
            Object.entries(branch).map(([key, raw]) => [
              key,
              raw ?? (typeof raw === 'boolean' ? raw : ''),
            ]),
          ),
        );
      }
      this.form.controls.branch_code.enable();
      this.value.set(this.form.getRawValue());
    });
  }

  protected errorOf(field: string): string | null {
    return this.issues().find((issue) => issue.field === field)?.code ?? null;
  }

  protected submit(): void {
    if (this.form.invalid || this.issues().length > 0) {
      return;
    }
    this.saved.emit(cleanBranchPayload(this.form.getRawValue(), this.jurisdiction()));
  }
}
