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
import { ESG_ENTRY_ACTIVITY_UNITS, EsgApiService, EsgCalculationMethod, EsgEntryRequest, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { apiErrorText } from '../sustainability.util';
import { todayIsoDate } from './esg-cockpit.util';

const METHODS: readonly EsgCalculationMethod[] = ['ActivityBased', 'LocationBased', 'MarketBased', 'SpendBased', 'DistanceBased'];
const REGIONS: readonly string[] = ['IT', 'CH', 'EU', 'GLOBAL'];

/** Adds a manual carbon emission entry to an open reporting period: CO2e is the quantity times the emission factor. */
@Component({
  selector: 'app-emission-entry-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslatePipe, NzButtonModule, NzFormModule, NzInputModule, NzModalModule, NzSelectModule, NzSwitchModule],
  template: `
    <nz-modal [nzVisible]="visible()" [nzTitle]="'ESG_COCKPIT.ENTRY_TITLE' | translate" [nzWidth]="720" (nzOnCancel)="closed.emit()">
      <ng-container *nzModalContent>
        <form nz-form [formGroup]="form" nzLayout="vertical">
          <div class="grid">
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'ESG_COCKPIT.ENTRY_ACTIVITY' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="activity_type" nzShowSearch>
                  @for (type of activityTypes; track type) {
                    <nz-option [nzValue]="type" [nzLabel]="'ESG_COCKPIT.ACTIVITY_' + type.toUpperCase() | translate"></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'ESG_COCKPIT.ENTRY_DATE' | translate }}</nz-form-label>
              <nz-form-control><input nz-input type="date" formControlName="activity_date" [min]="periodStart()" [max]="periodEnd()" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'ESG_COCKPIT.ENTRY_QUANTITY' | translate }}</nz-form-label>
              <nz-form-control><input nz-input type="number" min="0" step="any" formControlName="quantity" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label nzRequired>{{ 'ESG_COCKPIT.ENTRY_UNIT' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="unit">
                  @for (unit of units(); track unit) {
                    <nz-option [nzValue]="unit" [nzLabel]="unit"></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'ESG_COCKPIT.ENTRY_REGION' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="region">
                  @for (region of regions; track region) {
                    <nz-option [nzValue]="region" [nzLabel]="region"></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'ESG_COCKPIT.ENTRY_METHOD' | translate }}</nz-form-label>
              <nz-form-control>
                <nz-select formControlName="calculation_method" nzAllowClear>
                  @for (method of methods; track method) {
                    <nz-option [nzValue]="method" [nzLabel]="'ESG_COCKPIT.METHOD_' + method.toUpperCase() | translate"></nz-option>
                  }
                </nz-select>
              </nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'ESG_COCKPIT.ENTRY_DOCUMENT' | translate }}</nz-form-label>
              <nz-form-control><input nz-input formControlName="source_document_number" maxlength="120" /></nz-form-control>
            </nz-form-item>
            <nz-form-item>
              <nz-form-label>{{ 'ESG_COCKPIT.ENTRY_SITE' | translate }}</nz-form-label>
              <nz-form-control><input nz-input formControlName="site" maxlength="120" /></nz-form-control>
            </nz-form-item>
            @if (isScope2()) {
              <nz-form-item>
                <nz-form-label>{{ 'ESG_COCKPIT.ENTRY_MARKET_FACTOR' | translate }}</nz-form-label>
                <nz-form-control><input nz-input type="number" min="0" step="any" formControlName="market_factor" /></nz-form-control>
              </nz-form-item>
              <nz-form-item>
                <nz-form-label>{{ 'ESG_COCKPIT.ENTRY_RENEWABLE' | translate }}</nz-form-label>
                <nz-form-control><nz-switch formControlName="renewable_certificate"></nz-switch></nz-form-control>
              </nz-form-item>
            }
          </div>
          <nz-form-item>
            <nz-form-label>{{ 'ESG_COCKPIT.ENTRY_NOTES' | translate }}</nz-form-label>
            <nz-form-control><textarea nz-input rows="2" formControlName="notes" maxlength="2000"></textarea></nz-form-control>
          </nz-form-item>
        </form>
      </ng-container>
      <ng-container *nzModalFooter>
        <button nz-button (click)="closed.emit()">{{ 'ESG_COCKPIT.CANCEL' | translate }}</button>
        <button nz-button nzType="primary" data-testid="entry-save" [nzLoading]="saving()" [disabled]="form.invalid" (click)="save()">
          {{ 'ESG_COCKPIT.SAVE' | translate }}
        </button>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 0 16px;
    }
  `,
})
export class EmissionEntryModalComponent {
  private readonly api = inject(EsgApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly fb = inject(NonNullableFormBuilder);

  readonly visible = input.required<boolean>();
  readonly periodId = input.required<string | null>();
  readonly periodStart = input<string>('');
  readonly periodEnd = input<string>('');
  readonly closed = output<void>();
  readonly saved = output<void>();

  readonly activityTypes = Object.keys(ESG_ENTRY_ACTIVITY_UNITS);
  readonly methods = METHODS;
  readonly regions = REGIONS;
  readonly saving = signal(false);

  readonly form = this.fb.group({
    activity_type: ['natural_gas', [Validators.required]],
    activity_date: ['', [Validators.required]],
    quantity: ['', [Validators.required, Validators.min(0.0001)]],
    unit: ['kWh', [Validators.required]],
    region: ['EU'],
    calculation_method: [null as EsgCalculationMethod | null],
    source_document_number: [''],
    site: [''],
    market_factor: [''],
    renewable_certificate: [false],
    notes: [''],
  });

  private readonly activity = toSignal(this.form.controls.activity_type.valueChanges, { initialValue: this.form.controls.activity_type.value });

  readonly units = computed(() => ESG_ENTRY_ACTIVITY_UNITS[this.activity()] ?? []);
  readonly isScope2 = computed(() => this.activity() === 'electricity_grid' || this.activity() === 'district_heating');

  constructor() {
    // The unit follows the activity: a unit the activity is not measured in falls back to its first one.
    effect(() => {
      const units = this.units();
      untracked(() => {
        if (units.length > 0 && !units.includes(this.form.controls.unit.value)) {
          this.form.controls.unit.setValue(units[0]);
        }
      });
    });

    // Every time the dialog opens it starts from an empty entry dated inside the period.
    effect(() => {
      if (!this.visible()) {
        return;
      }
      const start = this.periodStart();
      const end = this.periodEnd();
      untracked(() => {
        const today = todayIsoDate();
        this.form.reset({
          activity_type: 'natural_gas',
          activity_date: today >= start && today <= end ? today : end,
          quantity: '',
          unit: 'kWh',
          region: 'EU',
          calculation_method: null,
          source_document_number: '',
          site: '',
          market_factor: '',
          renewable_certificate: false,
          notes: '',
        });
      });
    });
  }

  save(): void {
    const id = this.periodId();
    if (id === null || this.form.invalid) {
      return;
    }

    const value = this.form.getRawValue();
    const scope2 = this.isScope2();
    const payload: EsgEntryRequest = {
      activity_type: value.activity_type,
      activity_date: value.activity_date,
      quantity: String(value.quantity),
      unit: value.unit,
      region: value.region === '' ? null : value.region,
      calculation_method: value.calculation_method,
      renewable_certificate: scope2 && value.renewable_certificate,
      market_factor: scope2 && value.market_factor !== '' ? String(value.market_factor) : null,
      source_document_number: value.source_document_number === '' ? null : value.source_document_number,
      site: value.site === '' ? null : value.site,
      notes: value.notes === '' ? null : value.notes,
    };

    this.saving.set(true);
    this.api.createEntry(id, payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.message.success(this.translate.instant('ESG_COCKPIT.ENTRY_SAVED'));
        this.saved.emit();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.message.error(apiErrorText(error) ?? this.translate.instant('ESG_COCKPIT.ACTION_ERROR'));
      },
    });
  }
}
