import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { CoverageMapComponent } from './coverage-map.component';
import { IpDashboardStore } from './dashboard.store';
import {
  annuityColor,
  COVERAGE_FILL,
  moneyEntries,
  nexusColor,
  ratioToPercent,
} from './intellectual-property.util';

/**
 * IP portfolio overview (Mod 384): the KPIs of the portfolio, the deadlines about to expire, the interactive coverage map
 * (a click filters the filings table) and the traceability matrix from the families to the catalog items and the fixed assets.
 */
@Component({
  selector: 'app-ip-dashboard',
  imports: [
    DecimalPipe,
    MoneyPipe,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
    CoverageMapComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
  ],
  providers: [IpDashboardStore],
  template: `
    <app-page-header [title]="'PAGE_TITLE.INTELLECTUAL_PROPERTY_DASHBOARD' | translate">
      <button nz-button type="button" header-actions (click)="store.load()">
        {{ 'intellectualProperty.action.refresh' | translate }}
      </button>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        nzType="error"
        nzShowIcon
        [nzMessage]="error | translate"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.dashboard(); as dash) {
        <div class="kpis">
          <nz-card nzSize="small">
            <nz-statistic
              [nzTitle]="'intellectualProperty.kpi.activeFamilies' | translate"
              [nzValue]="dash.active_families"
            ></nz-statistic>
            <small class="muted">
              {{ 'intellectualProperty.kpi.totalFamilies' | translate }}: {{ dash.total_families }}
            </small>
          </nz-card>

          <nz-card
            nzSize="small"
            [class.warn]="dash.alert_window.d30 + dash.alert_window.grace > 0"
          >
            <div class="kpi-title">{{ 'intellectualProperty.kpi.alertWindow' | translate }}</div>
            <div class="window">
              @for (slot of windowSlots(dash.alert_window); track slot.key) {
                <div>
                  <strong>{{ slot.value }}</strong>
                  <small>{{ 'intellectualProperty.kpi.window.' + slot.key | translate }}</small>
                </div>
              }
            </div>
          </nz-card>

          <nz-card nzSize="small">
            <div class="kpi-title">
              {{ 'intellectualProperty.kpi.protectedRevenue' | translate }}
            </div>
            @for (entry of entries(dash.protected_revenue); track entry[0]) {
              <nz-statistic [nzValue]="entry[1] | money: entry[0]"></nz-statistic>
            } @empty {
              <span class="muted">{{ 'intellectualProperty.kpi.none' | translate }}</span>
            }
            <small class="muted">{{ 'intellectualProperty.kpi.trailingYear' | translate }}</small>
          </nz-card>

          <nz-card nzSize="small">
            <div class="kpi-title">
              {{ 'intellectualProperty.kpi.quarterRoyalties' | translate }}
              <small class="muted">{{ dash.quarter.start }} / {{ dash.quarter.end }}</small>
            </div>
            @for (entry of entries(dash.quarterly_net_royalties.receivable); track entry[0]) {
              <nz-statistic
                [nzTitle]="'intellectualProperty.kpi.receivable' | translate"
                [nzValue]="entry[1] | money: entry[0]"
              ></nz-statistic>
            }
            @for (entry of entries(dash.quarterly_net_royalties.payable); track entry[0]) {
              <nz-statistic
                [nzTitle]="'intellectualProperty.kpi.payable' | translate"
                [nzValue]="entry[1] | money: entry[0]"
              ></nz-statistic>
            }
            @if (
              entries(dash.quarterly_net_royalties.receivable).length === 0 &&
              entries(dash.quarterly_net_royalties.payable).length === 0
            ) {
              <span class="muted">{{ 'intellectualProperty.kpi.none' | translate }}</span>
            }
          </nz-card>

          <nz-card nzSize="small">
            <div class="kpi-title">
              {{ 'intellectualProperty.kpi.patentBoxSavings' | translate }}
              <small class="muted">{{ dash.patent_box_savings.fiscal_year }}</small>
            </div>
            @for (entry of entries(dash.patent_box_savings.amounts); track entry[0]) {
              <nz-statistic [nzValue]="entry[1] | money: entry[0]"></nz-statistic>
            } @empty {
              <span class="muted">{{ 'intellectualProperty.kpi.none' | translate }}</span>
            }
          </nz-card>
        </div>

        <nz-card
          nzSize="small"
          class="block"
          [nzTitle]="'intellectualProperty.dashboard.upcomingDeadlines' | translate"
        >
          <nz-table
            #deadlines
            nzSize="small"
            [nzData]="dash.upcoming_deadlines"
            [nzShowPagination]="false"
          >
            <thead>
              <tr>
                <th scope="col">{{ 'intellectualProperty.column.dueDate' | translate }}</th>
                <th scope="col">{{ 'intellectualProperty.column.application' | translate }}</th>
                <th scope="col">{{ 'intellectualProperty.column.feeType' | translate }}</th>
                <th scope="col">{{ 'intellectualProperty.column.status' | translate }}</th>
                <th scope="col" class="num">
                  {{ 'intellectualProperty.column.amount' | translate }}
                </th>
              </tr>
            </thead>
            <tbody>
              @for (row of deadlines.data; track row.id) {
                <tr>
                  <td>{{ row.due_date }}</td>
                  <td>
                    {{ row.application_number }} <small class="muted">{{ row.country_code }}</small>
                  </td>
                  <td>{{ 'intellectualProperty.feeType.' + row.fee_type | translate }}</td>
                  <td>
                    <nz-tag [nzColor]="annuityColor(row.payment_status)">{{
                      'intellectualProperty.annuityStatus.' + row.payment_status | translate
                    }}</nz-tag>
                  </td>
                  <td class="num">{{ row.amount | money: row.currency }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (dash.upcoming_deadlines.length === 0) {
            <nz-empty
              [nzNotFoundContent]="'intellectualProperty.dashboard.noDeadlines' | translate"
            ></nz-empty>
          }
        </nz-card>
      }

      <nz-card
        nzSize="small"
        class="block"
        [nzTitle]="'intellectualProperty.map.title' | translate"
      >
        <app-ip-coverage-map
          [countries]="store.coverage()"
          [selected]="store.selectedCountry()"
          (countrySelected)="store.selectCountry($event)"
        ></app-ip-coverage-map>

        @if (store.otherCountries().length > 0) {
          <div class="others">
            <span class="muted">{{ 'intellectualProperty.map.other' | translate }}</span>
            @for (entry of store.otherCountries(); track entry.country_code) {
              <nz-tag
                class="other"
                role="button"
                tabindex="0"
                [nzColor]="fill[entry.status]"
                (click)="store.selectCountry(entry.country_code)"
                (keydown.enter)="store.selectCountry(entry.country_code)"
                >{{ entry.country_code }}</nz-tag
              >
            }
          </div>
        }

        <div class="filter-bar">
          @if (store.selectedCountry(); as code) {
            <nz-tag nzMode="closeable" (nzOnClose)="store.selectCountry(code)">{{ code }}</nz-tag>
          }
        </div>

        <nz-table #filings nzSize="small" [nzData]="store.filings()" [nzPageSize]="10">
          <thead>
            <tr>
              <th scope="col">{{ 'intellectualProperty.column.family' | translate }}</th>
              <th scope="col">{{ 'intellectualProperty.column.office' | translate }}</th>
              <th scope="col">{{ 'intellectualProperty.column.application' | translate }}</th>
              <th scope="col">{{ 'intellectualProperty.column.status' | translate }}</th>
              <th scope="col">{{ 'intellectualProperty.field.expirationDate' | translate }}</th>
              <th scope="col"></th>
            </tr>
          </thead>
          <tbody>
            @for (row of filings.data; track row.id) {
              <tr>
                <td>
                  {{ row.family_code }} <small class="muted">{{ row.family_title }}</small>
                </td>
                <td>
                  {{ 'intellectualProperty.office.' + row.office | translate }}
                  <small class="muted">{{ row.country_code }}</small>
                </td>
                <td>{{ row.application_number }}</td>
                <td>{{ 'intellectualProperty.status.' + row.status | translate }}</td>
                <td>{{ row.expiration_date }}</td>
                <td class="actions">
                  <a
                    nz-button
                    nzSize="small"
                    [routerLink]="['/intellectual-property/families']"
                    [queryParams]="{ q: row.family_code }"
                    >{{ 'intellectualProperty.action.open' | translate }}</a
                  >
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
        @if (!store.loading() && store.filings().length === 0) {
          <nz-empty
            [nzNotFoundContent]="'intellectualProperty.dashboard.noFilings' | translate"
          ></nz-empty>
        }
      </nz-card>

      <nz-card
        nzSize="small"
        class="block"
        [nzTitle]="'intellectualProperty.traceability.title' | translate"
      >
        <p class="muted">{{ 'intellectualProperty.traceability.hint' | translate }}</p>
        <nz-table #trace nzSize="small" [nzData]="store.traceability()" [nzPageSize]="10">
          <thead>
            <tr>
              <th scope="col">{{ 'intellectualProperty.column.family' | translate }}</th>
              <th scope="col">{{ 'intellectualProperty.column.skus' | translate }}</th>
              <th scope="col" class="num">
                {{ 'intellectualProperty.column.assetValue' | translate }}
              </th>
              <th scope="col" class="num">
                {{ 'intellectualProperty.column.protectedRevenue' | translate }}
              </th>
              <th scope="col">{{ 'intellectualProperty.column.nexus' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of trace.data; track row.family_id) {
              <tr>
                <th scope="row">
                  {{ row.code }}
                  <small class="muted">{{ row.title }}</small>
                  <small class="muted">{{
                    'intellectualProperty.ipType.' + row.ip_type | translate
                  }}</small>
                </th>
                <td>
                  @for (sku of row.skus; track sku) {
                    <nz-tag>{{ sku }}</nz-tag>
                  } @empty {
                    <span class="muted">{{
                      'intellectualProperty.traceability.noSkus' | translate
                    }}</span>
                  }
                </td>
                <td class="num">{{ row.asset_value | number: '1.2-2' }}</td>
                <td class="num">
                  @for (entry of entries(row.protected_revenue); track entry[0]) {
                    <div>{{ entry[1] | money: entry[0] }}</div>
                  }
                </td>
                <td>
                  @if (row.oecd_nexus_ratio !== null) {
                    <nz-tag [nzColor]="nexusColor(row.oecd_nexus_ratio)"
                      >{{ percent(row.oecd_nexus_ratio) }}%</nz-tag
                    >
                  } @else {
                    <span class="muted">{{
                      'intellectualProperty.traceability.noNexus' | translate
                    }}</span>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    </nz-spin>
  `,
  styles: `
    .kpis {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }

    .kpis .warn {
      border-color: var(--ant-warning-color, #faad14);
    }

    .kpi-title {
      font-size: 14px;
      color: var(--ant-text-color-secondary, #595959);
      margin-bottom: 4px;
    }

    .window {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      text-align: center;
    }

    .window strong {
      display: block;
      font-size: 22px;
    }

    .block {
      margin-bottom: 16px;
    }

    .feedback {
      margin-bottom: 12px;
    }

    .others {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      align-items: center;
      margin: 8px 0;
    }

    .other {
      cursor: pointer;
    }

    .filter-bar {
      min-height: 8px;
      margin-bottom: 8px;
    }

    .num {
      text-align: right;
      white-space: nowrap;
    }

    .actions {
      text-align: right;
    }

    .muted {
      color: var(--ant-text-color-secondary, #595959);
    }

    small.muted {
      display: block;
    }
  `,
})
export class IpDashboardComponent implements OnInit {
  readonly store = inject(IpDashboardStore);

  readonly annuityColor = annuityColor;
  readonly nexusColor = nexusColor;
  readonly entries = moneyEntries;
  readonly percent = ratioToPercent;
  readonly fill = COVERAGE_FILL;

  ngOnInit(): void {
    void this.store.load();
  }

  windowSlots(window: { d90: number; d60: number; d30: number; grace: number }) {
    return [
      { key: 'd90', value: window.d90 },
      { key: 'd60', value: window.d60 },
      { key: 'd30', value: window.d30 },
      { key: 'grace', value: window.grace },
    ];
  }
}
