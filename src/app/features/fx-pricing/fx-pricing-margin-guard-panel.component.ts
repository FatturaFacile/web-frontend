import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopoverModule } from 'ng-zorro-antd/popover';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { CoreDocumentLine, FxpDocumentType, FxpMarginDocumentLine } from '@core';
import { TranslatePipe } from '@shared';
import {
  FxMarginBreakdownComponent,
  FxPricingFeedbackComponent,
} from './fx-pricing-shared.components';
import { FxPricingGuardStore, FxPricingLookupStore } from './fx-pricing.stores';
import {
  alertColor,
  feedbackOf,
  FxpFeedback,
  marginColor,
  percentText,
  plainDecimal,
  reasonValid,
} from './fx-pricing.util';

/**
 * Real-time margin protection of a stored quote or sales order: the margin of every line at today's spot rate, the rows below the
 * minimum in soft red with the conversion breakdown, an explanation while a manager has to unlock the document and, for a manager, the
 * unlock with a mandatory reason. The host provides `FxPricingGuardStore` and disables its approve, accept, confirm or send actions
 * while `blocked()` is true.
 */
@Component({
  selector: 'app-fx-margin-guard-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    FxMarginBreakdownComponent,
    FxPricingFeedbackComponent,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzPopoverModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './fx-pricing.scss',
  template: `
    @if (!guard.unavailable() && (guard.evaluation() || guard.loading())) {
      <section class="margin-guard" data-test="margin-guard" [attr.aria-busy]="guard.loading()">
        <h4 class="section-title">{{ 'FXP.UI.guard.title' | translate }}</h4>
        <app-fx-pricing-feedback [feedback]="feedback()"></app-fx-pricing-feedback>

        @if (guard.blocked()) {
          <nz-alert
            class="banner"
            nzType="error"
            nzShowIcon
            role="alert"
            data-test="guard-alert"
            [nzMessage]="'FXP.UI.guard.blockedTitle' | translate: { count: guard.blockingAlerts() }"
            [nzDescription]="description"
            [nzAction]="canApprove() ? action : null"
          ></nz-alert>
          <ng-template #description>
            <p data-test="guard-text">
              {{
                (canApprove() ? 'FXP.UI.guard.blockedManager' : 'FXP.UI.guard.managerRequired')
                  | translate
              }}
            </p>
          </ng-template>
          <ng-template #action>
            <button nz-button nzDanger type="button" data-test="open-unlock" (click)="openUnlock()">
              {{ 'FXP.UI.guard.unlockButton' | translate }}
            </button>
          </ng-template>
        }

        <nz-spin [nzSpinning]="guard.loading()">
          <nz-table
            nzSize="small"
            [nzData]="guard.lines()"
            [nzFrontPagination]="false"
            [nzShowPagination]="false"
            [nzScroll]="{ x: '720px' }"
          >
            <thead>
              <tr>
                <th>{{ 'FXP.UI.guard.line' | translate }}</th>
                <th class="amount">{{ 'FXP.UI.guard.sellingPrice' | translate }}</th>
                <th class="amount">{{ 'FXP.UI.guard.realMargin' | translate }}</th>
                <th class="amount">{{ 'FXP.UI.guard.requiredMargin' | translate }}</th>
                <th>{{ 'FXP.UI.col.state' | translate }}</th>
                <th>{{ 'FXP.UI.guard.breakdownTitle' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of guard.lines(); track line.line_id ?? $index) {
                <tr
                  data-test="guard-row"
                  [attr.data-status]="line.margin_status"
                  [class.row-breached]="line.margin_status === 'BREACHED'"
                >
                  <td>{{ descriptionOf(line) }}</td>
                  <td class="amount">{{ price(line.net_selling_price) }} {{ line.currency }}</td>
                  <td class="amount">{{ percent(line.calculated_margin_pct) }}</td>
                  <td class="amount">{{ percent(line.required_min_margin_pct) }}</td>
                  <td>
                    <nz-tag
                      [nzColor]="color(line)"
                      [attr.data-test]="'guard-tag-' + line.margin_status"
                    >
                      {{ 'FXP.V.MARGIN_STATUS.' + line.margin_status | translate }}
                    </nz-tag>
                    @if (line.margin_status === 'UNAVAILABLE') {
                      <div class="hint" data-test="guard-reason">
                        {{
                          (line.reason
                            ? 'FXP.V.NO_MARGIN_REASON.' + line.reason
                            : 'FXP.UI.guard.noReason'
                          ) | translate
                        }}
                      </div>
                    }
                    @if (line.alert_status; as alertStatus) {
                      <nz-tag [nzColor]="alertTone(line)" data-test="guard-alert-status">{{
                        'FXP.V.ALERT_STATUS.' + alertStatus | translate
                      }}</nz-tag>
                    }
                  </td>
                  <td>
                    <button
                      type="button"
                      class="margin-trigger"
                      data-test="guard-breakdown"
                      nz-popover
                      nzPopoverTrigger="click"
                      [nzPopoverTitle]="'FXP.UI.guard.breakdownTitle' | translate"
                      [nzPopoverContent]="breakdown"
                      [attr.aria-label]="'FXP.UI.guard.breakdownTitle' | translate"
                    >
                      <nz-tag>{{ 'FXP.UI.guard.showBreakdown' | translate }}</nz-tag>
                    </button>
                    <ng-template #breakdown>
                      <app-fx-margin-breakdown [margin]="line"></app-fx-margin-breakdown>
                    </ng-template>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-spin>

        <nz-modal
          [nzVisible]="unlockOpen()"
          [nzTitle]="'FXP.UI.guard.unlockTitle' | translate"
          [nzOkText]="'FXP.UI.guard.unlockConfirm' | translate"
          [nzCancelText]="'FXP.UI.btn.cancel' | translate"
          [nzOkDisabled]="!reasonOk() || guard.unlocking()"
          [nzOkLoading]="guard.unlocking()"
          [nzMaskClosable]="false"
          (nzOnCancel)="unlockOpen.set(false)"
          (nzOnOk)="unlock()"
        >
          <ng-container *nzModalContent>
            <app-fx-pricing-feedback [feedback]="unlockError()"></app-fx-pricing-feedback>
            <p>{{ 'FXP.UI.guard.unlockText' | translate: { count: guard.blockingAlerts() } }}</p>
            <label for="fxp-unlock-reason">{{ 'FXP.UI.guard.reasonLabel' | translate }} *</label>
            <textarea
              nz-input
              id="fxp-unlock-reason"
              rows="4"
              maxlength="1000"
              data-test="unlock-reason"
              aria-required="true"
              [ngModel]="reason()"
              (ngModelChange)="reason.set($event)"
            ></textarea>
            <span class="hint" data-test="reason-hint">{{
              'FXP.UI.guard.reasonHint'
                | translate: { min: minLength(), count: reason().trim().length }
            }}</span>
          </ng-container>
        </nz-modal>
      </section>
    }
  `,
})
export class FxMarginGuardPanelComponent {
  protected readonly guard = inject(FxPricingGuardStore);
  private readonly lookup = inject(FxPricingLookupStore);

  readonly documentType = input.required<FxpDocumentType>();
  readonly documentId = input.required<string>();
  /** The lines of the document, to name the rows of the evaluation. */
  readonly lines = input<readonly CoreDocumentLine[]>([]);
  /** Changes whenever the document was saved: the margin is evaluated again. */
  readonly refreshKey = input<string>('');

  /** A manager unlocked the document: the host may read it again. */
  readonly unlocked = output<void>();

  protected readonly feedback = signal<FxpFeedback | null>(null);
  protected readonly unlockOpen = signal(false);
  protected readonly unlockError = signal<FxpFeedback | null>(null);
  protected readonly reason = signal('');

  protected readonly canApprove = this.lookup.canApproveOverride;
  protected readonly minLength = this.lookup.overrideMinLength;
  protected readonly reasonOk = computed(() => reasonValid(this.reason(), this.minLength()));

  constructor() {
    void this.lookup.load();

    effect(() => {
      const type = this.documentType();
      const id = this.documentId();
      this.refreshKey();

      untracked(() => void this.guard.evaluate(type, id));
    });
  }

  protected openUnlock(): void {
    this.reason.set('');
    this.unlockError.set(null);
    this.unlockOpen.set(true);
  }

  protected async unlock(): Promise<void> {
    if (!this.reasonOk()) {
      return;
    }
    const outcome = await this.guard.unlock(this.reason());
    if (!outcome.ok) {
      this.unlockError.set(feedbackOf(outcome, 'FXP.UI.guard.unlocked'));
      return;
    }
    this.unlockOpen.set(false);
    this.feedback.set(feedbackOf(outcome, 'FXP.UI.guard.unlocked'));
    this.unlocked.emit();
  }

  protected descriptionOf(line: FxpMarginDocumentLine): string {
    const found = this.lines().find((item) => item.id === line.line_id);
    return found?.description ?? line.line_id ?? '—';
  }

  protected color(line: FxpMarginDocumentLine): string {
    return marginColor(line.margin_status);
  }

  protected alertTone(line: FxpMarginDocumentLine): string {
    return alertColor(line.alert_status);
  }

  protected percent(value: string | null): string {
    return percentText(value);
  }

  protected price(value: string | null): string {
    return plainDecimal(value, 2);
  }
}
