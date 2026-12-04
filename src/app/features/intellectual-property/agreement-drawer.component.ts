import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { firstValueFrom } from 'rxjs';
import {
  IntellectualPropertyApiService,
  IP_BILLING_FREQUENCIES,
  IP_CURRENCIES,
  IP_DIRECTIONS,
  IP_EXCLUSIVITIES,
  IP_GUARANTEE_PERIODS,
  IP_ROYALTY_BASES,
  IP_TIER_MODES,
  IP_WITHHOLDING_REGIMES,
  IpAgreement,
  IpAgreementPayload,
  IpFamily,
  IpRoyaltyTier,
  PermissionsService,
} from '@core';
import { MoneyPipe, TranslatePipe } from '@shared';
import { EntityPickerComponent } from './entity-picker.component';
import { IpFeedbackService } from './ip-feedback.service';
import { IpLookupsService } from './ip-lookups.service';
import { SkuPickerComponent } from './sku-picker.component';
import {
  areTiersValid,
  blankToNull,
  COUNTRY_CODES,
  emptyTier,
  INTELLECTUAL_PROPERTY_MODULE,
  numberOrNull,
} from './intellectual-property.util';

/** Builder of a licensing agreement: parties, scope, royalty terms with the editable tier grid, guarantee, advance and withholding. */
@Component({
  selector: 'app-ip-agreement-drawer',
  imports: [
    MoneyPipe,
    ReactiveFormsModule,
    TranslatePipe,
    EntityPickerComponent,
    SkuPickerComponent,
    NzButtonModule,
    NzCheckboxModule,
    NzDrawerModule,
    NzInputModule,
    NzSelectModule,
    NzSpinModule,
  ],
  styleUrl: './ip-forms.scss',
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="960"
      [nzTitle]="
        (agreementId()
          ? 'intellectualProperty.agreement.titleEdit'
          : 'intellectualProperty.agreement.titleNew'
        ) | translate
      "
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <nz-spin [nzSpinning]="loading()">
          <form [formGroup]="form" (ngSubmit)="save()">
            <div class="section-title">
              {{ 'intellectualProperty.agreement.parties' | translate }}
            </div>
            <div class="grid">
              <label class="field" for="ipg-code">
                <span>{{ 'intellectualProperty.field.contractCode' | translate }}</span>
                <input nz-input id="ipg-code" formControlName="contract_code" maxlength="40" />
              </label>
              <label class="field span-all" for="ipg-title">
                <span>{{ 'intellectualProperty.field.title' | translate }}</span>
                <input nz-input id="ipg-title" formControlName="title" maxlength="255" />
              </label>
              <label class="field" for="ipg-direction">
                <span>{{ 'intellectualProperty.field.direction' | translate }}</span>
                <nz-select nzId="ipg-direction" formControlName="direction">
                  @for (item of directions; track item) {
                    <nz-option
                      [nzValue]="item"
                      [nzLabel]="'intellectualProperty.direction.' + item | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="ipg-counterparty">
                <span>{{ 'intellectualProperty.field.counterparty' | translate }}</span>
                <app-ip-entity-picker
                  inputId="ipg-counterparty"
                  [lookup]="lookups.contacts"
                  [value]="form.controls.counterparty_id.value"
                  (valueChange)="form.controls.counterparty_id.setValue($event)"
                ></app-ip-entity-picker>
              </label>
              <label class="field" for="ipg-exclusivity">
                <span>{{ 'intellectualProperty.field.exclusivity' | translate }}</span>
                <nz-select nzId="ipg-exclusivity" formControlName="exclusivity">
                  @for (item of exclusivities; track item) {
                    <nz-option
                      [nzValue]="item"
                      [nzLabel]="'intellectualProperty.exclusivity.' + item | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="ipg-effective">
                <span>{{ 'intellectualProperty.field.effectiveDate' | translate }}</span>
                <input nz-input id="ipg-effective" type="date" formControlName="effective_date" />
              </label>
              <label class="field" for="ipg-expiration">
                <span>{{ 'intellectualProperty.field.expirationDate' | translate }}</span>
                <input nz-input id="ipg-expiration" type="date" formControlName="expiration_date" />
              </label>
              <label class="field" for="ipg-currency">
                <span>{{ 'intellectualProperty.field.currency' | translate }}</span>
                <nz-select nzId="ipg-currency" formControlName="currency">
                  @for (item of currencies; track item) {
                    <nz-option [nzValue]="item" [nzLabel]="item"></nz-option>
                  }
                </nz-select>
              </label>
            </div>

            <div class="section-title">
              {{ 'intellectualProperty.agreement.scope' | translate }}
            </div>
            <div class="grid wide">
              <label class="field" for="ipg-families">
                <span>{{ 'intellectualProperty.field.ipFamilies' | translate }}</span>
                <nz-select
                  nzId="ipg-families"
                  nzMode="multiple"
                  nzShowSearch
                  formControlName="ip_family_ids"
                >
                  @for (family of families(); track family.id) {
                    <nz-option
                      [nzValue]="family.id"
                      [nzLabel]="family.code + ' ' + family.title"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="ipg-skus">
                <span>{{ 'intellectualProperty.field.coveredSkus' | translate }}</span>
                <app-ip-sku-picker
                  inputId="ipg-skus"
                  [value]="form.controls.covered_product_skus.value"
                  (valueChange)="form.controls.covered_product_skus.setValue($event)"
                ></app-ip-sku-picker>
              </label>
              <label class="field" for="ipg-territories">
                <span>{{ 'intellectualProperty.field.territories' | translate }}</span>
                <nz-select
                  nzId="ipg-territories"
                  nzMode="multiple"
                  nzShowSearch
                  formControlName="territory_codes"
                >
                  @for (code of countries; track code) {
                    <nz-option [nzValue]="code" [nzLabel]="code"></nz-option>
                  }
                </nz-select>
              </label>
            </div>

            <div class="section-title">
              {{ 'intellectualProperty.agreement.royalty' | translate }}
            </div>
            <div class="grid">
              <label class="field" for="ipg-basis">
                <span>{{ 'intellectualProperty.field.royaltyBasis' | translate }}</span>
                <nz-select nzId="ipg-basis" formControlName="royalty_basis">
                  @for (item of bases; track item) {
                    <nz-option
                      [nzValue]="item"
                      [nzLabel]="'intellectualProperty.basis.' + item | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="ipg-tier-mode">
                <span>{{ 'intellectualProperty.field.tierMode' | translate }}</span>
                <nz-select nzId="ipg-tier-mode" formControlName="tier_mode">
                  @for (item of tierModes; track item) {
                    <nz-option
                      [nzValue]="item"
                      [nzLabel]="'intellectualProperty.tierMode.' + item | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="ipg-frequency">
                <span>{{ 'intellectualProperty.field.billingFrequency' | translate }}</span>
                <nz-select nzId="ipg-frequency" formControlName="billing_frequency">
                  @for (item of frequencies; track item) {
                    <nz-option
                      [nzValue]="item"
                      [nzLabel]="'intellectualProperty.frequency.' + item | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
            </div>

            <table class="tiers" formArrayName="tiers">
              <caption class="muted">
                {{
                  'intellectualProperty.agreement.tiersHint' | translate
                }}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{{ 'intellectualProperty.field.tierMin' | translate }}</th>
                  <th scope="col">{{ 'intellectualProperty.field.tierMax' | translate }}</th>
                  <th scope="col">
                    {{
                      (isPerUnit()
                        ? 'intellectualProperty.field.fixedUnitAmount'
                        : 'intellectualProperty.field.ratePercent'
                      ) | translate
                    }}
                  </th>
                  <th scope="col"></th>
                </tr>
              </thead>
              <tbody>
                @for (tier of tiers.controls; track tier; let i = $index) {
                  <tr [formGroupName]="i">
                    <td>
                      <input
                        nz-input
                        type="number"
                        min="0"
                        formControlName="min"
                        [attr.aria-label]="'intellectualProperty.field.tierMin' | translate"
                      />
                    </td>
                    <td>
                      <input
                        nz-input
                        type="number"
                        min="0"
                        formControlName="max"
                        [attr.aria-label]="'intellectualProperty.field.tierMax' | translate"
                      />
                    </td>
                    <td>
                      @if (isPerUnit()) {
                        <input
                          nz-input
                          type="number"
                          min="0"
                          formControlName="fixed_unit_amount"
                          [attr.aria-label]="
                            'intellectualProperty.field.fixedUnitAmount' | translate
                          "
                        />
                      } @else {
                        <input
                          nz-input
                          type="number"
                          min="0"
                          max="100"
                          formControlName="rate_percent"
                          [attr.aria-label]="'intellectualProperty.field.ratePercent' | translate"
                        />
                      }
                    </td>
                    <td class="actions">
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        type="button"
                        [disabled]="tiers.length === 1"
                        (click)="removeTier(i)"
                      >
                        {{ 'intellectualProperty.action.removeTier' | translate }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
            <div class="footer">
              <button nz-button type="button" (click)="addTier()">
                {{ 'intellectualProperty.action.addTier' | translate }}
              </button>
            </div>

            <div class="section-title">
              {{ 'intellectualProperty.agreement.deductions' | translate }}
            </div>
            <div class="grid" formGroupName="deductible">
              <label
                nz-checkbox
                formControlName="returns"
                for="ipg-ded-returns"
                nzId="ipg-ded-returns"
                >{{ 'intellectualProperty.field.deductReturns' | translate }}</label
              >
              <label
                nz-checkbox
                formControlName="unconditional_discounts"
                for="ipg-ded-discounts"
                nzId="ipg-ded-discounts"
                >{{ 'intellectualProperty.field.deductDiscounts' | translate }}</label
              >
              <label
                nz-checkbox
                formControlName="freight"
                for="ipg-ded-freight"
                nzId="ipg-ded-freight"
                >{{ 'intellectualProperty.field.deductFreight' | translate }}</label
              >
            </div>

            <div class="section-title">
              {{ 'intellectualProperty.agreement.guarantee' | translate }}
            </div>
            <div class="grid">
              <label class="field" for="ipg-mg">
                <span>{{ 'intellectualProperty.field.minimumGuarantee' | translate }}</span>
                <input
                  nz-input
                  id="ipg-mg"
                  type="number"
                  min="0"
                  formControlName="minimum_guarantee_amount"
                />
              </label>
              <label class="field" for="ipg-mg-period">
                <span>{{ 'intellectualProperty.field.guaranteePeriod' | translate }}</span>
                <nz-select
                  nzId="ipg-mg-period"
                  nzAllowClear
                  formControlName="minimum_guarantee_period"
                >
                  @for (item of guaranteePeriods; track item) {
                    <nz-option
                      [nzValue]="item"
                      [nzLabel]="'intellectualProperty.guaranteePeriod.' + item | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              <label class="field" for="ipg-advance">
                <span>{{ 'intellectualProperty.field.upfrontAdvance' | translate }}</span>
                <input
                  nz-input
                  id="ipg-advance"
                  type="number"
                  min="0"
                  formControlName="upfront_advance_amount"
                />
              </label>
              @if (saved(); as agreement) {
                <div class="cell">
                  <span class="muted">{{
                    'intellectualProperty.field.advanceBalance' | translate
                  }}</span>
                  <strong>{{
                    agreement.advance_recoupment_balance | money: agreement.currency
                  }}</strong>
                </div>
              }
            </div>

            <div class="section-title">
              {{ 'intellectualProperty.agreement.withholding' | translate }}
            </div>
            <div class="grid">
              <label class="field" for="ipg-wht">
                <span>{{ 'intellectualProperty.field.withholdingRegime' | translate }}</span>
                <nz-select nzId="ipg-wht" formControlName="withholding_tax_regime">
                  @for (item of withholdings; track item) {
                    <nz-option
                      [nzValue]="item"
                      [nzLabel]="'intellectualProperty.withholding.' + item | translate"
                    ></nz-option>
                  }
                </nz-select>
              </label>
              @if (form.controls.withholding_tax_regime.value === 'CUSTOM') {
                <label class="field" for="ipg-wht-rate">
                  <span>{{ 'intellectualProperty.field.withholdingRate' | translate }}</span>
                  <input
                    nz-input
                    id="ipg-wht-rate"
                    type="number"
                    min="0"
                    max="100"
                    formControlName="withholding_tax_rate"
                  />
                </label>
              }
            </div>

            @if (canWrite) {
              <div class="footer">
                <button nz-button type="button" (click)="closed.emit()">
                  {{ 'intellectualProperty.action.cancel' | translate }}
                </button>
                <button
                  nz-button
                  nzType="primary"
                  type="submit"
                  [disabled]="!isValid() || saving()"
                >
                  {{ 'intellectualProperty.action.save' | translate }}
                </button>
              </div>
            }
          </form>
        </nz-spin>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .tiers {
      width: 100%;
      margin-top: 12px;
      border-collapse: collapse;
    }

    .tiers th {
      text-align: left;
      font-size: 12px;
    }

    .tiers td {
      padding: 4px 8px 4px 0;
    }
  `,
})
export class AgreementDrawerComponent {
  private readonly api = inject(IntellectualPropertyApiService);
  private readonly feedback = inject(IpFeedbackService);
  private readonly fb = inject(FormBuilder).nonNullable;
  readonly lookups = inject(IpLookupsService);

  readonly visible = input(false);
  readonly agreementId = input<string | null>(null);
  readonly closed = output<void>();
  readonly changed = output<void>();

  readonly canWrite = inject(PermissionsService).canWrite(INTELLECTUAL_PROPERTY_MODULE);
  readonly directions = IP_DIRECTIONS;
  readonly exclusivities = IP_EXCLUSIVITIES;
  readonly currencies = IP_CURRENCIES;
  readonly bases = IP_ROYALTY_BASES;
  readonly tierModes = IP_TIER_MODES;
  readonly frequencies = IP_BILLING_FREQUENCIES;
  readonly guaranteePeriods = IP_GUARANTEE_PERIODS;
  readonly withholdings = IP_WITHHOLDING_REGIMES;
  readonly countries = COUNTRY_CODES;

  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly families = signal<IpFamily[]>([]);
  readonly saved = signal<IpAgreement | null>(null);

  readonly tiers = new FormArray([this.tierGroup(emptyTier())]);

  readonly form = this.fb.group({
    contract_code: [''],
    title: ['', [Validators.required, Validators.maxLength(255)]],
    direction: ['LICENSING_OUT' as IpAgreement['direction']],
    counterparty_id: [null as string | null, Validators.required],
    ip_family_ids: [[] as string[]],
    covered_product_skus: [[] as string[]],
    territory_codes: [[] as string[]],
    exclusivity: ['NON_EXCLUSIVE' as IpAgreement['exclusivity']],
    effective_date: ['', Validators.required],
    expiration_date: [''],
    royalty_basis: ['NET_SALES_PERCENTAGE' as IpAgreement['royalty_basis']],
    tier_mode: ['PROGRESSIVE' as IpAgreement['tier_mode']],
    tiers: this.tiers,
    deductible: this.fb.group({
      returns: [true],
      unconditional_discounts: [true],
      freight: [false],
    }),
    billing_frequency: ['QUARTERLY' as IpAgreement['billing_frequency']],
    minimum_guarantee_amount: [null as number | null],
    minimum_guarantee_period: [null as IpAgreement['minimum_guarantee_period']],
    upfront_advance_amount: [null as number | null],
    withholding_tax_regime: ['NONE' as IpAgreement['withholding_tax_regime']],
    withholding_tax_rate: [null as number | null],
    currency: ['EUR' as IpAgreement['currency']],
  });

  constructor() {
    effect(() => {
      if (this.visible()) {
        const id = this.agreementId();
        untracked(() => void this.open(id));
      }
    });
  }

  private tierGroup(tier: IpRoyaltyTier) {
    return this.fb.group({
      min: [tier.min as number | null],
      max: [tier.max as number | null],
      rate_percent: [tier.rate_percent as number | null],
      fixed_unit_amount: [tier.fixed_unit_amount as number | null],
    });
  }

  isPerUnit(): boolean {
    return this.form.controls.royalty_basis.value === 'FIXED_PER_UNIT';
  }

  addTier(): void {
    const last = this.tiers.at(this.tiers.length - 1).getRawValue();
    this.tiers.push(this.tierGroup(emptyTier(numberOrNull(last.max) ?? 0)));
  }

  removeTier(index: number): void {
    if (this.tiers.length > 1) {
      this.tiers.removeAt(index);
    }
  }

  tierValues(): IpRoyaltyTier[] {
    return this.tiers.controls.map((group) => {
      const value = group.getRawValue();
      return {
        min: numberOrNull(value.min) ?? 0,
        max: numberOrNull(value.max),
        rate_percent: this.isPerUnit() ? null : numberOrNull(value.rate_percent),
        fixed_unit_amount: this.isPerUnit() ? numberOrNull(value.fixed_unit_amount) : null,
      };
    });
  }

  isValid(): boolean {
    return this.form.valid && areTiersValid(this.tierValues());
  }

  private async open(id: string | null): Promise<void> {
    this.loading.set(true);
    this.saved.set(null);
    try {
      const families = await firstValueFrom(this.api.listFamilies({ per_page: 100 }));
      this.families.set(families.data);
      if (id === null) {
        this.reset(null);
      } else {
        const agreement = (await firstValueFrom(this.api.getAgreement(id))).data;
        this.saved.set(agreement);
        this.reset(agreement);
      }
    } catch {
      this.feedback.fail({
        ok: false,
        errorKey: 'intellectualProperty.error.generic',
        detail: null,
        errors: {},
      });
    } finally {
      this.loading.set(false);
    }
  }

  private reset(agreement: IpAgreement | null): void {
    this.tiers.clear();
    for (const tier of agreement?.royalty_rate_tiers?.length
      ? agreement.royalty_rate_tiers
      : [emptyTier()]) {
      this.tiers.push(this.tierGroup(tier));
    }
    const deductible = agreement?.deductible_items_config ?? {};
    this.form.reset({
      contract_code: agreement?.contract_code ?? '',
      title: agreement?.title ?? '',
      direction: agreement?.direction ?? 'LICENSING_OUT',
      counterparty_id: agreement?.counterparty_id ?? null,
      ip_family_ids: agreement?.ip_family_ids ?? [],
      covered_product_skus: agreement?.covered_product_skus ?? [],
      territory_codes: agreement?.territory_codes ?? [],
      exclusivity: agreement?.exclusivity ?? 'NON_EXCLUSIVE',
      effective_date: agreement?.effective_date ?? '',
      expiration_date: agreement?.expiration_date ?? '',
      royalty_basis: agreement?.royalty_basis ?? 'NET_SALES_PERCENTAGE',
      tier_mode: agreement?.tier_mode ?? 'PROGRESSIVE',
      deductible: {
        returns: deductible.returns ?? true,
        unconditional_discounts: deductible.unconditional_discounts ?? true,
        freight: deductible.freight ?? false,
      },
      billing_frequency: agreement?.billing_frequency ?? 'QUARTERLY',
      minimum_guarantee_amount: agreement?.minimum_guarantee_amount || null,
      minimum_guarantee_period: agreement?.minimum_guarantee_period ?? null,
      upfront_advance_amount: agreement?.upfront_advance_amount || null,
      withholding_tax_regime: agreement?.withholding_tax_regime ?? 'NONE',
      withholding_tax_rate: agreement?.withholding_tax_rate || null,
      currency: agreement?.currency ?? 'EUR',
    });
  }

  payload(): IpAgreementPayload {
    const value = this.form.getRawValue();
    const guarantee = numberOrNull(value.minimum_guarantee_amount);
    return {
      contract_code: blankToNull(value.contract_code),
      title: value.title.trim(),
      direction: value.direction,
      counterparty_id: value.counterparty_id ?? '',
      ip_family_ids: value.ip_family_ids,
      covered_product_skus: value.covered_product_skus,
      territory_codes: value.territory_codes,
      exclusivity: value.exclusivity,
      effective_date: value.effective_date,
      expiration_date: blankToNull(value.expiration_date),
      royalty_basis: value.royalty_basis,
      tier_mode: value.tier_mode,
      royalty_rate_tiers: this.tierValues(),
      deductible_items_config: value.deductible,
      billing_frequency: value.billing_frequency,
      minimum_guarantee_amount: guarantee,
      minimum_guarantee_period: guarantee ? value.minimum_guarantee_period : null,
      upfront_advance_amount: numberOrNull(value.upfront_advance_amount),
      withholding_tax_regime: value.withholding_tax_regime,
      withholding_tax_rate:
        value.withholding_tax_regime === 'CUSTOM' ? numberOrNull(value.withholding_tax_rate) : null,
      currency: value.currency,
    };
  }

  async save(): Promise<void> {
    if (!this.isValid()) {
      return;
    }
    this.saving.set(true);
    const id = this.agreementId();
    const result = await this.feedback.attempt(
      id === null
        ? this.api.createAgreement(this.payload())
        : this.api.updateAgreement(id, this.payload()),
      'intellectualProperty.message.agreementSaved',
    );
    this.saving.set(false);
    if (result.data) {
      this.changed.emit();
      this.closed.emit();
    }
  }
}
