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
  FormArray,
  FormControl,
  FormGroup,
  FormsModule,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCheckboxModule } from 'ng-zorro-antd/checkbox';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import {
  BRANCH_CURRENCIES,
  BranchCurrency,
  CompanyBranch,
  GeoPriceList,
  GeoPriceListPayload,
  SURCHARGE_TYPES,
  SurchargeType,
} from '@core';
import { TranslatePipe } from '@shared';
import {
  MultiBranchBasePriceListSelectComponent,
  MultiBranchProductSelectComponent,
} from './multi-branch.selects.component';
import { adjustedPrice, emptyZones, sortedTiers, splitCodes } from './multi-branch.util';

/**
 * Editor of a geographic price list: zones (countries, cantons, regions, provinces, emitting branches), markup / discount, transport surcharge rules (fixed,
 * percentage or per weight tier), validity and the grid of the item overrides, which is edited in place.
 */
@Component({
  selector: 'app-multi-branch-price-list-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MultiBranchBasePriceListSelectComponent,
    MultiBranchProductSelectComponent,
    NzButtonModule,
    NzCheckboxModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="mb-form" data-test="price-list-form">
      <section>
        <h4>{{ 'BRANCH.UI.section_general' | translate }}</h4>
        <div class="grid">
          <label class="field">
            <span>{{ 'BRANCH.UI.f_code' | translate }}</span>
            <input nz-input formControlName="code" data-test="f-code" />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_name' | translate }}</span>
            <input nz-input formControlName="name" data-test="f-name" />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_currency' | translate }}</span>
            <nz-select formControlName="currency_code" data-test="f-currency">
              @for (currency of currencies; track currency) {
                <nz-option [nzValue]="currency" [nzLabel]="currency"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_base_price_list' | translate }}</span>
            <app-mb-base-price-list-select
              [value]="form.controls.base_price_list_id.value || null"
              (valueChange)="form.controls.base_price_list_id.setValue($event ?? '')"
              testId="f-base-list"
            />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_priority' | translate }}</span>
            <nz-input-number
              formControlName="priority"
              [nzMin]="0"
              data-test="f-priority"
            ></nz-input-number>
            <small class="hint">{{ 'BRANCH.UI.hint_priority' | translate }}</small>
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_valid_from' | translate }}</span>
            <input nz-input type="date" formControlName="valid_from" data-test="f-valid-from" />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_valid_to' | translate }}</span>
            <input nz-input type="date" formControlName="valid_to" data-test="f-valid-to" />
          </label>
        </div>
        <label nz-checkbox for="mb-price-list-active" nzId="mb-price-list-active" formControlName="is_active">{{
          'BRANCH.UI.f_is_active' | translate
        }}</label>
      </section>

      <section>
        <h4>{{ 'BRANCH.UI.section_zones' | translate }}</h4>
        <p class="hint">{{ 'BRANCH.UI.hint_zones' | translate }}</p>
        <div class="grid" formGroupName="zones">
          <label class="field">
            <span>{{ 'BRANCH.UI.f_zone_countries' | translate }}</span>
            <input nz-input formControlName="countries" data-test="f-zone-countries" />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_zone_cantons' | translate }}</span>
            <input nz-input formControlName="cantons" data-test="f-zone-cantons" />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_zone_regions' | translate }}</span>
            <input nz-input formControlName="regions" data-test="f-zone-regions" />
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_zone_provinces' | translate }}</span>
            <input nz-input formControlName="provinces" data-test="f-zone-provinces" />
          </label>
          <label class="field wide">
            <span>{{ 'BRANCH.UI.f_zone_branches' | translate }}</span>
            <nz-select nzMode="multiple" formControlName="branch_ids" data-test="f-zone-branches">
              @for (branch of branches(); track branch.id) {
                <nz-option
                  [nzValue]="branch.id"
                  [nzLabel]="branch.branch_code + ' · ' + branch.name"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>
      </section>

      <section>
        <h4>{{ 'BRANCH.UI.section_pricing' | translate }}</h4>
        <div class="grid">
          <label class="field">
            <span>{{ 'BRANCH.UI.f_markup_pct' | translate }}</span>
            <nz-input-number
              formControlName="regional_markup_or_discount_pct"
              [nzMin]="-100"
              [nzMax]="1000"
              [nzStep]="0.5"
              data-test="f-markup"
            ></nz-input-number>
            <small class="hint">{{ 'BRANCH.UI.hint_markup' | translate }}</small>
          </label>
          <label class="field">
            <span>{{ 'BRANCH.UI.f_surcharge_type' | translate }}</span>
            <nz-select formControlName="transport_zone_surcharge_type" data-test="f-surcharge-type">
              @for (type of surchargeTypes; track type) {
                <nz-option
                  [nzValue]="type"
                  [nzLabel]="'BRANCH.V.SURCHARGE.' + type | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (!isTier()) {
            <label class="field">
              <span>{{
                (isPercentage() ? 'BRANCH.UI.f_surcharge_value_pct' : 'BRANCH.UI.f_surcharge_value')
                  | translate
              }}</span>
              <nz-input-number
                formControlName="transport_zone_surcharge_value"
                [nzMin]="0"
                [nzMax]="isPercentage() ? 100 : 1000000"
                data-test="f-surcharge-value"
              ></nz-input-number>
            </label>
          }
        </div>

        @if (isTier()) {
          <div class="tiers" data-test="weight-tiers">
            <h5>{{ 'BRANCH.UI.weight_tiers' | translate }}</h5>
            <p class="hint">{{ 'BRANCH.UI.hint_weight_tiers' | translate }}</p>
            <div formArrayName="tiers">
              @for (tier of tiers.controls; track tier; let index = $index) {
                <div class="tier-row" [formGroupName]="index">
                  <nz-input-number
                    formControlName="up_to_kg"
                    [nzMin]="0"
                    [nzPlaceHolder]="'BRANCH.UI.f_tier_up_to' | translate"
                    [attr.data-test]="'tier-up-to-' + index"
                  ></nz-input-number>
                  <nz-input-number
                    formControlName="amount"
                    [nzMin]="0"
                    [nzPlaceHolder]="'BRANCH.UI.f_tier_amount' | translate"
                    [attr.data-test]="'tier-amount-' + index"
                  ></nz-input-number>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    (click)="removeTier(index)"
                    [attr.data-test]="'tier-remove-' + index"
                  >
                    {{ 'BRANCH.UI.remove' | translate }}
                  </button>
                </div>
              }
            </div>
            <button nz-button nzSize="small" type="button" data-test="tier-add" (click)="addTier()">
              {{ 'BRANCH.UI.add_tier' | translate }}
            </button>
          </div>
        }
      </section>

      <section>
        <h4>{{ 'BRANCH.UI.section_overrides' | translate }}</h4>
        <p class="hint">{{ 'BRANCH.UI.hint_overrides' | translate }}</p>
        <nz-table
          #grid
          [nzData]="overrides()"
          [nzShowPagination]="false"
          nzSize="small"
          data-test="overrides-grid"
        >
          <thead>
            <tr>
              <th>{{ 'BRANCH.UI.c_product' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_override_price' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_min_quantity' | translate }}</th>
              <th>{{ 'BRANCH.UI.c_price_preview' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of grid.data; track $index; let index = $index) {
              <tr [attr.data-test]="'override-row-' + index">
                <td>
                  <app-mb-product-select
                    [value]="row.product_id || null"
                    (valueChange)="patchOverride(index, { product_id: $event ?? '' })"
                    [testId]="'override-product-' + index"
                  />
                </td>
                <td>
                  <nz-input-number
                    [ngModel]="row.override_unit_price"
                    (ngModelChange)="patchOverride(index, { override_unit_price: $event ?? 0 })"
                    [ngModelOptions]="{ standalone: true }"
                    [nzMin]="0"
                    [nzStep]="0.01"
                    [attr.data-test]="'override-price-' + index"
                  ></nz-input-number>
                </td>
                <td>
                  <nz-input-number
                    [ngModel]="row.min_quantity"
                    (ngModelChange)="patchOverride(index, { min_quantity: $event ?? 1 })"
                    [ngModelOptions]="{ standalone: true }"
                    [nzMin]="0.001"
                    [attr.data-test]="'override-min-' + index"
                  ></nz-input-number>
                </td>
                <td>{{ row.override_unit_price }} {{ form.controls.currency_code.value }}</td>
                <td>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    type="button"
                    (click)="removeOverride(index)"
                    [attr.data-test]="'override-remove-' + index"
                  >
                    {{ 'BRANCH.UI.remove' | translate }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="5">{{ 'BRANCH.UI.no_overrides' | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
        <button nz-button type="button" data-test="override-add" (click)="addOverride()">
          {{ 'BRANCH.UI.add_override' | translate }}
        </button>
        <p class="hint" data-test="markup-example">
          {{ 'BRANCH.UI.markup_example' | translate }}: 100.00 → {{ markupExample() }}
        </p>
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
          [disabled]="form.invalid || saving() || !overridesValid() || tiersMissing()"
          data-test="save"
        >
          {{ 'BRANCH.UI.save' | translate }}
        </button>
      </div>
    </form>
  `,
  styleUrl: './multi-branch.scss',
})
export class MultiBranchPriceListEditorComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly priceList = input<GeoPriceList | null>(null);
  readonly branches = input<readonly CompanyBranch[]>([]);
  readonly saving = input(false);
  readonly serverError = input<string | null>(null);
  readonly saved = output<GeoPriceListPayload>();
  readonly cancelled = output<void>();

  protected readonly currencies = BRANCH_CURRENCIES;
  protected readonly surchargeTypes = SURCHARGE_TYPES;
  protected readonly overrides = signal<
    { product_id: string; override_unit_price: number; min_quantity: number }[]
  >([]);

  readonly form = this.fb.group({
    code: [
      '',
      [Validators.required, Validators.maxLength(30), Validators.pattern(/^[A-Za-z0-9._-]+$/)],
    ],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    currency_code: ['CHF' as BranchCurrency, Validators.required],
    base_price_list_id: [''],
    priority: [100, [Validators.required, Validators.min(0)]],
    valid_from: [''],
    valid_to: [''],
    is_active: [true],
    regional_markup_or_discount_pct: [
      0,
      [Validators.required, Validators.min(-100), Validators.max(1000)],
    ],
    transport_zone_surcharge_type: ['Fixed' as SurchargeType, Validators.required],
    transport_zone_surcharge_value: [0, [Validators.min(0)]],
    zones: this.fb.group({
      countries: [''],
      cantons: [''],
      regions: [''],
      provinces: [''],
      branch_ids: [[] as string[]],
    }),
    tiers: this.fb.array<
      FormGroup<{ up_to_kg: FormControl<number | null>; amount: FormControl<number> }>
    >([]),
  });

  private readonly surchargeType = signal<SurchargeType>('Fixed');
  private readonly markup = signal(0);
  protected readonly isTier = computed(() => this.surchargeType() === 'PerWeightTier');
  protected readonly isPercentage = computed(() => this.surchargeType() === 'Percentage');
  protected readonly markupExample = computed(() => adjustedPrice(100, this.markup()).toFixed(2));
  protected readonly overridesValid = computed(() =>
    this.overrides().every(
      (row) => row.product_id !== '' && row.override_unit_price >= 0 && row.min_quantity > 0,
    ),
  );

  protected get tiers(): FormArray {
    return this.form.controls.tiers;
  }

  constructor() {
    this.form.controls.transport_zone_surcharge_type.valueChanges.subscribe((value) =>
      this.surchargeType.set(value),
    );
    this.form.controls.regional_markup_or_discount_pct.valueChanges.subscribe((value) =>
      this.markup.set(Number(value) || 0),
    );

    effect(() => {
      const list = this.priceList();
      this.form.reset();
      this.tiers.clear();
      this.overrides.set([]);

      if (list) {
        this.form.patchValue({
          code: list.code,
          name: list.name,
          currency_code: list.currency_code,
          base_price_list_id: list.base_price_list_id ?? '',
          priority: list.priority,
          valid_from: list.valid_from ?? '',
          valid_to: list.valid_to ?? '',
          is_active: list.is_active,
          regional_markup_or_discount_pct: list.regional_markup_or_discount_pct,
          transport_zone_surcharge_type: list.transport_zone_surcharge_type,
          transport_zone_surcharge_value: list.transport_zone_surcharge_value,
          zones: {
            countries: list.region_canton_or_branch_list.countries.join(', '),
            cantons: list.region_canton_or_branch_list.cantons.join(', '),
            regions: list.region_canton_or_branch_list.regions.join(', '),
            provinces: list.region_canton_or_branch_list.provinces.join(', '),
            branch_ids: list.region_canton_or_branch_list.branch_ids,
          },
        });
        for (const tier of sortedTiers(list.transport_zone_weight_tiers ?? [])) {
          this.addTier(tier.up_to_kg, tier.amount);
        }
        this.overrides.set(
          (list.overrides ?? []).map((row) => ({
            product_id: row.product_id,
            override_unit_price: row.override_unit_price,
            min_quantity: row.min_quantity,
          })),
        );
      }
      this.surchargeType.set(this.form.controls.transport_zone_surcharge_type.value);
      this.markup.set(this.form.controls.regional_markup_or_discount_pct.value);
    });
  }

  protected tiersMissing(): boolean {
    return this.isTier() && this.tiers.length === 0;
  }

  protected addTier(upTo: number | null = null, amount = 0): void {
    this.tiers.push(
      this.fb.group({
        up_to_kg: new FormControl<number | null>(upTo),
        amount: this.fb.control(amount, Validators.min(0)),
      }),
    );
  }

  protected removeTier(index: number): void {
    this.tiers.removeAt(index);
  }

  protected addOverride(): void {
    this.overrides.update((rows) => [
      ...rows,
      { product_id: '', override_unit_price: 0, min_quantity: 1 },
    ]);
  }

  protected removeOverride(index: number): void {
    this.overrides.update((rows) => rows.filter((_, position) => position !== index));
  }

  protected patchOverride(
    index: number,
    change: Partial<{ product_id: string; override_unit_price: number; min_quantity: number }>,
  ): void {
    this.overrides.update((rows) =>
      rows.map((row, position) => (position === index ? { ...row, ...change } : row)),
    );
  }

  /** Payload of the form: zones as lists, tiers only for the per weight tier surcharge, the overrides of the grid. */
  buildPayload(): GeoPriceListPayload {
    const value = this.form.getRawValue();
    const zones = emptyZones();
    zones.countries = splitCodes(value.zones.countries).map((code) => code.toUpperCase());
    zones.cantons = splitCodes(value.zones.cantons).map((code) => code.toUpperCase());
    zones.regions = splitCodes(value.zones.regions);
    zones.provinces = splitCodes(value.zones.provinces).map((code) => code.toUpperCase());
    zones.branch_ids = value.zones.branch_ids;

    return {
      code: value.code,
      name: value.name,
      currency_code: value.currency_code,
      base_price_list_id: value.base_price_list_id || null,
      region_canton_or_branch_list: zones,
      regional_markup_or_discount_pct: value.regional_markup_or_discount_pct,
      transport_zone_surcharge_type: value.transport_zone_surcharge_type,
      transport_zone_surcharge_value:
        value.transport_zone_surcharge_type === 'PerWeightTier'
          ? 0
          : value.transport_zone_surcharge_value,
      transport_zone_weight_tiers:
        value.transport_zone_surcharge_type === 'PerWeightTier'
          ? sortedTiers(
              value.tiers.map((tier) => ({ up_to_kg: tier.up_to_kg, amount: tier.amount })),
            )
          : [],
      priority: value.priority,
      valid_from: value.valid_from || null,
      valid_to: value.valid_to || null,
      is_active: value.is_active,
      overrides: this.overrides(),
    };
  }

  protected submit(): void {
    if (this.form.invalid || !this.overridesValid() || this.tiersMissing()) {
      return;
    }
    this.saved.emit(this.buildPayload());
  }
}
