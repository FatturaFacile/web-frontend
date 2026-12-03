import { Component, inject, OnInit } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ConsReconPair } from '@core';
import { TranslatePipe } from '@shared';
import { ConsAmountPipe } from './cons-amount.pipe';
import { GroupConsolidationStore } from './group-consolidation.store';
import { enumKey, reconTone } from './group-consolidation.util';

const TAG_COLORS = {
  success: 'success',
  processing: 'processing',
  warning: 'warning',
  error: 'error',
} as const;

/** Reciprocal intercompany balances: both sides of every pair, the goods or cash in transit, the FX difference and what is left above the tolerance. */
@Component({
  selector: 'app-cons-reconciliation',
  imports: [ConsAmountPipe, TranslatePipe, NzButtonModule, NzTableModule, NzTagModule],
  template: `
    <div class="cons-head">
      <h3>{{ 'CONS.UI.RECON_TITLE' | translate }}</h3>
      <button
        nz-button
        (click)="store.loadReconciliation()"
        [nzLoading]="store.loading()"
        data-testid="cons-recon-refresh"
      >
        {{ 'CONS.UI.REFRESH' | translate }}
      </button>
    </div>
    @if (store.reconciliation(); as recon) {
      <div class="cons-kpis" data-testid="cons-recon-summary">
        <span
          >{{ 'CONS.UI.RECON_PAIRS' | translate }}: <strong>{{ recon.summary.pairs }}</strong></span
        >
        <span
          >{{ 'CONS.ENUM.RECON_STATUS.MATCHED' | translate }}:
          <strong>{{ recon.summary.matched }}</strong></span
        >
        <span
          >{{ 'CONS.ENUM.RECON_STATUS.WITHIN_TOLERANCE' | translate }}:
          <strong>{{ recon.summary.within_tolerance }}</strong></span
        >
        <span
          >{{ 'CONS.ENUM.RECON_STATUS.IN_TRANSIT' | translate }}:
          <strong>{{ recon.summary.in_transit }}</strong></span
        >
        <span
          >{{ 'CONS.ENUM.RECON_STATUS.VARIANCE' | translate }}:
          <strong>{{ recon.summary.variances }}</strong></span
        >
        <span
          >{{ 'CONS.UI.RECON_TOTAL_VARIANCE' | translate }}:
          <strong>{{ recon.summary.total_variance | consAmount }}</strong></span
        >
      </div>
      <nz-table
        [nzData]="recon.pairs"
        [nzShowPagination]="false"
        nzSize="small"
        data-testid="cons-recon-table"
      >
        <thead>
          <tr>
            <th>{{ 'CONS.UI.COL_IC_TAG' | translate }}</th>
            <th>{{ 'CONS.UI.RECON_SIDE_A' | translate }}</th>
            <th>{{ 'CONS.UI.RECON_SIDE_B' | translate }}</th>
            <th class="num">{{ 'CONS.UI.RECON_AMOUNT_A' | translate }}</th>
            <th class="num">{{ 'CONS.UI.RECON_AMOUNT_B' | translate }}</th>
            <th class="num">{{ 'CONS.UI.RECON_DIFFERENCE' | translate }}</th>
            <th class="num">{{ 'CONS.UI.RECON_IN_TRANSIT' | translate }}</th>
            <th class="num">{{ 'CONS.UI.RECON_FX' | translate }}</th>
            <th class="num">{{ 'CONS.UI.RECON_RESIDUAL' | translate }}</th>
            <th>{{ 'CONS.UI.COL_STATUS' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (pair of recon.pairs; track $index) {
            <tr data-testid="cons-recon-row">
              <td>{{ tagKey(pair.kind) | translate }}</td>
              <td>{{ pair.node_a_name }}</td>
              <td>{{ pair.node_b_name }}</td>
              <td class="num">{{ pair.amount_a | consAmount }}</td>
              <td class="num">{{ pair.amount_b | consAmount }}</td>
              <td class="num">{{ pair.difference | consAmount }}</td>
              <td class="num">{{ pair.in_transit | consAmount }}</td>
              <td class="num">{{ pair.fx_difference | consAmount }}</td>
              <td class="num">{{ pair.residual | consAmount }}</td>
              <td>
                <nz-tag [nzColor]="color(pair)" data-testid="cons-recon-status">
                  {{ statusKey(pair) | translate }}
                </nz-tag>
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
      @if (recon.pairs.length === 0) {
        <p>{{ 'CONS.UI.RECON_EMPTY' | translate }}</p>
      }
    }
  `,
  styles: [
    '.cons-head{display:flex;justify-content:space-between;align-items:center}.cons-kpis{display:flex;gap:24px;flex-wrap:wrap;margin:12px 0}.num{text-align:right;white-space:nowrap}',
  ],
})
export class ConsReconciliationComponent implements OnInit {
  protected readonly store = inject(GroupConsolidationStore);

  ngOnInit(): void {
    void this.store.loadReconciliation();
  }

  protected tagKey(tag: string): string {
    return enumKey('IC_TAG', tag);
  }

  protected statusKey(pair: ConsReconPair): string {
    return enumKey('RECON_STATUS', pair.status);
  }

  protected color(pair: ConsReconPair): string {
    return TAG_COLORS[reconTone(pair.status)];
  }
}
