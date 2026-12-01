import { DecimalPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  OnInit,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { ActiveBranchStore } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { BranchPnlStore } from './multi-branch.stores';
import { barWidth, isoDate } from './multi-branch.util';

/** Profit and loss by branch / local unit (Conto Economico per Filiale): comparison table with the consolidated total and a revenue / margin bar breakdown. */
@Component({
  selector: 'app-multi-branch-pnl',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [BranchPnlStore],
  styleUrl: './multi-branch.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MULTI_BRANCH_PNL' | translate"
      [subtitle]="'BRANCH.UI.pnl_hint' | translate"
    ></app-page-header>

    <div class="toolbar">
      <label class="field">
        <span>{{ 'BRANCH.UI.f_from' | translate }}</span>
        <input type="date" class="date-input" data-test="f-from" [(ngModel)]="from" />
      </label>
      <label class="field">
        <span>{{ 'BRANCH.UI.f_to' | translate }}</span>
        <input type="date" class="date-input" data-test="f-to" [(ngModel)]="to" />
      </label>
      <label class="field">
        <span>{{ 'BRANCH.UI.f_branches' | translate }}</span>
        <nz-select nzMode="multiple" nzAllowClear data-test="f-branches" [(ngModel)]="branchIds">
          @for (branch of store.branches(); track branch.id) {
            <nz-option
              [nzValue]="branch.id"
              [nzLabel]="branch.branch_code + ' · ' + branch.name"
            ></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button nzType="primary" type="button" data-test="apply" (click)="reload()">
        {{ 'BRANCH.UI.apply' | translate }}
      </button>
    </div>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('BRANCH.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.pnl(); as pnl) {
        <nz-table
          #table
          [nzData]="pnl.rows"
          [nzShowPagination]="false"
          nzSize="small"
          data-test="pnl-table"
        >
          <thead>
            <tr>
              <th>{{ 'BRANCH.UI.c_branch' | translate }}</th>
              <th class="num">{{ 'BRANCH.UI.c_revenue' | translate }}</th>
              <th class="num">{{ 'BRANCH.UI.c_transport' | translate }}</th>
              <th class="num">{{ 'BRANCH.UI.c_cogs' | translate }}</th>
              <th class="num">{{ 'BRANCH.UI.c_direct_expenses' | translate }}</th>
              <th class="num">{{ 'BRANCH.UI.c_gross_margin' | translate }}</th>
              <th class="num">{{ 'BRANCH.UI.c_net_margin' | translate }}</th>
              <th class="num">{{ 'BRANCH.UI.c_net_margin_pct' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.branch_id ?? 'none') {
              <tr [attr.data-test]="'pnl-row-' + (row.branch_code ?? 'unassigned')">
                <td>
                  @if (row.branch_code) {
                    <strong>{{ row.branch_code }}</strong> <small>{{ row.name }}</small>
                  } @else {
                    {{ 'BRANCH.UI.unassigned' | translate }}
                  }
                </td>
                <td class="num">{{ row.revenue | number: '1.2-2' }}</td>
                <td class="num">{{ row.transport_surcharges | number: '1.2-2' }}</td>
                <td class="num">{{ row.cogs | number: '1.2-2' }}</td>
                <td class="num">{{ row.direct_expenses | number: '1.2-2' }}</td>
                <td class="num">{{ row.gross_margin | number: '1.2-2' }}</td>
                <td class="num" [class.debit]="row.net_margin < 0">
                  {{ row.net_margin | number: '1.2-2' }}
                </td>
                <td class="num">{{ row.net_margin_pct | number: '1.1-1' }} %</td>
              </tr>
            }
          </tbody>
          <tfoot>
            <tr data-test="pnl-consolidated">
              <th>{{ 'BRANCH.UI.consolidated' | translate }}</th>
              <th class="num" data-test="total-revenue">
                {{ pnl.consolidated.revenue | number: '1.2-2' }}
              </th>
              <th class="num">{{ pnl.consolidated.transport_surcharges | number: '1.2-2' }}</th>
              <th class="num">{{ pnl.consolidated.cogs | number: '1.2-2' }}</th>
              <th class="num">{{ pnl.consolidated.direct_expenses | number: '1.2-2' }}</th>
              <th class="num">{{ pnl.consolidated.gross_margin | number: '1.2-2' }}</th>
              <th class="num" data-test="total-net-margin">
                {{ pnl.consolidated.net_margin | number: '1.2-2' }}
              </th>
              <th class="num">{{ pnl.consolidated.net_margin_pct | number: '1.1-1' }} %</th>
            </tr>
          </tfoot>
        </nz-table>

        <section class="bars" data-test="pnl-bars">
          <h3>{{ 'BRANCH.UI.breakdown' | translate }}</h3>
          @for (row of pnl.rows; track row.branch_id ?? 'none') {
            <div class="bar-row">
              <span class="bar-label">{{
                row.branch_code ?? ('BRANCH.UI.unassigned' | translate)
              }}</span>
              <span class="bar-track">
                <span
                  class="bar revenue"
                  [style.width.%]="width(row.revenue)"
                  [attr.data-test]="'bar-revenue-' + (row.branch_code ?? 'unassigned')"
                ></span>
                <span
                  class="bar margin"
                  [class.negative]="row.net_margin < 0"
                  [style.width.%]="width(row.net_margin)"
                ></span>
              </span>
            </div>
          }
          <p class="legend">
            <span class="swatch revenue"></span>{{ 'BRANCH.UI.c_revenue' | translate }}
            <span class="swatch margin"></span>{{ 'BRANCH.UI.c_net_margin' | translate }}
          </p>
        </section>
      }
    </nz-spin>
  `,
})
export class MultiBranchPnlComponent implements OnInit {
  protected readonly store = inject(BranchPnlStore);
  private readonly active = inject(ActiveBranchStore);

  protected from = `${new Date().getFullYear()}-01-01`;
  protected to = isoDate(new Date());
  protected branchIds: string[] = [];

  constructor() {
    effect(() => {
      this.active.revision();
      untracked(() => void this.reload());
    });
  }

  ngOnInit(): void {
    void this.store.loadBranches();
  }

  protected reload(): Promise<void> {
    return this.store.load({
      from: this.from,
      to: this.to,
      ...(this.branchIds.length > 0 ? { branch_ids: this.branchIds } : {}),
    });
  }

  protected width(value: number): number {
    return barWidth(
      value,
      this.store.pnl()?.rows.flatMap((row) => [row.revenue, row.net_margin]) ?? [],
    );
  }
}
