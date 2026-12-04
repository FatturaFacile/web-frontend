import { Component, inject, model } from '@angular/core';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzTableModule } from 'ng-zorro-antd/table';
import { TranslatePipe } from '@shared';
import { ConsAmountPipe } from './cons-amount.pipe';
import { GroupConsolidationStore } from './group-consolidation.store';
import { enumKey } from './group-consolidation.util';

/** Audit trail of one cell of the matrix: the numbered consolidation journals behind the amount, their formulas, the FX rate applied and the source (lot, ledger). */
@Component({
  selector: 'app-cons-cell-drawer',
  imports: [ConsAmountPipe, TranslatePipe, NzDrawerModule, NzTableModule],
  template: `
    <nz-drawer
      [nzVisible]="open()"
      [nzTitle]="'CONS.UI.AUDIT_TRAIL' | translate"
      [nzWidth]="860"
      (nzOnClose)="close()"
    >
      <ng-container *nzDrawerContent>
        @if (store.cell(); as cell) {
          <p data-testid="cons-cell-summary">
            {{ 'CONS.UI.COL_ACCOUNT' | translate }}: <strong>{{ cell.account_code }}</strong> ·
            {{ 'CONS.UI.CELL_AMOUNT' | translate }}: <strong>{{ cell.amount | consAmount }}</strong>
          </p>
          @if (cell.translation; as tr) {
            <section data-testid="cons-cell-translation">
              <h4>{{ 'CONS.UI.CELL_TRANSLATION' | translate }}</h4>
              <p>
                {{ tr.local_balance | consAmount }} {{ tr.local_currency }} ×
                {{ tr.rate | consAmount: 6 }} ({{ rateKey(tr.rate_type_applied) | translate }}) =
                {{ tr.translated_balance | consAmount }}
              </p>
            </section>
          }
          <h4>{{ 'CONS.UI.CELL_ENTRIES' | translate }}</h4>
          <nz-table
            [nzData]="cell.entries"
            [nzShowPagination]="false"
            nzSize="small"
            data-testid="cons-cell-entries"
          >
            <thead>
              <tr>
                <th>{{ 'CONS.UI.COL_JOURNAL' | translate }}</th>
                <th>{{ 'CONS.UI.COL_PHASE' | translate }}</th>
                <th>{{ 'CONS.UI.COL_ENTITY' | translate }}</th>
                <th class="num">{{ 'CONS.UI.COL_DEBIT' | translate }}</th>
                <th class="num">{{ 'CONS.UI.COL_CREDIT' | translate }}</th>
                <th class="num">{{ 'CONS.UI.COL_FX_RATE' | translate }}</th>
                <th>{{ 'CONS.UI.COL_FORMULA' | translate }}</th>
                <th>{{ 'CONS.UI.COL_SOURCE' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (entry of cell.entries; track entry.line_id) {
                <tr data-testid="cons-cell-entry">
                  <td>
                    {{ entry.number }}<br /><small>{{ entry.description }}</small>
                  </td>
                  <td>{{ phaseKey(entry.phase) | translate }}</td>
                  <td>
                    {{ entry.node_id === null ? '' : (store.nodeNames().get(entry.node_id) ?? '') }}
                  </td>
                  <td class="num">{{ entry.debit | consAmount }}</td>
                  <td class="num">{{ entry.credit | consAmount }}</td>
                  <td class="num">{{ entry.fx_rate | consAmount: 6 }}</td>
                  <td>
                    <code>{{ entry.formula ?? '' }}</code>
                  </td>
                  <td>{{ entry.source_ref ?? '' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          @if (cell.entries.length === 0) {
            <p>{{ 'CONS.UI.CELL_NO_ENTRIES' | translate }}</p>
          }
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: ['.num{text-align:right;white-space:nowrap}code{white-space:pre-wrap}'],
})
export class ConsCellDrawerComponent {
  protected readonly store = inject(GroupConsolidationStore);

  readonly open = model<boolean>(false);

  protected phaseKey(phase: string): string {
    return enumKey('PHASE', phase);
  }

  protected rateKey(type: string): string {
    return enumKey('RATE_TYPE', type);
  }

  protected close(): void {
    this.open.set(false);
    void this.store.openCell(null);
  }
}
