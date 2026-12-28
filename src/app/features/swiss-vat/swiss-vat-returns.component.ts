import { Component, inject, OnInit, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { SwissVatFlow, SwissVatReturn, TranslateService } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { ResourceDetailComponent } from '@shared/ui/resource-panel/resource-detail.component';
import { SwissVatStore } from './swiss-vat.store';
import { RETURN_STATUS_COLORS } from './swiss-vat.util';
import { SwissVatReturnWizardComponent } from './swiss-vat-return-wizard.component';

/** Swiss VAT periodic returns dashboard & period calculation wizard (Effective & Saldosteuersatz). */
@Component({
  selector: 'app-swiss-vat-returns',
  imports: [
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzModalModule,
    NzStatisticModule,
    NzTableModule,
    NzTagModule,
    MoneyPipe,
    PageHeaderComponent,
    ResourceDetailComponent,
    SwissVatReturnWizardComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header [title]="'swissVat.title' | translate" [subtitle]="'swissVat.subtitle' | translate" />

    <div class="mb-4 flex flex-wrap gap-2">
      <a nz-button routerLink="/swiss-vat/returns" nzType="primary">{{ 'swissVat.tab.returns' | translate }}</a>
      <a nz-button routerLink="/swiss-vat/config">{{ 'swissVat.tab.config' | translate }}</a>
      <a nz-button routerLink="/swiss-vat/bezugsteuer">{{ 'swissVat.tab.bezugsteuer' | translate }}</a>
      <a nz-button routerLink="/swiss-vat/adjustments">{{ 'swissVat.tab.adjustments' | translate }}</a>
    </div>

    @if (store.config(); as cfg) {
      <nz-card class="mb-4">
        <div class="grid grid-cols-1 gap-4 md:grid-cols-4">
          <nz-statistic
            [nzTitle]="'swissVat.field.uidMwst' | translate"
            [nzValue]="cfg.uid_mwst ?? '—'"
          />
          <nz-statistic
            [nzTitle]="'swissVat.field.method' | translate"
            [nzValue]="('swissVat.method.' + cfg.accounting_method) | translate"
          />
          <nz-statistic
            [nzTitle]="'swissVat.field.basis' | translate"
            [nzValue]="('swissVat.basis.' + cfg.consideration_basis) | translate"
          />
          <nz-statistic
            [nzTitle]="'swissVat.field.frequency' | translate"
            [nzValue]="('swissVat.freq.' + cfg.reporting_frequency) | translate"
          />
        </div>
      </nz-card>
    }

    <app-swiss-vat-return-wizard #wizard />

    <nz-card [nzTitle]="'NAV.SWISS_VAT_RETURNS' | translate">
      <nz-table
        #returnsTable
        [nzData]="store.returns()"
        [nzLoading]="store.loading()"
        [nzPageSize]="10"
      >
        <thead>
          <tr>
            <th>{{ 'swissVat.field.period' | translate }}</th>
            <th>{{ 'swissVat.field.method' | translate }}</th>
            <th>{{ 'swissVat.kpi.turnover' | translate }}</th>
            <th>{{ 'swissVat.kpi.outputTax' | translate }}</th>
            <th>{{ 'swissVat.kpi.inputTax' | translate }}</th>
            <th>{{ 'swissVat.kpi.payable' | translate }}</th>
            <th>{{ 'swissVat.quadratura.title' | translate }}</th>
            <th>{{ 'COMMON.STATUS' | translate }}</th>
            <th>{{ 'COMMON.ACTIONS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of returnsTable.data; track row.id) {
            <tr>
              <td>
                <strong>{{ row.period_label }}</strong>
                <div class="text-xs opacity-70">{{ row.period_from }} — {{ row.period_to }}</div>
              </td>
              <td>{{ ('swissVat.method.' + row.accounting_method) | translate }}</td>
              <td>{{ row.box_200_total_turnover | money: row.currency }}</td>
              <td>{{ row.box_399_total_output_tax | money: row.currency }}</td>
              <td>{{ row.box_479_total_input_tax | money: row.currency }}</td>
              <td>
                @if (+row.box_510_credit_amount > 0) {
                  <nz-tag nzColor="green">-{{ row.box_510_credit_amount | money: row.currency }}</nz-tag>
                } @else {
                  <strong>{{ row.box_500_payable_amount | money: row.currency }}</strong>
                }
              </td>
              <td>
                <nz-tag [nzColor]="row.quadratura_passed ? 'green' : 'red'">
                  {{ (row.quadratura_passed ? 'swissVat.check.pass' : 'swissVat.check.fail') | translate }}
                </nz-tag>
              </td>
              <td>
                <nz-tag [nzColor]="statusColors[row.status]">
                  {{ ('swissVat.status.' + row.status) | translate }}
                </nz-tag>
              </td>
              <td>
                <button
                  nz-button
                  nzSize="small"
                  type="button"
                  (click)="openReconciliation(row)"
                >
                  {{ 'swissVat.action.openReconciliation' | translate }}
                </button>
                <button nz-button nzSize="small" type="button" data-testid="ch-vat-flow-btn" (click)="openFlow(row)">
                  {{ 'RES.A.filing_flow' | translate }}
                </button>
                @if (row.status !== 'submitted') {
                  <button nz-button nzSize="small" type="button" data-testid="ch-vat-continue-btn" (click)="continueInWizard(row)">
                    {{ 'swissVat.wizard.continue' | translate }}
                  </button>
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-card>

    <nz-modal
      [nzVisible]="flow() !== null"
      [nzTitle]="'RES.A.filing_flow' | translate"
      [nzFooter]="null"
      [nzWidth]="720"
      (nzOnCancel)="flow.set(null)"
    >
      <ng-container *nzModalContent>
        <app-resource-detail [value]="flow()" />
      </ng-container>
    </nz-modal>
  `,
})
export class SwissVatReturnsComponent implements OnInit {
  readonly store = inject(SwissVatStore);
  private readonly router = inject(Router);

  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly flow = signal<SwissVatFlow | null>(null);
  readonly statusColors = RETURN_STATUS_COLORS;
  private readonly wizard = viewChild.required<SwissVatReturnWizardComponent>('wizard');

  async ngOnInit(): Promise<void> {
    await this.store.loadReturns();
    const cfg = this.store.config();
    if (cfg) {
      this.wizard().applyConfig(cfg.reporting_frequency, cfg.accounting_method);
    }
  }

  openReconciliation(row: SwissVatReturn): void {
    void this.router.navigate(['/swiss-vat/reconciliation', row.id]);
  }

  openFlow(row: SwissVatReturn): void {
    this.store.getReturnFlow(row.id).subscribe({
      next: (flow) => this.flow.set(flow),
      error: () => this.message.error(this.translate.instant('RES.ERR.REQUEST_FAILED')),
    });
  }

  async continueInWizard(row: SwissVatReturn): Promise<void> {
    await this.wizard().resume(row);
  }
}
