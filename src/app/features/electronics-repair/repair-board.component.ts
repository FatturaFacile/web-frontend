import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzBadgeModule } from 'ng-zorro-antd/badge';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ER_BOARD_COLUMNS,
  ER_CHANNELS,
  ErChannel,
  ErChecklistResults,
  ErCredentials,
  ErTicket,
  ErTicketStatus,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RepairBoardStore, RepairLookupStore } from './electronics-repair.stores';
import {
  ErFeedback,
  failedPoints,
  feedbackOf,
  isOverdue,
  manualTargets,
  missingPoints,
} from './electronics-repair.util';
import { RepairChecklistComponent } from './repair-checklist.component';

/**
 * The technician workshop kanban: one column per status with the ESD tray, the loaner and the live countdown of the express repairs; the
 * drawer of a ticket scans the spare parts (barcode), flags a defective part for the supplier RMA, lends a courtesy device, sends the
 * microscope photo quote, runs the post repair check with the "ready for pickup" message and hands the device over with the live
 * confirmation that the PIN and the pattern of the customer were wiped.
 */
@Component({
  selector: 'app-repair-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzBadgeModule,
    NzButtonModule,
    NzCardModule,
    NzDrawerModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    RepairChecklistComponent,
    TranslatePipe,
  ],
  providers: [RepairBoardStore],
  styleUrl: './electronics-repair.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EREPAIR_BOARD' | translate"
      [subtitle]="'erepair.section.boardSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="feedback" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }
    @if (feedback(); as notice) {
      <nz-alert class="feedback" data-test="feedback" [nzType]="notice.type" nzShowIcon [nzMessage]="notice.key | translate: notice.params"></nz-alert>
    }

    @if (store.stats(); as stats) {
      <div class="kpi-grid" data-test="stats">
        <nz-card><nz-statistic [nzTitle]="'erepair.kpi.expressOverdue' | translate" [nzValue]="stats.express_overdue"></nz-statistic></nz-card>
        <nz-card><nz-statistic [nzTitle]="'erepair.kpi.pendingQuotes' | translate" [nzValue]="stats.pending_quotes"></nz-statistic></nz-card>
        <nz-card><nz-statistic [nzTitle]="'erepair.kpi.lowStock' | translate" [nzValue]="stats.low_stock_parts"></nz-statistic></nz-card>
        <nz-card><nz-statistic [nzTitle]="'erepair.kpi.openRma' | translate" [nzValue]="stats.open_rma"></nz-statistic></nz-card>
        <nz-card><nz-statistic [nzTitle]="'erepair.kpi.credentialsHeld' | translate" [nzValue]="stats.credentials_held"></nz-statistic></nz-card>
        <nz-card><nz-statistic [nzTitle]="'erepair.kpi.unclaimed' | translate" [nzValue]="stats.unclaimed_devices"></nz-statistic></nz-card>
      </div>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <div class="er-board" data-test="board">
        @for (status of columns; track status) {
          <section class="er-column" [attr.data-test]="'column-' + status">
            <header>
              <span>{{ 'erepair.status.' + status | translate }}</span>
              <nz-badge [nzCount]="store.columns()[status].length" nzShowZero [nzOverflowCount]="999"></nz-badge>
            </header>
            @for (ticket of store.columns()[status]; track ticket.id) {
              <article class="er-card" [class.overdue]="overdue(ticket)" [attr.data-test]="'ticket-' + ticket.ticket_number">
                <div class="er-card-head">
                  <strong>{{ ticket.ticket_number }}</strong>
                  @if (ticket.esd_tray_number) {
                    <nz-tag nzColor="blue" data-test="tray">{{ 'erepair.label.tray' | translate }} {{ ticket.esd_tray_number }}</nz-tag>
                  }
                  @if (ticket.loaner_label) {
                    <nz-tag nzColor="purple" data-test="loaner-tag">{{ ticket.loaner_label }}</nz-tag>
                  }
                </div>
                <div>{{ ticket.customer_name }}</div>
                <div class="hint">{{ ticket.device_brand }} {{ ticket.device_model }}</div>
                @if (ticket.promised_minutes !== null && ticket.estimated_completion_at) {
                  @if (overdue(ticket)) {
                    <nz-tag nzColor="error" data-test="overdue">{{ 'erepair.express.overdue' | translate }}</nz-tag>
                  } @else {
                    <nz-countdown class="er-countdown" data-test="countdown" [nzValue]="deadline(ticket)" nzFormat="HH:mm:ss"></nz-countdown>
                  }
                }
                @if (ticket.liquid_damage_no_warranty) {
                  <nz-tag nzColor="warning">{{ 'erepair.flag.LIQUID' | translate }}</nz-tag>
                }
                <div class="er-card-actions">
                  <button nz-button nzSize="small" type="button" [attr.data-test]="'open-' + ticket.ticket_number" (click)="open(ticket)">{{ 'erepair.action.open' | translate }}</button>
                  @if (targets(ticket).length > 0) {
                    <nz-select class="er-move" nzSize="small" nzPlaceHolder="{{ 'erepair.action.move' | translate }}" [ngModel]="null" (ngModelChange)="move(ticket, $event)" [attr.data-test]="'move-' + ticket.ticket_number">
                      @for (target of targets(ticket); track target) {
                        <nz-option [nzValue]="target" [nzLabel]="'erepair.status.' + target | translate"></nz-option>
                      }
                    </nz-select>
                  }
                </div>
              </article>
            }
          </section>
        }
      </div>
    </nz-spin>

    <nz-drawer
      [nzVisible]="store.detail() !== null"
      nzWidth="720"
      [nzTitle]="detailTitle()"
      (nzOnClose)="closeDrawer()"
    >
      <ng-container *nzDrawerContent>
        @if (store.detail(); as ticket) {
          <div class="er-drawer-head">
            <nz-tag [nzColor]="ticket.status === 'delivered' ? 'green' : 'blue'" data-test="detail-status">{{ 'erepair.status.' + ticket.status | translate }}</nz-tag>
            <span>{{ ticket.customer_name }} · {{ ticket.customer_phone }}</span>
            <span class="hint">{{ ticket.imei_or_serial }}</span>
          </div>
          <div class="er-drawer-head">
            @if (ticket.credentials_held) {
              <nz-tag nzColor="orange" data-test="credentials-held">{{ 'erepair.gdpr.held' | translate }}</nz-tag>
            } @else if (ticket.passcode_wiped_at) {
              <nz-tag nzColor="green" data-test="credentials-wiped">{{ 'erepair.gdpr.wipedAt' | translate: { at: (ticket.passcode_wiped_at | date: 'short') ?? '' } }}</nz-tag>
            }
            <span>{{ 'erepair.field.totalDue' | translate }}: <strong>{{ ticket.total_due }} {{ ticket.currency }}</strong></span>
          </div>

          <nz-tabs>
            <nz-tab [nzTitle]="'erepair.tab.parts' | translate">
              @if (ticket.status !== 'delivered' && ticket.status !== 'abandoned') {
                <div class="toolbar">
                  <input nz-input class="er-scan" data-test="scan-code" [placeholder]="'erepair.field.barcode' | translate" [ngModel]="scanCode()" (ngModelChange)="scanCode.set($event)" (keyup.enter)="fit(ticket)" />
                  <nz-input-number [nzMin]="1" [nzMax]="20" [ngModel]="scanQty()" (ngModelChange)="scanQty.set($event ?? 1)"></nz-input-number>
                  <input nz-input class="er-scan" data-test="scan-serial" [placeholder]="'erepair.field.serialBatch' | translate" [ngModel]="scanSerial()" (ngModelChange)="scanSerial.set($event)" />
                  <button nz-button nzType="primary" type="button" data-test="fit-part" [disabled]="scanCode().trim() === ''" (click)="fit(ticket)">{{ 'erepair.action.fitPart' | translate }}</button>
                </div>
              }
              <nz-table #partsTable [nzData]="ticket.parts ?? []" nzSize="small" [nzShowPagination]="false" data-test="parts-table">
                <thead>
                  <tr>
                    <th>{{ 'erepair.column.part' | translate }}</th>
                    <th>{{ 'erepair.column.tier' | translate }}</th>
                    <th>{{ 'erepair.column.serialBatch' | translate }}</th>
                    <th>{{ 'erepair.column.quantity' | translate }}</th>
                    <th>{{ 'erepair.column.total' | translate }}</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  @for (part of partsTable.data; track part.id) {
                    <tr [attr.data-test]="'part-' + part.id">
                      <td>{{ part.description }}</td>
                      <td>
                        @if (part.quality_tier) {
                          {{ 'erepair.tier.' + part.quality_tier | translate }}
                        }
                      </td>
                      <td>{{ part.serial_or_batch }}</td>
                      <td>{{ part.quantity }}</td>
                      <td>{{ part.line_total }}</td>
                      <td>
                        @if (part.rma) {
                          <nz-tag nzColor="red" data-test="rma-tag">{{ part.rma.rma_number }}</nz-tag>
                        } @else if (ticket.status !== 'delivered') {
                          <button nz-button nzSize="small" nzDanger type="button" [attr.data-test]="'defective-' + part.id" (click)="flag(ticket, part.id)">{{ 'erepair.action.flagDefective' | translate }}</button>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </nz-table>
            </nz-tab>

            <nz-tab [nzTitle]="'erepair.tab.workshop' | translate">
              <div class="er-gap">
                <h4>{{ 'erepair.section.loaner' | translate }}</h4>
                @if (ticket.loaner_device_id) {
                  <nz-tag nzColor="purple">{{ ticket.loaner_label }}</nz-tag>
                  <button nz-button nzSize="small" type="button" data-test="return-loaner" (click)="returnLoaner(ticket)">{{ 'erepair.action.returnLoaner' | translate }}</button>
                } @else if (ticket.status !== 'delivered' && ticket.status !== 'abandoned') {
                  <nz-select class="er-wide" nzAllowClear [nzPlaceHolder]="'erepair.field.loaner' | translate" [ngModel]="loanerPick()" (ngModelChange)="loanerPick.set($event)" data-test="loaner-pick">
                    @for (loaner of availableLoaners(); track loaner.id) {
                      <nz-option [nzValue]="loaner.id" [nzLabel]="loaner.label"></nz-option>
                    }
                  </nz-select>
                  <button nz-button type="button" data-test="assign-loaner" [disabled]="loanerPick() === null" (click)="assignLoaner(ticket)">{{ 'erepair.action.assignLoaner' | translate }}</button>
                }
              </div>
              <div class="er-gap">
                <h4>{{ 'erepair.section.quote' | translate }}</h4>
                @for (quote of ticket.quote_updates ?? []; track quote.id) {
                  <p>
                    <nz-tag [nzColor]="quote.status === 'approved' ? 'green' : quote.status === 'rejected' ? 'red' : 'gold'">{{ 'erepair.quoteStatus.' + quote.status | translate }}</nz-tag>
                    {{ quote.finding }} — {{ quote.quote_delta }} {{ ticket.currency }}
                  </p>
                }
                @if (ticket.status !== 'delivered' && ticket.status !== 'abandoned' && ticket.status !== 'ready_for_pickup') {
                  <button nz-button type="button" data-test="open-quote" (click)="quoteOpen.set(true)">{{ 'erepair.action.sendQuote' | translate }}</button>
                }
              </div>
              <div class="er-gap">
                <h4>{{ 'erepair.section.credentials' | translate }}</h4>
                @if (ticket.credentials_held) {
                  <button nz-button type="button" data-test="reveal" (click)="reveal(ticket)">{{ 'erepair.action.reveal' | translate }}</button>
                  @if (revealed(); as secrets) {
                    <p data-test="revealed">
                      @if (secrets.passcode) { <nz-tag>{{ secrets.passcode }}</nz-tag> }
                      @if (secrets.pattern) { <nz-tag>{{ patternText(secrets) }}</nz-tag> }
                    </p>
                  }
                } @else {
                  <span class="hint">{{ 'erepair.gdpr.nothingHeld' | translate }}</span>
                }
                <ul class="er-wipelog" data-test="wipe-logs">
                  @for (log of store.wipeLogs(); track log.id) {
                    <li>{{ 'erepair.wipeEvent.' + log.event | translate }} · {{ 'erepair.wipeTrigger.' + log.trigger | translate }} · {{ log.occurred_at | date: 'short' }} · {{ log.proof_hash.slice(0, 12) }}</li>
                  }
                </ul>
              </div>
            </nz-tab>

            <nz-tab [nzTitle]="'erepair.tab.handover' | translate">
              @if (ticket.status === 'in_progress' || ticket.status === 'in_microsoldering' || ticket.status === 'waiting_parts') {
                <app-repair-checklist [(results)]="qcResults"></app-repair-checklist>
                <div class="form-grid er-gap">
                  <label class="field">
                    <span>{{ 'erepair.field.batteryHealth' | translate }}</span>
                    <nz-input-number [nzMin]="0" [nzMax]="100" [ngModel]="battery()" (ngModelChange)="battery.set($event)" data-test="battery"></nz-input-number>
                  </label>
                  <label class="field">
                    <span>{{ 'erepair.field.overrideReason' | translate }}</span>
                    <input nz-input data-test="override" [ngModel]="override()" (ngModelChange)="override.set($event)" />
                  </label>
                </div>
                <button nz-button nzType="primary" class="er-gap" type="button" data-test="complete" [disabled]="!canComplete()" (click)="complete(ticket)">
                  {{ 'erepair.action.complete' | translate }}
                </button>
              } @else if (ticket.status === 'ready_for_pickup') {
                <nz-alert nzType="info" nzShowIcon [nzMessage]="'erepair.handover.confirm' | translate" [nzDescription]="'erepair.handover.wipeNotice' | translate"></nz-alert>
                <button nz-button nzType="primary" nzDanger class="er-gap" type="button" data-test="deliver" (click)="deliver(ticket)">{{ 'erepair.action.deliver' | translate }}</button>
              } @else if (ticket.status === 'delivered') {
                <nz-alert nzType="success" nzShowIcon data-test="wipe-confirmation" [nzMessage]="'erepair.handover.wiped' | translate" [nzDescription]="'erepair.gdpr.proof' | translate: { hash: wipeProof() }"></nz-alert>
              } @else {
                <span class="hint">{{ 'erepair.handover.notYet' | translate }}</span>
              }
            </nz-tab>
          </nz-tabs>
        }
      </ng-container>
    </nz-drawer>

    <nz-modal
      [nzVisible]="quoteOpen()"
      [nzTitle]="'erepair.section.quote' | translate"
      [nzOkText]="'erepair.action.sendQuote' | translate"
      [nzOkDisabled]="quotePhoto() === null || quoteDelta() <= 0"
      (nzOnOk)="sendQuote()"
      (nzOnCancel)="quoteOpen.set(false)"
    >
      <ng-container *nzModalContent>
        <div class="form-grid">
          <label class="field wide">
            <span>{{ 'erepair.field.photo' | translate }}</span>
            <input type="file" accept="image/*" capture="environment" data-test="quote-photo" (change)="onPhoto($event)" />
          </label>
          <label class="field wide">
            <span>{{ 'erepair.field.finding' | translate }}</span>
            <input nz-input data-test="quote-finding" [ngModel]="quoteFinding()" (ngModelChange)="quoteFinding.set($event)" />
          </label>
          <label class="field">
            <span>{{ 'erepair.field.extraCost' | translate }}</span>
            <nz-input-number [nzMin]="0" [nzStep]="5" [ngModel]="quoteDelta()" (ngModelChange)="quoteDelta.set($event ?? 0)" data-test="quote-delta"></nz-input-number>
          </label>
          <label class="field">
            <span>{{ 'erepair.field.channel' | translate }}</span>
            <nz-select [ngModel]="quoteChannel()" (ngModelChange)="quoteChannel.set($event)" data-test="quote-channel">
              @for (item of channels; track item) {
                <nz-option [nzValue]="item" [nzLabel]="'erepair.channel.' + item | translate"></nz-option>
              }
            </nz-select>
          </label>
        </div>
      </ng-container>
    </nz-modal>
  `,
})
export class RepairBoardComponent implements OnInit {
  protected readonly store = inject(RepairBoardStore);
  private readonly lookups = inject(RepairLookupStore);

  protected readonly columns: readonly ErTicketStatus[] = ER_BOARD_COLUMNS;
  protected readonly channels = ER_CHANNELS;

  readonly feedback = signal<ErFeedback | null>(null);
  readonly scanCode = signal('');
  readonly scanQty = signal(1);
  readonly scanSerial = signal('');
  readonly loanerPick = signal<string | null>(null);
  readonly quoteOpen = signal(false);
  readonly quotePhoto = signal<File | null>(null);
  readonly quoteFinding = signal('');
  readonly quoteDelta = signal(0);
  readonly quoteChannel = signal<ErChannel>('sms');
  readonly qcResults = signal<ErChecklistResults>({});
  readonly battery = signal<number | null>(null);
  readonly override = signal('');
  readonly revealed = signal<ErCredentials | null>(null);

  readonly availableLoaners = computed(() => this.lookups.loaners().filter((loaner) => loaner.available));
  readonly detailTitle = computed(() => this.store.detail()?.ticket_number ?? '');
  /** Complete the repair when every point has an answer, or when a manager gave the reason to close without. */
  readonly canComplete = computed(
    () => missingPoints(this.qcResults()).length === 0 || this.override().trim() !== '',
  );

  ngOnInit(): void {
    void this.lookups.load();
    void this.store.load();
  }

  protected targets(ticket: ErTicket): ErTicketStatus[] {
    return manualTargets(this.lookups.reference()?.transitions ?? {}, ticket.status).filter(
      (status) => status !== 'ready_for_pickup' && status !== 'delivered',
    );
  }

  protected overdue(ticket: ErTicket): boolean {
    return ticket.promised_minutes !== null && isOverdue(ticket.estimated_completion_at);
  }

  protected deadline(ticket: ErTicket): number {
    return new Date(ticket.estimated_completion_at ?? Date.now()).getTime();
  }

  protected async open(ticket: ErTicket): Promise<void> {
    this.revealed.set(null);
    this.qcResults.set({});
    this.override.set('');
    await this.store.open(ticket.id);
    const exit = this.store.detail()?.checklists?.find((item) => item.phase === 'post_repair');
    this.qcResults.set(exit?.results ?? {});
  }

  protected closeDrawer(): void {
    this.store.close();
    this.revealed.set(null);
  }

  protected async move(ticket: ErTicket, status: ErTicketStatus | null): Promise<void> {
    if (status === null) {
      return;
    }
    this.feedback.set(feedbackOf(await this.store.move(ticket.id, status), 'erepair.message.ticketMoved'));
  }

  protected async fit(ticket: ErTicket): Promise<void> {
    const outcome = await this.store.fitPart(ticket.id, {
      barcode: this.scanCode().trim(),
      quantity: this.scanQty(),
      serial_or_batch: this.scanSerial().trim() || null,
    });
    if (outcome.ok) {
      this.scanCode.set('');
      this.scanSerial.set('');
      this.scanQty.set(1);
    }
    this.feedback.set(feedbackOf(outcome, 'erepair.message.partFitted'));
  }

  protected async flag(ticket: ErTicket, partId: string): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.flagDefective(ticket.id, partId, null), 'erepair.message.rmaOpened'));
  }

  protected async assignLoaner(ticket: ErTicket): Promise<void> {
    const loaner = this.loanerPick();
    if (loaner === null) {
      return;
    }
    const outcome = await this.store.assignLoaner(ticket.id, loaner);
    this.loanerPick.set(null);
    await this.lookups.load(true);
    this.feedback.set(feedbackOf(outcome, 'erepair.message.loanerAssigned'));
  }

  protected async returnLoaner(ticket: ErTicket): Promise<void> {
    const outcome = await this.store.returnLoaner(ticket.id);
    await this.lookups.load(true);
    this.feedback.set(feedbackOf(outcome, 'erepair.message.loanerReturned'));
  }

  protected onPhoto(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.quotePhoto.set(input.files?.item(0) ?? null);
  }

  protected async sendQuote(): Promise<void> {
    const ticket = this.store.detail();
    const photo = this.quotePhoto();
    if (ticket === null || photo === null) {
      return;
    }
    const outcome = await this.store.sendQuote(ticket.id, {
      photo,
      finding: this.quoteFinding().trim() || null,
      quote_delta: this.quoteDelta(),
      channel: this.quoteChannel(),
    });
    if (outcome.ok) {
      this.quoteOpen.set(false);
      this.quotePhoto.set(null);
      this.quoteFinding.set('');
      this.quoteDelta.set(0);
      await this.store.open(ticket.id);
    }
    this.feedback.set(feedbackOf(outcome, 'erepair.message.quoteSent'));
  }

  protected async reveal(ticket: ErTicket): Promise<void> {
    const result = await this.store.reveal(ticket.id);
    this.revealed.set(result.credentials);
    if (!result.ok) {
      this.feedback.set(feedbackOf(result, 'erepair.message.credentialsRevealed'));
    }
  }

  protected patternText(secrets: ErCredentials): string {
    return (secrets.pattern ?? []).map((node) => node + 1).join(' → ');
  }

  protected async complete(ticket: ErTicket): Promise<void> {
    const result = await this.store.complete(ticket.id, {
      results: this.qcResults(),
      battery_health_percent: this.battery(),
      override_reason: this.override().trim() || null,
    });
    if (result.ok && result.result !== null) {
      const failed = failedPoints(this.qcResults());
      this.feedback.set(
        failed.length > 0
          ? { type: 'success', key: 'erepair.message.readyWithFailures', params: { count: String(failed.length) } }
          : feedbackOf(result, result.result.notified ? 'erepair.message.ticketReady' : 'erepair.message.readyNotNotified'),
      );
      await this.store.open(ticket.id);
      return;
    }
    this.feedback.set(feedbackOf(result, 'erepair.message.ticketReady'));
  }

  protected async deliver(ticket: ErTicket): Promise<void> {
    const result = await this.store.deliver(ticket.id);
    this.revealed.set(null);
    this.feedback.set(feedbackOf(result, 'erepair.message.ticketDelivered'));
    if (result.ok) {
      await this.store.open(ticket.id);
    }
  }

  /** First characters of the proof hash of the last wipe, shown to the technician as the confirmation of the handover. */
  protected wipeProof(): string {
    const wipe = this.store.wipeLogs().filter((log) => log.event === 'WIPED').at(-1);
    return wipe?.proof_hash.slice(0, 16) ?? '';
  }
}
