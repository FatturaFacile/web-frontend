import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core/i18n';
import { TranslatePipe } from '@shared';
import { centsToDecimal, toCents } from './pos-money';
import { PosMoneyPipe } from './pos-money.pipe';
import { PosNumpadComponent } from './pos-numpad.component';
import { errorMessageOf, PosTerminalFacade } from './pos-terminal.facade';
import { PosCashMovementType, POS_CASH_MOVEMENT_TYPES } from './pos-terminal.models';

/** Cash in, cash out and safe drop of the drawer (idempotent by uuid, queued when offline). */
@Component({
  selector: 'app-pos-cash-drawer-modal',
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzTagModule,
    PosMoneyPipe,
    PosNumpadComponent,
    TranslatePipe,
  ],
  template: `
    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'POSTERMINAL.UI.drawer.title' | translate"
      [nzFooter]="null"
      nzWidth="720px"
      (nzOnCancel)="closed.emit()"
    >
      <ng-container *nzModalContent>
        <div class="layout">
          <section class="form">
            <div class="types" role="tablist">
              @for (type of types; track type) {
                <button
                  nz-button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="movementType() === type"
                  [nzType]="movementType() === type ? 'primary' : 'default'"
                  [attr.data-testid]="'movement-' + type"
                  (click)="movementType.set(type)"
                >
                  {{ 'POSTERMINAL.V.cash_movement_type.' + type | translate }}
                </button>
              }
            </div>
            <div class="amount" data-testid="movement-amount">
              {{ amountCents() | posMoney: facade.currency() }}
            </div>
            <app-pos-numpad
              [(value)]="amountText"
              confirmLabel="POSTERMINAL.UI.drawer.record"
              (confirmed)="record()"
            />
            <label for="pos-drawer-reason">{{ 'POSTERMINAL.UI.drawer.reason' | translate }}</label>
            <input
              nz-input
              id="pos-drawer-reason"
              data-testid="movement-reason"
              [ngModel]="reason()"
              (ngModelChange)="reason.set($event)"
            />
          </section>

          <section class="history">
            <h4>{{ 'POSTERMINAL.UI.drawer.history' | translate }}</h4>
            <ul data-testid="movement-history">
              @for (movement of recent(); track movement.client_offline_uuid) {
                <li class="movement">
                  <span>
                    {{ 'POSTERMINAL.V.cash_movement_type.' + movement.type | translate }}
                    <span class="muted">{{ movement.occurred_at | date: 'shortTime' }}</span>
                  </span>
                  <span>{{ movement.amount | posMoney: facade.currency() }}</span>
                  @if (!movement.synced) {
                    <nz-tag nzColor="orange">{{
                      'POSTERMINAL.UI.drawer.pendingSync' | translate
                    }}</nz-tag>
                  }
                </li>
              } @empty {
                <li class="muted">{{ 'POSTERMINAL.UI.drawer.noMovements' | translate }}</li>
              }
            </ul>
          </section>
        </div>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .layout {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 24px;
    }
    .form {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .types {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
    }
    .amount {
      font-size: 32px;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    .history ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .movement {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      padding: 4px 0;
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
    }
    .muted {
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
  `,
})
export class PosCashDrawerModalComponent {
  protected readonly facade = inject(PosTerminalFacade);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  readonly open = input(false);
  readonly closed = output<void>();

  protected readonly types: readonly PosCashMovementType[] = POS_CASH_MOVEMENT_TYPES;
  protected readonly movementType = signal<PosCashMovementType>('cash_in');
  protected readonly amountText = signal('');
  protected readonly reason = signal('');
  protected readonly amountCents = computed(() => toCents(this.amountText()));
  protected readonly recent = computed(() =>
    [...this.facade.movements()]
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
      .slice(0, 10),
  );

  private readonly reset = effect(() => {
    if (this.open()) {
      this.amountText.set('');
      this.reason.set('');
      this.movementType.set('cash_in');
    }
  });

  protected async record(): Promise<void> {
    const cents = this.amountCents();
    if (cents <= 0) {
      return;
    }
    try {
      await this.facade.recordCashMovement(
        this.movementType(),
        centsToDecimal(cents),
        this.reason().trim() || null,
      );
      this.message.success(this.i18n.translate('POSTERMINAL.UI.drawer.recorded'));
      this.amountText.set('');
      this.reason.set('');
    } catch (error) {
      this.message.error(
        errorMessageOf(error) ?? this.i18n.translate('POSTERMINAL.UI.drawer.failed'),
      );
    }
  }
}
