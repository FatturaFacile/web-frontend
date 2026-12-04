import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core/i18n';
import { TranslatePipe } from '@shared';
import { toCents } from './pos-money';
import { PosMoneyPipe } from './pos-money.pipe';
import { PosNumpadComponent } from './pos-numpad.component';
import { PosReportViewComponent } from './pos-report-view.component';
import { PosSyncService } from './pos-sync.service';
import {
  buildClosePayload,
  canStartClosing,
  denominationTotalCents,
  varianceKind,
} from './pos-session.logic';
import { errorMessageOf, PosTerminalFacade } from './pos-terminal.facade';

export type PosClosingStage = 'start' | 'count' | 'review' | 'result';

/**
 * Blind Z closure: the cashier counts the drawer without ever seeing the expected cash; the variance is revealed only
 * with the server answer, together with the printable Z report and the general ledger posting.
 */
@Component({
  selector: 'app-pos-closing-wizard',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzTagModule,
    PosMoneyPipe,
    PosNumpadComponent,
    PosReportViewComponent,
    TranslatePipe,
  ],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'POSTERMINAL.UI.closing.title' | translate"
      [nzFooter]="null"
      [nzMaskClosable]="false"
      [nzClosable]="stage() !== 'result'"
      nzWidth="760px"
      nzWrapClassName="pos-print-wrap"
      (nzOnCancel)="cancel()"
    >
      <ng-container *nzModalContent>
        @switch (stage()) {
          @case ('start') {
            <section class="step" data-testid="closing-start">
              <p>{{ 'POSTERMINAL.UI.closing.intro' | translate }}</p>
              @if (!canStart()) {
                <nz-alert
                  nzType="warning"
                  nzShowIcon
                  [nzMessage]="
                    'POSTERMINAL.UI.closing.syncPending' | translate: { count: sync.pendingCount() }
                  "
                  data-testid="closing-blocked"
                />
                <button
                  nz-button
                  type="button"
                  data-testid="closing-sync"
                  [disabled]="sync.syncing()"
                  (click)="syncNow()"
                >
                  {{ 'POSTERMINAL.UI.sync.syncNow' | translate }}
                </button>
              }
              @if (error(); as message) {
                <nz-alert nzType="error" nzShowIcon [nzMessage]="message" />
              }
              <button
                nz-button
                nzType="primary"
                nzSize="large"
                type="button"
                data-testid="closing-begin"
                [disabled]="!canStart() || busy()"
                (click)="begin()"
              >
                {{ 'POSTERMINAL.UI.closing.begin' | translate }}
              </button>
            </section>
          }
          @case ('count') {
            <section class="step" data-testid="closing-count">
              <nz-alert
                nzType="info"
                nzShowIcon
                [nzMessage]="'POSTERMINAL.UI.closing.blindNotice' | translate"
              />
              <div class="modes">
                <button
                  nz-button
                  type="button"
                  [nzType]="manual() ? 'default' : 'primary'"
                  (click)="manual.set(false)"
                >
                  {{ 'POSTERMINAL.UI.closing.countDenominations' | translate }}
                </button>
                <button
                  nz-button
                  type="button"
                  [nzType]="manual() ? 'primary' : 'default'"
                  (click)="manual.set(true)"
                >
                  {{ 'POSTERMINAL.UI.closing.typeTotal' | translate }}
                </button>
              </div>

              @if (manual()) {
                <div class="manual">
                  <div class="big" data-testid="manual-total">
                    {{ manualCents() | posMoney: facade.currency() }}
                  </div>
                  <app-pos-numpad
                    [(value)]="manualText"
                    confirmLabel="POSTERMINAL.UI.closing.review"
                    (confirmed)="toReview()"
                  />
                </div>
              } @else {
                <div class="denoms" data-testid="denominations">
                  @for (value of facade.denominations(); track value) {
                    <div class="denom">
                      <span class="value">{{ value | posMoney: facade.currency() }}</span>
                      <button
                        nz-button
                        type="button"
                        [attr.aria-label]="'POSTERMINAL.UI.closing.decrease' | translate"
                        (click)="change(value, -1)"
                      >
                        −
                      </button>
                      <input
                        nz-input
                        type="number"
                        min="0"
                        inputmode="numeric"
                        class="count"
                        [attr.data-testid]="'count-' + value"
                        [attr.aria-label]="value"
                        [ngModel]="counts()[value] ?? 0"
                        (ngModelChange)="setCount(value, $event)"
                      />
                      <button
                        nz-button
                        type="button"
                        [attr.aria-label]="'POSTERMINAL.UI.closing.increase' | translate"
                        (click)="change(value, 1)"
                      >
                        +
                      </button>
                      <span class="sub">{{ subtotal(value) | posMoney: facade.currency() }}</span>
                    </div>
                  }
                </div>
                <div class="big" data-testid="counted-total">
                  {{ countedCents() | posMoney: facade.currency() }}
                </div>
              }

              <label for="pos-closing-notes">{{
                'POSTERMINAL.UI.closing.notes' | translate
              }}</label>
              <input
                nz-input
                id="pos-closing-notes"
                [ngModel]="notes()"
                (ngModelChange)="notes.set($event)"
              />

              @if (error(); as message) {
                <nz-alert
                  nzType="error"
                  nzShowIcon
                  [nzMessage]="message"
                  data-testid="closing-error"
                />
              }
              <button
                nz-button
                nzType="primary"
                nzSize="large"
                type="button"
                data-testid="closing-review"
                (click)="toReview()"
              >
                {{ 'POSTERMINAL.UI.closing.review' | translate }}
              </button>
            </section>
          }
          @case ('review') {
            <section class="step" data-testid="closing-review-step">
              <p>{{ 'POSTERMINAL.UI.closing.reviewIntro' | translate }}</p>
              <div class="big" data-testid="review-total">
                {{ countedCents() | posMoney: facade.currency() }}
              </div>
              @if (error(); as message) {
                <nz-alert nzType="error" nzShowIcon [nzMessage]="message" />
              }
              <div class="modes">
                <button nz-button type="button" [disabled]="busy()" (click)="stage.set('count')">
                  {{ 'POSTERMINAL.UI.closing.recount' | translate }}
                </button>
                <button
                  nz-button
                  nzType="primary"
                  nzSize="large"
                  type="button"
                  data-testid="closing-submit"
                  [disabled]="busy()"
                  (click)="submit()"
                >
                  {{ 'POSTERMINAL.UI.closing.submit' | translate }}
                </button>
              </div>
            </section>
          }
          @case ('result') {
            @if (facade.closeResult(); as result) {
              <section class="step" data-testid="closing-result">
                <div class="variance" [attr.data-kind]="variance()">
                  <span>{{ 'POSTERMINAL.UI.closing.variance' | translate }}</span>
                  <strong data-testid="variance-amount">{{
                    result.cash_difference_amount | posMoney: facade.currency()
                  }}</strong>
                  <nz-tag
                    [nzColor]="
                      variance() === 'balanced' ? 'green' : variance() === 'over' ? 'blue' : 'red'
                    "
                    data-testid="variance-kind"
                  >
                    {{ 'POSTERMINAL.V.variance.' + variance() | translate }}
                  </nz-tag>
                </div>
                <div class="compare">
                  <span
                    >{{ 'POSTERMINAL.UI.closing.expected' | translate }}:
                    <strong>{{
                      result.expected_closing_cash | posMoney: facade.currency()
                    }}</strong></span
                  >
                  <span
                    >{{ 'POSTERMINAL.UI.closing.counted' | translate }}:
                    <strong>{{
                      result.counted_closing_cash | posMoney: facade.currency()
                    }}</strong></span
                  >
                </div>
                @if (result.journal_entry_id) {
                  <nz-alert
                    nzType="success"
                    nzShowIcon
                    [nzMessage]="'POSTERMINAL.UI.closing.posted' | translate"
                    [nzDescription]="result.journal_entry_id"
                    data-testid="gl-posted"
                  />
                }

                <article class="z-report" data-testid="z-report">
                  <h3>
                    {{ 'POSTERMINAL.UI.closing.zReport' | translate }}
                    {{ result.z_report.report_number }}
                  </h3>
                  <p class="muted">{{ result.z_report.generated_at | date: 'medium' }}</p>
                  <app-pos-report-view
                    [report]="result.z_report.payload"
                    [currency]="facade.currency()"
                  />
                </article>

                <div class="modes">
                  <button nz-button type="button" data-testid="print-z" (click)="print()">
                    {{ 'POSTERMINAL.UI.report.print' | translate }}
                  </button>
                  <button
                    nz-button
                    nzType="primary"
                    nzSize="large"
                    type="button"
                    data-testid="closing-done"
                    (click)="finish()"
                  >
                    {{ 'POSTERMINAL.UI.closing.done' | translate }}
                  </button>
                </div>
              </section>
            }
          }
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .step {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .modes {
      display: flex;
      gap: 8px;
      justify-content: space-between;
    }
    .big {
      font-size: 36px;
      font-weight: 700;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .denoms {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 6px 24px;
      max-height: 40vh;
      overflow-y: auto;
    }
    .denom {
      display: grid;
      grid-template-columns: 90px auto 64px auto 1fr;
      gap: 6px;
      align-items: center;
    }
    .denom .value {
      font-weight: 600;
    }
    .denom .sub {
      text-align: right;
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
      font-variant-numeric: tabular-nums;
    }
    .count {
      text-align: center;
    }
    .variance {
      display: flex;
      align-items: baseline;
      gap: 12px;
      font-size: 18px;
    }
    .variance strong {
      font-size: 36px;
    }
    .compare {
      display: flex;
      gap: 24px;
      justify-content: space-between;
    }
    .muted {
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
  `,
})
export class PosClosingWizardComponent {
  protected readonly facade = inject(PosTerminalFacade);
  protected readonly sync = inject(PosSyncService);
  private readonly i18n = inject(I18nService);

  readonly open = input(false);
  readonly closed = output<void>();

  protected readonly stage = signal<PosClosingStage>('start');
  protected readonly counts = signal<Record<string, number>>({});
  protected readonly manual = signal(false);
  protected readonly manualText = signal('');
  protected readonly notes = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly canStart = computed(() => canStartClosing(this.sync.pendingCount()));
  protected readonly manualCents = computed(() => toCents(this.manualText()));
  protected readonly countedCents = computed(() =>
    this.manual() ? this.manualCents() : denominationTotalCents(this.counts()),
  );
  protected readonly variance = computed(() =>
    varianceKind(toCents(this.facade.closeResult()?.cash_difference_amount ?? '0')),
  );

  private readonly resetOnOpen = effect(() => {
    if (!this.open()) {
      return;
    }
    this.counts.set({});
    this.manual.set(false);
    this.manualText.set('');
    this.notes.set('');
    this.error.set(null);
    this.stage.set(
      this.facade.closeResult()
        ? 'result'
        : this.facade.session()?.status === 'closing_control'
          ? 'count'
          : 'start',
    );
  });

  protected subtotal(value: string): number {
    return toCents(value) * (this.counts()[value] ?? 0);
  }

  protected change(value: string, delta: number): void {
    this.setCount(value, (this.counts()[value] ?? 0) + delta);
  }

  protected setCount(value: string, count: number | string | null): void {
    const parsed = Math.max(0, Math.trunc(Number(count ?? 0)) || 0);
    this.counts.update((counts) => ({ ...counts, [value]: parsed }));
  }

  protected syncNow(): void {
    void this.sync.checkNow();
  }

  /** `begin-closing`: refused while the sync queue is not empty. */
  protected async begin(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.facade.beginClosing();
      this.stage.set('count');
    } catch (error) {
      this.error.set(
        errorMessageOf(error) ?? this.i18n.translate('POSTERMINAL.UI.closing.beginFailed'),
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected toReview(): void {
    this.error.set(null);
    this.stage.set('review');
  }

  /** The blind close: only the counted cash goes to the server. */
  protected async submit(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.facade.closeSession(
        buildClosePayload(
          this.manual() ? {} : this.counts(),
          this.manual() ? this.manualCents() : null,
          this.notes(),
        ),
      );
      this.stage.set('result');
    } catch (error) {
      this.error.set(
        errorMessageOf(error) ?? this.i18n.translate('POSTERMINAL.UI.closing.closeFailed'),
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected print(): void {
    window.print();
  }

  protected finish(): void {
    this.facade.finishClosing();
    this.closed.emit();
  }

  protected cancel(): void {
    if (!this.busy() && this.stage() !== 'result') {
      this.closed.emit();
    }
  }
}
