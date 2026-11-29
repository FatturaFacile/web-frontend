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
  PW_CONTRACT_STATUSES,
  PW_CONTRACT_TIERS,
  PW_CONTRACT_TYPES,
  PW_CURRENCIES,
  PW_VISIT_FREQUENCIES,
  PwContract,
  PwContractPayload,
  PwContractStatus,
  PwContractTier,
  PwContractType,
  PwCountry,
  PwCurrency,
  PwVisitFrequency,
} from '@core';
import { TranslatePipe } from '@shared';
import { PoolWellnessLookupStore } from './pool-wellness.stores';
import { blankToNull, PwFeedback, seasonBounds, seasonYearOf } from './pool-wellness.util';

/** What the contract form holds. */
export interface PwContractDraft {
  installation_id: string | null;
  contract_type: PwContractType;
  contract_tier: PwContractTier;
  status: PwContractStatus;
  season_year: number | null;
  starts_on: string;
  ends_on: string;
  price_net: number | null;
  vat_rate: number | null;
  currency: PwCurrency;
  includes_opening: boolean;
  includes_winterizing: boolean;
  weekly_visits_count: number | null;
  visit_frequency: PwVisitFrequency;
  shock_treatments_included: number | null;
  chemicals_included: boolean;
  bills_extra_consumables: boolean;
  notes: string;
}

/** Currency and VAT rate (percent) the contracts of a country start with; both stay editable. */
export const COUNTRY_CONTRACT_DEFAULTS: Record<
  PwCountry,
  { currency: PwCurrency; vat_rate: number }
> = {
  IT: { currency: 'EUR', vat_rate: 22 },
  CH: { currency: 'CHF', vat_rate: 8.1 },
};

export function blankContract(now: Date = new Date()): PwContractDraft {
  const year = seasonYearOf(now);
  return {
    installation_id: null,
    contract_type: 'FIXED_ALL_INCLUSIVE',
    contract_tier: 'STANDARD',
    status: 'DRAFT',
    season_year: year,
    ...seasonBounds(year),
    price_net: null,
    vat_rate: COUNTRY_CONTRACT_DEFAULTS.IT.vat_rate,
    currency: COUNTRY_CONTRACT_DEFAULTS.IT.currency,
    includes_opening: true,
    includes_winterizing: true,
    weekly_visits_count: 1,
    visit_frequency: 'WEEKLY',
    shock_treatments_included: 0,
    chemicals_included: true,
    bills_extra_consumables: false,
    notes: '',
  };
}

export function draftOfContract(contract: PwContract | null): PwContractDraft {
  if (contract === null) {
    return blankContract();
  }
  return {
    installation_id: contract.installation_id,
    contract_type: contract.contract_type,
    contract_tier: contract.contract_tier,
    status: contract.status,
    season_year: contract.season_year,
    starts_on: contract.starts_on,
    ends_on: contract.ends_on,
    price_net: contract.price_net,
    vat_rate: contract.vat_rate,
    currency: contract.currency,
    includes_opening: contract.includes_opening,
    includes_winterizing: contract.includes_winterizing,
    weekly_visits_count: contract.weekly_visits_count,
    visit_frequency: contract.visit_frequency,
    shock_treatments_included: contract.shock_treatments_included,
    chemicals_included: contract.chemicals_included,
    bills_extra_consumables: contract.bills_extra_consumables,
    notes: contract.notes ?? '',
  };
}

/** The required fields the draft still lacks. */
export function contractErrors(draft: PwContractDraft): string[] {
  const missing: string[] = [];
  if (draft.installation_id === null) {
    missing.push('installation_id');
  }
  if (draft.season_year === null) {
    missing.push('season_year');
  }
  if (draft.starts_on === '' || draft.ends_on === '' || draft.starts_on > draft.ends_on) {
    missing.push('period');
  }
  if (draft.price_net === null || draft.price_net < 0) {
    missing.push('price_net');
  }
  if (draft.vat_rate === null || draft.vat_rate < 0) {
    missing.push('vat_rate');
  }
  if (draft.weekly_visits_count === null || draft.weekly_visits_count < 0) {
    missing.push('weekly_visits_count');
  }
  return missing;
}

/** The write payload; null while a required field is missing. */
export function contractPayloadOf(draft: PwContractDraft): PwContractPayload | null {
  if (
    contractErrors(draft).length > 0 ||
    draft.installation_id === null ||
    draft.season_year === null ||
    draft.price_net === null ||
    draft.vat_rate === null ||
    draft.weekly_visits_count === null
  ) {
    return null;
  }
  return {
    installation_id: draft.installation_id,
    contract_type: draft.contract_type,
    contract_tier: draft.contract_tier,
    status: draft.status,
    season_year: draft.season_year,
    starts_on: draft.starts_on,
    ends_on: draft.ends_on,
    price_net: draft.price_net,
    vat_rate: draft.vat_rate,
    currency: draft.currency,
    includes_opening: draft.includes_opening,
    includes_winterizing: draft.includes_winterizing,
    weekly_visits_count: draft.weekly_visits_count,
    visit_frequency: draft.visit_frequency,
    shock_treatments_included: draft.shock_treatments_included ?? 0,
    chemicals_included: draft.chemicals_included,
    bills_extra_consumables: draft.bills_extra_consumables,
    notes: blankToNull(draft.notes),
  };
}

/** Create and edit drawer of a seasonal maintenance contract: scope, price, visit plan and what is billed on top. */
@Component({
  selector: 'app-pool-contract-drawer',
  imports: [
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzSelectModule,
    NzSwitchModule,
    TranslatePipe,
  ],
  styleUrl: './pool-wellness.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="640"
      [nzVisible]="open()"
      [nzTitle]="
        (contract() === null ? 'POOL.UI.contract.new' : 'POOL.UI.contract.edit') | translate
      "
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (contract(); as current) {
          <p class="hint" data-test="contract-number">{{ current.number }}</p>
        }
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
            [nzMessage]="'POOL.UI.contract.requiredFields' | translate"
          ></nz-alert>
        }

        <div class="form-grid">
          <label class="field" for="pw-contract-installation">
            <span>{{ 'POOL.UI.field.installation' | translate }} *</span>
            <nz-select
              nzShowSearch
              nzId="pw-contract-installation"
              data-test="contract-installation"
              [nzDisabled]="contract() !== null"
              [ngModel]="draft().installation_id"
              (ngModelChange)="chooseInstallation($event ?? null)"
            >
              @for (installation of lookup.activeInstallations(); track installation.id) {
                <nz-option [nzValue]="installation.id" [nzLabel]="installation.name"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-contract-status">
            <span>{{ 'POOL.UI.column.status' | translate }} *</span>
            <nz-select
              nzId="pw-contract-status"
              [ngModel]="draft().status"
              (ngModelChange)="patch({ status: $event })"
            >
              @for (status of statuses; track status) {
                <nz-option
                  [nzValue]="status"
                  [nzLabel]="'POOL.V.' + status | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-contract-type">
            <span>{{ 'POOL.UI.field.contractType' | translate }} *</span>
            <nz-select
              nzId="pw-contract-type"
              [ngModel]="draft().contract_type"
              (ngModelChange)="patch({ contract_type: $event })"
            >
              @for (type of types; track type) {
                <nz-option [nzValue]="type" [nzLabel]="'POOL.V.' + type | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-contract-tier">
            <span>{{ 'POOL.UI.field.contractTier' | translate }} *</span>
            <nz-select
              nzId="pw-contract-tier"
              [ngModel]="draft().contract_tier"
              (ngModelChange)="patch({ contract_tier: $event })"
            >
              @for (tier of tiers; track tier) {
                <nz-option [nzValue]="tier" [nzLabel]="'POOL.V.' + tier | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-contract-season">
            <span>{{ 'POOL.UI.field.seasonYear' | translate }} *</span>
            <nz-input-number
              nzId="pw-contract-season"
              [nzMin]="2000"
              [nzMax]="2100"
              [nzStep]="1"
              [ngModel]="draft().season_year"
              (ngModelChange)="chooseSeason($event)"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-contract-starts">
            <span>{{ 'POOL.UI.field.startsOn' | translate }} *</span>
            <input
              nz-input
              id="pw-contract-starts"
              type="date"
              data-test="contract-starts"
              [ngModel]="draft().starts_on"
              (ngModelChange)="patch({ starts_on: $event })"
            />
          </label>
          <label class="field" for="pw-contract-ends">
            <span>{{ 'POOL.UI.field.endsOn' | translate }} *</span>
            <input
              nz-input
              id="pw-contract-ends"
              type="date"
              data-test="contract-ends"
              [ngModel]="draft().ends_on"
              (ngModelChange)="patch({ ends_on: $event })"
            />
            @if (errors().includes('period')) {
              <small class="error" data-test="period-error">{{
                'POOL.UI.contract.periodInvalid' | translate
              }}</small>
            }
          </label>
          <label class="field" for="pw-contract-price">
            <span>{{ 'POOL.UI.field.priceNet' | translate }} *</span>
            <nz-input-number
              nzId="pw-contract-price"
              data-test="contract-price"
              [nzMin]="0"
              [nzStep]="10"
              [nzPrecision]="2"
              [ngModel]="draft().price_net"
              (ngModelChange)="patch({ price_net: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-contract-vat">
            <span>{{ 'POOL.UI.field.vatRate' | translate }} *</span>
            <nz-input-number
              nzId="pw-contract-vat"
              [nzMin]="0"
              [nzMax]="100"
              [nzStep]="0.1"
              [ngModel]="draft().vat_rate"
              (ngModelChange)="patch({ vat_rate: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-contract-currency">
            <span>{{ 'POOL.UI.field.currency' | translate }} *</span>
            <nz-select
              nzId="pw-contract-currency"
              [ngModel]="draft().currency"
              (ngModelChange)="patch({ currency: $event })"
            >
              @for (currency of currencies; track currency) {
                <nz-option [nzValue]="currency" [nzLabel]="currency"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-contract-visits">
            <span>{{ 'POOL.UI.field.weeklyVisits' | translate }} *</span>
            <nz-input-number
              nzId="pw-contract-visits"
              [nzMin]="0"
              [nzStep]="1"
              [ngModel]="draft().weekly_visits_count"
              (ngModelChange)="patch({ weekly_visits_count: $event })"
            ></nz-input-number>
          </label>
          <label class="field" for="pw-contract-frequency">
            <span>{{ 'POOL.UI.field.visitFrequency' | translate }} *</span>
            <nz-select
              nzId="pw-contract-frequency"
              [ngModel]="draft().visit_frequency"
              (ngModelChange)="patch({ visit_frequency: $event })"
            >
              @for (frequency of frequencies; track frequency) {
                <nz-option
                  [nzValue]="frequency"
                  [nzLabel]="'POOL.V.' + frequency | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="pw-contract-shock">
            <span>{{ 'POOL.UI.field.shockTreatments' | translate }}</span>
            <nz-input-number
              nzId="pw-contract-shock"
              [nzMin]="0"
              [nzStep]="1"
              [ngModel]="draft().shock_treatments_included"
              (ngModelChange)="patch({ shock_treatments_included: $event })"
            ></nz-input-number>
          </label>
        </div>

        <h4 class="section-title">{{ 'POOL.UI.contract.scope' | translate }}</h4>
        <div class="form-grid single">
          <label for="pw-contract-opening">
            <nz-switch
              nzId="pw-contract-opening"
              [ngModel]="draft().includes_opening"
              (ngModelChange)="patch({ includes_opening: $event })"
            ></nz-switch>
            {{ 'POOL.UI.field.includesOpening' | translate }}
          </label>
          <label for="pw-contract-winterizing">
            <nz-switch
              nzId="pw-contract-winterizing"
              [ngModel]="draft().includes_winterizing"
              (ngModelChange)="patch({ includes_winterizing: $event })"
            ></nz-switch>
            {{ 'POOL.UI.field.includesWinterizing' | translate }}
          </label>
          <label for="pw-contract-chemicals">
            <nz-switch
              nzId="pw-contract-chemicals"
              [ngModel]="draft().chemicals_included"
              (ngModelChange)="patch({ chemicals_included: $event })"
            ></nz-switch>
            {{ 'POOL.UI.field.chemicalsIncluded' | translate }}
          </label>
          <label for="pw-contract-bills-extra">
            <nz-switch
              nzId="pw-contract-bills-extra"
              [ngModel]="draft().bills_extra_consumables"
              (ngModelChange)="patch({ bills_extra_consumables: $event })"
            ></nz-switch>
            {{ 'POOL.UI.field.billsExtra' | translate }}
          </label>
          <label class="field" for="pw-contract-notes">
            <span>{{ 'POOL.UI.field.notes' | translate }}</span>
            <textarea
              nz-input
              id="pw-contract-notes"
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
            {{ 'POOL.UI.action.save' | translate }}
          </button>
          <button nz-button (click)="closed.emit()">
            {{ 'POOL.UI.action.cancel' | translate }}
          </button>
        </div>
      </ng-container>
    </nz-drawer>
  `,
})
export class PoolContractDrawerComponent {
  protected readonly lookup = inject(PoolWellnessLookupStore);

  readonly open = input(false);
  /** The contract being edited, null to create one. */
  readonly contract = input<PwContract | null>(null);
  readonly saving = input(false);
  readonly feedback = input<PwFeedback | null>(null);
  readonly save = output<PwContractPayload>();
  readonly closed = output<void>();

  protected readonly types = PW_CONTRACT_TYPES;
  protected readonly tiers = PW_CONTRACT_TIERS;
  protected readonly statuses = PW_CONTRACT_STATUSES;
  protected readonly currencies = PW_CURRENCIES;
  protected readonly frequencies = PW_VISIT_FREQUENCIES;

  protected readonly draft = signal<PwContractDraft>(blankContract());
  protected readonly showErrors = signal(false);
  protected readonly errors = computed(() => contractErrors(this.draft()));

  constructor() {
    effect(() => {
      const contract = this.contract();
      if (this.open()) {
        untracked(() => {
          this.draft.set(draftOfContract(contract));
          this.showErrors.set(false);
        });
      }
    });
  }

  protected patch(change: Partial<PwContractDraft>): void {
    this.draft.update((draft) => ({ ...draft, ...change }));
  }

  /** A new contract of an installation starts with the currency and the VAT rate of its country. */
  protected chooseInstallation(id: string | null): void {
    const installation = this.lookup.installations().find((item) => item.id === id);
    this.patch({
      installation_id: id,
      ...(installation === undefined || this.contract() !== null
        ? {}
        : COUNTRY_CONTRACT_DEFAULTS[installation.country]),
    });
  }

  /** Moving the season moves the period of a new contract to the same year. */
  protected chooseSeason(year: number | null): void {
    this.patch({
      season_year: year,
      ...(year === null || this.contract() !== null ? {} : seasonBounds(year)),
    });
  }

  protected submit(): void {
    const payload = contractPayloadOf(this.draft());
    if (payload === null) {
      this.showErrors.set(true);
      return;
    }
    this.save.emit(payload);
  }
}
