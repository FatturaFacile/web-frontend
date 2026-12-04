import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule, NzTableQueryParams } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ESG_LIBRARY_DATABASES, EsgApiService, EsgLibraryFactor, EsgLibraryFilters, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { ESG_DATABASE_KEYS } from './esg-cockpit.util';

/** Searchable reference table of the BAFU/FOEN, ISPRA, DEFRA and Ecoinvent emission factors by region, scope, unit and year. */
@Component({
  selector: 'app-emission-factor-explorer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, FormsModule, TranslatePipe, NzButtonModule, NzInputModule, NzSelectModule, NzTableModule, NzTagModule],
  template: `
    <div class="filters">
      <nz-select class="filter" nzAllowClear [nzPlaceHolder]="'ESG_COCKPIT.LIB_DATABASE' | translate" [ngModel]="filters().source_database ?? null" (ngModelChange)="setFilter({ source_database: $event ?? undefined })">
        @for (database of databases; track database) {
          <nz-option [nzValue]="database" [nzLabel]="databaseKeys[database] | translate"></nz-option>
        }
      </nz-select>
      <nz-select class="filter" nzAllowClear [nzPlaceHolder]="'ESG_COCKPIT.COL_REGION' | translate" [ngModel]="filters().region ?? null" (ngModelChange)="setFilter({ region: $event ?? undefined })">
        @for (region of regions; track region) {
          <nz-option [nzValue]="region" [nzLabel]="region"></nz-option>
        }
      </nz-select>
      <nz-select class="filter" nzAllowClear [nzPlaceHolder]="'ESG_COCKPIT.FILTER_SCOPE' | translate" [ngModel]="filters().scope ?? null" (ngModelChange)="setFilter({ scope: $event ?? undefined })">
        @for (scope of [1, 2, 3]; track scope) {
          <nz-option [nzValue]="scope" [nzLabel]="'ESG_COCKPIT.SCOPE_' + scope | translate"></nz-option>
        }
      </nz-select>
      <nz-select class="filter" nzAllowClear [nzPlaceHolder]="'ESG_COCKPIT.COL_UNIT' | translate" [ngModel]="filters().unit ?? null" (ngModelChange)="setFilter({ unit: $event ?? undefined })">
        @for (unit of units; track unit) {
          <nz-option [nzValue]="unit" [nzLabel]="unit"></nz-option>
        }
      </nz-select>
      <input nz-input class="year" type="number" [placeholder]="'ESG_COCKPIT.COL_YEAR' | translate" [ngModel]="filters().source_year ?? null" (ngModelChange)="setFilter({ source_year: $event ? Number($event) : undefined })" />
      <input nz-input class="search" [placeholder]="'ESG_COCKPIT.FILTER_SEARCH' | translate" [ngModel]="searchText()" (ngModelChange)="searchText.set($event)" (keydown.enter)="setFilter({ search: searchText() || undefined })" />
      <span class="spacer"></span>
      @if (editable()) {
        <button nz-button data-testid="install-library" [nzLoading]="installing()" (click)="install()">{{ 'ESG_COCKPIT.LIB_INSTALL' | translate }}</button>
      }
    </div>

    <nz-table nzSize="small" nzFrontPagination="false" [nzData]="factors()" [nzLoading]="loading()" [nzTotal]="total()" [nzPageIndex]="pageIndex()" [nzPageSize]="pageSize" (nzQueryParams)="onQuery($event)">
      <thead>
        <tr>
          <th>{{ 'ESG_COCKPIT.LIB_DATABASE' | translate }}</th>
          <th>{{ 'ESG_COCKPIT.COL_FACTOR' | translate }}</th>
          <th>{{ 'ESG_COCKPIT.COL_SCOPE' | translate }}</th>
          <th>{{ 'ESG_COCKPIT.COL_REGION' | translate }}</th>
          <th>{{ 'ESG_COCKPIT.COL_UNIT' | translate }}</th>
          <th class="num">{{ 'ESG_COCKPIT.LIB_VALUE' | translate }}</th>
          <th class="num">{{ 'ESG_COCKPIT.LIB_MARKET' | translate }}</th>
          <th>{{ 'ESG_COCKPIT.COL_YEAR' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (factor of factors(); track factor.id) {
          <tr>
            <td>
              @if (factor.source_database) {
                <nz-tag>{{ databaseKeys[factor.source_database] | translate }}</nz-tag>
              }
            </td>
            <td>
              {{ factor.name }}
              @if (factor.source_reference_url) {
                <a [href]="factor.source_reference_url" target="_blank" rel="noopener noreferrer">↗</a>
              }
              <div class="muted">{{ factor.code }} v{{ factor.version }}</div>
            </td>
            <td>{{ 'ESG_COCKPIT.SCOPE_' + factor.scope | translate }}</td>
            <td>{{ factor.region }}</td>
            <td>{{ factor.unit }}</td>
            <td class="num">{{ factor.kg_co2e_per_unit | number: '1.0-8' }}</td>
            <td class="num">{{ factor.market_based_kg_co2e_per_unit === null ? '-' : (factor.market_based_kg_co2e_per_unit | number: '1.0-8') }}</td>
            <td>{{ factor.source_year }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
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
      min-width: 150px;
    }

    .year {
      width: 110px;
    }

    .search {
      width: 200px;
    }

    .spacer {
      flex: 1;
    }

    .num {
      text-align: right;
      white-space: nowrap;
    }

    .muted {
      color: var(--text-secondary);
      font-size: 12px;
    }
  `,
})
export class EmissionFactorExplorerComponent {
  private readonly api = inject(EsgApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly editable = input<boolean>(true);

  readonly databases = ESG_LIBRARY_DATABASES;
  readonly databaseKeys = ESG_DATABASE_KEYS;
  readonly regions = ['CH', 'IT', 'EU', 'GLOBAL'] as const;
  readonly units = ['kWh', 'm3', 'l', 'kg', 'km', 'tkm', 'night', 'EUR', 'CHF'] as const;
  readonly pageSize = 15;
  readonly Number = Number;

  readonly factors = signal<EsgLibraryFactor[]>([]);
  readonly total = signal(0);
  readonly pageIndex = signal(1);
  readonly loading = signal(false);
  readonly installing = signal(false);
  readonly filters = signal<EsgLibraryFilters>({});
  readonly searchText = signal('');

  setFilter(change: Partial<EsgLibraryFilters>): void {
    this.filters.update((current) => ({ ...current, ...change }));
    this.pageIndex.set(1);
    this.load();
  }

  onQuery(params: NzTableQueryParams): void {
    this.pageIndex.set(params.pageIndex);
    this.load();
  }

  install(): void {
    this.installing.set(true);
    this.api.installOfficialLibrary().subscribe({
      next: (result) => {
        this.installing.set(false);
        this.message.success(this.translate.instant('ESG_COCKPIT.LIB_INSTALLED', { count: result.created }));
        this.pageIndex.set(1);
        this.load();
      },
      error: () => {
        this.installing.set(false);
        this.message.error(this.translate.instant('ESG_COCKPIT.ACTION_ERROR'));
      },
    });
  }

  private load(): void {
    this.loading.set(true);
    this.api.getLibrary({ ...this.filters(), page: this.pageIndex(), per_page: this.pageSize }).subscribe({
      next: (response) => {
        this.factors.set(response.data as EsgLibraryFactor[]);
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
