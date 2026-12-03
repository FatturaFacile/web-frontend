import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, output } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { GR_PV_TIERS, GrDossier, GrDossierPayload, GrPvTier, GrSimulation } from '@core';
import { TranslatePipe } from '@shared';
import { blankToNull, enumKey, numberOrNull } from './grants.util';

/**
 * Transizione 5.0 calculator: the energy reduction of the facility and of the process, the investment and the ENEA photovoltaic tier go to the API
 * (Art. 38 D.L. 19/2024 brackets) and the result shows the class, the PV bonus, the credit by bracket and the F24 quotas. Used by the simulator page
 * and by the dossier page, where the same figures are saved.
 */
@Component({
  selector: 'app-grants-calculator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DecimalPipe,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  styleUrl: './grants.scss',
  template: `
    <form
      [formGroup]="form"
      class="form-grid"
      data-test="calculator-form"
      (ngSubmit)="simulate.emit(payload())"
    >
      <div class="field">
        <label for="gc-invest">{{ 'GRANTS.FIELD.investment_amount' | translate }}</label>
        <nz-input-number
          id="gc-invest"
          formControlName="investment_amount"
          [nzMin]="0"
          [nzStep]="1000"
        ></nz-input-number>
      </div>
      <div class="field">
        <label for="gc-facility">{{
          'GRANTS.FIELD.energy_reduction_facility_pct' | translate
        }}</label>
        <nz-input-number
          id="gc-facility"
          formControlName="energy_reduction_facility_pct"
          [nzMin]="0"
          [nzMax]="100"
          [nzStep]="0.5"
        ></nz-input-number>
        <span class="hint">{{ 'GRANTS.CALC.facilityHint' | translate }}</span>
      </div>
      <div class="field">
        <label for="gc-process">{{
          'GRANTS.FIELD.energy_reduction_process_pct' | translate
        }}</label>
        <nz-input-number
          id="gc-process"
          formControlName="energy_reduction_process_pct"
          [nzMin]="0"
          [nzMax]="100"
          [nzStep]="0.5"
        ></nz-input-number>
        <span class="hint">{{ 'GRANTS.CALC.processHint' | translate }}</span>
      </div>
      <div class="field">
        <label for="gc-tep">{{ 'GRANTS.FIELD.energy_savings_tep' | translate }}</label>
        <nz-input-number
          id="gc-tep"
          formControlName="energy_savings_tep"
          [nzMin]="0"
          [nzStep]="0.1"
        ></nz-input-number>
      </div>
      <div class="field">
        <label for="gc-pv-cost">{{ 'GRANTS.FIELD.pv_investment_amount' | translate }}</label>
        <nz-input-number
          id="gc-pv-cost"
          formControlName="pv_investment_amount"
          [nzMin]="0"
          [nzStep]="1000"
        ></nz-input-number>
      </div>
      <div class="field">
        <label for="gc-pv-tier">{{
          'GRANTS.FIELD.pv_module_enea_registry_tier' | translate
        }}</label>
        <nz-select id="gc-pv-tier" formControlName="pv_module_enea_registry_tier">
          @for (tier of pvTiers; track tier) {
            <nz-option [nzValue]="tier" [nzLabel]="pvKey(tier) | translate"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="gc-asset">{{ 'GRANTS.FIELD.fixed_asset_id' | translate }}</label>
        <input nz-input id="gc-asset" formControlName="fixed_asset_id" />
      </div>
      <div class="field">
        <label for="gc-iot">{{ 'GRANTS.FIELD.iot_device_id' | translate }}</label>
        <input nz-input id="gc-iot" formControlName="iot_device_id" />
      </div>
    </form>

    <div class="toolbar">
      <button
        nz-button
        nzType="primary"
        type="button"
        data-test="simulate"
        [disabled]="form.invalid"
        (click)="simulate.emit(payload())"
      >
        {{ 'GRANTS.CALC.simulate' | translate }}
      </button>
      @if (canSave()) {
        <button
          nz-button
          type="button"
          data-test="save-dossier"
          [disabled]="form.invalid"
          (click)="save.emit(payload())"
        >
          {{ 'GRANTS.ACTION.save' | translate }}
        </button>
      }
    </div>

    @if (simulation(); as result) {
      <div data-test="simulation">
        <p>
          <nz-tag [nzColor]="result.tier === 'none' ? 'error' : 'success'" data-test="tier">{{
            tierKey(result.tier) | translate
          }}</nz-tag>
        </p>
        <p>
          {{ 'GRANTS.CALC.pvBonus' | translate }}:
          <strong>{{ result.pv_bonus_amount | currency: 'EUR' : 'symbol' : '1.2-2' }}</strong> ·
          {{ 'GRANTS.CALC.basis' | translate }}:
          <strong>{{ result.eligible_basis | currency: 'EUR' : 'symbol' : '1.2-2' }}</strong> ·
          {{ 'GRANTS.CALC.credit' | translate }}:
          <strong data-test="credit">{{
            result.credit_amount | currency: 'EUR' : 'symbol' : '1.2-2'
          }}</strong>
          ({{ result.credit_rate_pct | number: '1.2-2' }}%)
        </p>

        <nz-table #brackets nzSize="small" [nzData]="result.brackets" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'GRANTS.CALC.bracket' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.CALC.amountInBracket' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.CALC.rate' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.CALC.bracketCredit' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of brackets.data; track row.upper_limit) {
              <tr>
                <td>≤ {{ row.upper_limit | number: '1.0-0' }}</td>
                <td class="numeric">{{ row.amount | currency: 'EUR' : 'symbol' : '1.2-2' }}</td>
                <td class="numeric">{{ row.rate_pct | number: '1.0-0' }}%</td>
                <td class="numeric">{{ row.credit | currency: 'EUR' : 'symbol' : '1.2-2' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        <h4 class="section-title">{{ 'GRANTS.CALC.quotas' | translate }}</h4>
        <nz-table #quotas nzSize="small" [nzData]="result.quotas" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'GRANTS.COL.installment' | translate }}</th>
              <th>{{ 'GRANTS.COL.year' | translate }}</th>
              <th class="numeric">{{ 'GRANTS.COL.quota' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of quotas.data; track row.installment_number) {
              <tr>
                <td>{{ row.installment_number }}</td>
                <td>{{ row.installment_year }}</td>
                <td class="numeric">{{ row.amount | currency: 'EUR' : 'symbol' : '1.2-2' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </div>
    }
  `,
})
export class GrantsCalculatorComponent {
  private readonly fb = inject(NonNullableFormBuilder);

  readonly initial = input<GrDossier | null>(null);
  readonly simulation = input<GrSimulation | null>(null);
  readonly canSave = input(false);

  readonly simulate = output<GrDossierPayload>();
  readonly save = output<GrDossierPayload>();

  protected readonly pvTiers = GR_PV_TIERS;

  protected readonly form = this.fb.group({
    investment_amount: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(0),
    ]),
    energy_reduction_facility_pct: this.fb.control<number | null>(null),
    energy_reduction_process_pct: this.fb.control<number | null>(null),
    energy_savings_tep: this.fb.control<number | null>(null),
    pv_investment_amount: this.fb.control<number | null>(null),
    pv_module_enea_registry_tier: this.fb.control<GrPvTier>('none'),
    fixed_asset_id: [''],
    iot_device_id: [''],
  });

  constructor() {
    effect(() => {
      const dossier = this.initial();
      if (dossier) {
        this.form.patchValue({
          investment_amount: dossier.investment_amount,
          energy_reduction_facility_pct: dossier.energy_reduction_facility_pct,
          energy_reduction_process_pct: dossier.energy_reduction_process_pct,
          energy_savings_tep: dossier.energy_savings_tep,
          pv_investment_amount: dossier.pv_investment_amount,
          pv_module_enea_registry_tier: dossier.pv_module_enea_registry_tier,
          fixed_asset_id: dossier.fixed_asset_id ?? '',
          iot_device_id: dossier.iot_device_id ?? '',
        });
      }
    });
  }

  /** The figures of the form as the payload of the simulator and of the dossier. */
  payload(): GrDossierPayload {
    const value = this.form.getRawValue();
    return {
      fixed_asset_id: blankToNull(value.fixed_asset_id),
      iot_device_id: blankToNull(value.iot_device_id),
      investment_amount: numberOrNull(value.investment_amount) ?? 0,
      pv_investment_amount: numberOrNull(value.pv_investment_amount),
      energy_reduction_facility_pct: numberOrNull(value.energy_reduction_facility_pct),
      energy_reduction_process_pct: numberOrNull(value.energy_reduction_process_pct),
      energy_savings_tep: numberOrNull(value.energy_savings_tep),
      pv_module_enea_registry_tier: value.pv_module_enea_registry_tier,
    };
  }

  protected pvKey(tier: GrPvTier): string {
    return enumKey('PV_TIER', tier);
  }

  protected tierKey(tier: string): string {
    return enumKey('ENERGY_TIER', tier);
  }
}
