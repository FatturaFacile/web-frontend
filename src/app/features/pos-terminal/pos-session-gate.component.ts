import { Component, computed, inject, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { I18nService } from '@core/i18n';
import { TranslatePipe } from '@shared';
import { centsToDecimal, toCents } from './pos-money';
import { PosMoneyPipe } from './pos-money.pipe';
import { PosNumpadComponent } from './pos-numpad.component';
import { errorMessageOf, PosTerminalFacade } from './pos-terminal.facade';
import { PosTerminal } from './pos-terminal.models';

/** Entry of the POS: choose the terminal, then open the shift with the counted opening float on a touch numpad. */
@Component({
  selector: 'app-pos-session-gate',
  imports: [
    NzAlertModule,
    NzButtonModule,
    NzTagModule,
    PosMoneyPipe,
    PosNumpadComponent,
    TranslatePipe,
  ],
  template: `
    <section class="gate">
      @if (facade.terminal(); as terminal) {
        <div class="panel" data-testid="open-shift">
          <h2>{{ 'POSTERMINAL.UI.gate.openShiftTitle' | translate }}</h2>
          <p class="muted">{{ terminal.name }} · {{ terminal.terminal_code }}</p>

          @if (!facade.online()) {
            <nz-alert
              nzType="warning"
              [nzMessage]="'POSTERMINAL.UI.gate.needsOnline' | translate"
              nzShowIcon
            />
          }
          @if (facade.catalog() === null) {
            <nz-alert
              nzType="error"
              [nzMessage]="'POSTERMINAL.UI.gate.noCatalog' | translate"
              nzShowIcon
            />
          }

          <div class="amount" data-testid="opening-float">
            <span class="label">{{ 'POSTERMINAL.UI.gate.openingFloat' | translate }}</span>
            <span class="value">{{ openingCents() | posMoney: facade.currency() }}</span>
          </div>

          <app-pos-numpad
            [(value)]="floatText"
            confirmLabel="POSTERMINAL.UI.gate.openShift"
            (confirmed)="open()"
          />

          <div class="actions">
            <button nz-button type="button" (click)="facade.leaveTerminal()">
              {{ 'POSTERMINAL.UI.gate.changeTerminal' | translate }}
            </button>
            <button
              nz-button
              type="button"
              [disabled]="busy() || !facade.online()"
              (click)="refreshCatalog()"
            >
              {{ 'POSTERMINAL.UI.gate.refreshCatalog' | translate }}
            </button>
          </div>
        </div>
      } @else {
        <div class="panel wide" data-testid="terminal-chooser">
          <h2>{{ 'POSTERMINAL.UI.gate.chooseTerminal' | translate }}</h2>
          @if (facade.terminalsFromCache()) {
            <nz-alert
              nzType="info"
              [nzMessage]="'POSTERMINAL.UI.gate.cachedTerminals' | translate"
              nzShowIcon
            />
          }
          <div class="terminals">
            @for (terminal of facade.terminals(); track terminal.id) {
              <button
                type="button"
                class="terminal"
                data-testid="terminal-card"
                (click)="choose(terminal)"
              >
                <strong>{{ terminal.name }}</strong>
                <span class="muted">{{ terminal.terminal_code }}</span>
                <span>
                  <nz-tag>{{ terminal.jurisdiction }}</nz-tag>
                  @if (terminal.open_session_id) {
                    <nz-tag nzColor="green">{{
                      'POSTERMINAL.UI.gate.shiftOpen' | translate
                    }}</nz-tag>
                  }
                </span>
              </button>
            } @empty {
              <p class="muted" data-testid="no-terminals">
                {{ 'POSTERMINAL.UI.gate.noTerminals' | translate }}
              </p>
            }
          </div>
        </div>
      }
    </section>
  `,
  styles: `
    .gate {
      display: grid;
      place-items: center;
      min-height: 100%;
      padding: 24px;
    }
    .panel {
      width: min(420px, 100%);
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .panel.wide {
      width: min(860px, 100%);
    }
    .muted {
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
    .amount {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      padding: 12px 16px;
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 8px;
    }
    .amount .value {
      font-size: 32px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .actions {
      display: flex;
      gap: 8px;
      justify-content: space-between;
    }
    .terminals {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 12px;
    }
    .terminal {
      display: flex;
      flex-direction: column;
      gap: 6px;
      align-items: flex-start;
      min-height: 96px;
      padding: 16px;
      text-align: left;
      cursor: pointer;
      border: 1px solid var(--ant-color-border, #d9d9d9);
      border-radius: 8px;
      background: var(--ant-color-bg-container, #fff);
      color: inherit;
    }
    .terminal:hover,
    .terminal:focus-visible {
      border-color: var(--ant-color-primary, #1677ff);
    }
  `,
})
export class PosSessionGateComponent {
  protected readonly facade = inject(PosTerminalFacade);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);

  protected readonly floatText = signal('');
  protected readonly busy = signal(false);
  protected readonly openingCents = computed(() => toCents(this.floatText()));

  protected choose(terminal: PosTerminal): void {
    void this.facade.selectTerminal(terminal);
  }

  protected async open(): Promise<void> {
    if (this.busy()) {
      return;
    }
    if (!this.facade.online()) {
      this.message.warning(this.i18n.translate('POSTERMINAL.UI.gate.needsOnline'));
      return;
    }
    this.busy.set(true);
    try {
      await this.facade.openSession(centsToDecimal(this.openingCents()));
      this.floatText.set('');
    } catch (error) {
      this.message.error(
        errorMessageOf(error) ?? this.i18n.translate('POSTERMINAL.UI.gate.openFailed'),
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected async refreshCatalog(): Promise<void> {
    this.busy.set(true);
    const ok = await this.facade.refreshCatalog();
    this.busy.set(false);
    if (ok) {
      this.message.success(this.i18n.translate('POSTERMINAL.UI.gate.catalogRefreshed'));
    } else {
      this.message.error(this.i18n.translate('POSTERMINAL.UI.gate.catalogFailed'));
    }
  }
}
