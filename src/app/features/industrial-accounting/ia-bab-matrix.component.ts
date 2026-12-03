import { DecimalPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { PermissionsService, TranslateService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { IaPeriodBarComponent } from './ia-period-bar.component';
import { IndustrialAccountingStore } from './industrial-accounting.store';
import {
  babTotal,
  babValue,
  IA_BAB_ROWS,
  IA_MODULE,
  isAdditiveRow,
  rateGap,
} from './industrial-accounting.util';

/**
 * Interactive BAB sheet (Foglio di ripartizione costi / Betriebsabrechnungsbogen): one column per cost center with the primary costs, the imputed costs,
 * the secondary transfers (negative outflows of the service centers, positive inflows), the totals, the hours and the actual against the standard rate.
 */
@Component({
  selector: 'app-ia-bab-matrix',
  imports: [
    DecimalPipe,
    IaPeriodBarComponent,
    PageHeaderComponent,
    TranslatePipe,
    NzAlertModule,
    NzButtonModule,
    NzDrawerModule,
    NzModalModule,
    NzTableModule,
    NzTagModule,
  ],
  template: `
    <app-page-header
      [title]="'ica.bab.title' | translate"
      [subtitle]="'ica.bab.subtitle' | translate"
    />

    <app-ia-period-bar [showMethod]="true" (changed)="reload()">
      @if (canWrite) {
        <button
          nz-button
          nzType="primary"
          (click)="simulate()"
          [nzLoading]="store.loading()"
          data-testid="ia-simulate"
        >
          {{ 'ica.bab.simulate' | translate }}
        </button>
        <button
          nz-button
          nzDanger
          (click)="confirmClose()"
          [disabled]="store.loading() || store.isClosed()"
          data-testid="ia-close"
        >
          {{ 'ica.bab.close' | translate }}
        </button>
      }
      <button
        nz-button
        (click)="openJournal()"
        [disabled]="store.run() === null"
        data-testid="ia-journal"
      >
        {{ 'ica.bab.journal' | translate }}
      </button>
    </app-ia-period-bar>

    @if (store.error(); as error) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="errorText(error)" data-testid="ia-error" />
    }

    @if (store.run(); as run) {
      <div class="ia-run" data-testid="ia-run">
        <nz-tag
          [nzColor]="run.status === 'CLOSED' || run.status === 'EXPORTED' ? 'green' : 'blue'"
          >{{ 'ica.status.' + run.status | translate }}</nz-tag
        >
        <nz-tag>{{ 'ica.standard.' + run.accounting_standard | translate }}</nz-tag>
        <nz-tag>{{ 'ica.method.' + run.allocation_method | translate }}</nz-tag>
        @if ((run.step_down_allocations?.unallocated ?? 0) > 0) {
          <nz-alert nzType="warning" nzShowIcon [nzMessage]="'ica.bab.unallocated' | translate" />
        }
      </div>
    }

    @if (store.matrix(); as matrix) {
      <nz-table
        [nzData]="rows"
        [nzShowPagination]="false"
        nzSize="small"
        [nzScroll]="{ x: '1100px' }"
        data-testid="ia-bab-table"
      >
        <thead>
          <tr>
            <th nzLeft nzWidth="220px">{{ 'ica.bab.item' | translate }}</th>
            @for (column of matrix.columns; track column.cost_center_id) {
              <th class="num" [title]="column.name">
                {{ column.code }}
                <small>{{ 'ica.category.' + column.category | translate }}</small>
              </th>
            }
            <th class="num" nzRight>{{ 'ica.bab.total' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of rows; track row) {
            <tr [class]="'ia-row ia-row-' + row" [attr.data-testid]="'ia-row-' + row">
              <td nzLeft>{{ 'ica.bab.row.' + row | translate }}</td>
              @for (column of matrix.columns; track column.cost_center_id) {
                <td class="num" [class.neg]="cell(row, column.cost_center_id) < 0">
                  {{ cell(row, column.cost_center_id) | number: (isRate(row) ? '1.2-4' : '1.2-2') }}
                </td>
              }
              <td class="num" nzRight>
                @if (additive(row)) {
                  {{ total(row) | number: '1.2-2' }}
                } @else {
                  <span class="muted"
                    >{{ 'ica.bab.rateGap' | translate }}: {{ gap() | number: '1.2-4' }}</span
                  >
                }
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    } @else {
      <nz-alert
        nzType="info"
        nzShowIcon
        [nzMessage]="'ica.bab.empty' | translate"
        data-testid="ia-empty"
      />
    }

    <nz-drawer
      [nzVisible]="journalOpen()"
      [nzWidth]="720"
      [nzTitle]="'ica.bab.journal' | translate"
      (nzOnClose)="journalOpen.set(false)"
    >
      <ng-container *nzDrawerContent>
        <nz-table
          [nzData]="store.journal()"
          [nzShowPagination]="false"
          nzSize="small"
          data-testid="ia-journal-table"
        >
          <thead>
            <tr>
              <th>#</th>
              <th>{{ 'ica.journal.kind' | translate }}</th>
              <th>{{ 'ica.journal.debit' | translate }}</th>
              <th>{{ 'ica.journal.credit' | translate }}</th>
              <th class="num">{{ 'ica.journal.amount' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (entry of store.journal(); track entry.sequence) {
              <tr>
                <td>{{ entry.sequence }}</td>
                <td>{{ 'ica.journal.kind.' + entry.kind | translate }}</td>
                <td>{{ entry.debit.code }}</td>
                <td>{{ entry.credit.code }}</td>
                <td class="num">{{ entry.amount | number: '1.2-2' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </ng-container>
    </nz-drawer>
  `,
  styles: [
    '.num{text-align:right;white-space:nowrap}.neg{color:#cf1322}.muted{color:rgba(0,0,0,.45)}.ia-run{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}small{display:block;font-weight:400;opacity:.7}.ia-row-total td{font-weight:600;background:rgba(22,119,255,.06)}.ia-row-primary_fixed td,.ia-row-primary_variable td{background:rgba(250,173,20,.06)}.ia-row-kalkulatorische td{background:rgba(114,46,209,.06)}',
  ],
})
export class IaBabMatrixComponent implements OnInit {
  protected readonly store = inject(IndustrialAccountingStore);
  private readonly i18n = inject(TranslateService);
  private readonly message = inject(NzMessageService);
  private readonly modal = inject(NzModalService);

  protected readonly canWrite = inject(PermissionsService).canWrite(IA_MODULE);
  protected readonly rows = [...IA_BAB_ROWS];
  protected readonly journalOpen = signal(false);

  async ngOnInit(): Promise<void> {
    await this.store.loadCenters();
    await this.reload();
  }

  protected reload(): Promise<void> {
    return this.store.loadLatestMatrix();
  }

  protected errorText(error: string): string {
    return error.startsWith('ica.') ? this.i18n.translate(error) : error;
  }

  protected cell(row: string, id: string): number {
    const matrix = this.store.matrix();

    return matrix === null ? 0 : babValue(matrix, row, id);
  }

  protected total(row: string): number {
    const matrix = this.store.matrix();

    return matrix === null ? 0 : babTotal(matrix, row);
  }

  protected additive(row: string): boolean {
    return isAdditiveRow(row);
  }

  protected isRate(row: string): boolean {
    return !isAdditiveRow(row);
  }

  /** Weighted gap between the actual and the standard hourly rate of the production centers. */
  protected gap(): number {
    const matrix = this.store.matrix();

    if (matrix === null) {
      return 0;
    }

    const production = matrix.columns.filter((c) => c.category === 'ProductionDirect');
    const hours = production.reduce(
      (sum, c) => sum + babValue(matrix, 'actual_hours', c.cost_center_id),
      0,
    );
    const delta = production.reduce(
      (sum, c) =>
        sum +
        rateGap(
          babValue(matrix, 'actual_rate', c.cost_center_id),
          babValue(matrix, 'standard_rate', c.cost_center_id),
        ) *
          babValue(matrix, 'actual_hours', c.cost_center_id),
      0,
    );

    return hours > 0 ? delta / hours : 0;
  }

  protected async simulate(): Promise<void> {
    await this.store.simulate();

    if (this.store.error() === null) {
      this.message.success(this.i18n.translate('ica.message.simulated'));
    }
  }

  protected confirmClose(): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('ica.bab.closeConfirmTitle'),
      nzContent: this.i18n.translate('ica.bab.closeConfirmText'),
      nzOkText: this.i18n.translate('ica.bab.close'),
      nzCancelText: this.i18n.translate('ica.action.cancel'),
      nzOkDanger: true,
      nzOnOk: async () => {
        if (await this.store.closePeriod()) {
          this.message.success(this.i18n.translate('ica.message.closed'));
        }
      },
    });
  }

  protected async openJournal(): Promise<void> {
    await this.store.loadJournal();
    this.journalOpen.set(true);
  }
}
