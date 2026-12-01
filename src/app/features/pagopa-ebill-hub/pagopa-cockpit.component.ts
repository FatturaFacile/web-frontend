import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzProgressModule } from 'ng-zorro-antd/progress';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { PagoPaCredit, PagoPaDebtPosition, PagoPaFlow, PermissionsService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { PagoPaImportKind, PagoPaImportModalComponent } from './pagopa-import-modal.component';
import { PagoPaIssueModalComponent } from './pagopa-issue-modal.component';
import {
  PeAmountComponent,
  PeBadgeComponent,
  PeFeedbackComponent,
} from './pagopa-ebill-shared.components';
import { PagoPaBoardStore, PagoPaConfigStore } from './pagopa-ebill.stores';
import {
  chainOf,
  downloadAs,
  feedbackOf,
  formatNoticeNumber,
  isCancellable,
  isFullyLinked,
  isManuallyReconcilable,
  linkOfNotice,
  PAGOPA_EBILL_MODULE,
  PeFeedback,
  previewPdf,
  reconStateOf,
} from './pagopa-ebill.util';

/**
 * Cockpit of the national payment node: the board of three columns (issued IUV notices, RT receipts and FDR flows, treasury credits) with the links
 * the API computed between them. A notice whose whole chain is linked gets the automatic green check; partial and discrepant ones carry a badge.
 */
@Component({
  selector: 'app-pagopa-cockpit',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzCardModule,
    NzEmptyModule,
    NzPopconfirmModule,
    NzProgressModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    PageHeaderComponent,
    PagoPaImportModalComponent,
    PagoPaIssueModalComponent,
    PeAmountComponent,
    PeBadgeComponent,
    PeFeedbackComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [PagoPaBoardStore, PagoPaConfigStore],
  styleUrl: './pagopa-ebill.scss',
  template: `
    <app-page-header
      [title]="'PAGOPA.COCKPIT.title' | translate"
      [subtitle]="'PAGOPA.COCKPIT.subtitle' | translate"
    ></app-page-header>

    <app-pe-feedback [feedback]="feedback()" scope="PAGOPA"></app-pe-feedback>
    @if (board.error(); as error) {
      <app-pe-feedback [feedback]="{ type: 'error', key: '', outcome: error }" scope="PAGOPA"></app-pe-feedback>
    }

    <div class="toolbar" role="toolbar" [attr.aria-label]="'PAGOPA.COCKPIT.toolbar' | translate">
      <div class="field">
        <label for="pe-config">{{ 'PAGOPA.FIELD.creditor' | translate }}</label>
        <nz-select
          id="pe-config"
          nzAllowClear
          data-test="config-select"
          [ngModel]="configId()"
          (ngModelChange)="selectConfig($event)"
        >
          @for (config of configs.items(); track config.id) {
            <nz-option [nzValue]="config.id" [nzLabel]="config.creditor_name + ' · ' + config.creditor_fiscal_code"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="pe-from">{{ 'PAGOPA.FIELD.from' | translate }}</label>
        <input id="pe-from" type="date" [ngModel]="from()" (ngModelChange)="setRange($event, to())" />
      </div>
      <div class="field">
        <label for="pe-to">{{ 'PAGOPA.FIELD.to' | translate }}</label>
        <input id="pe-to" type="date" [ngModel]="to()" (ngModelChange)="setRange(from(), $event)" />
      </div>
      <span class="spacer"></span>
      <button nz-button data-test="refresh" (click)="board.load()">{{ 'PAGOPA.BUTTON.refresh' | translate }}</button>
      @if (canWrite) {
        <button nz-button nzType="primary" data-test="issue" [disabled]="!selectedConfig()" (click)="issueOpen.set(true)">
          {{ 'PAGOPA.BUTTON.issue' | translate }}
        </button>
        <button nz-button data-test="import-fdr" (click)="openImport('fdr')">{{ 'PAGOPA.BUTTON.importFdr' | translate }}</button>
        <button nz-button data-test="ingest-rt" (click)="openImport('rt')">{{ 'PAGOPA.BUTTON.ingestRt' | translate }}</button>
      }
      <button nz-button data-test="export" (click)="exportCsv()">{{ 'PAGOPA.BUTTON.export' | translate }}</button>
      <a nz-button nzType="link" routerLink="/fiscal/pagopa-ebill/pagopa-config">{{ 'NAV.PAGOPA_CONFIG' | translate }}</a>
      <a nz-button nzType="link" routerLink="/fiscal/pagopa-ebill/ebill">{{ 'NAV.EBILL_HUB' | translate }}</a>
    </div>

    <nz-spin [nzSpinning]="board.loading() || board.working()">
      @if (board.board(); as data) {
        <div class="summary" data-test="summary">
          <nz-card nzSize="small"><nz-statistic [nzTitle]="'PAGOPA.V.RECON_STATE.open' | translate" [nzValue]="data.summary.open"></nz-statistic></nz-card>
          <nz-card nzSize="small"><nz-statistic [nzTitle]="'PAGOPA.V.RECON_STATE.partial' | translate" [nzValue]="data.summary.partial"></nz-statistic></nz-card>
          <nz-card nzSize="small"><nz-statistic [nzTitle]="'PAGOPA.V.RECON_STATE.discrepancy' | translate" [nzValue]="data.summary.discrepancy"></nz-statistic></nz-card>
          <nz-card nzSize="small"><nz-statistic [nzTitle]="'PAGOPA.V.RECON_STATE.reconciled' | translate" [nzValue]="data.summary.reconciled"></nz-statistic></nz-card>
          <nz-card nzSize="small" class="grow">
            <div class="hint">{{ 'PAGOPA.COCKPIT.reconciledShare' | translate }}</div>
            <nz-progress
              [nzPercent]="percent()"
              nzStatus="success"
              [attr.aria-label]="'PAGOPA.COCKPIT.reconciledShare' | translate"
            ></nz-progress>
          </nz-card>
        </div>

        <div class="board" data-test="board">
          <!-- Column 1: issued IUV notices -->
          <section class="column" [attr.aria-label]="'PAGOPA.COCKPIT.colNotices' | translate" data-test="col-notices">
            <h3>{{ 'PAGOPA.COCKPIT.colNotices' | translate }} ({{ data.notices.length }})</h3>
            @for (notice of data.notices; track notice.id) {
              <div
                class="item"
                [class.is-reconciled]="stateOf(notice.id) === 'reconciled'"
                [class.is-partial]="stateOf(notice.id) === 'partial'"
                [class.is-discrepancy]="stateOf(notice.id) === 'discrepancy'"
                [class.is-highlighted]="selectedNoticeId() === notice.id"
                data-test="notice"
              >
                <div class="item-head">
                  <button
                    nz-button
                    nzType="link"
                    nzSize="small"
                    class="mono"
                    data-test="select-notice"
                    [attr.aria-pressed]="selectedNoticeId() === notice.id"
                    [attr.aria-label]="'PAGOPA.COCKPIT.highlightChain' | translate"
                    (click)="selectNotice(notice.id)"
                  >{{ formatNotice(notice) }}</button>
                  <span>
                    @if (fullyLinked(notice.id)) {
                      <span class="check" data-test="auto-check" [attr.aria-label]="'PAGOPA.COCKPIT.autoReconciled' | translate">✔</span>
                    }
                    <app-pe-amount [cents]="notice.amount_cents" [currency]="notice.currency"></app-pe-amount>
                  </span>
                </div>
                <div class="item-meta">
                  <span>{{ notice.debtor_full_name }}</span>
                  <span>IUV {{ notice.iuv }}</span>
                  @if (notice.cbill_code) {
                    <span>CBILL {{ notice.cbill_code }}</span>
                  }
                  <span>{{ notice.due_date | date: 'mediumDate' }}</span>
                  @if (notice.invoice_number) {
                    <span>{{ notice.invoice_number }}</span>
                  }
                </div>
                <div class="item-tags">
                  <app-pe-badge kind="gpd" [value]="notice.gpd_sync_status"></app-pe-badge>
                  <app-pe-badge kind="payment" [value]="notice.payment_status"></app-pe-badge>
                  <app-pe-badge kind="recon" [value]="stateOf(notice.id)"></app-pe-badge>
                  <span class="hint" data-test="app-io">
                    {{ (notice.app_io_message_id ? 'PAGOPA.COCKPIT.appIoSent' : 'PAGOPA.COCKPIT.appIoNone') | translate }}
                  </span>
                </div>
                <div class="row-actions">
                  <button nz-button nzSize="small" data-test="preview" (click)="preview(notice)">
                    {{ 'PAGOPA.BUTTON.preview' | translate }}
                  </button>
                  <button nz-button nzSize="small" data-test="download" (click)="download(notice)">
                    {{ 'PAGOPA.BUTTON.download' | translate }}
                  </button>
                  @if (canWrite) {
                    @if (!notice.app_io_message_id && notice.gpd_sync_status === 'published') {
                      <button nz-button nzSize="small" data-test="notify" (click)="notify(notice)">
                        {{ 'PAGOPA.BUTTON.notifyAppIo' | translate }}
                      </button>
                    }
                    @if (cancellable(notice)) {
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        nz-popconfirm
                        data-test="cancel"
                        [nzPopconfirmTitle]="'PAGOPA.COCKPIT.confirmCancel' | translate"
                        (nzOnConfirm)="cancel(notice)"
                      >
                        {{ 'PAGOPA.BUTTON.cancel' | translate }}
                      </button>
                    }
                  }
                </div>
              </div>
            } @empty {
              <nz-empty [nzNotFoundContent]="'PAGOPA.COCKPIT.emptyNotices' | translate"></nz-empty>
            }
          </section>

          <!-- Column 2: RT receipts and FDR flows -->
          <section class="column" [attr.aria-label]="'PAGOPA.COCKPIT.colReceipts' | translate" data-test="col-receipts">
            <h3>{{ 'PAGOPA.COCKPIT.colReceipts' | translate }}</h3>
            <h4>{{ 'PAGOPA.COCKPIT.receipts' | translate }} ({{ data.receipts.length }})</h4>
            @for (receipt of data.receipts; track receipt.id) {
              <div class="item" [class.is-highlighted]="chain().receipt === receipt.id" [class.is-discrepancy]="receipt.reconciliation_status === 'discrepancy'" data-test="receipt">
                <div class="item-head">
                  <span class="mono">IUV {{ receipt.iuv }}</span>
                  <app-pe-amount [cents]="receipt.paid_amount_cents"></app-pe-amount>
                </div>
                <div class="item-meta">
                  <span>{{ receipt.psp_name || receipt.psp_id }}</span>
                  <span>{{ receipt.payment_timestamp | date: 'medium' }}</span>
                  @if (receipt.fee_cents > 0) {
                    <span>{{ 'PAGOPA.FIELD.fee' | translate }} <app-pe-amount [cents]="receipt.fee_cents"></app-pe-amount></span>
                  }
                </div>
              </div>
            } @empty {
              <nz-empty [nzNotFoundContent]="'PAGOPA.COCKPIT.emptyReceipts' | translate"></nz-empty>
            }
            <h4>{{ 'PAGOPA.COCKPIT.flows' | translate }} ({{ data.flows.length }})</h4>
            @for (flow of data.flows; track flow.id) {
              <div
                class="item"
                [class.is-reconciled]="flow.reconciliation_status === 'reconciled_ledger'"
                [class.is-discrepancy]="flow.reconciliation_status === 'discrepancy'"
                [class.is-highlighted]="chain().flow === flow.id || selectedFlowId() === flow.id"
                data-test="flow"
              >
                <div class="item-head">
                  <button
                    nz-button
                    nzType="link"
                    nzSize="small"
                    class="mono"
                    data-test="select-flow"
                    [attr.aria-pressed]="selectedFlowId() === flow.id"
                    [attr.aria-label]="'PAGOPA.COCKPIT.selectFlow' | translate"
                    (click)="selectFlow(flow.id)"
                  >{{ flow.flow_id }}</button>
                  <span>
                    @if (flow.reconciliation_status === 'reconciled_ledger') {
                      <span class="check" [attr.aria-label]="'PAGOPA.COCKPIT.autoReconciled' | translate">✔</span>
                    }
                    <app-pe-amount [cents]="flow.total_amount_cents"></app-pe-amount>
                  </span>
                </div>
                <div class="item-meta">
                  <span>{{ flow.psp_name || flow.psp_id }}</span>
                  <span>IUR {{ flow.iur }}</span>
                  <span>{{ 'PAGOPA.FIELD.payments' | translate }}: {{ flow.total_payments_count }}</span>
                </div>
                <div class="item-tags">
                  <app-pe-badge kind="fdr" [value]="flow.reconciliation_status"></app-pe-badge>
                  @if (flow.discrepancy_cents !== 0) {
                    <span class="check" style="color:#cf1322" data-test="discrepancy">
                      {{ 'PAGOPA.COCKPIT.discrepancy' | translate }}: <app-pe-amount [cents]="flow.discrepancy_cents"></app-pe-amount>
                    </span>
                  }
                </div>
                @if (canWrite && reconcilable(flow)) {
                  <div class="row-actions">
                    <button nz-button nzSize="small" data-test="reconcile-flow" (click)="reconcileFlow(flow)">
                      {{ 'PAGOPA.BUTTON.reconcile' | translate }}
                    </button>
                  </div>
                }
              </div>
            } @empty {
              <nz-empty [nzNotFoundContent]="'PAGOPA.COCKPIT.emptyFlows' | translate"></nz-empty>
            }
          </section>

          <!-- Column 3: treasury credits -->
          <section class="column" [attr.aria-label]="'PAGOPA.COCKPIT.colCredits' | translate" data-test="col-credits">
            <h3>{{ 'PAGOPA.COCKPIT.colCredits' | translate }} ({{ data.credits.length }})</h3>
            @for (credit of data.credits; track credit.id) {
              <div class="item" [class.is-reconciled]="!!credit.matched_flow_id" [class.is-highlighted]="chain().credit === credit.id" data-test="credit">
                <div class="item-head">
                  <span>{{ credit.booking_date | date: 'mediumDate' }}</span>
                  <span>
                    @if (credit.matched_flow_id) {
                      <span class="check" [attr.aria-label]="'PAGOPA.COCKPIT.autoReconciled' | translate">✔</span>
                    }
                    <app-pe-amount [cents]="credit.amount_cents"></app-pe-amount>
                  </span>
                </div>
                <div class="item-meta">
                  <span>{{ credit.counterpart_name }}</span>
                  <span class="mono">{{ credit.reference }}</span>
                  <span>{{ credit.description }}</span>
                </div>
                @if (canWrite && !credit.matched_flow_id && selectedFlowId()) {
                  <div class="row-actions">
                    <button nz-button nzSize="small" nzType="primary" data-test="link-credit" (click)="linkCredit(credit)">
                      {{ 'PAGOPA.BUTTON.linkSelectedFlow' | translate }}
                    </button>
                  </div>
                }
              </div>
            } @empty {
              <nz-empty [nzNotFoundContent]="'PAGOPA.COCKPIT.emptyCredits' | translate"></nz-empty>
            }
          </section>
        </div>
      } @else if (!board.loading()) {
        <nz-empty [nzNotFoundContent]="'PAGOPA.COCKPIT.empty' | translate"></nz-empty>
      }
    </nz-spin>

    <app-pagopa-issue-modal [(visible)]="issueOpen" [config]="selectedConfig()"></app-pagopa-issue-modal>
    <app-pagopa-import-modal [(visible)]="importOpen" [kind]="importKind()"></app-pagopa-import-modal>
  `,
})
export class PagoPaCockpitComponent implements OnInit {
  protected readonly board = inject(PagoPaBoardStore);
  protected readonly configs = inject(PagoPaConfigStore);
  protected readonly canWrite = inject(PermissionsService).canWrite(PAGOPA_EBILL_MODULE);

  protected readonly feedback = signal<PeFeedback | null>(null);
  protected readonly configId = signal<string | null>(null);
  protected readonly from = signal<string>('');
  protected readonly to = signal<string>('');
  protected readonly selectedNoticeId = signal<string | null>(null);
  protected readonly selectedFlowId = signal<string | null>(null);
  protected readonly issueOpen = signal(false);
  protected readonly importOpen = signal(false);
  protected readonly importKind = signal<PagoPaImportKind>('fdr');

  protected readonly selectedConfig = computed(
    () => this.configs.items().find((config) => config.id === this.configId()) ?? null,
  );
  protected readonly chain = computed(() => {
    const id = this.selectedNoticeId();
    return id ? chainOf(this.board.board(), id) : { receipt: null, flow: null, credit: null };
  });
  protected readonly percent = computed(() => {
    const summary = this.board.board()?.summary;
    return summary && summary.total_cents > 0
      ? Math.round((summary.reconciled_cents / summary.total_cents) * 100)
      : 0;
  });

  async ngOnInit(): Promise<void> {
    await this.configs.load();
    const first = this.configs.items().find((config) => config.is_active) ?? this.configs.items()[0];
    if (first) {
      this.configId.set(first.id);
    }
    await this.applyFilters();
  }

  protected stateOf(noticeId: string) {
    return reconStateOf(this.board.board(), noticeId);
  }

  protected fullyLinked(noticeId: string): boolean {
    return isFullyLinked(linkOfNotice(this.board.board(), noticeId));
  }

  protected formatNotice(notice: PagoPaDebtPosition): string {
    return formatNoticeNumber(notice.notice_number);
  }

  protected cancellable(notice: PagoPaDebtPosition): boolean {
    return isCancellable(notice);
  }

  protected reconcilable(flow: PagoPaFlow): boolean {
    return isManuallyReconcilable(flow.reconciliation_status);
  }

  protected async selectConfig(id: string | null): Promise<void> {
    this.configId.set(id);
    await this.applyFilters();
  }

  protected async setRange(from: string, to: string): Promise<void> {
    this.from.set(from);
    this.to.set(to);
    await this.applyFilters();
  }

  private applyFilters(): Promise<void> {
    return this.board.setFilters({
      config_id: this.configId() ?? undefined,
      from: this.from() || undefined,
      to: this.to() || undefined,
    });
  }

  protected selectNotice(id: string): void {
    this.selectedNoticeId.set(this.selectedNoticeId() === id ? null : id);
  }

  protected selectFlow(id: string): void {
    this.selectedFlowId.set(this.selectedFlowId() === id ? null : id);
  }

  protected openImport(kind: PagoPaImportKind): void {
    this.importKind.set(kind);
    this.importOpen.set(true);
  }

  protected async preview(notice: PagoPaDebtPosition): Promise<void> {
    const { outcome, blob } = await this.board.notice(notice.id);
    if (blob) {
      previewPdf(blob);
    } else {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }

  protected async download(notice: PagoPaDebtPosition): Promise<void> {
    const { outcome, blob } = await this.board.notice(notice.id);
    if (blob) {
      downloadAs(blob, `avviso-${notice.notice_number}.pdf`, 'application/pdf');
    } else {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }

  protected async notify(notice: PagoPaDebtPosition): Promise<void> {
    this.feedback.set(feedbackOf(await this.board.notifyAppIo(notice.id), 'PAGOPA.FEEDBACK.appIoNotified'));
  }

  protected async cancel(notice: PagoPaDebtPosition): Promise<void> {
    this.feedback.set(feedbackOf(await this.board.cancel(notice.id), 'PAGOPA.FEEDBACK.noticeCancelled'));
  }

  protected async reconcileFlow(flow: PagoPaFlow): Promise<void> {
    this.feedback.set(feedbackOf(await this.board.reconcileFlow(flow.id), 'PAGOPA.FEEDBACK.flowReconciled'));
  }

  /** Manual override: ties the selected flow to a treasury credit the automatic match did not find. */
  protected async linkCredit(credit: PagoPaCredit): Promise<void> {
    const flowId = this.selectedFlowId();
    if (!flowId) {
      return;
    }
    const outcome = await this.board.reconcileManually(flowId, credit.id);
    this.feedback.set(feedbackOf(outcome, 'PAGOPA.FEEDBACK.manualLinked'));
    if (outcome.ok) {
      this.selectedFlowId.set(null);
    }
  }

  protected async exportCsv(): Promise<void> {
    const { outcome, blob } = await this.board.exportCsv();
    if (blob) {
      downloadAs(blob, 'pagopa-debt-positions.csv', 'text/csv');
    } else {
      this.feedback.set(feedbackOf(outcome, ''));
    }
  }
}

