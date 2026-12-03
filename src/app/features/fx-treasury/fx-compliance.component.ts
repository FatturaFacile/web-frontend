import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { FxSafeHarbourDirection, PermissionsService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { FxTreasuryStore } from './fx-treasury.store';
import {
  DISCLOSURE_FIELDS,
  flattenDisclosure,
  FX_ENUMS,
  FX_MODULE,
  nullable,
  safeHarbourColor,
} from './fx-treasury.util';

/** Compliance of the treasury: ESTV safe harbour rates, the audit trail of the checks, the OIC 32 / FER 27 report and the ledger account mapping. */
@Component({
  selector: 'app-fx-compliance',
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzInputModule,
    NzSelectModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
  ],
  styleUrl: './fx-treasury.scss',
  template: `
    <div class="fx-toolbar">
      <input nz-input type="number" style="width: 110px" [(ngModel)]="year" data-testid="fx-year" />
      <button
        nz-button
        [nzLoading]="store.isBusy()('report')"
        data-testid="fx-compliance-load"
        (click)="load()"
      >
        {{ 'FXH.COMMON.REFRESH' | translate }}
      </button>
    </div>

    <nz-tabs>
      <nz-tab [nzTitle]="'FXH.COMPLIANCE.TAB_RATES' | translate">
        <nz-table
          nzSize="small"
          [nzData]="store.rates()"
          [nzShowPagination]="false"
          data-testid="fx-rates"
        >
          <thead>
            <tr>
              <th>{{ 'FXH.COMPLIANCE.YEAR' | translate }}</th>
              <th>{{ 'FXH.COMPLIANCE.CURRENCY' | translate }}</th>
              <th>{{ 'FXH.COMPLIANCE.DIRECTION' | translate }}</th>
              <th>{{ 'FXH.COMPLIANCE.CATEGORY' | translate }}</th>
              <th class="fx-num">{{ 'FXH.COMPLIANCE.MIN_LENDING' | translate }}</th>
              <th class="fx-num">{{ 'FXH.COMPLIANCE.MAX_BORROWING' | translate }}</th>
              <th>{{ 'FXH.COMPLIANCE.CIRCULAR' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (rate of store.rates(); track rate.id) {
              <tr>
                <td>{{ rate.fiscal_year }}</td>
                <td>{{ rate.currency }}</td>
                <td>{{ 'FXH.ENUM.SAFE_HARBOUR_DIRECTION.' + rate.direction | translate }}</td>
                <td>{{ 'FXH.ENUM.FINANCING_CATEGORY.' + rate.category | translate }}</td>
                <td class="fx-num">{{ rate.min_lending_rate ?? '—' }}</td>
                <td class="fx-num">{{ rate.max_borrowing_rate ?? '—' }}</td>
                <td>{{ rate.circular_reference ?? '—' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        @if (canWrite) {
          <nz-card
            nzSize="small"
            class="fx-section"
            [nzTitle]="'FXH.COMPLIANCE.MAINTAIN_RATE' | translate"
          >
            <div class="fx-form-grid" data-testid="fx-rate-form">
              <div>
                <label for="fx-f-compliance-1">{{ 'FXH.COMPLIANCE.CURRENCY' | translate }}</label>
                <input
                  id="fx-f-compliance-1"
                  nz-input
                  maxlength="3"
                  [(ngModel)]="rateForm.currency"
                />
              </div>
              <div>
                <label for="fx-f-compliance-2">{{ 'FXH.COMPLIANCE.DIRECTION' | translate }}</label>
                <nz-select id="fx-f-compliance-2" [(ngModel)]="rateForm.direction">
                  @for (value of enums.SAFE_HARBOUR_DIRECTION; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'FXH.ENUM.SAFE_HARBOUR_DIRECTION.' + value | translate"
                    />
                  }
                </nz-select>
              </div>
              <div>
                <label for="fx-f-compliance-3">{{ 'FXH.COMPLIANCE.CATEGORY' | translate }}</label>
                <nz-select id="fx-f-compliance-3" [(ngModel)]="rateForm.category">
                  @for (value of enums.FINANCING_CATEGORY; track value) {
                    <nz-option
                      [nzValue]="value"
                      [nzLabel]="'FXH.ENUM.FINANCING_CATEGORY.' + value | translate"
                    />
                  }
                </nz-select>
              </div>
              <div>
                <label for="fx-f-compliance-4">
                  {{
                    (rateForm.direction === 'advance_to_related'
                      ? 'FXH.COMPLIANCE.MIN_LENDING'
                      : 'FXH.COMPLIANCE.MAX_BORROWING'
                    ) | translate
                  }}
                </label>
                <input
                  id="fx-f-compliance-4"
                  nz-input
                  inputmode="decimal"
                  [(ngModel)]="rateForm.rate"
                  data-testid="fx-rate-value"
                />
              </div>
              <div class="fx-full">
                <label for="fx-f-compliance-5">{{ 'FXH.COMPLIANCE.CIRCULAR' | translate }}</label>
                <input id="fx-f-compliance-5" nz-input [(ngModel)]="rateForm.circular" />
              </div>
            </div>
            <button
              nz-button
              nzType="primary"
              [nzLoading]="store.isBusy()('saveRate')"
              data-testid="fx-rate-save"
              (click)="saveRate()"
            >
              {{ 'FXH.COMMON.SAVE' | translate }}
            </button>
          </nz-card>
        }
      </nz-tab>

      <nz-tab [nzTitle]="'FXH.COMPLIANCE.TAB_FINDINGS' | translate">
        <nz-table nzSize="small" [nzData]="store.findings()" data-testid="fx-findings">
          <thead>
            <tr>
              <th>{{ 'FXH.COMPLIANCE.DATE' | translate }}</th>
              <th>{{ 'FXH.COMPLIANCE.STATUS' | translate }}</th>
              <th class="fx-num">{{ 'FXH.COMPLIANCE.APPLIED' | translate }}</th>
              <th class="fx-num">{{ 'FXH.COMPLIANCE.REFERENCE' | translate }}</th>
              <th class="fx-num">{{ 'FXH.COMPLIANCE.DELTA' | translate }}</th>
              <th class="fx-num">{{ 'FXH.COMPLIANCE.HIDDEN_BASE' | translate }}</th>
              <th class="fx-num">{{ 'FXH.COMPLIANCE.WHT_AT_RISK' | translate }}</th>
              <th>{{ 'FXH.COMPLIANCE.BLOCKED' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (finding of store.findings(); track finding.id) {
              <tr>
                <td>{{ finding.created_at?.slice(0, 10) }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(asStatus(finding.status))">
                    {{ 'FXH.ENUM.SAFE_HARBOUR_STATUS.' + finding.status | translate }}
                  </nz-tag>
                </td>
                <td class="fx-num">{{ finding.applied_rate ?? '—' }}</td>
                <td class="fx-num">{{ finding.reference_rate ?? '—' }}</td>
                <td class="fx-num">{{ finding.delta ?? '—' }}</td>
                <td class="fx-num">{{ finding.hidden_distribution_base | number: '1.2-2' }}</td>
                <td class="fx-num">{{ finding.withholding_tax_amount | number: '1.2-2' }}</td>
                <td>{{ (finding.blocked ? 'FXH.COMMON.YES' : 'FXH.COMMON.NO') | translate }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'FXH.COMPLIANCE.TAB_REPORT' | translate">
        @if (store.report(); as report) {
          <nz-card
            nzSize="small"
            class="fx-section"
            [nzTitle]="
              'FXH.COMPLIANCE.REPORT_TITLE'
                | translate: { standard: report.standard, year: report.year }
            "
            data-testid="fx-report"
          >
            <nz-descriptions nzBordered nzSize="small" [nzColumn]="2">
              @for (item of view().scalars; track item.key) {
                <nz-descriptions-item [nzTitle]="'FXH.REPORT.FIELD.' + item.key | translate">{{
                  item.value
                }}</nz-descriptions-item>
              }
            </nz-descriptions>
            @for (group of view().maps; track group.key) {
              <h4 class="fx-section">{{ 'FXH.REPORT.FIELD.' + group.key | translate }}</h4>
              <nz-descriptions nzBordered nzSize="small" [nzColumn]="3">
                @for (entry of group.entries; track entry.key) {
                  <nz-descriptions-item
                    [nzTitle]="isField(entry.key) ? (fieldLabel(entry.key) | translate) : entry.key"
                    >{{ entry.value }}</nz-descriptions-item
                  >
                }
              </nz-descriptions>
            }
            <h4 class="fx-section">{{ 'FXH.COMPLIANCE.DERIVATIVES' | translate }}</h4>
            <nz-table nzSize="small" [nzData]="view().derivatives" [nzShowPagination]="false">
              <thead>
                <tr>
                  <th>{{ 'FXH.CONTRACTS.CODE' | translate }}</th>
                  <th>{{ 'FXH.CONTRACTS.PURPOSE' | translate }}</th>
                  <th>{{ 'FXH.CONTRACTS.PAIR' | translate }}</th>
                  <th class="fx-num">{{ 'FXH.CONTRACTS.NOTIONAL' | translate }}</th>
                  <th>{{ 'FXH.CONTRACTS.MATURITY' | translate }}</th>
                  <th class="fx-num">{{ 'FXH.CONTRACTS.FAIR_VALUE' | translate }}</th>
                  <th>{{ 'FXH.CONTRACTS.HIERARCHY' | translate }}</th>
                  <th class="fx-num">{{ 'FXH.COMPLIANCE.RESERVE_MOVEMENT' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (row of view().derivatives; track row['contract_code']) {
                  <tr>
                    <td>{{ row['contract_code'] }}</td>
                    <td>{{ 'FXH.ENUM.HEDGE_PURPOSE.' + row['hedge_purpose'] | translate }}</td>
                    <td>{{ row['buy_currency'] }}/{{ row['sell_currency'] }}</td>
                    <td class="fx-num">{{ row['notional_amount'] }}</td>
                    <td>{{ row['maturity_date'] }}</td>
                    <td class="fx-num">{{ row['fair_value'] }}</td>
                    <td>{{ 'FXH.ENUM.HIERARCHY_LEVEL.' + row['hierarchy_level'] | translate }}</td>
                    <td class="fx-num">{{ row['reserve_movement'] }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
          </nz-card>

          <nz-card nzSize="small" [nzTitle]="'FXH.COMPLIANCE.SAFE_HARBOUR_SUMMARY' | translate">
            <nz-descriptions nzSize="small" [nzColumn]="2">
              <nz-descriptions-item [nzTitle]="'FXH.COMPLIANCE.BREACHES' | translate">{{
                report.safe_harbour.breaches
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'FXH.COMPLIANCE.MISSING_RATES' | translate">{{
                report.safe_harbour.missing_rates
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'FXH.COMPLIANCE.BLOCKED_OPS' | translate">{{
                report.safe_harbour.blocked
              }}</nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'FXH.COMPLIANCE.WHT_AT_RISK' | translate">
                {{ report.safe_harbour.withholding_tax_at_risk | number: '1.2-2' }}
                {{ report.reporting_currency }}
              </nz-descriptions-item>
            </nz-descriptions>
          </nz-card>
        }
      </nz-tab>

      <nz-tab [nzTitle]="'FXH.COMPLIANCE.TAB_MAPPING' | translate">
        <nz-table
          nzSize="small"
          [nzData]="store.mappings()"
          [nzShowPagination]="false"
          data-testid="fx-mappings"
        >
          <thead>
            <tr>
              <th>{{ 'FXH.COMPLIANCE.ROLE' | translate }}</th>
              <th>{{ 'FXH.COMPLIANCE.STATEMENT_LINE' | translate }}</th>
              <th>{{ 'FXH.COMPLIANCE.SUGGESTED_CODE' | translate }}</th>
              <th>{{ 'FXH.COMPLIANCE.ACCOUNT' | translate }}</th>
              <th>{{ 'FXH.COMPLIANCE.ACCOUNT_ID' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of store.mappings(); track row.role) {
              <tr>
                <td>{{ 'FXH.ENUM.ACCOUNT_ROLE.' + row.role | translate }}</td>
                <td>{{ row.statement_reference ?? '—' }}</td>
                <td>{{ row.suggested_code ?? '—' }}</td>
                <td>{{ row.account_code ?? '—' }} {{ row.account_name ?? '' }}</td>
                <td>
                  @if (canWrite) {
                    <input
                      nz-input
                      [attr.data-testid]="'fx-map-' + row.role"
                      [ngModel]="mappingInput()[row.role] ?? row.account_id ?? ''"
                      (ngModelChange)="setMapping(row.role, $event)"
                    />
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (canWrite) {
          <div class="fx-toolbar fx-section">
            <button
              nz-button
              nzType="primary"
              [nzLoading]="store.isBusy()('saveMappings')"
              data-testid="fx-map-save"
              (click)="saveMappings()"
            >
              {{ 'FXH.COMMON.SAVE' | translate }}
            </button>
          </div>
        }
      </nz-tab>
    </nz-tabs>
  `,
})
export class FxComplianceComponent implements OnInit {
  protected readonly store = inject(FxTreasuryStore);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(TranslateService);

  protected readonly canWrite = inject(PermissionsService).canWrite(FX_MODULE);
  protected readonly enums = FX_ENUMS;
  protected readonly statusColor = safeHarbourColor;

  protected readonly mappingInput = signal<Record<string, string>>({});
  protected readonly view = computed(() =>
    flattenDisclosure(this.store.report()?.disclosure ?? {}),
  );

  protected year = new Date().getFullYear();
  protected rateForm: {
    currency: string;
    direction: FxSafeHarbourDirection;
    category: string;
    rate: string;
    circular: string;
  } = {
    currency: 'CHF',
    direction: 'advance_to_related',
    category: 'operational',
    rate: '',
    circular: '',
  };

  ngOnInit(): void {
    this.load();
    void this.store.loadMappings();
  }

  protected load(): void {
    void this.store.loadCompliance(Number(this.year));
  }

  protected asStatus(value: string): 'compliant' | 'breach' | 'not_applicable' | 'missing_rate' {
    return value === 'compliant' || value === 'breach' || value === 'missing_rate'
      ? value
      : 'not_applicable';
  }

  protected isField(key: string): boolean {
    return (DISCLOSURE_FIELDS as readonly string[]).includes(key);
  }

  protected fieldLabel(key: string): string {
    return `FXH.REPORT.FIELD.${key}`;
  }

  protected setMapping(role: string, accountId: string): void {
    this.mappingInput.update((current) => ({ ...current, [role]: accountId }));
  }

  protected async saveRate(): Promise<void> {
    const lending = this.rateForm.direction === 'advance_to_related';
    const outcome = await this.store.saveRate({
      fiscal_year: Number(this.year),
      currency: this.rateForm.currency.trim().toUpperCase(),
      direction: this.rateForm.direction,
      category: this.rateForm.category,
      min_lending_rate: lending ? nullable(this.rateForm.rate) : null,
      max_borrowing_rate: lending ? null : nullable(this.rateForm.rate),
      circular_reference: nullable(this.rateForm.circular),
    });
    this.report(outcome.ok, outcome.error, 'FXH.MSG.RATE_SAVED');
  }

  protected async saveMappings(): Promise<void> {
    const mappings = Object.entries(this.mappingInput())
      .filter(([, accountId]) => accountId.trim() !== '')
      .map(([role, accountId]) => ({ role, account_id: accountId.trim() }));
    const outcome = await this.store.saveMappings(mappings);
    this.report(outcome.ok, outcome.error, 'FXH.MSG.MAPPINGS_SAVED');
  }

  private report(ok: boolean, error: string | null, successKey: string): void {
    if (ok) {
      this.message.success(this.i18n.instant(successKey));
    } else {
      this.message.error(this.i18n.instant(error ?? 'FXH.ERR.generic'));
    }
  }
}
