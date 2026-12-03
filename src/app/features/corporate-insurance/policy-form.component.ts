import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  FormArray,
  FormControl,
  FormGroup,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDividerModule } from 'ng-zorro-antd/divider';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import {
  CI_ADJUSTMENT_BASES,
  CI_CURRENCIES,
  CI_GEOGRAPHIC_ZONES,
  CI_JURISDICTIONS,
  CI_PAYMENT_FREQUENCIES,
  CI_POLICY_CATEGORIES,
  CI_POLICY_STATUSES,
  CI_RISK_CLASSES,
  CiAdjustmentBasis,
  CiCurrency,
  CiJurisdiction,
  CiPaymentFrequency,
  CiPolicy,
  CiPolicyCategory,
  CiPolicyPayload,
  CiPolicyStatus,
  CiTaxPresets,
  CorporateInsuranceApiService,
} from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { firstValueFrom, map } from 'rxjs';
import { bindFieldErrors, CiFeedback } from './ci-feedback';
import {
  attempt,
  blankToNull,
  dateOnly,
  enumKey,
  policyTaxRate,
  taxBreakdown,
  todayParam,
} from './corporate-insurance.util';

type SubLimitGroup = FormGroup<{ label: FormControl<string>; amount: FormControl<number> }>;

/** Zones and classes whose rate the policy may override, by adjustment basis. */
const OVERRIDE_KEYS: readonly string[] = [...CI_GEOGRAPHIC_ZONES, ...CI_RISK_CLASSES];

/**
 * Create / edit form of a policy (Mod 225): general data and parties, term and alerts, premium with the live tax or stamp duty breakdown, cover terms
 * with the sub-limits, and the adjustment parameters with the rate per zone or risk class. A 422 binds its field errors to the controls.
 */
@Component({
  selector: 'app-ci-policy-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCheckboxModule,
    NzDividerModule,
    NzDrawerModule,
    NzGridModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
  ],
  template: `
    <nz-drawer
      [nzVisible]="open()"
      nzPlacement="right"
      [nzWidth]="860"
      [nzTitle]="
        (policy() ? 'corporate_insurance.action.edit' : 'corporate_insurance.action.create_policy')
          | translate
      "
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <form [formGroup]="form" (ngSubmit)="save()" novalidate>
          <nz-divider
            nzOrientation="left"
            [nzText]="'corporate_insurance.label.section_general' | translate"
          ></nz-divider>
          <div nz-row [nzGutter]="12">
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="p-number">{{
                'corporate_insurance.label.policy_number' | translate
              }}</label>
              <input id="p-number" nz-input formControlName="policy_number" />
              @if (error('policy_number'); as message) {
                <small class="err">{{ message }}</small>
              }
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="p-category">{{ 'corporate_insurance.label.category' | translate }}</label>
              <nz-select nzId="p-category" formControlName="category">
                @for (category of categories; track category) {
                  <nz-option
                    [nzValue]="category"
                    [nzLabel]="enumKey('policy_category', category) | translate"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="p-insurer">{{ 'corporate_insurance.label.insurer' | translate }}</label>
              <input id="p-insurer" nz-input formControlName="insurer_name" />
              @if (error('insurer_name'); as message) {
                <small class="err">{{ message }}</small>
              }
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="p-status">{{ 'corporate_insurance.label.status' | translate }}</label>
              <nz-select nzId="p-status" formControlName="status">
                @for (status of statuses; track status) {
                  <nz-option
                    [nzValue]="status"
                    [nzLabel]="enumKey('policy_status', status) | translate"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-broker">{{ 'corporate_insurance.label.broker' | translate }}</label>
              <input id="p-broker" nz-input formControlName="broker_name" />
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-broker-email">{{
                'corporate_insurance.label.broker_email' | translate
              }}</label>
              <input id="p-broker-email" nz-input type="email" formControlName="broker_email" />
              @if (error('broker_email'); as message) {
                <small class="err">{{ message }}</small>
              }
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-broker-phone">{{
                'corporate_insurance.label.broker_phone' | translate
              }}</label>
              <input id="p-broker-phone" nz-input formControlName="broker_phone" />
            </div>
          </div>

          <nz-divider
            nzOrientation="left"
            [nzText]="'corporate_insurance.label.section_term' | translate"
          ></nz-divider>
          <div nz-row [nzGutter]="12">
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-effective">{{
                'corporate_insurance.label.effective_date' | translate
              }}</label>
              <input id="p-effective" nz-input type="date" formControlName="effective_date" />
              @if (error('effective_date'); as message) {
                <small class="err">{{ message }}</small>
              }
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-expiration">{{
                'corporate_insurance.label.expiration_date' | translate
              }}</label>
              <input id="p-expiration" nz-input type="date" formControlName="expiration_date" />
              <small>{{ 'corporate_insurance.help.expiration' | translate }}</small>
              @if (error('expiration_date'); as message) {
                <small class="err">{{ message }}</small>
              } @else if (periodInvalid()) {
                <small class="err">{{
                  'corporate_insurance.error.policy_period_invalid' | translate
                }}</small>
              }
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-notice">{{
                'corporate_insurance.label.cancellation_notice_days' | translate
              }}</label>
              <nz-input-number
                nzId="p-notice"
                formControlName="cancellation_notice_days"
                [nzMin]="0"
                [nzMax]="365"
                [nzStep]="1"
              ></nz-input-number>
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <label for="p-thresholds">{{
                'corporate_insurance.label.alert_thresholds' | translate
              }}</label>
              <nz-select
                nzId="p-thresholds"
                nzMode="tags"
                formControlName="alert_thresholds"
                [nzTokenSeparators]="[',', ' ']"
              ></nz-select>
            </div>
            <div nz-col nzXs="24" nzMd="12" class="field">
              <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
              <label nz-checkbox formControlName="tacit_renewal">{{
                'corporate_insurance.label.tacit_renewal' | translate
              }}</label>
              <small>{{ 'corporate_insurance.label.tacit_renewal_warning' | translate }}</small>
            </div>
          </div>

          <nz-divider
            nzOrientation="left"
            [nzText]="'corporate_insurance.label.section_financial' | translate"
          ></nz-divider>
          <div nz-row [nzGutter]="12">
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-premium">{{
                'corporate_insurance.label.provisional_premium' | translate
              }}</label>
              <nz-input-number
                nzId="p-premium"
                formControlName="provisional_premium"
                [nzMin]="0"
                [nzStep]="100"
                [nzPrecision]="2"
              ></nz-input-number>
              @if (error('provisional_premium'); as message) {
                <small class="err">{{ message }}</small>
              }
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-frequency">{{
                'corporate_insurance.label.payment_frequency' | translate
              }}</label>
              <nz-select nzId="p-frequency" formControlName="payment_frequency">
                @for (frequency of frequencies; track frequency) {
                  <nz-option
                    [nzValue]="frequency"
                    [nzLabel]="enumKey('payment_frequency', frequency) | translate"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-currency">{{ 'corporate_insurance.label.currency' | translate }}</label>
              <nz-select nzId="p-currency" formControlName="currency">
                @for (currency of currencies; track currency) {
                  <nz-option
                    [nzValue]="currency"
                    [nzLabel]="enumKey('currency', currency) | translate"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-jurisdiction">{{
                'corporate_insurance.label.fiscal_jurisdiction' | translate
              }}</label>
              <nz-select nzId="p-jurisdiction" formControlName="fiscal_jurisdiction">
                @for (jurisdiction of jurisdictions; track jurisdiction) {
                  <nz-option
                    [nzValue]="jurisdiction"
                    [nzLabel]="enumKey('jurisdiction', jurisdiction) | translate"
                  ></nz-option>
                }
              </nz-select>
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-tax-rate">{{ 'corporate_insurance.label.tax_rate' | translate }}</label>
              <nz-input-number
                nzId="p-tax-rate"
                formControlName="tax_rate"
                [nzMin]="0"
                [nzMax]="100"
                [nzStep]="0.25"
                [nzPrecision]="2"
              ></nz-input-number>
            </div>
          </div>
          <div class="tax-box" aria-live="polite">
            <strong>{{ 'corporate_insurance.label.tax_breakdown' | translate }}</strong>
            <dl>
              <dt>{{ 'corporate_insurance.label.net_premium' | translate }}</dt>
              <dd>{{ tax().net | money: value().currency }}</dd>
              <dt>{{ enumKey('tax_kind', taxKind()) | translate }} ({{ tax().rate }}%)</dt>
              <dd>{{ tax().tax | money: value().currency }}</dd>
              <dt>{{ 'corporate_insurance.label.gross_premium' | translate }}</dt>
              <dd>{{ tax().gross | money: value().currency }}</dd>
              <dt>{{ 'corporate_insurance.label.vat_exemption' | translate }}</dt>
              <dd>{{ enumKey('vat_exemption', vatExemption()) | translate }}</dd>
            </dl>
            <small>{{ 'corporate_insurance.help.premium_taxes' | translate }}</small>
          </div>

          <nz-divider
            nzOrientation="left"
            [nzText]="'corporate_insurance.label.section_cover' | translate"
          ></nz-divider>
          <div nz-row [nzGutter]="12">
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-ceiling">{{
                'corporate_insurance.label.ceiling_amount' | translate
              }}</label>
              <nz-input-number
                nzId="p-ceiling"
                formControlName="ceiling_amount"
                [nzMin]="0"
                [nzStep]="1000"
                [nzPrecision]="2"
              ></nz-input-number>
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-deductible">{{
                'corporate_insurance.label.deductible_fixed' | translate
              }}</label>
              <nz-input-number
                nzId="p-deductible"
                formControlName="deductible_fixed"
                [nzMin]="0"
                [nzStep]="100"
                [nzPrecision]="2"
              ></nz-input-number>
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-uncovered">{{
                'corporate_insurance.label.uncovered_percentage' | translate
              }}</label>
              <nz-input-number
                nzId="p-uncovered"
                formControlName="uncovered_percentage"
                [nzMin]="0"
                [nzMax]="100"
                [nzStep]="1"
                [nzPrecision]="2"
              ></nz-input-number>
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-uncovered-min">{{
                'corporate_insurance.label.uncovered_min' | translate
              }}</label>
              <nz-input-number
                nzId="p-uncovered-min"
                formControlName="uncovered_min"
                [nzMin]="0"
                [nzStep]="100"
                [nzPrecision]="2"
              ></nz-input-number>
            </div>
            <div nz-col nzXs="24" nzMd="8" class="field">
              <label for="p-uncovered-max">{{
                'corporate_insurance.label.uncovered_max' | translate
              }}</label>
              <nz-input-number
                nzId="p-uncovered-max"
                formControlName="uncovered_max"
                [nzMin]="0"
                [nzStep]="100"
                [nzPrecision]="2"
              ></nz-input-number>
              @if (error('uncovered_max'); as message) {
                <small class="err">{{ message }}</small>
              }
            </div>
          </div>

          <strong>{{ 'corporate_insurance.label.sub_limits' | translate }}</strong>
          <div formArrayName="sub_limits">
            @for (group of subLimits.controls; track group; let index = $index) {
              <div nz-row [nzGutter]="8" class="sub-limit" [formGroupName]="index">
                <div nz-col nzXs="24" nzMd="12">
                  <input
                    nz-input
                    formControlName="label"
                    [attr.aria-label]="'corporate_insurance.label.sub_limit_label' | translate"
                    [placeholder]="'corporate_insurance.label.sub_limit_label' | translate"
                  />
                </div>
                <div nz-col nzXs="16" nzMd="8">
                  <nz-input-number
                    formControlName="amount"
                    [nzMin]="0"
                    [nzStep]="1000"
                    [nzPrecision]="2"
                    [attr.aria-label]="'corporate_insurance.label.sub_limit_amount' | translate"
                  ></nz-input-number>
                </div>
                <div nz-col nzXs="8" nzMd="4">
                  <button
                    nz-button
                    nzType="link"
                    nzDanger
                    type="button"
                    (click)="removeSubLimit(index)"
                  >
                    {{ 'corporate_insurance.action.remove' | translate }}
                  </button>
                </div>
              </div>
            }
          </div>
          <button nz-button nzType="dashed" type="button" (click)="addSubLimit()">
            {{ 'corporate_insurance.action.add' | translate }}
          </button>

          <nz-divider
            nzOrientation="left"
            [nzText]="'corporate_insurance.label.section_adjustment' | translate"
          ></nz-divider>
          <!-- eslint-disable-next-line @angular-eslint/template/label-has-associated-control -->
          <label nz-checkbox formControlName="is_adjustable">{{
            'corporate_insurance.label.is_adjustable' | translate
          }}</label>
          @if (value().is_adjustable) {
            <div nz-row [nzGutter]="12">
              <div nz-col nzXs="24" nzMd="8" class="field">
                <label for="p-basis">{{
                  'corporate_insurance.label.adjustment_basis' | translate
                }}</label>
                <nz-select nzId="p-basis" formControlName="adjustment_basis" nzAllowClear>
                  @for (basis of bases; track basis) {
                    <nz-option
                      [nzValue]="basis"
                      [nzLabel]="enumKey('adjustment_basis', basis) | translate"
                    ></nz-option>
                  }
                </nz-select>
                @if (error('adjustment_basis'); as message) {
                  <small class="err">{{ message }}</small>
                }
              </div>
              <div nz-col nzXs="24" nzMd="8" class="field">
                <label for="p-rate">{{
                  'corporate_insurance.label.adjustment_rate_per_mille' | translate
                }}</label>
                <nz-input-number
                  nzId="p-rate"
                  formControlName="adjustment_rate_per_mille"
                  [nzMin]="0"
                  [nzMax]="1000"
                  [nzStep]="0.1"
                  [nzPrecision]="4"
                ></nz-input-number>
                @if (error('adjustment_rate_per_mille'); as message) {
                  <small class="err">{{ message }}</small>
                }
              </div>
              <div nz-col nzXs="24" nzMd="8" class="field">
                <label for="p-minimum">{{
                  'corporate_insurance.label.minimum_guaranteed_premium' | translate
                }}</label>
                <nz-input-number
                  nzId="p-minimum"
                  formControlName="minimum_guaranteed_premium"
                  [nzMin]="0"
                  [nzStep]="100"
                  [nzPrecision]="2"
                ></nz-input-number>
              </div>
            </div>
            @if (overrideGroup(); as group) {
              <strong>{{
                'corporate_insurance.label.adjustment_rate_overrides' | translate
              }}</strong>
              <div nz-row [nzGutter]="12" [formGroup]="form.controls.overrides">
                @for (key of group.keys; track key) {
                  <div nz-col nzXs="24" nzMd="8" class="field">
                    <label [for]="'p-override-' + key">{{
                      enumKey(group.name, key) | translate
                    }}</label>
                    <nz-input-number
                      [nzId]="'p-override-' + key"
                      [formControlName]="key"
                      [nzMin]="0"
                      [nzMax]="1000"
                      [nzStep]="0.1"
                      [nzPrecision]="4"
                    ></nz-input-number>
                  </div>
                }
              </div>
            }
          }

          <div class="field">
            <label for="p-notes">{{ 'corporate_insurance.label.notes' | translate }}</label>
            <textarea id="p-notes" nz-input rows="3" formControlName="notes"></textarea>
          </div>

          <div class="actions">
            <button nz-button type="button" (click)="closed.emit()">
              {{ 'corporate_insurance.action.cancel' | translate }}
            </button>
            <button
              nz-button
              nzType="primary"
              type="submit"
              [nzLoading]="saving()"
              [disabled]="form.invalid || periodInvalid()"
            >
              {{ 'corporate_insurance.action.save' | translate }}
            </button>
          </div>
        </form>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .field {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-bottom: 12px;
    }
    .field nz-input-number {
      width: 100%;
    }
    .sub-limit {
      margin: 8px 0;
    }
    .sub-limit nz-input-number {
      width: 100%;
    }
    .tax-box {
      background: rgba(127, 127, 127, 0.08);
      border-radius: 6px;
      padding: 12px 16px;
    }
    .tax-box dl {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 16px;
      margin: 8px 0;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 16px;
    }
    .err {
      color: #cf1322;
    }
  `,
})
export class PolicyFormComponent {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly api = inject(CorporateInsuranceApiService);
  private readonly feedback = inject(CiFeedback);

  /** Whether the drawer is shown. */
  readonly open = input.required<boolean>();
  /** The policy to edit; null opens an empty form. */
  readonly policy = input<CiPolicy | null>(null);
  /** The tax and stamp duty presets of the dictionaries (reference rates; the policy stores its own). */
  readonly presets = input<CiTaxPresets | null>(null);
  readonly closed = output<void>();
  readonly saved = output<CiPolicy>();

  protected readonly enumKey = enumKey;
  protected readonly categories = CI_POLICY_CATEGORIES;
  protected readonly statuses = CI_POLICY_STATUSES;
  protected readonly frequencies = CI_PAYMENT_FREQUENCIES;
  protected readonly currencies = CI_CURRENCIES;
  protected readonly jurisdictions = CI_JURISDICTIONS;
  protected readonly bases = CI_ADJUSTMENT_BASES;
  protected readonly saving = signal(false);

  protected readonly form = this.fb.group({
    policy_number: ['', [Validators.required, Validators.maxLength(80)]],
    category: this.fb.control<CiPolicyCategory>('RCT_RCO'),
    status: this.fb.control<CiPolicyStatus>('ACTIVE'),
    insurer_name: ['', [Validators.required, Validators.maxLength(160)]],
    broker_name: [''],
    broker_email: ['', [Validators.email]],
    broker_phone: [''],
    effective_date: [todayParam(), Validators.required],
    expiration_date: ['', Validators.required],
    tacit_renewal: [false],
    cancellation_notice_days: [60],
    alert_thresholds: this.fb.control<string[]>(['90', '60', '30']),
    provisional_premium: [0, [Validators.required, Validators.min(0)]],
    payment_frequency: this.fb.control<CiPaymentFrequency>('ANNUAL'),
    currency: this.fb.control<CiCurrency>('CHF'),
    fiscal_jurisdiction: this.fb.control<CiJurisdiction>('CH'),
    tax_rate: new FormControl<number | null>(null),
    ceiling_amount: new FormControl<number | null>(null),
    deductible_fixed: [0],
    uncovered_percentage: [0],
    uncovered_min: [0],
    uncovered_max: new FormControl<number | null>(null),
    sub_limits: this.fb.array<SubLimitGroup>([]),
    is_adjustable: [false],
    adjustment_basis: new FormControl<CiAdjustmentBasis | null>(null),
    adjustment_rate_per_mille: new FormControl<number | null>(null),
    minimum_guaranteed_premium: new FormControl<number | null>(null),
    overrides: this.fb.group(
      Object.fromEntries(OVERRIDE_KEYS.map((key) => [key, new FormControl<number | null>(null)])),
    ),
    notes: [''],
  });

  protected readonly value = toSignal(
    this.form.valueChanges.pipe(map(() => this.form.getRawValue())),
    {
      initialValue: this.form.getRawValue(),
    },
  );

  protected get subLimits(): FormArray<SubLimitGroup> {
    return this.form.controls.sub_limits;
  }

  protected readonly periodInvalid = computed(() => {
    const { effective_date: from, expiration_date: to } = this.value();
    return Boolean(from) && Boolean(to) && (to ?? '') <= (from ?? '');
  });

  protected readonly rate = computed(() =>
    policyTaxRate(
      this.presets(),
      this.value().fiscal_jurisdiction ?? 'CH',
      this.value().category ?? 'OTHER',
      this.value().tax_rate ?? null,
    ),
  );
  protected readonly tax = computed(() =>
    taxBreakdown(this.value().provisional_premium ?? 0, this.rate() ?? 0),
  );
  protected readonly taxKind = computed(
    () => this.presets()?.kinds[this.value().fiscal_jurisdiction ?? 'CH'] ?? 'INSURANCE_TAX',
  );
  protected readonly vatExemption = computed(
    () => this.presets()?.vat_exemptions[this.value().fiscal_jurisdiction ?? 'CH'] ?? null,
  );

  /** The keys the rates can be overridden for, by the adjustment basis (zones or risk classes). */
  protected readonly overrideGroup = computed<{ keys: readonly string[]; name: string } | null>(
    () => {
      switch (this.value().adjustment_basis) {
        case 'REVENUE_BY_GEO':
          return { keys: CI_GEOGRAPHIC_ZONES, name: 'geographic_zone' };
        case 'PAYROLL_BY_RISK_CLASS':
          return { keys: CI_RISK_CLASSES, name: 'risk_class' };
        default:
          return null;
      }
    },
  );

  constructor() {
    effect(() => {
      if (this.open()) {
        const policy = this.policy();
        untracked(() => this.reset(policy));
      }
    });
  }

  protected error(path: string): string | null {
    const errors = this.form.get(path)?.errors;
    const server: unknown = errors?.['server'];
    return typeof server === 'string' ? server : null;
  }

  protected addSubLimit(label = '', amount = 0): void {
    this.subLimits.push(
      this.fb.group({
        label: [label, [Validators.required, Validators.maxLength(160)]],
        amount: [amount, [Validators.required, Validators.min(0)]],
      }),
    );
  }

  protected removeSubLimit(index: number): void {
    this.subLimits.removeAt(index);
  }

  private reset(policy: CiPolicy | null): void {
    this.subLimits.clear();
    this.form.reset();
    this.form.controls.overrides.reset();
    if (policy === null) {
      this.form.patchValue({
        effective_date: todayParam(),
        status: 'ACTIVE',
        category: 'RCT_RCO',
        payment_frequency: 'ANNUAL',
        currency: 'CHF',
        fiscal_jurisdiction: 'CH',
        cancellation_notice_days: 60,
        alert_thresholds: ['90', '60', '30'],
        provisional_premium: 0,
        deductible_fixed: 0,
        uncovered_percentage: 0,
        uncovered_min: 0,
        tacit_renewal: false,
        is_adjustable: false,
      });
      return;
    }
    this.form.patchValue({
      policy_number: policy.policy_number,
      category: policy.category,
      status: policy.status,
      insurer_name: policy.insurer_name,
      broker_name: policy.broker_name ?? '',
      broker_email: policy.broker_email ?? '',
      broker_phone: policy.broker_phone ?? '',
      effective_date: dateOnly(policy.effective_date),
      expiration_date: dateOnly(policy.expiration_date),
      tacit_renewal: policy.tacit_renewal,
      cancellation_notice_days: policy.cancellation_notice_days,
      alert_thresholds: policy.alert_thresholds.map(String),
      provisional_premium: policy.provisional_premium,
      payment_frequency: policy.payment_frequency,
      currency: policy.currency,
      fiscal_jurisdiction: policy.fiscal_jurisdiction,
      tax_rate: policy.tax_rate,
      ceiling_amount: policy.ceiling_amount,
      deductible_fixed: policy.deductible_fixed,
      uncovered_percentage: policy.uncovered_percentage,
      uncovered_min: policy.uncovered_min,
      uncovered_max: policy.uncovered_max,
      is_adjustable: policy.is_adjustable,
      adjustment_basis: policy.adjustment_basis,
      adjustment_rate_per_mille: policy.adjustment_rate_per_mille,
      minimum_guaranteed_premium: policy.minimum_guaranteed_premium,
      notes: policy.notes ?? '',
    });
    this.form.controls.overrides.patchValue(policy.adjustment_rate_overrides);
    for (const limit of policy.sub_limits) {
      this.addSubLimit(limit.label, limit.amount);
    }
  }

  protected payload(): CiPolicyPayload {
    const raw = this.form.getRawValue();
    const adjustable = raw.is_adjustable;
    const overrides: Record<string, number> = {};
    if (adjustable) {
      for (const key of this.overrideGroup()?.keys ?? []) {
        const rate = raw.overrides[key];
        if (rate !== null && rate !== undefined) {
          overrides[key] = rate;
        }
      }
    }
    return {
      policy_number: raw.policy_number.trim(),
      category: raw.category,
      status: raw.status,
      insurer_name: raw.insurer_name.trim(),
      broker_name: blankToNull(raw.broker_name),
      broker_email: blankToNull(raw.broker_email),
      broker_phone: blankToNull(raw.broker_phone),
      effective_date: raw.effective_date,
      expiration_date: raw.expiration_date,
      tacit_renewal: raw.tacit_renewal,
      cancellation_notice_days: raw.cancellation_notice_days,
      alert_thresholds: raw.alert_thresholds
        .map(Number)
        .filter((days) => Number.isInteger(days) && days >= 1 && days <= 365)
        .slice(0, 6),
      provisional_premium: raw.provisional_premium,
      payment_frequency: raw.payment_frequency,
      currency: raw.currency,
      fiscal_jurisdiction: raw.fiscal_jurisdiction,
      tax_rate: raw.tax_rate,
      ceiling_amount: raw.ceiling_amount,
      sub_limits: raw.sub_limits
        .filter((limit) => limit.label.trim() !== '')
        .map((limit) => ({ label: limit.label.trim(), amount: limit.amount })),
      deductible_fixed: raw.deductible_fixed,
      uncovered_percentage: raw.uncovered_percentage,
      uncovered_min: raw.uncovered_min,
      uncovered_max: raw.uncovered_max,
      is_adjustable: adjustable,
      adjustment_basis: adjustable ? raw.adjustment_basis : null,
      adjustment_rate_per_mille: adjustable ? raw.adjustment_rate_per_mille : null,
      adjustment_rate_overrides: overrides,
      minimum_guaranteed_premium: adjustable ? raw.minimum_guaranteed_premium : null,
      notes: blankToNull(raw.notes),
    };
  }

  protected async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.periodInvalid()) {
      return;
    }
    const id = this.policy()?.id ?? null;
    const payload = this.payload();
    this.saving.set(true);
    const { outcome, value } = await attempt(() =>
      firstValueFrom(
        id === null ? this.api.createPolicy(payload) : this.api.updatePolicy(id, payload),
      ),
    );
    this.saving.set(false);
    if (value !== null) {
      this.feedback.success('corporate_insurance.message.policy_saved');
      this.saved.emit(value.data);
    } else {
      bindFieldErrors(this.form, outcome.errors);
      this.feedback.failure(outcome);
    }
  }
}
