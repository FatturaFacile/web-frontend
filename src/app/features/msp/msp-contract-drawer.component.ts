import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import {
  MSP_MULTIPLIER_MODES,
  MSP_ROLLOVER_POLICIES,
  MspBandMultipliers,
  MspContract,
  MspContractPayload,
  MspPriorityMultipliers,
} from '@core';
import { TranslatePipe } from '@shared';
import { MspCustomerSelectComponent } from './components/msp-customer-select.component';
import { MspLookupStore } from './msp.stores';
import {
  BAND_ORDER,
  blankContract,
  contractErrors,
  contractPayloadOf,
  draftOfContract,
  MspContractDraft,
  MspFeedback,
  PRIORITY_ORDER,
} from './msp.util';

/** ISO weekdays (1 = Monday) of the business-hours editor. */
export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

const INCREMENTS = [1, 5, 10, 15, 30, 60] as const;
const CURRENCIES = ['EUR', 'CHF'] as const;

/** Create and edit drawer of a service contract: pack, rounding, multiplier tables, business hours, rollover and renewal. */
@Component({
  selector: 'app-msp-contract-drawer',
  imports: [
    FormsModule,
    MspCustomerSelectComponent,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
  ],
  styleUrl: './msp.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="720"
      [nzVisible]="open()"
      [nzTitle]="(contract() === null ? 'MSP.UI.contract.new' : 'MSP.UI.contract.edit') | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (feedback(); as f) {
          <nz-alert
            class="feedback"
            data-test="contract-error"
            [nzType]="f.type"
            nzShowIcon
            [nzMessage]="f.text ?? (f.key | translate: f.params)"
          ></nz-alert>
        }
        @if (showErrors() && errors().length > 0) {
          <nz-alert
            class="feedback"
            data-test="contract-required"
            nzType="error"
            nzShowIcon
            [nzMessage]="'MSP.UI.contract.requiredFields' | translate"
          ></nz-alert>
          <ul class="error" data-test="contract-missing">
            @for (key of errors(); track key) {
              <li>{{ key | translate }}</li>
            }
          </ul>
        }

        <div class="form-grid">
          <label class="field" for="msp-contract-customer">
            <span>{{ 'MSP.UI.contract.customer' | translate }} *</span>
            <app-msp-customer-select
              inputId="msp-contract-customer"
              [disabled]="contract() !== null"
              [value]="draft().customer_id"
              (valueChange)="patch({ customer_id: $event })"
            ></app-msp-customer-select>
          </label>
          <label class="field" for="msp-contract-name">
            <span>{{ 'MSP.UI.contract.name' | translate }} *</span>
            <input
              nz-input
              id="msp-contract-name"
              data-test="contract-name"
              maxlength="200"
              [ngModel]="draft().name"
              (ngModelChange)="patch({ name: $event })"
            />
          </label>
          <label class="field" for="msp-contract-number">
            <span>{{ 'MSP.UI.contract.number' | translate }}</span>
            <input
              nz-input
              id="msp-contract-number"
              maxlength="40"
              [placeholder]="'MSP.UI.contract.numberAuto' | translate"
              [ngModel]="draft().contract_number"
              (ngModelChange)="patch({ contract_number: $event })"
            />
          </label>
          <label class="field" for="msp-contract-sla">
            <span>{{ 'MSP.UI.contract.slaMatrix' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="msp-contract-sla"
              data-test="contract-sla"
              [ngModel]="draft().sla_policy_matrix_id"
              (ngModelChange)="patch({ sla_policy_matrix_id: $event ?? null })"
            >
              @for (matrix of lookup.activeMatrices(); track matrix.id) {
                <nz-option [nzValue]="matrix.id" [nzLabel]="matrix.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-contract-starts">
            <span>{{ 'MSP.UI.contract.startsOn' | translate }} *</span>
            <input
              nz-input
              id="msp-contract-starts"
              type="date"
              [ngModel]="draft().starts_on"
              (ngModelChange)="patch({ starts_on: $event })"
            />
          </label>
          <label class="field" for="msp-contract-ends">
            <span>{{ 'MSP.UI.contract.endsOn' | translate }}</span>
            <input
              nz-input
              id="msp-contract-ends"
              type="date"
              [ngModel]="draft().ends_on"
              (ngModelChange)="patch({ ends_on: $event })"
            />
          </label>
          <label class="field" for="msp-contract-hours">
            <span>{{ 'MSP.UI.contract.purchasedHours' | translate }} *</span>
            <nz-input-number
              nzId="msp-contract-hours"
              data-test="contract-hours"
              [nzMin]="0"
              [nzStep]="5"
              [nzPrecision]="2"
              [ngModel]="draft().purchased_hours"
              (ngModelChange)="patch({ purchased_hours: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-contract-threshold">
            <span>{{ 'MSP.UI.contract.lowThreshold' | translate }}</span>
            <nz-input-number
              nzId="msp-contract-threshold"
              [nzMin]="0"
              [nzStep]="1"
              [nzPrecision]="2"
              [ngModel]="draft().min_hours_threshold"
              (ngModelChange)="patch({ min_hours_threshold: $event })"
            ></nz-input-number>
          </label>
        </div>

        <h4 class="section-title">{{ 'MSP.UI.contract.roundingTitle' | translate }}</h4>
        <div class="form-grid">
          <label class="field" for="msp-contract-increment">
            <span>{{ 'MSP.UI.contract.increment' | translate }}</span>
            <nz-select
              nzId="msp-contract-increment"
              [ngModel]="draft().increment_minutes"
              (ngModelChange)="patch({ increment_minutes: $event })"
            >
              @for (minutes of increments; track minutes) {
                <nz-option [nzValue]="minutes" [nzLabel]="minutes + ' min'"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-contract-grace">
            <span>{{ 'MSP.UI.contract.grace' | translate }}</span>
            <nz-input-number
              nzId="msp-contract-grace"
              [nzMin]="0"
              [nzMax]="59"
              [nzStep]="1"
              [ngModel]="draft().grace_minutes"
              (ngModelChange)="patch({ grace_minutes: $event ?? 0 })"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-contract-mode">
            <span>{{ 'MSP.UI.contract.multiplierMode' | translate }}</span>
            <nz-select
              nzId="msp-contract-mode"
              [ngModel]="draft().multiplier_mode"
              (ngModelChange)="patch({ multiplier_mode: $event })"
            >
              @for (mode of modes; track mode) {
                <nz-option
                  [nzValue]="mode"
                  [nzLabel]="'MSP.V.multiplier_mode.' + mode | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
        </div>

        <h4 class="section-title">{{ 'MSP.UI.contract.bandMultipliers' | translate }}</h4>
        <div class="multiplier-grid" data-test="band-multipliers">
          @for (band of bands; track band) {
            <label class="field" [for]="'msp-band-' + band">
              <span>{{ 'MSP.V.time_band.' + band | translate }}</span>
              <nz-input-number
                [nzId]="'msp-band-' + band"
                [nzMin]="0"
                [nzStep]="0.25"
                [nzPrecision]="2"
                [ngModel]="draft().band_multipliers[band]"
                (ngModelChange)="patchBand(band, $event)"
              ></nz-input-number>
            </label>
          }
        </div>

        <h4 class="section-title">{{ 'MSP.UI.contract.priorityMultipliers' | translate }}</h4>
        <div class="multiplier-grid" data-test="priority-multipliers">
          @for (priority of priorities; track priority) {
            <label class="field" [for]="'msp-priority-' + priority">
              <span>{{ 'MSP.V.priority.' + priority | translate }}</span>
              <nz-input-number
                [nzId]="'msp-priority-' + priority"
                [nzMin]="0"
                [nzStep]="0.25"
                [nzPrecision]="2"
                [ngModel]="draft().priority_multipliers[priority]"
                (ngModelChange)="patchPriority(priority, $event)"
              ></nz-input-number>
            </label>
          }
        </div>

        <h4 class="section-title">{{ 'MSP.UI.contract.businessHoursTitle' | translate }}</h4>
        <div class="form-grid">
          <label class="field wide" for="msp-contract-days">
            <span>{{ 'MSP.UI.contract.businessDays' | translate }}</span>
            <nz-select
              nzMode="multiple"
              nzId="msp-contract-days"
              data-test="contract-days"
              [ngModel]="draft().business_days"
              (ngModelChange)="patch({ business_days: $event })"
            >
              @for (day of weekdays; track day) {
                <nz-option
                  [nzValue]="day"
                  [nzLabel]="'MSP.UI.weekday.' + day | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-contract-bh-start">
            <span>{{ 'MSP.UI.contract.businessStart' | translate }}</span>
            <input
              nz-input
              id="msp-contract-bh-start"
              type="time"
              [ngModel]="draft().business_start"
              (ngModelChange)="patch({ business_start: $event })"
            />
          </label>
          <label class="field" for="msp-contract-bh-end">
            <span>{{ 'MSP.UI.contract.businessEnd' | translate }}</span>
            <input
              nz-input
              id="msp-contract-bh-end"
              type="time"
              [ngModel]="draft().business_end"
              (ngModelChange)="patch({ business_end: $event })"
            />
          </label>
          <label class="field" for="msp-contract-tz">
            <span>{{ 'MSP.UI.contract.timezone' | translate }}</span>
            <input
              nz-input
              id="msp-contract-tz"
              [ngModel]="draft().timezone"
              (ngModelChange)="patch({ timezone: $event })"
            />
          </label>
          <label class="field" for="msp-contract-holiday-country">
            <span>{{ 'MSP.UI.contract.holidayCountry' | translate }}</span>
            <input
              nz-input
              id="msp-contract-holiday-country"
              maxlength="2"
              [ngModel]="draft().holiday_country"
              (ngModelChange)="patch({ holiday_country: $event })"
            />
          </label>
          <label class="field" for="msp-contract-holiday-region">
            <span>{{ 'MSP.UI.contract.holidayRegion' | translate }}</span>
            <input
              nz-input
              id="msp-contract-holiday-region"
              [ngModel]="draft().holiday_region"
              (ngModelChange)="patch({ holiday_region: $event })"
            />
          </label>
        </div>

        <h4 class="section-title">{{ 'MSP.UI.contract.rolloverTitle' | translate }}</h4>
        <div class="form-grid">
          <label class="field" for="msp-contract-rollover">
            <span>{{ 'MSP.UI.contract.rolloverPolicy' | translate }}</span>
            <nz-select
              nzId="msp-contract-rollover"
              data-test="contract-rollover"
              [ngModel]="draft().rollover_policy"
              (ngModelChange)="patch({ rollover_policy: $event })"
            >
              @for (policy of rollovers; track policy) {
                <nz-option
                  [nzValue]="policy"
                  [nzLabel]="'MSP.V.rollover_policy.' + policy | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          @if (draft().rollover_policy === 'capped') {
            <label class="field" for="msp-contract-rollover-cap">
              <span>{{ 'MSP.UI.contract.rolloverCap' | translate }} *</span>
              <nz-input-number
                nzId="msp-contract-rollover-cap"
                [nzMin]="0"
                [nzStep]="1"
                [nzPrecision]="2"
                [ngModel]="draft().rollover_cap_hours"
                (ngModelChange)="patch({ rollover_cap_hours: $event })"
              ></nz-input-number>
            </label>
          }
        </div>

        <h4 class="section-title">{{ 'MSP.UI.contract.renewalTitle' | translate }}</h4>
        <div class="form-grid">
          <label class="field" for="msp-contract-auto-renewal">
            <span>{{ 'MSP.UI.contract.autoRenewal' | translate }}</span>
            <nz-switch
              nzId="msp-contract-auto-renewal"
              [ngModel]="draft().auto_renewal_proposal"
              (ngModelChange)="patch({ auto_renewal_proposal: $event })"
            ></nz-switch>
          </label>
          <label class="field" for="msp-contract-pack">
            <span>{{ 'MSP.UI.contract.renewalPack' | translate }}</span>
            <nz-input-number
              nzId="msp-contract-pack"
              [nzMin]="0"
              [nzStep]="5"
              [nzPrecision]="2"
              [ngModel]="draft().renewal_pack_hours"
              (ngModelChange)="patch({ renewal_pack_hours: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-contract-pack-rate">
            <span>{{ 'MSP.UI.contract.renewalRate' | translate }}</span>
            <nz-input-number
              nzId="msp-contract-pack-rate"
              [nzMin]="0"
              [nzStep]="5"
              [nzPrecision]="2"
              [ngModel]="draft().renewal_hourly_rate"
              (ngModelChange)="patch({ renewal_hourly_rate: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-contract-pack-tax">
            <span>{{ 'MSP.UI.contract.renewalTax' | translate }}</span>
            <nz-input-number
              nzId="msp-contract-pack-tax"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="0.1"
              [nzPrecision]="2"
              [ngModel]="draft().renewal_tax_rate"
              (ngModelChange)="patch({ renewal_tax_rate: $event })"
            ></nz-input-number>
          </label>
        </div>

        <h4 class="section-title">{{ 'MSP.UI.contract.financialTitle' | translate }}</h4>
        <div class="form-grid">
          <label class="field" for="msp-contract-fee">
            <span>{{ 'MSP.UI.contract.monthlyFee' | translate }}</span>
            <nz-input-number
              nzId="msp-contract-fee"
              [nzMin]="0"
              [nzStep]="10"
              [nzPrecision]="2"
              [ngModel]="draft().monthly_fee"
              (ngModelChange)="patch({ monthly_fee: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-contract-rate">
            <span>{{ 'MSP.UI.contract.hourlyRate' | translate }}</span>
            <nz-input-number
              nzId="msp-contract-rate"
              [nzMin]="0"
              [nzStep]="5"
              [nzPrecision]="2"
              [ngModel]="draft().hourly_rate"
              (ngModelChange)="patch({ hourly_rate: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="msp-contract-currency">
            <span>{{ 'MSP.UI.contract.currency' | translate }}</span>
            <nz-select
              nzId="msp-contract-currency"
              [ngModel]="draft().currency"
              (ngModelChange)="patch({ currency: $event })"
            >
              @for (currency of currencies; track currency) {
                <nz-option [nzValue]="currency" [nzLabel]="currency"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field wide" for="msp-contract-notes">
            <span>{{ 'MSP.UI.field.notes' | translate }}</span>
            <textarea
              nz-input
              id="msp-contract-notes"
              rows="3"
              [ngModel]="draft().notes"
              (ngModelChange)="patch({ notes: $event })"
            ></textarea>
          </label>
        </div>

        <div class="toolbar section-title">
          <button
            nz-button
            nzType="primary"
            data-test="contract-save"
            [nzLoading]="saving()"
            (click)="submit()"
          >
            {{ 'MSP.UI.action.save' | translate }}
          </button>
          <button nz-button (click)="closed.emit()">
            {{ 'MSP.UI.action.cancel' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class MspContractDrawerComponent {
  protected readonly lookup = inject(MspLookupStore);

  readonly open = input(false);
  /** The contract being edited, null to create one. */
  readonly contract = input<MspContract | null>(null);
  readonly saving = input(false);
  readonly feedback = input<MspFeedback | null>(null);
  readonly save = output<MspContractPayload>();
  readonly closed = output<void>();

  protected readonly modes = MSP_MULTIPLIER_MODES;
  protected readonly rollovers = MSP_ROLLOVER_POLICIES;
  protected readonly bands = BAND_ORDER;
  protected readonly priorities = PRIORITY_ORDER;
  protected readonly weekdays = WEEKDAYS;
  protected readonly increments = INCREMENTS;
  protected readonly currencies = CURRENCIES;

  protected readonly draft = signal<MspContractDraft>(blankContract());
  protected readonly showErrors = signal(false);
  protected readonly errors = computed(() => contractErrors(this.draft()));

  constructor() {
    effect(() => {
      const contract = this.contract();
      if (this.open()) {
        untracked(() => {
          this.draft.set(draftOfContract(contract));
          this.showErrors.set(false);
          void this.lookup.load();
        });
      }
    });
  }

  protected patch(change: Partial<MspContractDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  protected patchBand(band: keyof MspBandMultipliers, value: number | null): void {
    this.draft.update((draft) => ({
      ...draft,
      band_multipliers: { ...draft.band_multipliers, [band]: value ?? 1 },
    }));
  }

  protected patchPriority(priority: keyof MspPriorityMultipliers, value: number | null): void {
    this.draft.update((draft) => ({
      ...draft,
      priority_multipliers: { ...draft.priority_multipliers, [priority]: value ?? 1 },
    }));
  }

  protected submit(): void {
    if (this.errors().length > 0) {
      this.showErrors.set(true);
      return;
    }
    this.save.emit(contractPayloadOf(this.draft()));
  }
}
