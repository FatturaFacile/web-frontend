import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { firstValueFrom } from 'rxjs';
import { I18nService } from '@core/i18n';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PosMoneyPipe } from './pos-money.pipe';
import { PosReportViewComponent } from './pos-report-view.component';
import { errorMessageOf } from './pos-terminal.facade';
import { PosTerminalApiService } from './pos-terminal-api.service';
import { PosTerminal, PosZReport } from './pos-terminal.models';
import { currencyOf } from './pos-util';

/** Z report history of the terminals, with the detail of one report (printable). */
@Component({
  selector: 'app-pos-z-reports-page',
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzModalModule,
    NzSelectModule,
    NzTableModule,
    PageHeaderComponent,
    PosMoneyPipe,
    PosReportViewComponent,
    RouterLink,
    TranslatePipe,
  ],
  template: `
    <app-page-header
      [title]="'POSTERMINAL.UI.zreports.title' | translate"
      [subtitle]="'POSTERMINAL.UI.zreports.subtitle' | translate"
    />

    <div class="toolbar">
      <label for="pz-terminal">{{ 'POSTERMINAL.UI.zreports.terminal' | translate }}</label>
      <nz-select
        nzId="pz-terminal"
        class="filter"
        nzAllowClear
        [ngModel]="terminalId()"
        (ngModelChange)="filter($event)"
      >
        @for (terminal of terminals(); track terminal.id) {
          <nz-option
            [nzValue]="terminal.id"
            [nzLabel]="terminal.terminal_code + ' · ' + terminal.name"
          />
        }
      </nz-select>
      <a nz-button routerLink="/pos/terminals">{{
        'POSTERMINAL.UI.zreports.terminals' | translate
      }}</a>
    </div>

    <nz-table
      #table
      [nzData]="reports()"
      [nzLoading]="loading()"
      [nzPageSize]="20"
      data-testid="zreports-table"
    >
      <thead>
        <tr>
          <th>{{ 'POSTERMINAL.UI.zreports.number' | translate }}</th>
          <th>{{ 'POSTERMINAL.UI.zreports.generatedAt' | translate }}</th>
          <th>{{ 'POSTERMINAL.UI.report.orders' | translate }}</th>
          <th>{{ 'POSTERMINAL.UI.report.gross' | translate }}</th>
          <th>{{ 'POSTERMINAL.UI.zreports.variance' | translate }}</th>
          <th>{{ 'POSTERMINAL.UI.zreports.ledger' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (report of table.data; track report.id) {
          <tr data-testid="zreport-row">
            <td>{{ report.report_number }}</td>
            <td>{{ report.generated_at | date: 'short' }}</td>
            <td>{{ report.payload.orders_count }}</td>
            <td>{{ report.payload.gross_total | posMoney: currency() }}</td>
            <td>{{ report.payload.cash.cash_difference_amount ?? '' | posMoney: currency() }}</td>
            <td>{{ report.journal_entry_id ? '✓' : '' }}</td>
            <td>
              <button nz-button nzSize="small" type="button" (click)="open(report)">
                {{ 'POSTERMINAL.UI.zreports.detail' | translate }}
              </button>
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal
      [nzVisible]="detail() !== null"
      [nzTitle]="'POSTERMINAL.UI.closing.zReport' | translate"
      [nzFooter]="null"
      nzWidth="620px"
      nzWrapClassName="pos-print-wrap"
      (nzOnCancel)="detail.set(null)"
    >
      <ng-container *nzModalContent>
        @if (detail(); as report) {
          <h3>{{ report.report_number }}</h3>
          <p>{{ report.generated_at | date: 'medium' }}</p>
          @if (report.journal_entry_id) {
            <p data-testid="zreport-journal">
              {{ 'POSTERMINAL.UI.zreports.journalEntry' | translate }}:
              {{ report.journal_entry_id }}
            </p>
          }
          <app-pos-report-view [report]="report.payload" [currency]="currency()" />
          <button nz-button type="button" (click)="print()">
            {{ 'POSTERMINAL.UI.report.print' | translate }}
          </button>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    :host {
      display: block;
    }
    .toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 16px 0;
    }
    .filter {
      min-width: 260px;
    }
    @media print {
      .toolbar {
        display: none;
      }
    }
  `,
})
export class PosZReportsPageComponent implements OnInit {
  private readonly api = inject(PosTerminalApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly terminals = signal<PosTerminal[]>([]);
  protected readonly terminalId = signal<string | null>(null);
  protected readonly reports = signal<PosZReport[]>([]);
  protected readonly detail = signal<PosZReport | null>(null);
  protected readonly loading = signal(false);

  protected readonly currency = computed(() =>
    currencyOf(
      this.terminals().find((terminal) => terminal.id === this.terminalId())?.jurisdiction ??
        this.terminals()[0]?.jurisdiction,
    ),
  );

  ngOnInit(): void {
    void this.init();
  }

  private async init(): Promise<void> {
    try {
      this.terminals.set(await firstValueFrom(this.api.listTerminals()));
    } catch {
      this.terminals.set([]);
    }
    await this.load();
  }

  protected filter(terminalId: string | null): void {
    this.terminalId.set(terminalId);
    void this.load();
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.reports.set(await firstValueFrom(this.api.listZReports(this.terminalId() ?? undefined)));
    } catch (error) {
      this.message.error(
        errorMessageOf(error) ?? this.i18n.translate('POSTERMINAL.UI.zreports.loadFailed'),
      );
    } finally {
      this.loading.set(false);
    }
  }

  protected async open(report: PosZReport): Promise<void> {
    try {
      this.detail.set(await firstValueFrom(this.api.getZReport(report.id)));
    } catch {
      this.detail.set(report);
    }
  }

  protected print(): void {
    window.print();
  }
}
