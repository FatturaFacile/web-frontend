import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EsgApiService, EsgEmissionEntry, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { apiErrorText } from '../sustainability.util';
import { ESG_DATABASE_KEYS } from './esg-cockpit.util';

/** ERP area that holds the source document of an entry (the document itself is identified by its number). */
const SOURCE_ROUTES: Readonly<Record<string, string>> = {
  fleet_fuel_entry: '/fleet',
  facility_meter_reading: '/facility',
  travel_mileage_claim: '/travel',
  travel_leg: '/travel',
  expense_mileage_claim: '/expense-management',
  tms_transport_order: '/transportation',
  passive_invoice_line: '/purchases',
};

/** Audit metadata keys the drawer shows (each one has a label in the seeded dictionary). */
export const ESG_AUDIT_METADATA_KEYS: readonly string[] = [
  'source_module',
  'supplier_name',
  'document_number',
  'meter_id',
  'meter_type',
  'meter_code',
  'meter_kind',
  'energy_type',
  'billing_period_start',
  'billing_period_end',
  'billed_quantity',
  'billed_unit',
  'green_tariff',
  'guarantee_of_origin',
  'renewable_certificate',
  'market_factor',
  'ocr_confidence',
  'fuel_type',
  'assumed_fuel',
  'vehicle_plate',
  'vehicle',
  'round_trip',
  'leg_type',
  'provider',
  'estimation_method',
  'booked_cost',
  'currency',
  'carrier',
  'carrier_mode',
  'distance_km',
  'weight_kg',
  'fte_days',
  'working_days_per_year',
  'average_one_way_km',
  'mode_share',
  'extractor',
];

/**
 * Audit trail of one emission entry: the calculation formula (quantity x factor = CO2e), the source document and its ERP area,
 * the OCR and guarantee-of-origin metadata, the official emission factor reference and the verification toggle.
 */
@Component({
  selector: 'app-carbon-ledger-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, FormsModule, RouterLink, TranslatePipe, NzAlertModule, NzDescriptionsModule, NzDrawerModule, NzSwitchModule, NzTagModule],
  template: `
    <nz-drawer
      [nzVisible]="visible()"
      [nzWidth]="560"
      [nzTitle]="'ESG_COCKPIT.DRAWER_TITLE' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (entry(); as item) {
          <section class="block">
            <h4>{{ 'ESG_COCKPIT.DRAWER_FORMULA' | translate }}</h4>
            <code class="formula" data-testid="entry-formula">{{ item.formula ?? fallbackFormula() }}</code>
            <div class="result">
              <span>{{ 'ESG_COCKPIT.DRAWER_LOCATION_BASED' | translate }}: <strong>{{ item.co2e_kg | number: '1.0-4' }} kgCO2e</strong></span>
              @if (item.market_based_co2e_kg !== null) {
                <span>{{ 'ESG_COCKPIT.DRAWER_MARKET_BASED' | translate }}: <strong>{{ item.market_based_co2e_kg | number: '1.0-4' }} kgCO2e</strong></span>
              }
            </div>
          </section>

          <section class="block">
            <h4>{{ 'ESG_COCKPIT.DRAWER_ENTRY' | translate }}</h4>
            <nz-descriptions nzSize="small" [nzColumn]="1" nzBordered>
              <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.COL_SCOPE' | translate">{{ 'esgApi.scope.' + item.scope_code | translate }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.COL_CATEGORY' | translate">{{ 'esgApi.ghg.' + item.ghg_category | translate }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.COL_DATE' | translate">{{ item.activity_date }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.COL_QUANTITY' | translate">{{ item.activity_quantity | number: '1.0-4' }} {{ item.activity_unit }}</nz-descriptions-item>
              @if (item.calculation_method) {
                <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.ENTRY_METHOD' | translate">{{ 'ESG_COCKPIT.METHOD_' + item.calculation_method.toUpperCase() | translate }}</nz-descriptions-item>
              }
              <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.COL_ORIGIN' | translate">{{ 'ESG_COCKPIT.ORIGIN_' + item.origin.toUpperCase() | translate }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.COL_QUALITY' | translate">{{ 'ESG_COCKPIT.QUALITY_' + item.data_quality.toUpperCase() | translate }}</nz-descriptions-item>
            </nz-descriptions>
          </section>

          <section class="block">
            <h4>{{ 'ESG_COCKPIT.DRAWER_SOURCE' | translate }}</h4>
            <nz-descriptions nzSize="small" [nzColumn]="1" nzBordered>
              <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.DRAWER_SOURCE_TYPE' | translate">
                @if (item.source_document_type) {
                  {{ 'ESG_COCKPIT.SOURCE_' + item.source_document_type.toUpperCase() | translate }}
                  @if (sourceRoute(); as route) {
                    · <a [routerLink]="route" data-testid="source-link">{{ 'ESG_COCKPIT.DRAWER_OPEN_SOURCE' | translate }}</a>
                  }
                } @else {
                  -
                }
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.DRAWER_SOURCE_NUMBER' | translate">{{ item.source_document_number ?? item.reference ?? '-' }}</nz-descriptions-item>
              @if (item.source_document_date) {
                <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.DRAWER_SOURCE_DATE' | translate">{{ item.source_document_date }}</nz-descriptions-item>
              }
              @for (row of metadataRows(); track row.key) {
                <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.META_' + row.key.toUpperCase() | translate">{{ row.value }}</nz-descriptions-item>
              }
            </nz-descriptions>
          </section>

          <section class="block">
            <h4>{{ 'ESG_COCKPIT.DRAWER_FACTOR' | translate }}</h4>
            <nz-descriptions nzSize="small" [nzColumn]="1" nzBordered>
              <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.DRAWER_FACTOR_CODE' | translate">{{ item.factor_code }} v{{ item.factor_version }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.DRAWER_FACTOR_VALUE' | translate">{{ item.applied_factor_value | number: '1.0-8' }} kgCO2e/{{ item.activity_unit }}</nz-descriptions-item>
              @if (item.factor; as factor) {
                @if (factor.source_database) {
                  <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.DRAWER_FACTOR_DATABASE' | translate">
                    <nz-tag>{{ databaseKeys[factor.source_database] | translate }}</nz-tag>
                  </nz-descriptions-item>
                }
                <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.COL_REGION' | translate">{{ factor.region }} · {{ factor.source_year }}</nz-descriptions-item>
                @if (factor.market_based_kg_co2e_per_unit) {
                  <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.DRAWER_RESIDUAL_MIX' | translate">{{ factor.market_based_kg_co2e_per_unit | number: '1.0-8' }}</nz-descriptions-item>
                }
                @if (factor.source_reference_url) {
                  <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.DRAWER_FACTOR_REFERENCE' | translate">
                    <a [href]="factor.source_reference_url" target="_blank" rel="noopener noreferrer">{{ factor.source_reference_url }}</a>
                  </nz-descriptions-item>
                }
              }
              <nz-descriptions-item [nzTitle]="'ESG_COCKPIT.DRAWER_FACTOR_SOURCE' | translate">{{ item.factor_source }}</nz-descriptions-item>
            </nz-descriptions>
          </section>

          <section class="block verify">
            <div>
              <h4>{{ 'ESG_COCKPIT.DRAWER_VERIFY' | translate }}</h4>
              @if (item.verified_at) {
                <span class="muted">{{ 'ESG_COCKPIT.DRAWER_VERIFIED_AT' | translate }} {{ item.verified_at.slice(0, 10) }}</span>
              }
            </div>
            <nz-switch
              data-testid="verify-toggle"
              [ngModel]="item.is_verified"
              [nzDisabled]="!editable() || saving()"
              [nzLoading]="saving()"
              (ngModelChange)="toggleVerified($event)"
            ></nz-switch>
          </section>
          @if (!editable()) {
            <nz-alert nzType="info" nzShowIcon [nzMessage]="'ESG_COCKPIT.DRAWER_LOCKED' | translate"></nz-alert>
          }
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .block {
      margin-bottom: 20px;
    }

    .formula {
      display: block;
      padding: 10px 12px;
      border-radius: 6px;
      background: var(--ff-color-surface-alt, rgba(0, 0, 0, 0.04));
      white-space: pre-wrap;
    }

    .result {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      margin-top: 8px;
    }

    .verify {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .muted {
      color: var(--text-secondary);
      font-size: 13px;
    }
  `,
})
export class CarbonLedgerDrawerComponent {
  private readonly api = inject(EsgApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly visible = input.required<boolean>();
  readonly entry = input.required<EsgEmissionEntry | null>();
  /** The period still accepts changes (open): a verified entry of a locked period cannot be un-verified. */
  readonly editable = input<boolean>(true);
  readonly closed = output<void>();
  readonly verifiedChange = output<EsgEmissionEntry>();

  readonly databaseKeys = ESG_DATABASE_KEYS;
  readonly saving = signal(false);

  readonly sourceRoute = computed(() => {
    const type = this.entry()?.source_document_type;
    return type ? (SOURCE_ROUTES[type] ?? null) : null;
  });

  /** Audit metadata the drawer shows as plain facts (the formula has its own block). */
  readonly metadataRows = computed(() => {
    const metadata = this.entry()?.audit_trail_metadata ?? {};

    return Object.entries(metadata)
      .filter(([key, value]) => ESG_AUDIT_METADATA_KEYS.includes(key) && value !== null && value !== '' && typeof value !== 'object')
      .map(([key, value]) => ({ key, value: typeof value === 'boolean' ? this.translate.instant(value ? 'ESG_COCKPIT.YES' : 'ESG_COCKPIT.NO') : String(value) }));
  });

  fallbackFormula(): string {
    const item = this.entry();
    return item === null ? '' : `${item.activity_quantity} ${item.activity_unit} x ${item.applied_factor_value} = ${item.co2e_kg} kgCO2e`;
  }

  toggleVerified(verified: boolean): void {
    const item = this.entry();
    if (item === null) {
      return;
    }

    this.saving.set(true);
    this.api.setEntryVerified(item.id, verified).subscribe({
      next: (response) => {
        this.saving.set(false);
        this.verifiedChange.emit(response.data);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.message.error(apiErrorText(error) ?? this.translate.instant('ESG_COCKPIT.ACTION_ERROR'));
      },
    });
  }
}
