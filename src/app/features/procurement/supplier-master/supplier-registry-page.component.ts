import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { I18nService } from '@core/i18n/i18n.service';
import {
  ExportFormat,
  MASTER_STATUSES,
  MasterStatus,
  RATING_TIERS,
  RatingTier,
  RegistryFilters,
  RegistrySortField,
  SUPPLIER_COUNTRIES,
  SupplierCountry,
} from '@domain/procurement/supplier-master.models';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDropdownModule } from 'ng-zorro-antd/dropdown';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzIconModule } from 'ng-zorro-antd/icon';
import { NzMenuModule } from 'ng-zorro-antd/menu';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule, NzTableQueryParams } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { debounceTime, distinctUntilChanged, Subject } from 'rxjs';
import { activeFilterCount, issueKey, masterStatusColor, tierColor } from './supplier-master.helpers';
import { SupplierMasterStore } from './supplier-master.store';

const DEFAULT_PAGE_SIZE = 25;

interface SortState {
  field: RegistrySortField;
  direction: 'asc' | 'desc';
}

/**
 * The supplier registry hub: server-side paging, sorting and filtering of the suppliers of both countries with their
 * qualification status, rating tier, certification alerts and purchase order block flag, plus the audited export.
 */
@Component({
  selector: 'app-supplier-registry-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [SupplierMasterStore],
  imports: [
    DecimalPipe,
    FormsModule,
    RouterLink,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDropdownModule,
    NzEmptyModule,
    NzIconModule,
    NzInputModule,
    NzMenuModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    NzTooltipModule,
  ],
  template: `
    <app-page-header
      [title]="'supplier_master.registry.title' | translate"
      [subtitle]="'supplier_master.registry.subtitle' | translate"
    >
      <a nz-button routerLink="/procurement/suppliers" data-testid="open-suppliers">
        <span nz-icon nzType="shop" aria-hidden="true"></span>
        {{ 'supplier_master.registry.openSuppliers' | translate }}
      </a>
      <a nz-button routerLink="/procurement/supplier-master/settings" data-testid="open-settings">
        <span nz-icon nzType="setting" aria-hidden="true"></span>
        {{ 'supplier_master.registry.settings' | translate }}
      </a>
      <button
        nz-button
        nz-dropdown
        type="button"
        [nzDropdownMenu]="exportMenu"
        [nzLoading]="store.exporting() !== null"
        data-testid="export-menu"
      >
        <span nz-icon nzType="download" aria-hidden="true"></span>
        {{ 'supplier_master.registry.export' | translate }}
      </button>
      <nz-dropdown-menu #exportMenu="nzDropdownMenu">
        <ul nz-menu>
          @for (format of formats; track format) {
            <li nz-menu-item>
              <button
                nz-button
                nzType="text"
                type="button"
                (click)="export(format)"
                [attr.data-testid]="'export-' + format"
              >
                {{ 'supplier_master.registry.export.' + format | translate }}
              </button>
            </li>
          }
        </ul>
      </nz-dropdown-menu>
      <button nz-button type="button" (click)="reload()" [nzLoading]="store.loading()">
        <span nz-icon nzType="reload" aria-hidden="true"></span>
        {{ 'supplier_master.registry.refresh' | translate }}
      </button>
    </app-page-header>

    <div class="filters">
      <input
        nz-input
        type="search"
        [ngModel]="search()"
        (ngModelChange)="onSearch($event)"
        [placeholder]="'supplier_master.registry.search' | translate"
        [attr.aria-label]="'supplier_master.registry.search' | translate"
        data-testid="registry-search"
      />
      <nz-select
        [ngModel]="filters().country ?? null"
        (ngModelChange)="setFilter('country', $event)"
        [nzPlaceHolder]="'supplier_master.registry.allCountries' | translate"
        nzAllowClear
        class="select"
        data-testid="registry-country"
      >
        @for (country of countries; track country) {
          <nz-option [nzValue]="country" [nzLabel]="'supplier_master.country.' + country | translate" />
        }
      </nz-select>
      <nz-select
        [ngModel]="filters().qualification_status ?? null"
        (ngModelChange)="setFilter('qualification_status', $event)"
        [nzPlaceHolder]="'supplier_master.registry.allStatuses' | translate"
        nzAllowClear
        class="select"
        data-testid="registry-status"
      >
        @for (status of statuses; track status) {
          <nz-option [nzValue]="status" [nzLabel]="'supplier_master.status.' + status | translate" />
        }
      </nz-select>
      <nz-select
        [ngModel]="filters().rating_tier ?? null"
        (ngModelChange)="setFilter('rating_tier', $event)"
        [nzPlaceHolder]="'supplier_master.registry.allTiers' | translate"
        nzAllowClear
        class="select"
        data-testid="registry-tier"
      >
        @for (tier of tiers; track tier) {
          <nz-option [nzValue]="tier" [nzLabel]="'supplier_master.tier.' + tier | translate" />
        }
      </nz-select>
    </div>

    <div class="chips" role="group" [attr.aria-label]="'supplier_master.registry.quickFilters' | translate">
      <nz-tag
        nzMode="checkable"
        [nzChecked]="filters().certification === 'expiring'"
        (nzCheckedChange)="toggleCertification('expiring', $event)"
        data-testid="chip-expiring"
      >
        {{ 'supplier_master.registry.filter.expiring' | translate }}
      </nz-tag>
      <nz-tag
        nzMode="checkable"
        [nzChecked]="filters().certification === 'expired'"
        (nzCheckedChange)="toggleCertification('expired', $event)"
        data-testid="chip-expired"
      >
        {{ 'supplier_master.registry.filter.expired' | translate }}
      </nz-tag>
      <nz-tag
        nzMode="checkable"
        [nzChecked]="filters().po_blocked === true"
        (nzCheckedChange)="togglePoBlocked($event)"
        data-testid="chip-po-blocked"
      >
        {{ 'supplier_master.registry.filter.poBlocked' | translate }}
      </nz-tag>
      @if (filterCount() > 0) {
        <button nz-button nzType="link" nzSize="small" type="button" (click)="clearFilters()">
          {{ 'supplier_master.registry.clear' | translate }}
        </button>
      }
    </div>

    @if (store.error(); as error) {
      <nz-alert
        nzType="error"
        nzShowIcon
        [nzMessage]="'supplier_master.registry.loadError' | translate"
        [nzDescription]="error"
      />
    }

    <nz-table
      #table
      [nzData]="store.rows()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.meta()?.total ?? 0"
      [nzPageIndex]="pageIndex()"
      [nzPageSize]="pageSize()"
      [nzShowSizeChanger]="true"
      [nzPageSizeOptions]="[10, 25, 50, 100]"
      [nzNoResult]="noResult"
      (nzQueryParams)="onQuery($event)"
      nzSize="small"
      data-testid="registry-table"
    >
      <thead>
        <tr>
          <th nzColumnKey="supplier_code" [nzSortFn]="true" [nzSortOrder]="sortOrder('supplier_code')">
            {{ 'supplier_master.registry.col.code' | translate }}
          </th>
          <th nzColumnKey="company_name" [nzSortFn]="true" [nzSortOrder]="sortOrder('company_name')">
            {{ 'supplier_master.registry.col.supplier' | translate }}
          </th>
          <th>{{ 'supplier_master.registry.col.country' | translate }}</th>
          <th>{{ 'supplier_master.registry.col.type' | translate }}</th>
          <th
            nzColumnKey="qualification_status"
            [nzSortFn]="true"
            [nzSortOrder]="sortOrder('qualification_status')"
          >
            {{ 'supplier_master.registry.col.status' | translate }}
          </th>
          <th nzColumnKey="rating_score" [nzSortFn]="true" [nzSortOrder]="sortOrder('rating_score')">
            {{ 'supplier_master.registry.col.rating' | translate }}
          </th>
          <th>{{ 'supplier_master.registry.col.certifications' | translate }}</th>
          <th>{{ 'supplier_master.registry.col.po' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.id) {
          <tr>
            <td>
              <code>{{ row.supplier_code }}</code>
            </td>
            <td>
              <a [routerLink]="['/procurement/supplier-master', row.id]" class="name">{{
                row.company_name
              }}</a>
              @if (row.trade_name) {
                <div class="muted">{{ row.trade_name }}</div>
              }
              <div class="muted ids">
                {{ identifier(row) }}
                @if (row.is_qr_iban) {
                  <nz-tag nzColor="blue">{{ 'supplier_master.badge.qrIban' | translate }}</nz-tag>
                }
              </div>
            </td>
            <td>
              @if (row.country_code) {
                <nz-tag>{{ 'supplier_master.country.' + row.country_code | translate }}</nz-tag>
              } @else {
                <span class="muted">—</span>
              }
            </td>
            <td>
              @if (row.supplier_type) {
                {{ 'supplier_master.supplierType.' + row.supplier_type | translate }}
              } @else {
                <span class="muted">—</span>
              }
            </td>
            <td>
              <nz-tag [nzColor]="statusColor(row.master_status)">{{
                'supplier_master.status.' + row.master_status | translate
              }}</nz-tag>
            </td>
            <td>
              @if (row.rating_tier) {
                <nz-tag [nzColor]="tierColor(row.rating_tier)">{{ row.rating_tier }}</nz-tag>
                <span class="muted">{{ row.rating_score | number: '1.0-1' }}</span>
              } @else {
                <span class="muted">{{ 'supplier_master.registry.notRated' | translate }}</span>
              }
            </td>
            <td>
              @if (row.expired_certifications > 0) {
                <nz-tag nzColor="error">{{
                  'supplier_master.registry.expiredCount' | translate: { count: row.expired_certifications }
                }}</nz-tag>
              }
              @if (row.expiring_certifications > 0) {
                <nz-tag nzColor="warning">{{
                  'supplier_master.registry.expiringCount' | translate: { count: row.expiring_certifications }
                }}</nz-tag>
              }
              @if (row.expired_certifications === 0 && row.expiring_certifications === 0) {
                <span class="muted">—</span>
              }
            </td>
            <td>
              @if (row.po_blocked) {
                <nz-tag
                  nzColor="error"
                  nz-tooltip
                  [nzTooltipTitle]="blockReasons(row.po_block_reasons)"
                  >{{ 'supplier_master.badge.poBlocked' | translate }}</nz-tag
                >
              } @else {
                <span class="muted">—</span>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>
    <ng-template #noResult>
      <nz-empty [nzNotFoundContent]="'supplier_master.registry.empty' | translate" />
    </ng-template>
  `,
  styles: `
    .filters {
      display: flex;
      gap: 12px;
      margin-bottom: 8px;
      flex-wrap: wrap;
    }
    .filters input {
      max-width: 300px;
    }
    .select {
      min-width: 170px;
    }
    .chips {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-bottom: 12px;
      flex-wrap: wrap;
    }
    .muted {
      color: rgba(0, 0, 0, 0.45);
    }
    .ids {
      font-size: 12px;
    }
    .name {
      font-weight: 500;
    }
  `,
})
export class SupplierRegistryPageComponent implements OnInit {
  protected readonly store = inject(SupplierMasterStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly i18n = inject(I18nService);
  private readonly search$ = new Subject<string>();

  protected readonly countries = SUPPLIER_COUNTRIES;
  protected readonly statuses = MASTER_STATUSES;
  protected readonly tiers = RATING_TIERS;
  protected readonly formats: readonly ExportFormat[] = ['csv', 'xlsx', 'pdf'];
  protected readonly tierColor = tierColor;

  protected readonly filters = signal<RegistryFilters>({});
  protected readonly search = signal('');
  protected readonly pageIndex = signal(1);
  protected readonly pageSize = signal(DEFAULT_PAGE_SIZE);
  protected readonly sort = signal<SortState>({ field: 'company_name', direction: 'asc' });
  protected readonly filterCount = computed(() => activeFilterCount(this.activeFilters()));

  /** The filters with the search text, as sent to the list and to the export. */
  private readonly activeFilters = computed<RegistryFilters>(() => {
    const term = this.search().trim();
    return term === '' ? this.filters() : { ...this.filters(), search: term };
  });

  ngOnInit(): void {
    this.search$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.pageIndex.set(1);
        this.reload();
      });
    this.reload();
  }

  protected reload(): void {
    this.store.loadRegistry({
      ...this.activeFilters(),
      sort: this.sort().field,
      direction: this.sort().direction,
      page: this.pageIndex(),
      per_page: this.pageSize(),
    });
  }

  protected export(format: ExportFormat): void {
    this.store.exportRegistry(format, this.activeFilters());
  }

  protected onSearch(term: string): void {
    this.search.set(term);
    this.search$.next(term.trim());
  }

  protected setFilter(
    key: 'country' | 'qualification_status' | 'rating_tier',
    value: SupplierCountry | MasterStatus | RatingTier | null,
  ): void {
    this.filters.update((current) => {
      const next: RegistryFilters = { ...current };
      if (value === null || value === undefined) {
        delete next[key];
      } else {
        Object.assign(next, { [key]: value });
      }
      return next;
    });
    this.pageIndex.set(1);
    this.reload();
  }

  protected toggleCertification(kind: 'expiring' | 'expired', checked: boolean): void {
    this.filters.update((current) => {
      const next: RegistryFilters = { ...current };
      if (checked) {
        next.certification = kind;
      } else {
        delete next.certification;
      }
      return next;
    });
    this.pageIndex.set(1);
    this.reload();
  }

  protected togglePoBlocked(checked: boolean): void {
    this.filters.update((current) => {
      const next: RegistryFilters = { ...current };
      if (checked) {
        next.po_blocked = true;
      } else {
        delete next.po_blocked;
      }
      return next;
    });
    this.pageIndex.set(1);
    this.reload();
  }

  protected clearFilters(): void {
    this.filters.set({});
    this.search.set('');
    this.pageIndex.set(1);
    this.reload();
  }

  /** Page, page size and sort changes of the table re-query the API instead of sorting in the browser. */
  protected onQuery(params: NzTableQueryParams): void {
    const active = params.sort.find((entry) => entry.value !== null);
    const next: SortState = active
      ? {
          field: active.key as RegistrySortField,
          direction: active.value === 'ascend' ? 'asc' : 'desc',
        }
      : { field: 'company_name', direction: 'asc' };

    const sortChanged =
      next.field !== this.sort().field || next.direction !== this.sort().direction;
    const sizeChanged = params.pageSize !== this.pageSize();

    if (!sortChanged && !sizeChanged && params.pageIndex === this.pageIndex()) {
      return;
    }

    this.sort.set(next);
    this.pageSize.set(params.pageSize);
    this.pageIndex.set(sortChanged || sizeChanged ? 1 : params.pageIndex);
    this.reload();
  }

  protected sortOrder(field: RegistrySortField): 'ascend' | 'descend' | null {
    const current = this.sort();
    if (current.field !== field) {
      return null;
    }
    return current.direction === 'asc' ? 'ascend' : 'descend';
  }

  protected statusColor(status: MasterStatus): string {
    return masterStatusColor(status);
  }

  protected identifier(row: {
    uid_number: string | null;
    partita_iva: string | null;
    codice_fiscale: string | null;
    vat_number: string | null;
  }): string {
    return row.uid_number ?? row.partita_iva ?? row.vat_number ?? row.codice_fiscale ?? '';
  }

  /** The translated reasons for the tooltip. */
  protected blockReasons(reasons: string[]): string {
    return reasons.map((reason) => this.i18n.translate(issueKey(reason))).join(' / ');
  }
}
