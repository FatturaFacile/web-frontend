import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzFormModule } from 'ng-zorro-antd/form';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { EsgApiService, EsgUtilityBillRequest, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { apiErrorText } from '../sustainability.util';

type EnergyType = EsgUtilityBillRequest['energy_type'];
type BillUnit = EsgUtilityBillRequest['unit'];

/** Units a bill of each energy is expressed in (Smc is the standard cubic metre of gas). */
export const UTILITY_BILL_UNITS: Readonly<Record<EnergyType, readonly BillUnit[]>> = {
  electricity: ['kWh'],
  natural_gas: ['Smc', 'kWh'],
  district_heating: ['kWh'],
  heating_oil: ['l'],
  lpg: ['kg', 'l'],
};

const ENERGY_TYPES: readonly EnergyType[] = ['electricity', 'natural_gas', 'district_heating', 'heating_oil', 'lpg'];

/** Imports the metadata of an OCR-read utility bill (consumption, billing period, POD/PDR, green tariff, guarantee of origin). */
@Component({
  selector: 'app-utility-bill-import-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslatePipe, NzButtonModule, NzFormModule, NzInputModule, NzModalModule, NzSelectModule, NzSwitchModule],
  template: `
    <nz-modal [nzVisible]="visible()" [nzTitle]="'ESG_COCKPIT.BILL_TITLE' | translate" [nzWidth]="720" (nzOnCancel)="closed.emit()">
      <ng-container *nzModalContent>
        <p class="hint">{{ 'ESG_COCKPIT.BILL_HINT' | translate }}</p>
        <form nz-form [formGroup]="form" nzLayout="vertical">
          <div class="grid">
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'ESG_COCKPIT.BILL_SUPPLIER' | translate }}</nz-form-label>
              <nz-form-control><input nz-input formControlName="supplier_name" maxlength="190" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'ESG_COCKPIT.BILL_NUMBER' | translate }}</nz-form-label>
              <nz-form-control><input nz-input formControlName="document_number" maxlength="120" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'ESG_COCKPIT.BILL_ENERGY' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="energy_type">
                  @for (type of energyTypes; track type) {
                    <nz-option [nzValue]="type" [nzLabel]="'ESG_COCKPIT.ENERGY_' + type.toUpperCase() | translate"></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ meterLabelKey() | translate }}</nz-form-label>
              <nz-form-control><input nz-input formControlName="meter_id" maxlength="40" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'ESG_COCKPIT.BILL_PERIOD_START' | translate }}</nz-form-label>
              <nz-form-control><input nz-input type="date" formControlName="billing_period_start" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'ESG_COCKPIT.BILL_PERIOD_END' | translate }}</nz-form-label>
              <nz-form-control><input nz-input type="date" formControlName="billing_period_end" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'ESG_COCKPIT.BILL_QUANTITY' | translate }}</nz-form-label>
              <nz-form-control><input nz-input type="number" min="0" step="any" formControlName="quantity" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'ESG_COCKPIT.BILL_UNIT' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="unit">
                  @for (unit of units(); track unit) {
                    <nz-option [nzValue]="unit" [nzLabel]="unit"></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'ESG_COCKPIT.BILL_OCR_CONFIDENCE' | translate }}</nz-form-label>
              <nz-form-control><input nz-input type="number" min="0" max="100" step="any" formControlName="ocr_confidence" /></nz-form-control>
            </nz-form-item>
            @if (isElectric()) {
              <nz-form-item>
                <nz-form-label>{{ 'ESG_COCKPIT.BILL_SUPPLIER_FACTOR' | translate }}</nz-form-label>
                <nz-form-control><input nz-input type="number" min="0" step="any" formControlName="supplier_emission_factor" /></nz-form-control>
              </nz-form-item>
            }
          </div>
          @if (isElectric()) {
            <div class="switches">
              <label><nz-switch formControlName="green_tariff"></nz-switch> {{ 'ESG_COCKPIT.BILL_GREEN_TARIFF' | translate }}</label>
              <label><nz-switch formControlName="guarantee_of_origin"></nz-switch> {{ 'ESG_COCKPIT.BILL_GUARANTEE_OF_ORIGIN' | translate }}</label>
            </div>
          }
        </form>
      </ng-container>
      <ng-container *nzModalFooter>
        <button nz-button (click)="closed.emit()">{{ 'ESG_COCKPIT.CANCEL' | translate }}</button>
        <button nz-button nzType="primary" data-testid="bill-import" [nzLoading]="saving()" [disabled]="form.invalid" (click)="save()">
          {{ 'ESG_COCKPIT.BILL_IMPORT' | translate }}
        </button>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .hint {
      color: var(--text-secondary);
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0 16px;
    }

    .switches {
      display: flex;
      flex-wrap: wrap;
      gap: 24px;
    }
  `,
})
export class UtilityBillImportModalComponent {
  private readonly api = inject(EsgApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly visible = input.required<boolean>();
  readonly periodId = input.required<string | null>();
  readonly periodStart = input<string>('');
  readonly periodEnd = input<string>('');
  readonly closed = output<void>();
  readonly imported = output<void>();

  readonly energyTypes = ENERGY_TYPES;
  readonly saving = signal(false);

  readonly form = this.fb.group({
    supplier_name: ['', [Validators.required, Validators.maxLength(190)]],
    document_number: [''],
    meter_id: [''],
    energy_type: ['electricity' as EnergyType, [Validators.required]],
    billing_period_start: ['', [Validators.required]],
    billing_period_end: ['', [Validators.required]],
    quantity: ['', [Validators.required, Validators.min(0.0001)]],
    unit: ['kWh' as BillUnit, [Validators.required]],
    ocr_confidence: [''],
    supplier_emission_factor: [''],
    green_tariff: [false],
    guarantee_of_origin: [false],
  });

  private readonly energy = toSignal(this.form.controls.energy_type.valueChanges, { initialValue: this.form.controls.energy_type.value });

  readonly units = computed(() => UTILITY_BILL_UNITS[this.energy()]);
  readonly isElectric = computed(() => this.energy() === 'electricity' || this.energy() === 'district_heating');
  readonly meterLabelKey = computed(() => {
    const energy = this.energy();
    return energy === 'electricity' ? 'ESG_COCKPIT.BILL_POD' : energy === 'natural_gas' ? 'ESG_COCKPIT.BILL_PDR' : 'ESG_COCKPIT.BILL_METER';
  });

  constructor() {
    // The unit follows the energy: a unit the energy is not billed in falls back to its first one.
    effect(() => {
      const units = this.units();
      untracked(() => {
        if (!units.includes(this.form.controls.unit.value)) {
          this.form.controls.unit.setValue(units[0]);
        }
      });
    });

    // Every time the dialog opens it starts from an empty bill dated inside the period.
    effect(() => {
      if (!this.visible()) {
        return;
      }
      const end = this.periodEnd();
      untracked(() =>
        this.form.reset({
          supplier_name: '',
          document_number: '',
          meter_id: '',
          energy_type: 'electricity',
          billing_period_start: this.periodStart(),
          billing_period_end: end,
          quantity: '',
          unit: 'kWh',
          ocr_confidence: '',
          supplier_emission_factor: '',
          green_tariff: false,
          guarantee_of_origin: false,
        }),
      );
    });
  }

  save(): void {
    const id = this.periodId();
    if (id === null || this.form.invalid) {
      return;
    }

    const value = this.form.getRawValue();
    const electric = this.isElectric();
    const payload: EsgUtilityBillRequest = {
      supplier_name: value.supplier_name,
      document_number: value.document_number === '' ? null : value.document_number,
      meter_id: value.meter_id === '' ? null : value.meter_id,
      billing_period_start: value.billing_period_start,
      billing_period_end: value.billing_period_end,
      energy_type: value.energy_type,
      quantity: String(value.quantity),
      unit: value.unit,
      green_tariff: electric && value.green_tariff,
      guarantee_of_origin: electric && value.guarantee_of_origin,
      supplier_emission_factor: electric && value.supplier_emission_factor !== '' ? String(value.supplier_emission_factor) : null,
      ocr_confidence: value.ocr_confidence === '' ? null : String(value.ocr_confidence),
    };

    this.saving.set(true);
    this.api.importUtilityBill(id, payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.message.success(this.translate.instant('ESG_COCKPIT.BILL_IMPORTED'));
        this.imported.emit();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.message.error(apiErrorText(error) ?? this.translate.instant('ESG_COCKPIT.ACTION_ERROR'));
      },
    });
  }
}
