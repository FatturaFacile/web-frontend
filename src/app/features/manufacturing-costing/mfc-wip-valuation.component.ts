import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSegmentedModule } from 'ng-zorro-antd/segmented';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { MfcReportFilters, MfcValuationStandard, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { MfcErrorComponent } from './mfc-error.component';
import { MfcExportButtonsComponent } from './mfc-export-buttons.component';
import { ManufacturingCostingStore } from './manufacturing-costing.store';
import { MFC_STANDARDS, toNumber, yearOptions } from './manufacturing-costing.util';

/**
 * Statutory WIP valuation schedule of the open production orders. Per order: the direct production cost, the absorbed industrial overhead, the
 * non-production cost excluded from the valuation (separate column), the write-down and the valuation. The Swiss reading (CO / FER 17) and the Italian
 * one (OIC 13 / TUIR) differ in the overhead the valuation takes in.
 */
@Component({
  selector: 'app-mfc-wip-valuation',
  imports: [
    DecimalPipe,
    FormsModule,
    MfcErrorComponent,
    MfcExportButtonsComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzInputModule,
    NzSegmentedModule,
    NzSelectModule,
    NzTableModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-header
      [title]="'manufacturing.costing.wip.title' | translate"
      [subtitle]="'manufacturing.costing.wip.subtitle' | translate"
    />
    <app-mfc-error />

    <div class="mfc-toolbar" data-testid="mfc-wip-filters">
      <nz-segmented
        [nzOptions]="standardOptions"
        [ngModel]="store.filters().standard"
        (ngModelChange)="onStandard($event)"
        data-testid="mfc-wip-standard"
      />
      <nz-select
        class="mfc-year"
        [ngModel]="store.filters().fiscal_year"
        (ngModelChange)="onFilter({ fiscal_year: $event })"
        [attr.aria-label]="'manufacturing.costing.wip.filter.fiscal_year' | translate"
        data-testid="mfc-wip-year"
      >
        @for (year of years; track year) {
          <nz-option [nzValue]="year" [nzLabel]="'' + year" />
        }
      </nz-select>
      <label class="mfc-date">
        <span>{{ 'manufacturing.costing.wip.filter.period_end' | translate }}</span>
        <input
          nz-input
          type="date"
          [ngModel]="store.filters().to"
          (ngModelChange)="onFilter({ to: $event })"
          data-testid="mfc-wip-to"
        />
      </label>
      <nz-select
        class="mfc-dept"
        nzAllowClear
        [nzPlaceHolder]="'manufacturing.costing.wip.filter.department' | translate"
        [ngModel]="store.wipDepartment()"
        (ngModelChange)="store.setWipDepartment($event ?? null)"
        [attr.aria-label]="'manufacturing.costing.wip.filter.department' | translate"
        data-testid="mfc-wip-department"
      >
        @for (department of store.wipDepartments(); track department) {
          <nz-option [nzValue]="department" [nzLabel]="department" />
        }
      </nz-select>
      <app-mfc-export-buttons dataset="wip" [disabled]="store.wip() === null" />
    </div>

    @if (store.wip(); as wip) {
      <nz-alert
        class="mfc-basis"
        nzType="info"
        nzShowIcon
        [nzMessage]="'manufacturing.costing.enum.standard.' + wip.standard | translate"
        [nzDescription]="wip.legal_basis"
        data-testid="mfc-wip-basis"
      />

      <nz-table
        [nzData]="store.wipRows()"
        [nzShowPagination]="false"
        nzSize="small"
        [nzScroll]="{ x: '1300px' }"
        data-testid="mfc-wip-table"
      >
        <thead>
          <tr>
            <th>{{ 'manufacturing.costing.wip.col.order' | translate }}</th>
            <th>{{ 'manufacturing.costing.wip.col.item' | translate }}</th>
            <th>{{ 'manufacturing.costing.wip.col.department' | translate }}</th>
            <th class="num">{{ 'manufacturing.costing.wip.col.direct' | translate }}</th>
            <th class="num">{{ 'manufacturing.costing.wip.col.overhead' | translate }}</th>
            <th class="num excluded">{{ 'manufacturing.costing.wip.col.excluded' | translate }}</th>
            <th class="num">{{ 'manufacturing.costing.wip.col.production_cost' | translate }}</th>
            <th class="num">{{ 'manufacturing.costing.wip.col.write_down' | translate }}</th>
            <th class="num">{{ 'manufacturing.costing.wip.col.valuation' | translate }}</th>
            <th class="num">{{ 'manufacturing.costing.wip.col.wip_balance' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of store.wipRows(); track row.production_order_id) {
            <tr data-testid="mfc-wip-row">
              <td>{{ row.order_number }}</td>
              <td>{{ row.item_code }} {{ row.item_name }}</td>
              <td>{{ row.department_code }}</td>
              <td class="num">{{ amount(row.direct_production_cost) | number: '1.2-2' }}</td>
              <td class="num">{{ amount(row.absorbed_industrial_overhead) | number: '1.2-2' }}</td>
              <td class="num excluded">
                {{ amount(row.excluded_non_production_cost) | number: '1.2-2' }}
              </td>
              <td class="num">{{ amount(row.production_cost) | number: '1.2-2' }}</td>
              <td class="num unfavorable">{{ amount(row.write_down) | number: '1.2-2' }}</td>
              <td class="num strong">{{ amount(row.valuation) | number: '1.2-2' }}</td>
              <td class="num">{{ amount(row.wip_balance) | number: '1.2-2' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>

      <div class="mfc-totals" data-testid="mfc-wip-totals">
        <span
          >{{ 'manufacturing.costing.wip.col.direct' | translate }}:
          <strong>{{
            amount(store.wipTotals().direct_production_cost) | number: '1.2-2'
          }}</strong></span
        >
        <span
          >{{ 'manufacturing.costing.wip.col.overhead' | translate }}:
          <strong>{{
            amount(store.wipTotals().absorbed_industrial_overhead) | number: '1.2-2'
          }}</strong></span
        >
        <span class="excluded"
          >{{ 'manufacturing.costing.wip.col.excluded' | translate }}:
          <strong>{{
            amount(store.wipTotals().excluded_non_production_cost) | number: '1.2-2'
          }}</strong></span
        >
        <span
          >{{ 'manufacturing.costing.wip.col.write_down' | translate }}:
          <strong>{{ amount(store.wipTotals().write_down) | number: '1.2-2' }}</strong></span
        >
        <span
          >{{ 'manufacturing.costing.wip.totals.valuation' | translate }}:
          <strong data-testid="mfc-wip-valuation">{{
            amount(store.wipTotals().valuation) | number: '1.2-2'
          }}</strong></span
        >
      </div>
    } @else {
      <nz-alert
        nzType="info"
        nzShowIcon
        [nzMessage]="'manufacturing.costing.wip.empty' | translate"
        data-testid="mfc-wip-empty"
      />
    }
  `,
  styles: [
    '.mfc-toolbar{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;margin-bottom:16px}.mfc-year{width:110px}.mfc-dept{width:200px}.mfc-date{display:flex;flex-direction:column;font-size:12px;gap:2px}.mfc-basis{display:block;margin-bottom:16px}.num{text-align:right;white-space:nowrap}.excluded{color:#8c8c8c;font-style:italic}.unfavorable{color:#cf1322}.strong{font-weight:600}.mfc-totals{display:flex;flex-wrap:wrap;gap:8px 28px;justify-content:flex-end;margin-top:16px}',
  ],
})
export class MfcWipValuationComponent implements OnInit {
  protected readonly store = inject(ManufacturingCostingStore);

  private readonly i18n = inject(TranslateService);

  protected readonly years = yearOptions();
  protected readonly standardOptions = MFC_STANDARDS.map((value) => ({
    value,
    label: this.i18n.translate(`manufacturing.costing.enum.standard.${value}`),
  }));

  ngOnInit(): Promise<void> {
    return this.store.loadWip();
  }

  protected amount(value: string): number {
    return toNumber(value);
  }

  protected onStandard(standard: MfcValuationStandard): Promise<void> {
    return this.onFilter({ standard });
  }

  protected onFilter(patch: MfcReportFilters): Promise<void> {
    this.store.setFilters(patch);

    return this.store.loadWip();
  }
}
