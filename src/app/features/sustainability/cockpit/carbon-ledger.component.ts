import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule, NzTableQueryParams } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { EsgApiService, EsgEmissionEntry, EsgEntryFilters, EsgEntryOrigin, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { CarbonLedgerDrawerComponent } from './carbon-ledger-drawer.component';
import { EmissionEntryModalComponent } from './emission-entry-modal.component';

/** Category codes of the ledger filter: the seven GHG categories of the cockpit (the API accepts the stored category code). */
const CATEGORY_FILTERS: readonly { code: string; stored: string }[] = [
  { code: 'StationaryCombustion', stored: 'stationary_combustion' },
  { code: 'MobileFleet', stored: 'mobile_combustion' },
  { code: 'PurchasedElectricity', stored: 'purchased_electricity' },
  { code: 'PurchasedGoodsCat1', stored: 'purchased_goods_services' },
  { code: 'FreightTransportCat4', stored: 'upstream_transport' },
  { code: 'BusinessTravelCat6', stored: 'business_travel' },
  { code: 'EmployeeCommutingCat7', stored: 'employee_commuting' },
];

/**
 * Filterable, sortable emission ledger of a reporting period (server-side paging). A row opens the audit drawer; a manual entry can
 * be added while the period is open.
 */
@Component({
  selector: 'app-carbon-ledger',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    TranslatePipe,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    CarbonLedgerDrawerComponent,
    EmissionEntryModalComponent,
  ],
  template: `
    <div class="filters">
      <nz-select class="filter" nzAllowClear [nzPlaceHolder]="'ESG_COCKPIT.FILTER_SCOPE' | translate" [ngModel]="filters().scope ?? null" (ngModelChange)="setFilter({ scope: $event ?? undefined })">
        @for (scope of [1, 2, 3]; track scope) {
          <nz-option [nzValue]="scope" [nzLabel]="'ESG_COCKPIT.SCOPE_' + scope | translate"></nz-option>
        }
      </nz-select>
      <nz-select class="filter" nzAllowClear [nzPlaceHolder]="'ESG_COCKPIT.FILTER_CATEGORY' | translate" [ngModel]="filters().category ?? null" (ngModelChange)="setFilter({ category: $event ?? undefined })">
        @for (category of categories; track category.code) {
          <nz-option [nzValue]="category.stored" [nzLabel]="'esgApi.ghg.' + category.code | translate"></nz-option>
        }
      </nz-select>
      <nz-select class="filter" nzAllowClear [nzPlaceHolder]="'ESG_COCKPIT.FILTER_ORIGIN' | translate" [ngModel]="filters().origin ?? null" (ngModelChange)="setFilter({ origin: $event ?? undefined })">
        @for (origin of origins; track origin) {
          <nz-option [nzValue]="origin" [nzLabel]="'ESG_COCKPIT.ORIGIN_' + origin.toUpperCase() | translate"></nz-option>
        }
      </nz-select>
      <nz-select class="filter" nzAllowClear [nzPlaceHolder]="'ESG_COCKPIT.FILTER_VERIFIED' | translate" [ngModel]="verifiedValue()" (ngModelChange)="setVerified($event)">
        <nz-option nzValue="1" [nzLabel]="'ESG_COCKPIT.VERIFIED' | translate"></nz-option>
        <nz-option nzValue="0" [nzLabel]="'ESG_COCKPIT.NOT_VERIFIED' | translate"></nz-option>
      </nz-select>
      <input nz-input class="search" [placeholder]="'ESG_COCKPIT.FILTER_SEARCH' | translate" [ngModel]="filters().search ?? ''" (ngModelChange)="searchText.set($event)" (keydown.enter)="setFilter({ search: searchText() || undefined })" />
      <span class="spacer"></span>
      @if (editable()) {
        <button nz-button nzType="primary" data-testid="add-entry" (click)="entryModalVisible.set(true)">{{ 'ESG_COCKPIT.ADD_ENTRY' | translate }}</button>
      }
    </div>

    <nz-table
      #table
      nzSize="small"
      nzFrontPagination="false"
      [nzData]="entries()"
      [nzLoading]="loading()"
      [nzTotal]="total()"
      [nzPageIndex]="pageIndex()"
      [nzPageSize]="pageSize"
      (nzQueryParams)="onQuery($event)"
    >
      <thead>
        <tr>
          <th nzColumnKey="activity_date" [nzSortFn]="true">{{ 'ESG_COCKPIT.COL_DATE' | translate }}</th>
          <th nzColumnKey="scope" [nzSortFn]="true">{{ 'ESG_COCKPIT.COL_SCOPE' | translate }}</th>
          <th nzColumnKey="category" [nzSortFn]="true">{{ 'ESG_COCKPIT.COL_CATEGORY' | translate }}</th>
          <th>{{ 'ESG_COCKPIT.COL_SOURCE' | translate }}</th>
          <th class="num">{{ 'ESG_COCKPIT.COL_QUANTITY' | translate }}</th>
          <th>{{ 'ESG_COCKPIT.COL_FACTOR' | translate }}</th>
          <th class="num" nzColumnKey="co2e_kg" [nzSortFn]="true">{{ 'ESG_COCKPIT.COL_CO2E' | translate }}</th>
          <th class="num">{{ 'ESG_COCKPIT.COL_MARKET' | translate }}</th>
          <th>{{ 'ESG_COCKPIT.COL_ORIGIN' | translate }}</th>
          <th>{{ 'ESG_COCKPIT.COL_VERIFIED' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (entry of table.data; track entry.id) {
          <tr class="row" data-testid="ledger-row" (click)="open(entry)">
            <td>{{ entry.activity_date }}</td>
            <td><nz-tag>{{ 'ESG_COCKPIT.SCOPE_' + entry.scope | translate }}</nz-tag></td>
            <td>{{ 'esgApi.ghg.' + entry.ghg_category | translate }}</td>
            <td>{{ entry.source_document_number ?? entry.reference ?? '-' }}</td>
            <td class="num">{{ entry.activity_quantity | number: '1.0-4' }} {{ entry.activity_unit }}</td>
            <td>{{ entry.factor_code }} v{{ entry.factor_version }}</td>
            <td class="num">{{ entry.co2e_kg | number: '1.0-2' }}</td>
            <td class="num">{{ entry.market_based_co2e_kg === null ? '-' : (entry.market_based_co2e_kg | number: '1.0-2') }}</td>
            <td><nz-tag [nzColor]="entry.origin === 'manual' ? 'default' : 'blue'">{{ 'ESG_COCKPIT.ORIGIN_' + entry.origin.toUpperCase() | translate }}</nz-tag></td>
            <td>
              @if (entry.is_verified) {
                <nz-tag nzColor="green">{{ 'ESG_COCKPIT.VERIFIED' | translate }}</nz-tag>
              } @else {
                <nz-tag>{{ 'ESG_COCKPIT.NOT_VERIFIED' | translate }}</nz-tag>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <app-carbon-ledger-drawer
      [visible]="drawerVisible()"
      [entry]="selected()"
      [editable]="editable()"
      (closed)="drawerVisible.set(false)"
      (verifiedChange)="onVerified($event)"
    />
    <app-emission-entry-modal
      [visible]="entryModalVisible()"
      [periodId]="periodId()"
      [periodStart]="periodStart()"
      [periodEnd]="periodEnd()"
      (closed)="entryModalVisible.set(false)"
      (saved)="onEntrySaved()"
    />
  `,
  styles: `
    .filters {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 12px;
      align-items: center;
    }

    .filter {
      min-width: 160px;
    }

    .search {
      width: 220px;
    }

    .spacer {
      flex: 1;
    }

    .num {
      text-align: right;
      white-space: nowrap;
    }

    .row {
      cursor: pointer;
    }
  `,
})
export class CarbonLedgerComponent {
  private readonly api = inject(EsgApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly periodId = input.required<string | null>();
  readonly periodStart = input<string>('');
  readonly periodEnd = input<string>('');
  readonly editable = input<boolean>(true);
  /** Bumped by the cockpit after an automatic calculation or an import, so the ledger reloads. */
  readonly refreshKey = input<number>(0);
  readonly changed = output<void>();

  readonly categories = CATEGORY_FILTERS;
  readonly origins: readonly EsgEntryOrigin[] = ['manual', 'auto', 'ocr'];
  readonly pageSize = 15;

  readonly entries = signal<EsgEmissionEntry[]>([]);
  readonly total = signal(0);
  readonly pageIndex = signal(1);
  readonly loading = signal(false);
  readonly filters = signal<EsgEntryFilters>({ sort: 'activity_date', direction: 'desc' });
  readonly searchText = signal('');
  readonly selected = signal<EsgEmissionEntry | null>(null);
  readonly drawerVisible = signal(false);
  readonly entryModalVisible = signal(false);

  constructor() {
    // A different period or a refresh request reloads the first page.
    effect(() => {
      this.periodId();
      this.refreshKey();
      untracked(() => {
        this.pageIndex.set(1);
        this.load();
      });
    });
  }

  verifiedValue(): string | null {
    const verified = this.filters().is_verified;
    return verified === undefined ? null : verified ? '1' : '0';
  }

  setVerified(value: string | null): void {
    this.setFilter({ is_verified: value === null ? undefined : value === '1' });
  }

  setFilter(change: Partial<EsgEntryFilters>): void {
    this.filters.update((current) => ({ ...current, ...change }));
    this.pageIndex.set(1);
    this.load();
  }

  onQuery(params: NzTableQueryParams): void {
    const sort = params.sort.find((item) => item.value !== null);
    const key = sort?.key;
    const sortKey = key === 'activity_date' || key === 'co2e_kg' || key === 'scope' || key === 'category' ? key : 'activity_date';
    this.filters.update((current) => ({ ...current, sort: sortKey, direction: sort?.value === 'ascend' ? 'asc' : 'desc' }));
    this.pageIndex.set(params.pageIndex);
    this.load();
  }

  open(entry: EsgEmissionEntry): void {
    this.selected.set(entry);
    this.drawerVisible.set(true);
  }

  onVerified(entry: EsgEmissionEntry): void {
    this.selected.set(entry);
    this.entries.update((rows) => rows.map((row) => (row.id === entry.id ? entry : row)));
    this.changed.emit();
  }

  onEntrySaved(): void {
    this.entryModalVisible.set(false);
    this.pageIndex.set(1);
    this.load();
    this.changed.emit();
  }

  private load(): void {
    const id = this.periodId();
    if (id === null) {
      this.entries.set([]);
      this.total.set(0);
      return;
    }

    this.loading.set(true);
    this.api.getEntries(id, { ...this.filters(), page: this.pageIndex(), per_page: this.pageSize }).subscribe({
      next: (response) => {
        this.entries.set(response.data);
        this.total.set(response.meta?.total ?? response.data.length);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.message.error(this.translate.instant('ESG_COCKPIT.ACTION_ERROR'));
      },
    });
  }
}
