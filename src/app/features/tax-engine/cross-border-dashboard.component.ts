import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService, TeCountrySales, TeOssRegimeType, TeOssReturn, TeReturnStatus } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { EuropeTileMapComponent } from './europe-tile-map.component';
import { CrossBorderStore, TaxEngineDictionaryStore } from './tax-engine.stores';
import {
  errorText,
  gaugeStatus,
  mapTiles,
  quarterOf,
  quartersOfYear,
  toNumber,
} from './tax-engine.util';

const STATUS_COLORS: Record<TeReturnStatus, string> = {
  draft: 'default',
  validated: 'blue',
  exported: 'gold',
  submitted: 'green',
};

/**
 * Quarterly OSS / IOSS and Swiss distance-sales dashboard. The threshold monitors show the EUR 10,000 EU OSS and the CHF 100,000 Swiss mail-order
 * progress with the switches of the voluntary elections; the tile map and the table break the cross-border revenue down by destination country; the
 * return manager compiles the quarter, opens the lines by Member State of consumption (with the LIPE exclusion badge) and exports the XML for the
 * Agenzia delle Entrate portal.
 */
@Component({
  selector: 'app-cross-border-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    EuropeTileMapComponent,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzSwitchModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [CrossBorderStore],
  styleUrl: './tax-engine.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.TAX_ENGINE_CROSS_BORDER' | translate"
      [subtitle]="'TAXENG.DASH.subtitle' | translate"
    ></app-page-header>

    @if (loadMessage(); as message) {
      <nz-alert class="te-feedback" data-test="load-error" nzType="error" nzShowIcon [nzMessage]="message"></nz-alert>
    }
    @if (feedback(); as note) {
      <nz-alert
        class="te-feedback"
        data-test="feedback"
        nzShowIcon
        nzCloseable
        [nzType]="note.type"
        [nzMessage]="feedbackText()"
        (nzOnClose)="store.dismissFeedback()"
      ></nz-alert>
    }

    <div class="te-toolbar">
      <nz-select data-test="year" [ngModel]="store.year()" (ngModelChange)="changePeriod($event, store.quarter())">
        @for (year of years; track year) {
          <nz-option [nzValue]="year" [nzLabel]="'' + year"></nz-option>
        }
      </nz-select>
      <nz-select
        data-test="quarter"
        [ngModel]="store.quarter()"
        (ngModelChange)="changePeriod(store.year(), $event)"
      >
        <nz-option [nzValue]="null" [nzLabel]="'TAXENG.DASH.wholeYear' | translate"></nz-option>
        @for (quarter of [1, 2, 3, 4]; track quarter) {
          <nz-option [nzValue]="quarter" [nzLabel]="'Q' + quarter"></nz-option>
        }
      </nz-select>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.summary(); as summary) {
        <div class="te-gauges" data-test="gauges">
          <nz-card [nzTitle]="'TAXENG.DASH.ossGauge' | translate" class="te-card" data-test="oss-gauge">
            <nz-progress
              [nzPercent]="summary.thresholds.oss.percent"
              [nzStatus]="status(summary.thresholds.oss.percent, summary.thresholds.oss.exceeded)"
              [nzFormat]="percentFormat"
            ></nz-progress>
            <p>
              <strong>{{ summary.thresholds.oss.volume | number: '1.2-2' }}</strong> /
              {{ summary.thresholds.oss.threshold | number: '1.0-0' }} {{ summary.thresholds.oss.currency }}
              <nz-tag [nzColor]="summary.thresholds.oss.exceeded ? 'red' : 'green'">{{
                (summary.thresholds.oss.exceeded ? 'TAXENG.DASH.regimeApplies' : 'TAXENG.DASH.originVat') | translate
              }}</nz-tag>
            </p>
            <label class="te-field te-field--inline">
              <nz-switch
                data-test="oss-opt-in"
                [nzLoading]="store.busy()"
                [ngModel]="summary.settings.oss_voluntary_opt_in"
                (ngModelChange)="store.saveSettings({ oss_voluntary_opt_in: $event })"
              ></nz-switch>
              <span>{{ 'TAXENG.DASH.ossOptIn' | translate }}</span>
            </label>
            <label class="te-field te-field--inline">
              <nz-switch
                data-test="ioss-registered"
                [nzLoading]="store.busy()"
                [ngModel]="summary.settings.ioss_registered"
                (ngModelChange)="store.saveSettings({ ioss_registered: $event })"
              ></nz-switch>
              <span>{{ 'TAXENG.DASH.iossRegistered' | translate }}</span>
            </label>
          </nz-card>
          <nz-card [nzTitle]="'TAXENG.DASH.mailOrderGauge' | translate" class="te-card" data-test="mail-order-gauge">
            <nz-progress
              [nzPercent]="summary.thresholds.ch_mail_order.percent"
              [nzStatus]="status(summary.thresholds.ch_mail_order.percent, summary.thresholds.ch_mail_order.exceeded)"
              [nzFormat]="percentFormat"
            ></nz-progress>
            <p>
              <strong>{{ summary.thresholds.ch_mail_order.volume | number: '1.2-2' }}</strong> /
              {{ summary.thresholds.ch_mail_order.threshold | number: '1.0-0' }}
              {{ summary.thresholds.ch_mail_order.currency }}
              <nz-tag [nzColor]="summary.thresholds.ch_mail_order.exceeded ? 'red' : 'green'">{{
                (summary.thresholds.ch_mail_order.exceeded ? 'TAXENG.DASH.regimeApplies' : 'TAXENG.DASH.exportExempt')
                  | translate
              }}</nz-tag>
            </p>
            <label class="te-field te-field--inline">
              <nz-switch
                data-test="mail-order-opt-in"
                [nzLoading]="store.busy()"
                [ngModel]="summary.settings.ch_mail_order_opt_in"
                (ngModelChange)="store.saveSettings({ ch_mail_order_opt_in: $event })"
              ></nz-switch>
              <span>{{ 'TAXENG.DASH.mailOrderOptIn' | translate }}</span>
            </label>
          </nz-card>
        </div>

        <div class="te-stats">
          <nz-statistic [nzValue]="(summary.totals.revenue_eur | number: '1.2-2') ?? ''" [nzTitle]="'TAXENG.DASH.revenue' | translate" nzSuffix="EUR"></nz-statistic>
          <nz-statistic [nzValue]="(summary.totals.b2c_revenue_eur | number: '1.2-2') ?? ''" [nzTitle]="'TAXENG.DASH.b2c' | translate" nzSuffix="EUR"></nz-statistic>
          <nz-statistic [nzValue]="(summary.totals.b2b_revenue_eur | number: '1.2-2') ?? ''" [nzTitle]="'TAXENG.DASH.b2b' | translate" nzSuffix="EUR"></nz-statistic>
          <nz-statistic [nzValue]="(summary.totals.vat_collected_eur | number: '1.2-2') ?? ''" [nzTitle]="'TAXENG.DASH.vat' | translate" nzSuffix="EUR"></nz-statistic>
        </div>

        <div class="te-map-row">
          <nz-card [nzTitle]="'TAXENG.MAP.title' | translate" class="te-card">
            <app-europe-tile-map [tiles]="tiles()" [selected]="selectedCountry()" (countrySelect)="selectedCountry.set($event)"></app-europe-tile-map>
          </nz-card>
          <nz-card [nzTitle]="'TAXENG.MAP.details' | translate" class="te-card" data-test="country-details">
            @if (selectedSales(); as sales) {
              <p><strong>{{ countryLabel(sales.country_iso2) }}</strong></p>
              <p>{{ 'TAXENG.COL.revenue' | translate }}: {{ sales.revenue_eur | number: '1.2-2' }} EUR</p>
              <p>{{ 'TAXENG.DASH.b2c' | translate }}: {{ sales.b2c_revenue_eur | number: '1.2-2' }} EUR</p>
              <p>{{ 'TAXENG.DASH.b2b' | translate }}: {{ sales.b2b_revenue_eur | number: '1.2-2' }} EUR</p>
              <p>{{ 'TAXENG.COL.vatCollected' | translate }}: {{ sales.vat_collected_eur | number: '1.2-2' }} EUR</p>
              <p>{{ 'TAXENG.COL.transactions' | translate }}: {{ sales.transaction_count }}</p>
            } @else {
              <p class="te-muted">{{ 'TAXENG.MAP.pick' | translate }}</p>
            }
          </nz-card>
        </div>

        <nz-card [nzTitle]="'TAXENG.DASH.byCountry' | translate" class="te-card">
          <nz-table #countryTable [nzData]="summary.countries" nzSize="small" [nzPageSize]="10" data-test="country-table">
            <thead>
              <tr>
                <th [nzSortFn]="byIso">{{ 'TAXENG.COL.country' | translate }}</th>
                <th class="te-num" [nzSortFn]="byRevenue" nzSortOrder="descend">{{ 'TAXENG.COL.revenue' | translate }}</th>
                <th class="te-num" [nzSortFn]="byB2c">{{ 'TAXENG.DASH.b2c' | translate }}</th>
                <th class="te-num" [nzSortFn]="byB2b">{{ 'TAXENG.DASH.b2b' | translate }}</th>
                <th class="te-num" [nzSortFn]="byVat">{{ 'TAXENG.COL.vatCollected' | translate }}</th>
                <th class="te-num" [nzSortFn]="byTransactions">{{ 'TAXENG.COL.transactions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (row of countryTable.data; track row.country_iso2) {
                <tr (click)="selectedCountry.set(row.country_iso2)">
                  <td>{{ row.country_iso2 }} - {{ countryLabel(row.country_iso2) }}</td>
                  <td class="te-num">{{ row.revenue_eur | number: '1.2-2' }}</td>
                  <td class="te-num">{{ row.b2c_revenue_eur | number: '1.2-2' }}</td>
                  <td class="te-num">{{ row.b2b_revenue_eur | number: '1.2-2' }}</td>
                  <td class="te-num">{{ row.vat_collected_eur | number: '1.2-2' }}</td>
                  <td class="te-num">{{ row.transaction_count }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>
      }
    </nz-spin>

    <nz-card [nzTitle]="'TAXENG.RET.title' | translate" class="te-card" data-test="returns">
      <div class="te-toolbar">
        <nz-select data-test="return-regime" [ngModel]="regime()" (ngModelChange)="regime.set($event)">
          @for (option of regimes(); track option.value) {
            <nz-option [nzValue]="option.value" [nzLabel]="option.label"></nz-option>
          }
        </nz-select>
        <nz-select data-test="return-quarter" [ngModel]="quarter()" (ngModelChange)="quarter.set($event)">
          @for (label of quarters(); track label) {
            <nz-option [nzValue]="label" [nzLabel]="label"></nz-option>
          }
        </nz-select>
        <button nz-button nzType="primary" data-test="compile" [nzLoading]="store.busy()" (click)="store.compile(regime(), quarter())">
          {{ 'TAXENG.RET.compile' | translate }}
        </button>
      </div>
      <nz-table #returnsTable [nzData]="store.returns()" nzSize="small" [nzShowPagination]="false" data-test="returns-table">
        <thead>
          <tr>
            <th>{{ 'TAXENG.RET.quarter' | translate }}</th>
            <th>{{ 'TAXENG.RET.scheme' | translate }}</th>
            <th>{{ 'TAXENG.RET.status' | translate }}</th>
            <th class="te-num">{{ 'TAXENG.RET.base' | translate }}</th>
            <th class="te-num">{{ 'TAXENG.RET.payable' | translate }}</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          @for (row of returnsTable.data; track row.id) {
            <tr>
              <td>{{ row.quarter_period }}</td>
              <td>{{ dictionary.labelOf('oss_regime_types', row.regime_type) }}</td>
              <td>
                <nz-tag [nzColor]="statusColor(row.status)">{{ dictionary.labelOf('return_statuses', row.status) }}</nz-tag>
              </td>
              <td class="te-num">{{ row.total_taxable_base_eur | number: '1.2-2' }}</td>
              <td class="te-num">{{ row.total_oss_vat_payable_eur | number: '1.2-2' }}</td>
              <td>
                <button nz-button nzSize="small" data-test="review" (click)="store.openReturn(row.id)">
                  {{ 'TAXENG.RET.review' | translate }}
                </button>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <nz-drawer
      [nzVisible]="store.selectedReturn() !== null"
      [nzWidth]="720"
      [nzTitle]="drawerTitle()"
      (nzOnClose)="store.closeReturn()"
    >
      <ng-container *nzDrawerContent>
        @if (store.selectedReturn(); as ret) {
          <div data-test="return-detail">
            <p>
              <nz-tag [nzColor]="statusColor(ret.status)">{{ dictionary.labelOf('return_statuses', ret.status) }}</nz-tag>
              <nz-tag nzColor="purple" data-test="lipe-badge">{{ 'TAXENG.RET.lipeExcluded' | translate }}</nz-tag>
              <span>{{ 'TAXENG.RET.memberState' | translate }}: {{ ret.member_state_of_identification }}</span>
            </p>
            <nz-table #lineTable [nzData]="ret.lines ?? []" nzSize="small" [nzShowPagination]="false" data-test="return-lines">
              <thead>
                <tr>
                  <th>{{ 'TAXENG.COL.country' | translate }}</th>
                  <th>{{ 'TAXENG.COL.category' | translate }}</th>
                  <th>{{ 'TAXENG.COL.rate' | translate }}</th>
                  <th class="te-num">{{ 'TAXENG.RET.base' | translate }}</th>
                  <th class="te-num">{{ 'TAXENG.COL.vat' | translate }}</th>
                  <th class="te-num">{{ 'TAXENG.COL.documents' | translate }}</th>
                </tr>
              </thead>
              <tbody>
                @for (line of lineTable.data; track line.id) {
                  <tr>
                    <td>{{ line.country_iso2 }} - {{ countryLabel(line.country_iso2) }}</td>
                    <td>{{ dictionary.labelOf('tax_categories', line.tax_category) }}</td>
                    <td>{{ line.vat_rate_applied }} %</td>
                    <td class="te-num">{{ line.taxable_base_eur | number: '1.2-2' }}</td>
                    <td class="te-num">{{ line.vat_amount_eur | number: '1.2-2' }}</td>
                    <td class="te-num">{{ line.invoice_count }}</td>
                  </tr>
                }
              </tbody>
            </nz-table>
            <div class="te-actions">
              <button nz-button data-test="export-xml" [disabled]="ret.status === 'draft' || store.busy()" (click)="store.exportXml(ret.id)">
                {{ 'TAXENG.RET.export' | translate }}
              </button>
              <button
                nz-button
                nzType="primary"
                data-test="download-xml"
                [disabled]="ret.exported_xml_file_id === null"
                (click)="store.downloadXml(ret.id, fileName(ret))"
              >
                {{ 'TAXENG.RET.download' | translate }}
              </button>
              <button nz-button data-test="submit" [disabled]="ret.status !== 'exported' || store.busy()" (click)="store.submit(ret.id)">
                {{ 'TAXENG.RET.markSubmitted' | translate }}
              </button>
            </div>
          </div>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class CrossBorderDashboardComponent implements OnInit {
  protected readonly store = inject(CrossBorderStore);
  protected readonly dictionary = inject(TaxEngineDictionaryStore);
  private readonly i18n = inject(I18nService);

  protected readonly years = Array.from({ length: 5 }, (_, index) => new Date().getFullYear() - index);
  protected readonly selectedCountry = signal<string | null>(null);
  protected readonly regime = signal<TeOssRegimeType>('OSS_UNION');
  protected readonly quarter = signal(quarterOf(new Date()));
  protected readonly percentFormat = (percent: number): string => `${percent}%`;

  protected readonly feedback = this.store.feedback;
  protected readonly regimes = computed(() => this.dictionary.catalogs()?.oss_regime_types ?? []);
  protected readonly quarters = computed(() => quartersOfYear(this.store.year()));
  protected readonly tiles = computed(() => mapTiles(this.store.summary()?.countries ?? []));
  protected readonly selectedSales = computed<TeCountrySales | null>(() => {
    const iso = this.selectedCountry();
    return iso === null ? null : (this.store.summary()?.countries.find((row) => row.country_iso2 === iso) ?? null);
  });
  protected readonly loadMessage = computed(() => {
    const failure = this.store.loadError();
    return failure ? errorText(failure, (key, params) => this.i18n.translate(key, params)) : null;
  });
  protected readonly feedbackText = computed(() => {
    const note = this.store.feedback();
    if (!note) {
      return '';
    }
    return note.outcome.ok
      ? this.i18n.translate(note.key)
      : errorText(note.outcome, (key, params) => this.i18n.translate(key, params));
  });
  protected readonly drawerTitle = computed(() => {
    const ret = this.store.selectedReturn();
    return ret ? `${this.i18n.translate('TAXENG.RET.drawerTitle')} ${ret.quarter_period}` : '';
  });

  protected readonly byIso = (a: TeCountrySales, b: TeCountrySales): number => a.country_iso2.localeCompare(b.country_iso2);
  protected readonly byRevenue = (a: TeCountrySales, b: TeCountrySales): number => toNumber(a.revenue_eur) - toNumber(b.revenue_eur);
  protected readonly byB2c = (a: TeCountrySales, b: TeCountrySales): number => toNumber(a.b2c_revenue_eur) - toNumber(b.b2c_revenue_eur);
  protected readonly byB2b = (a: TeCountrySales, b: TeCountrySales): number => toNumber(a.b2b_revenue_eur) - toNumber(b.b2b_revenue_eur);
  protected readonly byVat = (a: TeCountrySales, b: TeCountrySales): number => toNumber(a.vat_collected_eur) - toNumber(b.vat_collected_eur);
  protected readonly byTransactions = (a: TeCountrySales, b: TeCountrySales): number => a.transaction_count - b.transaction_count;

  ngOnInit(): void {
    void this.dictionary.load();
    void this.store.load();
  }

  protected status(percent: number, exceeded: boolean) {
    return gaugeStatus(percent, exceeded);
  }

  protected statusColor(status: TeReturnStatus): string {
    return STATUS_COLORS[status];
  }

  protected countryLabel(iso: string): string {
    return this.dictionary.labelOf('countries', iso);
  }

  protected fileName(ret: TeOssReturn): string {
    return `${ret.regime_type.toLowerCase()}_${ret.member_state_of_identification}_${ret.quarter_period.replace('-', '')}.xml`;
  }

  protected changePeriod(year: number, quarter: number | null): void {
    if (year !== this.store.year()) {
      this.quarter.set(`${year}-Q${Math.floor(new Date().getMonth() / 3) + 1}`);
    }
    void this.store.setPeriod(year, quarter);
  }
}
