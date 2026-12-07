import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSwitchModule } from 'ng-zorro-antd/switch';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { RetailApiService, RetailCashMovement, RetailCashMovementPayload, RetailDrawerSummary, RetailPosSession, RetailReportTotals, RetailTerminal, RetailZReport, TranslateService } from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { cashVariance, countedCash, DENOMINATIONS, reportToCsv } from '../pos/pos-math';

type MovementType = RetailCashMovementPayload['type'];

/**
 * Sessions and Z closures: open a shift with the opening float, record pay-ins, pay-outs and safe drops, take an X
 * reading at any time, close with a blind or guided cash count and read the Z closure with takings by payment method
 * and VAT rate. The archive lists the Z closures with a drill-down and a CSV export.
 */
@Component({
  selector: 'app-pos-sessions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    NzButtonModule,
    NzCardModule,
    NzDescriptionsModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSwitchModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header [title]="'RES.PAGE.RETAIL_SESSIONS' | translate" />

    <nz-tabs>
      <nz-tab [nzTitle]="'RETAIL_POS.SESSIONS' | translate">
        <div class="sessions-toolbar">
          <button nz-button nzType="primary" type="button" (click)="openModal.set(true)">{{ 'RETAIL_POS.OPEN_SESSION' | translate }}</button>
        </div>
        <nz-table #sessionsTable [nzData]="sessions()" nzSize="small" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'RETAIL_POS.TERMINAL' | translate }}</th>
              <th>{{ 'RETAIL_POS.OPENED_AT' | translate }}</th>
              <th>{{ 'RETAIL_POS.STATUS' | translate }}</th>
              <th>{{ 'RETAIL_POS.OPENING_FLOAT' | translate }}</th>
              <th>{{ 'RETAIL_POS.TOTAL_SALES' | translate }}</th>
              <th>{{ 'RETAIL_POS.CASH_DIFFERENCE' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of sessionsTable.data; track row.id) {
              <tr>
                <td>{{ terminalName(row.pos_terminal_id) }}</td>
                <td>{{ row.opened_at }}</td>
                <td><nz-tag [nzColor]="row.status === 'open' ? 'green' : 'default'">{{ 'RETAIL_POS.SESSION_' + row.status.toUpperCase() | translate }}</nz-tag></td>
                <td>{{ row.opening_float | money }}</td>
                <td>{{ row.total_sales | money }}</td>
                <td>{{ row.cash_difference === null ? '' : (row.cash_difference | money) }}</td>
                <td class="sessions-actions">
                  @if (row.status === 'open') {
                    <button nz-button nzSize="small" type="button" (click)="openMovement(row)">{{ 'RETAIL_POS.CASH_MOVEMENT' | translate }}</button>
                    <button nz-button nzSize="small" type="button" (click)="showX(row)">{{ 'RETAIL_POS.X_READING' | translate }}</button>
                    <button nz-button nzSize="small" nzDanger type="button" (click)="openClose(row)">{{ 'RETAIL_POS.CLOSE_SESSION' | translate }}</button>
                  } @else {
                    <button nz-button nzSize="small" type="button" (click)="showZ(row.id)">{{ 'RETAIL_POS.Z_REPORT' | translate }}</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'RETAIL_POS.Z_ARCHIVE' | translate">
        <nz-table #zTable [nzData]="zReports()" nzSize="small" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'RETAIL_POS.Z_NUMBER' | translate }}</th>
              <th>{{ 'RETAIL_POS.BUSINESS_DATE' | translate }}</th>
              <th>{{ 'RETAIL_POS.SALES_GROSS' | translate }}</th>
              <th>{{ 'RETAIL_POS.CASH_DIFFERENCE' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (row of zTable.data; track row.id) {
              <tr>
                <td>{{ row.number }}</td>
                <td>{{ row.business_date }}</td>
                <td>{{ row.totals.sales_gross | money }}</td>
                <td>{{ row.totals.cash.variance === null ? '' : (row.totals.cash.variance | money) }}</td>
                <td><button nz-button nzSize="small" type="button" (click)="reportView.set(row.totals); reportTitle.set(row.number ?? '')">{{ 'RETAIL_POS.DETAILS' | translate }}</button></td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <nz-modal [nzVisible]="openModal()" [nzTitle]="'RETAIL_POS.OPEN_SESSION' | translate" (nzOnCancel)="openModal.set(false)" (nzOnOk)="open()" [nzOkDisabled]="!newTerminal()">
      <ng-container *nzModalContent>
        <nz-select class="full" [ngModel]="newTerminal()" (ngModelChange)="newTerminal.set($event)" [nzPlaceHolder]="'RETAIL_POS.SELECT_TERMINAL' | translate">
          @for (terminal of terminals(); track terminal.id) {
            <nz-option [nzValue]="terminal.id" [nzLabel]="terminal.name" />
          }
        </nz-select>
        <label for="pos-opening-float">{{ 'RETAIL_POS.OPENING_FLOAT' | translate }}</label>
        <nz-input-number nzId="pos-opening-float" class="full" [ngModel]="newFloat()" (ngModelChange)="newFloat.set($event ?? 0)" [nzMin]="0" />
      </ng-container>
    </nz-modal>

    <nz-modal [nzVisible]="movementSession() !== null" [nzTitle]="'RETAIL_POS.CASH_MOVEMENT' | translate" (nzOnCancel)="movementSession.set(null)" (nzOnOk)="saveMovement()" [nzOkDisabled]="movementAmount() <= 0">
      <ng-container *nzModalContent>
        @if (drawer(); as summary) {
          <p>{{ 'RETAIL_POS.EXPECTED_CASH' | translate }}: <strong>{{ summary.expected_cash | money }}</strong></p>
        }
        <nz-select class="full" [ngModel]="movementType()" (ngModelChange)="movementType.set($event)">
          @for (type of movementTypes; track type) {
            <nz-option [nzValue]="type" [nzLabel]="'RETAIL_POS.MOVEMENT_' + type.toUpperCase() | translate" />
          }
        </nz-select>
        <nz-input-number class="full" [ngModel]="movementAmount()" (ngModelChange)="movementAmount.set($event ?? 0)" [nzMin]="0" />
        <input nz-input [placeholder]="'RETAIL_POS.REASON' | translate" [ngModel]="movementReason()" (ngModelChange)="movementReason.set($event)" />
        <ul>
          @for (movement of movements(); track movement.id) {
            <li>{{ 'RETAIL_POS.MOVEMENT_' + movement.type.toUpperCase() | translate }}: {{ movement.amount | money }} {{ movement.reason }}</li>
          }
        </ul>
      </ng-container>
    </nz-modal>

    <nz-modal [nzVisible]="closing() !== null" [nzTitle]="'RETAIL_POS.CLOSE_SESSION' | translate" [nzWidth]="560" (nzOnCancel)="closing.set(null)" (nzOnOk)="close()" [nzOkDisabled]="counted() < 0">
      <ng-container *nzModalContent>
        <label>{{ 'RETAIL_POS.BLIND_COUNT' | translate }} <nz-switch [ngModel]="blind()" (ngModelChange)="blind.set($event)" /></label>
        @if (!blind() && drawer(); as summary) {
          <p>{{ 'RETAIL_POS.EXPECTED_CASH' | translate }}: <strong>{{ summary.expected_cash | money }}</strong></p>
        }
        <div class="count-grid">
          @for (denomination of denominations; track denomination) {
            <label [htmlFor]="'pos-denom-' + denomination">{{ denomination | money }}</label>
            <nz-input-number [nzId]="'pos-denom-' + denomination" [ngModel]="counts()['' + denomination] ?? 0" (ngModelChange)="setCount(denomination, $event)" [nzMin]="0" [nzStep]="1" />
          }
        </div>
        <p>{{ 'RETAIL_POS.COUNTED_CASH' | translate }}: <strong data-testid="counted-total">{{ counted() | money }}</strong></p>
        @if (!blind() && drawer(); as summary) {
          <p>{{ 'RETAIL_POS.CASH_DIFFERENCE' | translate }}: <strong [class.negative]="variance() < 0">{{ variance() | money }}</strong></p>
        }
      </ng-container>
    </nz-modal>

    <nz-drawer [nzVisible]="reportView() !== null" [nzTitle]="reportTitle()" nzPlacement="right" [nzWidth]="520" (nzOnClose)="reportView.set(null)">
      <ng-container *nzDrawerContent>
        @if (reportView(); as report) {
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="1">
            <nz-descriptions-item [nzTitle]="'RETAIL_POS.SALES_COUNT' | translate">{{ report.sales_count }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'RETAIL_POS.SALES_NET' | translate">{{ report.sales_net | money }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'RETAIL_POS.SALES_TAX' | translate">{{ report.sales_tax | money }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'RETAIL_POS.SALES_GROSS' | translate">{{ report.sales_gross | money }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'RETAIL_POS.RETURNS_GROSS' | translate">{{ report.returns_gross | money }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'RETAIL_POS.NET_GROSS' | translate">{{ report.net_gross | money }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'RETAIL_POS.EXPECTED_CASH' | translate">{{ report.cash.expected_cash | money }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'RETAIL_POS.COUNTED_CASH' | translate">{{ report.cash.counted_cash === null ? '' : (report.cash.counted_cash | money) }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'RETAIL_POS.CASH_DIFFERENCE' | translate">{{ report.cash.variance === null ? '' : (report.cash.variance | money) }}</nz-descriptions-item>
          </nz-descriptions>
          <h4>{{ 'RETAIL_POS.BY_PAYMENT_METHOD' | translate }}</h4>
          @for (entry of paymentRows(report); track entry[0]) {
            <div class="report-row"><span>{{ 'RETAIL_CASHIER.METHOD_' + entry[0].toUpperCase() | translate }}</span><span>{{ entry[1] | money }}</span></div>
          }
          <h4>{{ 'RETAIL_POS.BY_VAT_RATE' | translate }}</h4>
          @for (row of report.vat_breakdown; track row.tax_rate) {
            <div class="report-row"><span>{{ row.tax_rate }}%</span><span>{{ row.net | money }} + {{ row.tax | money }} = {{ row.gross | money }}</span></div>
          }
          <button nz-button type="button" (click)="exportCsv(report)">{{ 'RETAIL_POS.EXPORT' | translate }}</button>
        }
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .sessions-toolbar { margin-bottom: 12px; }
    .sessions-actions { display: flex; gap: 6px; flex-wrap: wrap; }
    .full { width: 100%; margin-bottom: 8px; }
    .count-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; align-items: center; margin: 12px 0; }
    .report-row { display: flex; justify-content: space-between; }
    .negative { color: var(--ant-color-error, #ff4d4f); }
  `,
})
export class PosSessionsComponent implements OnInit {
  private readonly api = inject(RetailApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);

  readonly denominations = DENOMINATIONS;
  readonly movementTypes: MovementType[] = ['pay_in', 'pay_out', 'safe_drop'];

  readonly sessions = signal<RetailPosSession[]>([]);
  readonly terminals = signal<RetailTerminal[]>([]);
  readonly zReports = signal<RetailZReport[]>([]);

  readonly openModal = signal(false);
  readonly newTerminal = signal<string | null>(null);
  readonly newFloat = signal(0);

  readonly movementSession = signal<RetailPosSession | null>(null);
  readonly movementType = signal<MovementType>('pay_in');
  readonly movementAmount = signal(0);
  readonly movementReason = signal('');
  readonly movements = signal<RetailCashMovement[]>([]);
  readonly drawer = signal<RetailDrawerSummary | null>(null);

  readonly closing = signal<RetailPosSession | null>(null);
  readonly blind = signal(true);
  readonly counts = signal<Record<string, number>>({});
  readonly counted = computed(() => countedCash(this.counts()));
  readonly variance = computed(() => cashVariance(this.counted(), this.drawer()?.expected_cash ?? 0));

  readonly reportView = signal<RetailReportTotals | null>(null);
  readonly reportTitle = signal('');

  ngOnInit(): void {
    this.reload();
    this.api.getTerminals().subscribe({ next: (response) => this.terminals.set(response.data) });
  }

  reload(): void {
    this.api.getPosSessions({ per_page: 50 }).subscribe({ next: (response) => this.sessions.set(response.data.data) });
    this.api.getZReports({ per_page: 50 }).subscribe({ next: (response) => this.zReports.set(response.data) });
  }

  terminalName(id: string): string {
    return this.terminals().find((terminal) => terminal.id === id)?.name ?? id;
  }

  open(): void {
    const terminal = this.newTerminal();

    if (terminal === null) {
      return;
    }

    this.api.openSession(terminal, this.newFloat()).subscribe({
      next: () => {
        this.openModal.set(false);
        this.newFloat.set(0);
        this.reload();
      },
    });
  }

  openMovement(session: RetailPosSession): void {
    this.movementSession.set(session);
    this.movementAmount.set(0);
    this.movementReason.set('');
    this.loadDrawer(session.id);
  }

  saveMovement(): void {
    const session = this.movementSession();

    if (session === null || this.movementAmount() <= 0) {
      return;
    }

    this.api.createCashMovement(session.id, { type: this.movementType(), amount: this.movementAmount(), reason: this.movementReason() || null }).subscribe({
      next: () => {
        this.movementAmount.set(0);
        this.movementReason.set('');
        this.loadDrawer(session.id);
      },
    });
  }

  showX(session: RetailPosSession): void {
    this.api.getXReport(session.id).subscribe({
      next: (response) => {
        this.reportTitle.set(this.translate.instant('RETAIL_POS.X_READING'));
        this.reportView.set(response.data);
      },
    });
  }

  showZ(sessionId: string): void {
    this.api.getZReport(sessionId).subscribe({
      next: (response) => {
        this.reportTitle.set(response.data.number ?? '');
        this.reportView.set(response.data.totals);
      },
    });
  }

  openClose(session: RetailPosSession): void {
    this.counts.set({});
    this.blind.set(true);
    this.closing.set(session);
    this.loadDrawer(session.id);
  }

  setCount(denomination: number, value: number | null): void {
    this.counts.update((counts) => ({ ...counts, [String(denomination)]: value ?? 0 }));
  }

  close(): void {
    const session = this.closing();

    if (session === null) {
      return;
    }

    this.api.closeSession(session.id, this.counted()).subscribe({
      next: () => {
        this.closing.set(null);
        this.message.success(this.translate.instant('RETAIL_POS.SESSION_CLOSED'));
        this.reload();
        this.showZ(session.id);
      },
    });
  }

  paymentRows(report: RetailReportTotals): [string, string][] {
    return Object.entries(report.payments_by_method);
  }

  exportCsv(report: RetailReportTotals): void {
    const label = (key: string): string => this.translate.instant(key);
    const csv = reportToCsv([
      [label('RETAIL_POS.SALES_COUNT'), report.sales_count],
      [label('RETAIL_POS.SALES_NET'), report.sales_net],
      [label('RETAIL_POS.SALES_TAX'), report.sales_tax],
      [label('RETAIL_POS.SALES_GROSS'), report.sales_gross],
      [label('RETAIL_POS.RETURNS_GROSS'), report.returns_gross],
      [label('RETAIL_POS.EXPECTED_CASH'), report.cash.expected_cash],
      [label('RETAIL_POS.COUNTED_CASH'), report.cash.counted_cash ?? ''],
      [label('RETAIL_POS.CASH_DIFFERENCE'), report.cash.variance ?? ''],
      ...this.paymentRows(report).map(([method, amount]): [string, string] => [label(`RETAIL_CASHIER.METHOD_${method.toUpperCase()}`), amount]),
      ...report.vat_breakdown.map((row): [string, string] => [`${label('RETAIL_POS.BY_VAT_RATE')} ${row.tax_rate}%`, row.gross]),
    ]);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');

    link.href = url;
    link.download = `z-report-${report.session_id}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  private loadDrawer(sessionId: string): void {
    this.api.getCashMovements(sessionId).subscribe({
      next: (response) => {
        this.movements.set(response.data);
        this.drawer.set(response.summary);
      },
    });
  }
}
