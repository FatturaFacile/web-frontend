import { DatePipe } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TranslatePipe } from '@shared';
import { PosMoneyPipe } from './pos-money.pipe';
import { PosTerminalFacade } from './pos-terminal.facade';
import { PosParkedCart } from './pos-terminal.models';

/** Drawer with the parked carts of the shift: resume or discard. */
@Component({
  selector: 'app-pos-parked-drawer',
  imports: [
    DatePipe,
    NzButtonModule,
    NzDrawerModule,
    NzPopconfirmModule,
    NzTagModule,
    PosMoneyPipe,
    TranslatePipe,
  ],
  template: `
    <nz-drawer
      [nzVisible]="open()"
      nzPlacement="right"
      [nzWidth]="420"
      [nzTitle]="'POSTERMINAL.UI.parked.title' | translate"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        <ul class="list" data-testid="parked-list">
          @for (parked of facade.parked(); track parked.client_offline_uuid) {
            <li class="item" data-testid="parked-item">
              <div class="info">
                <strong>{{ label(parked) }}</strong>
                <span class="muted">
                  {{ parked.parked_at | date: 'shortTime' }} · {{ parked.cart.lines.length }}
                  {{ 'POSTERMINAL.UI.parked.items' | translate }}
                </span>
                @if (parked.cart.customer) {
                  <span class="muted">{{ parked.cart.customer.display_name }}</span>
                }
                @if (!parked.mirrored) {
                  <nz-tag nzColor="orange">{{
                    'POSTERMINAL.UI.parked.localOnly' | translate
                  }}</nz-tag>
                }
              </div>
              <span class="total">{{
                parked.total_gross_cents | posMoney: facade.currency()
              }}</span>
              <div class="buttons">
                <button
                  nz-button
                  nzType="primary"
                  type="button"
                  data-testid="resume-parked"
                  (click)="resume(parked)"
                >
                  {{ 'POSTERMINAL.UI.parked.resume' | translate }}
                </button>
                <button
                  nz-button
                  nzDanger
                  type="button"
                  nz-popconfirm
                  [nzPopconfirmTitle]="'POSTERMINAL.UI.parked.discardConfirm' | translate"
                  (nzOnConfirm)="discard(parked)"
                >
                  {{ 'POSTERMINAL.UI.parked.discard' | translate }}
                </button>
              </div>
            </li>
          } @empty {
            <li class="muted empty" data-testid="parked-empty">
              {{ 'POSTERMINAL.UI.parked.empty' | translate }}
            </li>
          }
        </ul>
      </ng-container>
    </nz-drawer>
  `,
  styles: `
    .list {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .item {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 8px;
      padding: 12px 0;
      border-bottom: 1px solid var(--ant-color-border-secondary, #f0f0f0);
    }
    .info {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .total {
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    .buttons {
      grid-column: 1 / -1;
      display: flex;
      gap: 8px;
    }
    .muted {
      color: var(--text-muted, rgba(0, 0, 0, 0.55));
    }
    .empty {
      text-align: center;
      padding: 24px;
    }
  `,
})
export class PosParkedDrawerComponent {
  protected readonly facade = inject(PosTerminalFacade);

  readonly open = input(false);
  readonly closed = output<void>();
  /** Fired after a cart was resumed (the page closes the drawer). */
  readonly resumed = output<void>();

  protected label(parked: PosParkedCart): string {
    return (
      parked.cart.table_label ||
      parked.cart.note ||
      parked.client_offline_uuid.slice(0, 8).toUpperCase()
    );
  }

  protected async resume(parked: PosParkedCart): Promise<void> {
    await this.facade.resume(parked);
    this.resumed.emit();
  }

  protected async discard(parked: PosParkedCart): Promise<void> {
    await this.facade.discardParked(parked);
  }
}
