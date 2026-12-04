import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  I18nService,
  SHELF_LIFE_OVERRIDE_REASONS,
  SHELF_LIFE_SALES_CHANNELS,
  ShelfLifeOverrideReason,
  ShelfLifePickLine,
  ShelfLifeSalesChannel,
  ShelfLifeViolation,
} from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { PickConfirmStore, problemOfRefusal } from './shelf-life.stores';
import {
  buildOverride,
  MIN_JUSTIFICATION_LENGTH,
  OverrideFormValue,
  overrideIsValid,
  severityTitleKey,
  toNumber,
  trimQuantity,
  violationKey,
} from './shelf-life.util';
import { TrafficLightTagComponent } from './traffic-light-tag.component';

/**
 * Confirms a pick against the shelf-life and FEFO rules. A refusal turns the modal into the "hard block" or the "manager
 * override required" variant: the violations, the lot picked against the lot recommended and the override form (reason,
 * justification and the manager's authorization). Submitting the form repeats the same call with the `override` object.
 */
@Component({
  selector: 'app-fefo-pick-confirm',
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NgTemplateOutlet,
    NzSelectModule,
    TrafficLightTagComponent,
    TranslatePipe,
  ],
  providers: [PickConfirmStore],
  styleUrl: './shelf-life.scss',
  template: `
    <nz-modal
      [nzVisible]="line() !== null"
      [nzTitle]="titleKey() | translate"
      [nzOkText]="okKey() | translate"
      [nzCancelText]="'shelfLife.common.cancel' | translate"
      [nzOkLoading]="store.submitting()"
      [nzOkDisabled]="!canSubmit()"
      [nzOkDanger]="store.refusal() !== null"
      [nzWidth]="780"
      [nzClosable]="!store.submitting()"
      (nzOnOk)="submit()"
      (nzOnCancel)="close()"
    >
      <ng-container *nzModalContent>
        @if (line(); as pickLine) {
          <p>
            <strong>{{ pickLine.item?.sku }}</strong> {{ pickLine.item?.name }}
            <span class="hint"
              >{{ pickLine.quantity_picked }} / {{ pickLine.quantity_to_pick }}</span
            >
          </p>
        }

        @if (store.refusal(); as refusal) {
          @if (refusal.kind !== 'not_authorized') {
            <nz-alert
              class="feedback"
              data-test="refusal"
              [attr.data-variant]="refusal.kind"
              [nzType]="refusal.kind === 'hard_block' ? 'error' : 'warning'"
              nzShowIcon
              [nzMessage]="severity().title | translate"
              [nzDescription]="severity().body | translate"
            ></nz-alert>
          }

          @if (problem(); as problemBody) {
            @if ((problemBody.violations ?? []).length > 0) {
              <h4>{{ 'shelfLife.pick.violations' | translate }}</h4>
              <ul class="violation-list" data-test="violations">
                @for (violation of problemBody.violations; track $index) {
                  <li>
                    <strong>{{ violationKey(violation) | translate }}</strong>
                    @if (violation.type === 'shelf_life') {
                      <div>
                        {{
                          'shelfLife.pick.residualVsRequired'
                            | translate: { actual: actualText(violation), required: requiredText(violation) }
                        }}
                      </div>
                    } @else {
                      <div>
                        {{
                          'shelfLife.pick.recommendedExpires'
                            | translate
                              : {
                                  lot: problemBody.recommended_lot?.lot_number ?? '',
                                  date: violation.recommended_expiry ?? '',
                                }
                        }}
                      </div>
                    }
                  </li>
                }
              </ul>
            }

            <div class="lot-compare">
              @if (problemBody.selected_lot; as selected) {
                <div class="lot-box selected" data-test="selected-lot">
                  <h4>{{ 'shelfLife.pick.pickedLot' | translate }}</h4>
                  <ng-container
                    *ngTemplateOutlet="lotBox; context: { $implicit: selected }"
                  ></ng-container>
                </div>
              }
              @if (problemBody.recommended_lot; as recommended) {
                <div class="lot-box recommended" data-test="recommended-lot">
                  <h4>{{ 'shelfLife.pick.suggestedLot' | translate }}</h4>
                  <ng-container
                    *ngTemplateOutlet="lotBox; context: { $implicit: recommended }"
                  ></ng-container>
                </div>
              }
            </div>
          }

          @if (denied()) {
            <nz-alert
              class="feedback"
              data-test="not-authorized"
              nzType="error"
              nzShowIcon
              [nzMessage]="'shelfLife.message.overrideNotAuthorized' | translate"
            ></nz-alert>
          }

          <h4>{{ 'shelfLife.pick.overrideTitle' | translate }}</h4>
          <div class="form-grid">
            <label class="field" for="fpc-reason">
              <span>{{ 'shelfLife.pick.reasonCode' | translate }}</span>
              <nz-select
                nzId="fpc-reason"
                [ngModel]="reasonCode()"
                (ngModelChange)="reasonCode.set($event)"
              >
                @for (reason of reasons; track reason) {
                  <nz-option
                    [nzValue]="reason"
                    [nzLabel]="'shelfLife.reason.' + reason | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
            <label class="field" for="fpc-authorizer">
              <span>{{ 'shelfLife.pick.authorizer' | translate }}</span>
              <nz-select
                nzId="fpc-authorizer"
                [ngModel]="authorizerMode()"
                (ngModelChange)="authorizerMode.set($event)"
              >
                <nz-option
                  nzValue="self"
                  [nzLabel]="'shelfLife.pick.authorizerSelf' | translate"
                ></nz-option>
                <nz-option
                  nzValue="other"
                  [nzLabel]="'shelfLife.pick.authorizerOther' | translate"
                ></nz-option>
              </nz-select>
            </label>
            @if (authorizerMode() === 'other') {
              <label class="field" for="fpc-authorizer-id">
                <span>{{ 'shelfLife.pick.authorizerId' | translate }}</span>
                <input
                  nz-input
                  id="fpc-authorizer-id"
                  autocomplete="off"
                  [ngModel]="authorizerId()"
                  (ngModelChange)="authorizerId.set($event)"
                />
              </label>
              <label class="field" for="fpc-authorizer-password">
                <span>{{ 'shelfLife.pick.authorizerPassword' | translate }}</span>
                <input
                  nz-input
                  id="fpc-authorizer-password"
                  type="password"
                  autocomplete="new-password"
                  [ngModel]="authorizerPassword()"
                  (ngModelChange)="authorizerPassword.set($event)"
                />
              </label>
            }
            <label class="field wide" for="fpc-notes">
              <span>{{ 'shelfLife.pick.justification' | translate }}</span>
              <textarea
                nz-input
                id="fpc-notes"
                rows="3"
                [ngModel]="notes()"
                (ngModelChange)="notes.set($event)"
              ></textarea>
              @if (notes().length > 0 && notes().trim().length < minJustification) {
                <span class="error-text">{{
                  'shelfLife.pick.justificationTooShort' | translate: { min: minJustification }
                }}</span>
              }
            </label>
          </div>
        } @else {
          <div class="form-grid">
            <label class="field" for="fpc-quantity">
              <span>{{ 'shelfLife.pick.quantity' | translate }}</span>
              <nz-input-number
                nzId="fpc-quantity"
                [nzMin]="0"
                [ngModel]="quantity()"
                (ngModelChange)="quantity.set($event)"
              ></nz-input-number>
            </label>
            <label class="field" for="fpc-channel">
              <span>{{ 'shelfLife.rules.salesChannel' | translate }}</span>
              <nz-select
                nzId="fpc-channel"
                nzAllowClear
                [ngModel]="channel()"
                (ngModelChange)="channel.set($event)"
              >
                @for (option of channels; track option) {
                  <nz-option
                    [nzValue]="option"
                    [nzLabel]="'shelfLife.channel.' + option | translate"
                  ></nz-option>
                }
              </nz-select>
            </label>
          </div>
          @for (text of fieldErrors(); track text) {
            <div class="error-text">{{ text }}</div>
          }
        }
      </ng-container>
    </nz-modal>

    <ng-template #lotBox let-lot>
      <div>
        <strong class="mono">{{ lot.lot_number }}</strong>
        <app-traffic-light-tag [light]="lot.traffic_light" />
      </div>
      <div>
        {{ 'shelfLife.column.expiry' | translate }}: {{ lot.expiration_date | date: 'yyyy-MM-dd' }}
      </div>
      @if (lot.best_before_date) {
        <div>
          {{ 'shelfLife.column.bestBefore' | translate }}:
          {{ lot.best_before_date | date: 'yyyy-MM-dd' }}
        </div>
      }
      <div>
        {{ 'shelfLife.column.remainingDays' | translate }}: {{ lot.remaining_days ?? '-' }}
        @if (lot.residual_percent !== null && lot.residual_percent !== undefined) {
          ({{ lot.residual_percent }} %)
        }
      </div>
    </ng-template>
  `,
})
export class FefoPickConfirmComponent {
  /** Pick line to confirm; null keeps the modal closed. */
  readonly line = input<ShelfLifePickLine | null>(null);
  readonly pickListId = input.required<string>();

  readonly closed = output<void>();
  readonly confirmed = output<{ line: ShelfLifePickLine; withOverride: boolean }>();

  protected readonly store = inject(PickConfirmStore);
  private readonly i18n = inject(I18nService);
  private readonly message = inject(NzMessageService);

  protected readonly reasons = SHELF_LIFE_OVERRIDE_REASONS;
  protected readonly channels = SHELF_LIFE_SALES_CHANNELS;
  protected readonly minJustification = MIN_JUSTIFICATION_LENGTH;
  protected readonly violationKey = violationKey;

  protected readonly quantity = signal<number | null>(null);
  protected readonly channel = signal<ShelfLifeSalesChannel | null>(null);
  protected readonly reasonCode = signal<ShelfLifeOverrideReason | null>(null);
  protected readonly notes = signal('');
  protected readonly authorizerMode = signal<'self' | 'other'>('self');
  protected readonly authorizerId = signal('');
  protected readonly authorizerPassword = signal('');
  /** The override was refused by the API (403): shown next to the form. */
  protected readonly denied = signal(false);

  protected readonly problem = computed(() => problemOfRefusal(this.store.refusal()));
  protected readonly severity = computed(() => severityTitleKey(this.problem()?.severity));
  protected readonly fieldErrors = computed(() =>
    Object.values(this.store.errors()).map((messages) => messages[0] ?? ''),
  );

  protected readonly titleKey = computed(() => {
    const refusal = this.store.refusal();
    if (!refusal) {
      return 'shelfLife.pick.confirm';
    }
    return refusal.kind === 'hard_block' ? 'shelfLife.pick.hardBlockTitle' : 'shelfLife.pick.warnTitle';
  });
  protected readonly okKey = computed(() =>
    this.store.refusal() ? 'shelfLife.pick.overrideSubmit' : 'shelfLife.pick.confirm',
  );

  private readonly overrideValue = computed<OverrideFormValue>(() => ({
    reasonCode: this.reasonCode(),
    notes: this.notes(),
    authorizerMode: this.authorizerMode(),
    authorizerId: this.authorizerId(),
    authorizerPassword: this.authorizerPassword(),
  }));

  protected readonly canSubmit = computed(() => {
    if (this.store.submitting()) {
      return false;
    }
    if (this.store.refusal()) {
      return overrideIsValid(this.overrideValue());
    }
    return (this.quantity() ?? 0) > 0;
  });

  constructor() {
    // A new line starts from scratch: the quantity still to pick, no refusal, an empty override form.
    effect(() => {
      const line = this.line();
      this.store.reset();
      this.reasonCode.set(null);
      this.notes.set('');
      this.authorizerMode.set('self');
      this.authorizerId.set('');
      this.authorizerPassword.set('');
      this.denied.set(false);
      this.channel.set(null);
      this.quantity.set(
        line ? Math.max(0, toNumber(line.quantity_to_pick) - toNumber(line.quantity_picked)) : null,
      );
    });
  }

  protected actualText(violation: ShelfLifeViolation): string {
    return violation.failed_on === 'percent'
      ? `${trimQuantity(violation.residual_percent)} %`
      : this.i18n.translate('shelfLife.common.days', { count: violation.remaining_days ?? 0 });
  }

  protected requiredText(violation: ShelfLifeViolation): string {
    return violation.failed_on === 'percent'
      ? `${trimQuantity(violation.required_percent)} %`
      : this.i18n.translate('shelfLife.common.days', { count: violation.required_days ?? 0 });
  }

  protected close(): void {
    if (!this.store.submitting()) {
      this.closed.emit();
    }
  }

  protected async submit(): Promise<void> {
    const line = this.line();
    const quantity = this.quantity();
    if (!line || quantity === null || !this.canSubmit()) {
      return;
    }

    const override = this.store.refusal() ? buildOverride(this.overrideValue()) : null;
    this.denied.set(false);

    const outcome = await this.store.confirm(this.pickListId(), line.id, {
      quantity,
      ...(this.channel() ? { sales_channel: this.channel()! } : {}),
      ...(override ? { override } : {}),
    });

    switch (outcome.kind) {
      case 'confirmed':
        this.message.success(
          this.i18n.translate(
            outcome.withOverride
              ? 'shelfLife.message.pickConfirmedWithOverride'
              : 'shelfLife.message.pickConfirmed',
          ),
        );
        this.confirmed.emit({ line: outcome.line, withOverride: outcome.withOverride });
        break;
      case 'not_authorized':
        this.denied.set(true);
        this.authorizerPassword.set('');
        break;
      case 'failed':
        this.authorizerPassword.set('');
        break;
      default:
        break;
    }
  }
}
