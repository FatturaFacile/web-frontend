import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzInputNumberModule } from 'ng-zorro-antd/input-number';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  ER_CONDITIONS,
  ER_DEALER_SERVICES,
  ER_DEALER_STATUSES,
  ER_PRICE_TIERS,
  ER_PURPOSES,
  ErBuybackPayload,
  ErDealer,
  ErDealerOrderPayload,
  ErDealerPayload,
  ErDealerStatus,
  ErLoanerPayload,
  ErUnclaimed,
} from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { RepairNetworkStore } from './electronics-repair.stores';
import { ErFeedback, feedbackOf, readImei } from './electronics-repair.util';

const BLANK_DEALER: ErDealerPayload = { name: '', vat_number: null, email: null, phone: null, price_tier: 'STANDARD', discount_percent: 0, currency: 'EUR', is_active: true };
const BLANK_ORDER: ErDealerOrderPayload = { service_type: 'BGA_MICROSOLDERING', device_label: '', serial_or_imei: null, fault_description: null };
const BLANK_LOANER: ErLoanerPayload = { label: '', device_type: 'SMARTPHONE', imei_or_serial: '', condition: 'GOOD', deposit_amount: 0, is_active: true };
const BLANK_BUYBACK: ErBuybackPayload = { seller_name: '', seller_tax_code: null, seller_document: null, device_brand: null, device_model: null, imei_or_serial: '', condition: 'BROKEN', fmi_status: 'UNKNOWN', purchase_price: 0, purpose: 'REFURBISH' };

/**
 * The partner side of the shop: B2B partner shops with their tier prices, the Level 3 board orders and the monthly cumulative billing, the
 * loaner fleet, the unclaimed devices with the 15 / 30 / 60 / 90 / 180 day reminder ladder and the RAEE / recovery action, and the buyback
 * intake with the purchase deed.
 */
@Component({
  selector: 'app-repair-network',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzInputNumberModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [RepairNetworkStore],
  styleUrl: './electronics-repair.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.EREPAIR_NETWORK' | translate"
      [subtitle]="'erepair.section.networkSubtitle' | translate"
    ></app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="feedback" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }
    @if (feedback(); as notice) {
      <nz-alert class="feedback" data-test="feedback" [nzType]="notice.type" nzShowIcon [nzMessage]="notice.key | translate: notice.params"></nz-alert>
    }

    <nz-spin [nzSpinning]="store.loading()">
      <nz-tabs>
        <nz-tab [nzTitle]="'erepair.tab.dealers' | translate">
          <div class="toolbar">
            <span class="spacer"></span>
            <button nz-button nzType="primary" type="button" data-test="new-dealer" (click)="newDealer()">{{ 'erepair.action.newDealer' | translate }}</button>
          </div>
          <nz-table #dealers [nzData]="store.dealers()" nzSize="small" [nzShowPagination]="false" data-test="dealers">
            <thead>
              <tr>
                <th>{{ 'erepair.column.dealer' | translate }}</th>
                <th>{{ 'erepair.column.priceTier' | translate }}</th>
                <th>{{ 'erepair.column.discount' | translate }}</th>
                <th>{{ 'erepair.column.orders' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (dealer of dealers.data; track dealer.id) {
                <tr [attr.data-test]="'dealer-' + dealer.name">
                  <td>{{ dealer.name }}</td>
                  <td><nz-tag>{{ 'erepair.priceTier.' + dealer.price_tier | translate }}</nz-tag></td>
                  <td>{{ dealer.discount_percent }} %</td>
                  <td>{{ dealer.orders_count }}</td>
                  <td>
                    <button nz-button nzSize="small" type="button" [attr.data-test]="'order-' + dealer.name" (click)="startOrder(dealer)">{{ 'erepair.action.newOrder' | translate }}</button>
                    <button nz-button nzSize="small" nzDanger type="button" (click)="removeDealer(dealer)">{{ 'erepair.action.delete' | translate }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>

          <h4 class="section-title">{{ 'erepair.section.dealerOrders' | translate }}</h4>
          <nz-table #orders [nzData]="store.orders()" nzSize="small" [nzShowPagination]="false" data-test="dealer-orders">
            <thead>
              <tr>
                <th>{{ 'erepair.column.order' | translate }}</th>
                <th>{{ 'erepair.column.dealer' | translate }}</th>
                <th>{{ 'erepair.column.service' | translate }}</th>
                <th>{{ 'erepair.column.device' | translate }}</th>
                <th>{{ 'erepair.column.price' | translate }}</th>
                <th>{{ 'erepair.column.status' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (order of orders.data; track order.id) {
                <tr>
                  <td>{{ order.order_number }}</td>
                  <td>{{ order.dealer_name }}</td>
                  <td>{{ 'erepair.dealerService.' + order.service_type | translate }}</td>
                  <td>{{ order.device_label }}</td>
                  <td>{{ order.price }} {{ order.currency }}</td>
                  <td>
                    @if (order.status === 'BILLED') {
                      <nz-tag nzColor="green">{{ 'erepair.dealerStatus.BILLED' | translate }}</nz-tag>
                    } @else {
                      <nz-select nzSize="small" [ngModel]="order.status" (ngModelChange)="setStatus(order.id, $event)" [attr.data-test]="'status-' + order.order_number">
                        @for (status of dealerStatuses; track status) {
                          @if (status !== 'BILLED') {
                            <nz-option [nzValue]="status" [nzLabel]="'erepair.dealerStatus.' + status | translate"></nz-option>
                          }
                        }
                      </nz-select>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>

          <h4 class="section-title">{{ 'erepair.section.billing' | translate }}</h4>
          <div class="toolbar">
            <input nz-input type="month" class="er-month" data-test="billing-month" [ngModel]="store.billingMonth()" (ngModelChange)="store.setBillingMonth($event)" />
          </div>
          @for (row of store.billing(); track row.dealer_id) {
            <p [attr.data-test]="'billing-' + row.dealer_name">
              <strong>{{ row.dealer_name }}</strong> — {{ 'erepair.billing.summary' | translate: { count: row.order_count, total: row.total, currency: row.currency } }}
              <button nz-button nzSize="small" type="button" (click)="closeBilling(row.dealer_id)">{{ 'erepair.action.closeBilling' | translate }}</button>
            </p>
          } @empty {
            <span class="hint">{{ 'erepair.billing.none' | translate }}</span>
          }
        </nz-tab>

        <nz-tab [nzTitle]="'erepair.tab.loaners' | translate">
          <div class="toolbar">
            <span class="spacer"></span>
            <button nz-button nzType="primary" type="button" data-test="new-loaner" (click)="newLoaner()">{{ 'erepair.action.newLoaner' | translate }}</button>
          </div>
          <nz-table #loaners [nzData]="store.loaners()" nzSize="small" [nzShowPagination]="false" data-test="loaners">
            <thead>
              <tr>
                <th>{{ 'erepair.column.device' | translate }}</th>
                <th>{{ 'erepair.field.imei' | translate }}</th>
                <th>{{ 'erepair.column.condition' | translate }}</th>
                <th>{{ 'erepair.column.deposit' | translate }}</th>
                <th>{{ 'erepair.column.status' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (loaner of loaners.data; track loaner.id) {
                <tr>
                  <td>{{ loaner.label }}</td>
                  <td>{{ loaner.imei_or_serial }}</td>
                  <td>{{ 'erepair.condition.' + loaner.condition | translate }}</td>
                  <td>{{ loaner.deposit_amount }}</td>
                  <td>
                    <nz-tag [nzColor]="loaner.available ? 'green' : 'purple'">{{ (loaner.available ? 'erepair.loaner.available' : 'erepair.loaner.onLoan') | translate }}</nz-tag>
                  </td>
                  <td>
                    @if (loaner.available) {
                      <button nz-button nzSize="small" nzDanger type="button" (click)="removeLoaner(loaner.id)">{{ 'erepair.action.delete' | translate }}</button>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'erepair.tab.unclaimed' | translate">
          <div class="toolbar">
            <span class="hint">{{ 'erepair.unclaimed.ladder' | translate }}</span>
            <span class="spacer"></span>
            <button nz-button type="button" data-test="run-reminders" (click)="runReminders()">{{ 'erepair.action.runReminders' | translate }}</button>
          </div>
          <nz-table #unclaimed [nzData]="store.unclaimed()" nzSize="small" [nzShowPagination]="false" data-test="unclaimed">
            <thead>
              <tr>
                <th>{{ 'erepair.column.ticket' | translate }}</th>
                <th>{{ 'erepair.field.customerName' | translate }}</th>
                <th>{{ 'erepair.column.device' | translate }}</th>
                <th>{{ 'erepair.column.daysWaiting' | translate }}</th>
                <th>{{ 'erepair.column.reminders' | translate }}</th>
                <th>{{ 'erepair.column.balance' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (item of unclaimed.data; track item.id) {
                <tr [attr.data-test]="'unclaimed-' + item.ticket_number">
                  <td>{{ item.ticket_number }}</td>
                  <td>{{ item.customer_name }}</td>
                  <td>{{ item.device }}</td>
                  <td>{{ item.days_waiting }}</td>
                  <td>
                    @for (reminder of item.reminders; track reminder.days_threshold + reminder.channel) {
                      <nz-tag [nzColor]="reminder.status === 'SENT' ? 'green' : 'red'">{{ reminder.days_threshold }}d · {{ 'erepair.channel.' + reminder.channel | translate }}</nz-tag>
                    }
                    @if (item.next_step !== null) {
                      <span class="hint">{{ 'erepair.unclaimed.next' | translate: { days: item.next_step } }}</span>
                    }
                  </td>
                  <td>{{ item.balance_due }} {{ item.currency }}</td>
                  <td>
                    <button nz-button nzSize="small" nzDanger type="button" [attr.data-test]="'abandon-' + item.ticket_number" (click)="abandon(item)">{{ 'erepair.action.abandon' | translate }}</button>
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>

        <nz-tab [nzTitle]="'erepair.tab.buyback' | translate">
          <div class="toolbar">
            <span class="spacer"></span>
            <button nz-button nzType="primary" type="button" data-test="new-buyback" (click)="newBuyback()">{{ 'erepair.action.newBuyback' | translate }}</button>
          </div>
          <nz-table #buybacks [nzData]="store.buybacks()" nzSize="small" [nzShowPagination]="false" data-test="buybacks">
            <thead>
              <tr>
                <th>{{ 'erepair.column.deed' | translate }}</th>
                <th>{{ 'erepair.column.seller' | translate }}</th>
                <th>{{ 'erepair.column.device' | translate }}</th>
                <th>{{ 'erepair.column.price' | translate }}</th>
                <th>{{ 'erepair.column.purpose' | translate }}</th>
                <th>{{ 'erepair.column.date' | translate }}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (record of buybacks.data; track record.id) {
                <tr>
                  <td>{{ record.deed_number }}</td>
                  <td>{{ record.seller_name }}</td>
                  <td>{{ record.device_brand }} {{ record.device_model }}</td>
                  <td>{{ record.purchase_price }} {{ record.currency }}</td>
                  <td>{{ 'erepair.purpose.' + record.purpose | translate }}</td>
                  <td>{{ record.purchased_at | date: 'shortDate' }}</td>
                  <td><button nz-button nzSize="small" type="button" (click)="deed(record.id, record.deed_number)">{{ 'erepair.action.deed' | translate }}</button></td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-tab>
      </nz-tabs>
    </nz-spin>

    <nz-modal [nzVisible]="dealerForm() !== null" [nzTitle]="'erepair.action.newDealer' | translate" [nzOkDisabled]="(dealerForm()?.name ?? '').trim() === ''" (nzOnOk)="saveDealer()" (nzOnCancel)="dealerForm.set(null)">
      <ng-container *nzModalContent>
        @if (dealerForm(); as form) {
          <div class="form-grid">
            <label class="field"><span>{{ 'erepair.column.dealer' | translate }}</span><input nz-input data-test="d-name" [ngModel]="form.name" (ngModelChange)="patchDealer({ name: $event })" /></label>
            <label class="field"><span>{{ 'erepair.field.vat' | translate }}</span><input nz-input [ngModel]="form.vat_number" (ngModelChange)="patchDealer({ vat_number: $event })" /></label>
            <label class="field"><span>{{ 'erepair.field.email' | translate }}</span><input nz-input [ngModel]="form.email" (ngModelChange)="patchDealer({ email: $event })" /></label>
            <label class="field">
              <span>{{ 'erepair.column.priceTier' | translate }}</span>
              <nz-select [ngModel]="form.price_tier" (ngModelChange)="patchDealer({ price_tier: $event })">
                @for (tier of priceTiers; track tier) {
                  <nz-option [nzValue]="tier" [nzLabel]="'erepair.priceTier.' + tier | translate"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field"><span>{{ 'erepair.column.discount' | translate }}</span><nz-input-number [nzMin]="0" [nzMax]="100" [ngModel]="form.discount_percent" (ngModelChange)="patchDealer({ discount_percent: $event ?? 0 })"></nz-input-number></label>
          </div>
        }
      </ng-container>
    </nz-modal>

    <nz-modal [nzVisible]="orderDealer() !== null" [nzTitle]="'erepair.action.newOrder' | translate" [nzOkDisabled]="orderForm().device_label.trim() === ''" (nzOnOk)="submitOrder()" (nzOnCancel)="orderDealer.set(null)">
      <ng-container *nzModalContent>
        <div class="form-grid">
          <label class="field">
            <span>{{ 'erepair.column.service' | translate }}</span>
            <nz-select [ngModel]="orderForm().service_type" (ngModelChange)="patchOrder({ service_type: $event })" data-test="o-service">
              @for (service of services; track service) {
                <nz-option [nzValue]="service" [nzLabel]="'erepair.dealerService.' + service | translate"></nz-option>
              }
            </nz-select>
          </label>
          <label class="field"><span>{{ 'erepair.column.device' | translate }}</span><input nz-input data-test="o-device" [ngModel]="orderForm().device_label" (ngModelChange)="patchOrder({ device_label: $event })" /></label>
          <label class="field"><span>{{ 'erepair.field.imei' | translate }}</span><input nz-input [ngModel]="orderForm().serial_or_imei" (ngModelChange)="patchOrder({ serial_or_imei: $event })" /></label>
          <label class="field wide"><span>{{ 'erepair.field.problem' | translate }}</span><textarea nz-input rows="2" [ngModel]="orderForm().fault_description" (ngModelChange)="patchOrder({ fault_description: $event })"></textarea></label>
        </div>
      </ng-container>
    </nz-modal>

    <nz-modal [nzVisible]="loanerForm() !== null" [nzTitle]="'erepair.action.newLoaner' | translate" [nzOkDisabled]="!loanerValid()" (nzOnOk)="saveLoaner()" (nzOnCancel)="loanerForm.set(null)">
      <ng-container *nzModalContent>
        @if (loanerForm(); as form) {
          <div class="form-grid">
            <label class="field"><span>{{ 'erepair.column.device' | translate }}</span><input nz-input data-test="l-label" [ngModel]="form.label" (ngModelChange)="patchLoaner({ label: $event })" /></label>
            <label class="field"><span>{{ 'erepair.field.imei' | translate }}</span><input nz-input data-test="l-imei" [ngModel]="form.imei_or_serial" (ngModelChange)="patchLoaner({ imei_or_serial: $event })" /></label>
            <label class="field">
              <span>{{ 'erepair.column.condition' | translate }}</span>
              <nz-select [ngModel]="form.condition" (ngModelChange)="patchLoaner({ condition: $event })">
                @for (condition of conditions; track condition) {
                  <nz-option [nzValue]="condition" [nzLabel]="'erepair.condition.' + condition | translate"></nz-option>
                }
              </nz-select>
            </label>
            <label class="field"><span>{{ 'erepair.column.deposit' | translate }}</span><nz-input-number [nzMin]="0" [ngModel]="form.deposit_amount" (ngModelChange)="patchLoaner({ deposit_amount: $event ?? 0 })"></nz-input-number></label>
          </div>
        }
      </ng-container>
    </nz-modal>

    <nz-modal [nzVisible]="buybackForm() !== null" [nzTitle]="'erepair.action.newBuyback' | translate" [nzOkDisabled]="!buybackValid()" (nzOnOk)="saveBuyback()" (nzOnCancel)="buybackForm.set(null)">
      <ng-container *nzModalContent>
        @if (buybackForm(); as form) {
          <div class="form-grid">
            <label class="field"><span>{{ 'erepair.column.seller' | translate }}</span><input nz-input data-test="b-seller" [ngModel]="form.seller_name" (ngModelChange)="patchBuyback({ seller_name: $event })" /></label>
            <label class="field"><span>{{ 'erepair.field.taxCode' | translate }}</span><input nz-input [ngModel]="form.seller_tax_code" (ngModelChange)="patchBuyback({ seller_tax_code: $event })" /></label>
            <label class="field"><span>{{ 'erepair.field.idDocument' | translate }}</span><input nz-input [ngModel]="form.seller_document" (ngModelChange)="patchBuyback({ seller_document: $event })" /></label>
            <label class="field"><span>{{ 'erepair.field.imei' | translate }}</span><input nz-input data-test="b-imei" [ngModel]="form.imei_or_serial" (ngModelChange)="patchBuyback({ imei_or_serial: $event })" /></label>
            <label class="field"><span>{{ 'erepair.field.brand' | translate }}</span><input nz-input [ngModel]="form.device_brand" (ngModelChange)="patchBuyback({ device_brand: $event })" /></label>
            <label class="field"><span>{{ 'erepair.field.model' | translate }}</span><input nz-input [ngModel]="form.device_model" (ngModelChange)="patchBuyback({ device_model: $event })" /></label>
            <label class="field"><span>{{ 'erepair.column.price' | translate }}</span><nz-input-number [nzMin]="0" [ngModel]="form.purchase_price" (ngModelChange)="patchBuyback({ purchase_price: $event ?? 0 })" data-test="b-price"></nz-input-number></label>
            <label class="field">
              <span>{{ 'erepair.column.purpose' | translate }}</span>
              <nz-select [ngModel]="form.purpose" (ngModelChange)="patchBuyback({ purpose: $event })">
                @for (purpose of purposes; track purpose) {
                  <nz-option [nzValue]="purpose" [nzLabel]="'erepair.purpose.' + purpose | translate"></nz-option>
                }
              </nz-select>
            </label>
          </div>
        }
      </ng-container>
    </nz-modal>
  `,
})
export class RepairNetworkComponent implements OnInit {
  protected readonly store = inject(RepairNetworkStore);
  protected readonly dealerStatuses = ER_DEALER_STATUSES;
  protected readonly services = ER_DEALER_SERVICES;
  protected readonly priceTiers = ER_PRICE_TIERS;
  protected readonly conditions = ER_CONDITIONS;
  protected readonly purposes = ER_PURPOSES;

  readonly feedback = signal<ErFeedback | null>(null);
  readonly dealerForm = signal<ErDealerPayload | null>(null);
  readonly orderDealer = signal<ErDealer | null>(null);
  readonly orderForm = signal<ErDealerOrderPayload>({ ...BLANK_ORDER });
  readonly loanerForm = signal<ErLoanerPayload | null>(null);
  readonly buybackForm = signal<ErBuybackPayload | null>(null);

  ngOnInit(): void {
    void this.store.load();
  }

  protected newDealer(): void {
    this.dealerForm.set({ ...BLANK_DEALER });
  }

  protected newLoaner(): void {
    this.loanerForm.set({ ...BLANK_LOANER });
  }

  protected newBuyback(): void {
    this.buybackForm.set({ ...BLANK_BUYBACK });
  }

  protected patchDealer(change: Partial<ErDealerPayload>): void {
    this.dealerForm.update((form) => (form === null ? form : { ...form, ...change }));
  }

  protected patchOrder(change: Partial<ErDealerOrderPayload>): void {
    this.orderForm.update((form) => ({ ...form, ...change }));
  }

  protected patchLoaner(change: Partial<ErLoanerPayload>): void {
    this.loanerForm.update((form) => (form === null ? form : { ...form, ...change }));
  }

  protected patchBuyback(change: Partial<ErBuybackPayload>): void {
    this.buybackForm.update((form) => (form === null ? form : { ...form, ...change }));
  }

  protected loanerValid(): boolean {
    const form = this.loanerForm();
    return form !== null && form.label.trim() !== '' && form.imei_or_serial.trim() !== '';
  }

  protected buybackValid(): boolean {
    const form = this.buybackForm();
    return form !== null && form.seller_name.trim() !== '' && readImei(form.imei_or_serial).valid && form.purchase_price > 0;
  }

  protected async saveDealer(): Promise<void> {
    const form = this.dealerForm();
    if (form === null) {
      return;
    }
    const outcome = await this.store.saveDealer(form);
    if (outcome.ok) {
      this.dealerForm.set(null);
    }
    this.feedback.set(feedbackOf(outcome, 'erepair.message.dealerSaved'));
  }

  protected async removeDealer(dealer: ErDealer): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.deleteDealer(dealer.id), 'erepair.message.dealerDeleted'));
  }

  protected startOrder(dealer: ErDealer): void {
    this.orderForm.set({ ...BLANK_ORDER });
    this.orderDealer.set(dealer);
  }

  protected async submitOrder(): Promise<void> {
    const dealer = this.orderDealer();
    if (dealer === null) {
      return;
    }
    const outcome = await this.store.submitOrder(dealer.id, this.orderForm());
    if (outcome.ok) {
      this.orderDealer.set(null);
    }
    this.feedback.set(feedbackOf(outcome, 'erepair.message.orderSubmitted'));
  }

  protected async setStatus(orderId: string, status: ErDealerStatus): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.setOrderStatus(orderId, status), 'erepair.message.orderSaved'));
  }

  protected async closeBilling(dealerId: string): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.closeBilling(dealerId), 'erepair.message.billingClosed'));
  }

  protected async saveLoaner(): Promise<void> {
    const form = this.loanerForm();
    if (form === null || !this.loanerValid()) {
      return;
    }
    const outcome = await this.store.saveLoaner(form);
    if (outcome.ok) {
      this.loanerForm.set(null);
    }
    this.feedback.set(feedbackOf(outcome, 'erepair.message.loanerSaved'));
  }

  protected async removeLoaner(id: string): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.deleteLoaner(id), 'erepair.message.loanerDeleted'));
  }

  protected async runReminders(): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.runReminders(), 'erepair.message.remindersRun'));
  }

  protected async abandon(item: ErUnclaimed): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.abandon(item.id), 'erepair.message.ticketAbandoned'));
  }

  protected async saveBuyback(): Promise<void> {
    const form = this.buybackForm();
    if (form === null || !this.buybackValid()) {
      return;
    }
    const outcome = await this.store.recordBuyback({ ...form, imei_or_serial: readImei(form.imei_or_serial).value });
    if (outcome.ok) {
      this.buybackForm.set(null);
    }
    this.feedback.set(feedbackOf(outcome, 'erepair.message.buybackRecorded'));
  }

  protected async deed(id: string, number: string): Promise<void> {
    const outcome = await this.store.downloadDeed(id, number);
    if (!outcome.ok) {
      this.feedback.set(feedbackOf(outcome, 'erepair.message.buybackRecorded'));
    }
  }
}
