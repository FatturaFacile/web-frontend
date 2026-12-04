import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { TaxCreditsDrawerComponent } from './tax-credits-drawer.component';
import { TaxCreditsStore } from './tax-payments.stores';

/** The drawer of the tax credits as a page: accrued, already offset and residual credit by tax code and year, and the form that registers a new credit. */
@Component({
  selector: 'app-tax-credits-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    PageHeaderComponent,
    TaxCreditsDrawerComponent,
    TranslatePipe,
  ],
  providers: [TaxCreditsStore],
  styleUrl: './tax-payments.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.TAXPAY_CREDITS' | translate"
      [subtitle]="'TAXPAY.UI.credits_hint' | translate"
    >
      <button
        nz-button
        nzType="primary"
        type="button"
        header-actions
        data-test="open-drawer"
        (click)="drawerOpen.set(true)"
      >
        {{ 'TAXPAY.UI.add_credit' | translate }}
      </button>
    </app-page-header>

    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('TAXPAY.UI.load_error' | translate)"
      ></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.drawer(); as drawer) {
        <div class="kpi-grid" data-test="kpis">
          <nz-card nzSize="small"
            ><nz-statistic
              [nzTitle]="'TAXPAY.UI.credit_original' | translate"
              [nzValue]="(drawer.totals.original | number: '1.2-2') ?? ''"
            ></nz-statistic
          ></nz-card>
          <nz-card nzSize="small"
            ><nz-statistic
              [nzTitle]="'TAXPAY.UI.credit_used' | translate"
              [nzValue]="(drawer.totals.used | number: '1.2-2') ?? ''"
            ></nz-statistic
          ></nz-card>
          <nz-card nzSize="small" class="good"
            ><nz-statistic
              [nzTitle]="'TAXPAY.UI.credit_residual' | translate"
              [nzValue]="(drawer.totals.residual | number: '1.2-2') ?? ''"
            ></nz-statistic
          ></nz-card>
        </div>
      }
      <nz-table
        nzSize="small"
        data-test="credits-table"
        [nzData]="store.credits()"
        [nzShowPagination]="false"
      >
        <thead>
          <tr>
            <th>{{ 'TAXPAY.UI.f_credit_type' | translate }}</th>
            <th>{{ 'TAXPAY.UI.f_tax_code' | translate }}</th>
            <th>{{ 'TAXPAY.UI.f_credit_year' | translate }}</th>
            <th class="num">{{ 'TAXPAY.UI.credit_original' | translate }}</th>
            <th class="num">{{ 'TAXPAY.UI.credit_used' | translate }}</th>
            <th class="num">{{ 'TAXPAY.UI.credit_residual' | translate }}</th>
            <th>{{ 'TAXPAY.V.source.manual' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (credit of store.credits(); track credit.id) {
            <tr>
              <td>{{ 'TAXPAY.V.credit_type.' + credit.credit_type | translate }}</td>
              <td>{{ credit.tax_code }}</td>
              <td>{{ credit.credit_year }}</td>
              <td class="num">{{ credit.original_amount | number: '1.2-2' }}</td>
              <td class="num">{{ credit.used_amount | number: '1.2-2' }}</td>
              <td class="num">{{ credit.residual_amount | number: '1.2-2' }}</td>
              <td>
                {{ 'TAXPAY.V.source.' + (credit.source === 'vat' ? 'vat' : 'manual') | translate }}
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>

    <app-tax-credits-drawer [open]="drawerOpen()" (closed)="close()" (insert)="close()" />
  `,
})
export class TaxCreditsPageComponent implements OnInit {
  protected readonly store = inject(TaxCreditsStore);
  protected readonly drawerOpen = signal(false);

  ngOnInit(): void {
    void this.store.load();
  }

  protected close(): void {
    this.drawerOpen.set(false);
    void this.store.load();
  }
}
