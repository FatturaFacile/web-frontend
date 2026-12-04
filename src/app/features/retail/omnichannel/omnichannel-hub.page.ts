import { ChangeDetectionStrategy, Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzGridModule } from 'ng-zorro-antd/grid';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzStatisticModule } from 'ng-zorro-antd/statistic';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  LoyaltyApiService,
  LoyaltyCard,
  RetailApiService,
  RetailChannelEvent,
  RetailGiftCard,
  RetailGiftCardType,
  RetailOverview,
  RetailPosSession,
  RetailPromotion,
  RetailStockLevel,
  RetailSyncConflict,
} from '@core';
import { MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';

const STREAM_REFRESH_MS = 5000;

/**
 * Omnichannel retail hub: one view of the stock the channels can sell, the active promotions, the loyalty and gift card
 * programmes, the live stream of sales and orders from tills and web shops, and the offline sales waiting for a manager.
 */
@Component({
  selector: 'app-omnichannel-hub',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MoneyPipe,
    NzButtonModule,
    NzCardModule,
    NzGridModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzStatisticModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  template: `
    <app-page-header [title]="'RES.PAGE.RETAIL_OMNICHANNEL' | translate" />

    @if (overview(); as data) {
      <div nz-row [nzGutter]="16" class="hub-stats">
        <div nz-col [nzXs]="12" [nzMd]="6"><nz-card><nz-statistic [nzTitle]="'RETAIL_POS.OPEN_SESSIONS' | translate" [nzValue]="data.open_sessions" /></nz-card></div>
        <div nz-col [nzXs]="12" [nzMd]="6"><nz-card><nz-statistic [nzTitle]="'RETAIL_POS.ACTIVE_PROMOTIONS' | translate" [nzValue]="data.active_promotions" /></nz-card></div>
        <div nz-col [nzXs]="12" [nzMd]="6"><nz-card><nz-statistic [nzTitle]="'RETAIL_POS.GIFT_CARD_LIABILITY' | translate" [nzValue]="(data.gift_card_liability | money)!" /></nz-card></div>
        <div nz-col [nzXs]="12" [nzMd]="6"><nz-card><nz-statistic [nzTitle]="'RETAIL_POS.OPEN_CONFLICTS' | translate" [nzValue]="data.open_conflicts" /></nz-card></div>
      </div>
      <nz-card [nzTitle]="'RETAIL_POS.SALES_TODAY' | translate" nzSize="small">
        @for (row of data.sales_today; track row.channel) {
          <nz-tag nzColor="blue">{{ 'RETAIL_POS.CHANNEL_' + row.channel.toUpperCase() | translate }}: {{ row.count }} · {{ row.total_gross | money }}</nz-tag>
        } @empty {
          <span>{{ 'RETAIL_POS.NO_SALES_TODAY' | translate }}</span>
        }
        @for (row of data.held_stock; track row.channel) {
          <nz-tag nzColor="orange">{{ 'RETAIL_POS.HELD_BY' | translate }} {{ row.channel }}: {{ row.quantity }}</nz-tag>
        }
      </nz-card>
    }

    <nz-tabs>
      <nz-tab [nzTitle]="'RETAIL_POS.STOCK' | translate">
        <nz-table #stockTable [nzData]="stock()" nzSize="small" [nzPageSize]="20">
          <thead>
            <tr>
              <th>{{ 'RETAIL_POS.SKU' | translate }}</th>
              <th>{{ 'RETAIL_POS.PRODUCT' | translate }}</th>
              <th>{{ 'RETAIL_POS.ON_HAND' | translate }}</th>
              <th>{{ 'RETAIL_POS.HELD_BY_CHANNELS' | translate }}</th>
              <th>{{ 'RETAIL_POS.SELLABLE' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of stockTable.data; track row.product_id) {
              <tr>
                <td>{{ row.sku }}</td>
                <td>{{ row.name }}</td>
                <td>{{ row.on_hand }}</td>
                <td>
                  @for (entry of heldEntries(row); track entry[0]) {
                    <nz-tag>{{ entry[0] }}: {{ entry[1] }}</nz-tag>
                  }
                </td>
                <td><nz-tag [nzColor]="Number(row.sellable) > 0 ? 'green' : 'red'">{{ row.sellable }}</nz-tag></td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'RETAIL_POS.PROMOTIONS' | translate">
        <nz-table #promoTable [nzData]="promotions()" nzSize="small" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'RETAIL_POS.CODE' | translate }}</th>
              <th>{{ 'RETAIL_POS.PROMOTION' | translate }}</th>
              <th>{{ 'RETAIL_POS.TYPE' | translate }}</th>
              <th>{{ 'RETAIL_POS.VALIDITY' | translate }}</th>
              <th>{{ 'RETAIL_POS.STATUS' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (promotion of promoTable.data; track promotion.id) {
              <tr>
                <td>{{ promotion.code }}</td>
                <td>{{ promotion.name }}</td>
                <td>{{ 'RETAIL_POS.PROMOTION_' + promotion.type.toUpperCase() | translate }}</td>
                <td>{{ promotion.starts_at ?? '…' }} → {{ promotion.ends_at ?? '…' }}</td>
                <td><nz-tag [nzColor]="promotion.is_active ? 'green' : 'default'">{{ (promotion.is_active ? 'RETAIL_POS.ACTIVE' : 'RETAIL_POS.INACTIVE') | translate }}</nz-tag></td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'RETAIL_POS.GIFT_CARDS' | translate">
        <div class="hub-toolbar">
          <button nz-button nzType="primary" type="button" (click)="giftOpen.set(true)">{{ 'RETAIL_POS.ISSUE_GIFT_CARD' | translate }}</button>
        </div>
        <nz-table #giftTable [nzData]="giftCards()" nzSize="small" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'RETAIL_POS.CODE' | translate }}</th>
              <th>{{ 'RETAIL_POS.TYPE' | translate }}</th>
              <th>{{ 'RETAIL_POS.BALANCE' | translate }}</th>
              <th>{{ 'RETAIL_POS.STATUS' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (card of giftTable.data; track card.id) {
              <tr>
                <td>{{ card.code }}</td>
                <td>{{ 'RETAIL_POS.GIFT_TYPE_' + card.type.toUpperCase() | translate }}</td>
                <td>{{ card.balance | money }} / {{ card.initial_amount | money }}</td>
                <td><nz-tag>{{ 'RETAIL_POS.GIFT_STATUS_' + card.status.toUpperCase() | translate }}</nz-tag></td>
                <td>@if (card.status === 'active') { <button nz-button nzSize="small" nzDanger type="button" (click)="cancelCard(card)">{{ 'RETAIL_POS.CANCEL_CARD' | translate }}</button> }</td>
              </tr>
            }
          </tbody>
        </nz-table>

        <h4>{{ 'RETAIL_POS.LOYALTY_PROGRAMME' | translate }}</h4>
        <nz-table #loyaltyTable [nzData]="loyaltyCards()" nzSize="small" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'RETAIL_POS.CARD_NUMBER' | translate }}</th>
              <th>{{ 'RETAIL_POS.TYPE' | translate }}</th>
              <th>{{ 'RETAIL_POS.POINTS' | translate }}</th>
              <th>{{ 'RETAIL_POS.STATUS' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (card of loyaltyTable.data; track card.id) {
              <tr>
                <td>{{ card.card_number }}</td>
                <td>{{ 'RETAIL_POS.LOYALTY_TYPE_' + card.type.toUpperCase() | translate }}</td>
                <td>{{ card.balance }}</td>
                <td>{{ card.status }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'RETAIL_POS.EVENT_STREAM' | translate">
        <nz-table #eventTable [nzData]="events()" nzSize="small" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'RETAIL_POS.TIME' | translate }}</th>
              <th>{{ 'RETAIL_POS.EVENT' | translate }}</th>
              <th>{{ 'RETAIL_POS.CHANNEL' | translate }}</th>
              <th>{{ 'RETAIL_POS.DETAILS' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (event of eventTable.data; track event.id) {
              <tr>
                <td>{{ event.occurred_at }}</td>
                <td>{{ 'RETAIL_POS.EVENT_' + event.type.toUpperCase() | translate }}</td>
                <td>{{ event.channel }}</td>
                <td>{{ eventSummary(event) }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'RETAIL_POS.SYNC_CONFLICTS_TAB' | translate">
        <nz-table #conflictTable [nzData]="conflicts()" nzSize="small" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'RETAIL_POS.OFFLINE_RECEIPT' | translate }}</th>
              <th>{{ 'RETAIL_POS.REASON' | translate }}</th>
              <th>{{ 'RETAIL_POS.STATUS' | translate }}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            @for (conflict of conflictTable.data; track conflict.id) {
              <tr>
                <td>{{ conflict.payload.offline_receipt_number }}</td>
                <td>{{ conflict.message }}</td>
                <td><nz-tag [nzColor]="conflict.resolved_at ? 'default' : 'red'">{{ (conflict.resolved_at ? 'RETAIL_POS.RESOLVED' : 'RETAIL_POS.OPEN') | translate }}</nz-tag></td>
                <td>
                  @if (!conflict.resolved_at) {
                    <nz-select class="hub-session" [nzPlaceHolder]="'RETAIL_POS.SELECT_SESSION' | translate" [ngModel]="reassignTo()" (ngModelChange)="reassignTo.set($event)">
                      @for (session of openSessions(); track session.id) {
                        <nz-option [nzValue]="session.id" [nzLabel]="session.opened_at" />
                      }
                    </nz-select>
                    <button nz-button nzSize="small" type="button" [disabled]="!reassignTo()" (click)="resolve(conflict, 'reassign')">{{ 'RETAIL_POS.BOOK_ON_SESSION' | translate }}</button>
                    <button nz-button nzSize="small" nzDanger type="button" (click)="resolve(conflict, 'discard')">{{ 'RETAIL_POS.DISCARD' | translate }}</button>
                  }
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>
    </nz-tabs>

    <nz-modal [nzVisible]="giftOpen()" [nzTitle]="'RETAIL_POS.ISSUE_GIFT_CARD' | translate" (nzOnCancel)="giftOpen.set(false)" (nzOnOk)="issue()" [nzOkDisabled]="giftAmount() <= 0">
      <ng-container *nzModalContent>
        <nz-select class="hub-full" [ngModel]="giftType()" (ngModelChange)="giftType.set($event)">
          @for (type of giftTypes; track type) {
            <nz-option [nzValue]="type" [nzLabel]="'RETAIL_POS.GIFT_TYPE_' + type.toUpperCase() | translate" />
          }
        </nz-select>
        <nz-input-number class="hub-full" [ngModel]="giftAmount()" (ngModelChange)="giftAmount.set($event ?? 0)" [nzMin]="0" />
        <input nz-input [placeholder]="'RETAIL_POS.CODE_OPTIONAL' | translate" [ngModel]="giftCode()" (ngModelChange)="giftCode.set($event)" />
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .hub-stats { margin-bottom: 16px; }
    .hub-toolbar { margin-bottom: 12px; }
    .hub-full { width: 100%; margin-bottom: 8px; }
    .hub-session { min-width: 200px; }
  `,
})
export class OmnichannelHubComponent implements OnInit, OnDestroy {
  private readonly api = inject(RetailApiService);
  private readonly loyalty = inject(LoyaltyApiService);
  private timer: ReturnType<typeof setInterval> | null = null;

  protected readonly Number = Number;
  readonly giftTypes: RetailGiftCardType[] = ['gift_card', 'voucher', 'store_credit'];

  readonly overview = signal<RetailOverview | null>(null);
  readonly stock = signal<RetailStockLevel[]>([]);
  readonly promotions = signal<RetailPromotion[]>([]);
  readonly giftCards = signal<RetailGiftCard[]>([]);
  readonly loyaltyCards = signal<LoyaltyCard[]>([]);
  readonly events = signal<RetailChannelEvent[]>([]);
  readonly conflicts = signal<RetailSyncConflict[]>([]);
  readonly openSessions = signal<RetailPosSession[]>([]);
  readonly reassignTo = signal<string | null>(null);

  readonly giftOpen = signal(false);
  readonly giftType = signal<RetailGiftCardType>('gift_card');
  readonly giftAmount = signal(0);
  readonly giftCode = signal('');

  ngOnInit(): void {
    this.reload();
    this.refreshStream();
    this.timer = setInterval(() => this.refreshStream(), STREAM_REFRESH_MS);
  }

  ngOnDestroy(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
    }
  }

  reload(): void {
    this.api.getOmnichannelOverview().subscribe({ next: (response) => this.overview.set(response.data) });
    this.api.getOmnichannelStock().subscribe({ next: (response) => this.stock.set(response.data) });
    this.api.getPromotions().subscribe({ next: (response) => this.promotions.set(response.data) });
    this.api.getGiftCards().subscribe({ next: (response) => this.giftCards.set(response.data) });
    this.loyalty.getCards({ per_page: 50 }).subscribe({ next: (response) => this.loyaltyCards.set(response.data) });
    this.api.getSyncConflicts().subscribe({ next: (response) => this.conflicts.set(response.data) });
    this.api.getPosSessions({ per_page: 50 }).subscribe({ next: (response) => this.openSessions.set(response.data.data.filter((session) => session.status === 'open')) });
  }

  /** The real-time stream of sales, closures, stock changes and orders: the latest events, oldest first. */
  refreshStream(): void {
    this.api.getChannelEvents({ latest: true, limit: 30 }).subscribe({ next: (response) => this.events.set([...response.data].reverse()) });
  }

  heldEntries(row: RetailStockLevel): [string, string][] {
    return Object.entries(row.held_by_channel);
  }

  eventSummary(event: RetailChannelEvent): string {
    const payload = event.payload;

    switch (event.type) {
      case 'pos_sale_completed':
        return `${String(payload['receipt_number'] ?? '')} · ${String(payload['total_gross'] ?? '')}`;
      case 'session_closed':
        return String(payload['total_sales'] ?? '');
      case 'order_placed':
        return String(payload['reference'] ?? '');
      default:
        return String(payload['product_id'] ?? '');
    }
  }

  issue(): void {
    if (this.giftAmount() <= 0) {
      return;
    }

    this.api.createGiftCard({ type: this.giftType(), amount: this.giftAmount(), code: this.giftCode() || null }).subscribe({
      next: () => {
        this.giftOpen.set(false);
        this.giftAmount.set(0);
        this.giftCode.set('');
        this.reload();
      },
    });
  }

  cancelCard(card: RetailGiftCard): void {
    this.api.cancelGiftCard(card.id).subscribe({ next: () => this.reload() });
  }

  resolve(conflict: RetailSyncConflict, action: 'discard' | 'reassign'): void {
    this.api.resolveSyncConflict(conflict.id, action, action === 'reassign' ? this.reassignTo() : null, null).subscribe({ next: () => this.reload() });
  }
}
