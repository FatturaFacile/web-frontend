import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule, NzModalService } from 'ng-zorro-antd/modal';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import {
  MSP_CLOUD_STATUSES,
  MSP_CLOUD_VENDORS,
  MspCloudPayload,
  MspCloudStatus,
  MspCloudSubscription,
  MspCloudVendor,
  MspPendingBillingGroup,
  MspSeatChangePayload,
  TranslateService,
} from '@core';
import { AppMoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { MspCustomerSelectComponent } from './components/msp-customer-select.component';
import { MspNoticeComponent } from './components/msp-notice.component';
import { MspTagComponent } from './components/msp-tag.component';
import { MspCloudDrawerComponent } from './msp-cloud-drawer.component';
import { MspSubscriptionDrawerComponent } from './msp-subscription-drawer.component';
import { MspCloudStore } from './msp.stores';
import { blankToNull, feedbackOf, MspFeedback } from './msp.util';

/** Cloud / SaaS licences resold to the customers: subscriptions, seat requests and the pending billing lines. */
@Component({
  selector: 'app-msp-cloud',
  imports: [
    AppMoneyPipe,
    DatePipe,
    FormsModule,
    MspCloudDrawerComponent,
    MspCustomerSelectComponent,
    MspNoticeComponent,
    MspSubscriptionDrawerComponent,
    MspTagComponent,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTabsModule,
    PageHeaderComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [MspCloudStore],
  styleUrl: './msp.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.MSP_CLOUD' | translate"
      [subtitle]="'MSP.UI.cloud.subtitle' | translate"
    ></app-page-header>

    <app-msp-notice [error]="store.error()" [feedback]="feedback()"></app-msp-notice>

    <nz-tabs>
      <nz-tab [nzTitle]="'MSP.UI.cloud.tabSubscriptions' | translate">
        <div class="toolbar">
          <label class="field" for="msp-cloud-filter-vendor">
            <span>{{ 'MSP.UI.cloud.vendor' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="msp-cloud-filter-vendor"
              data-test="filter-vendor"
              [nzPlaceHolder]="'MSP.UI.filter.all' | translate"
              [ngModel]="vendor()"
              (ngModelChange)="setVendor($event ?? null)"
            >
              @for (value of vendors; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'MSP.V.cloud_vendor.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-cloud-filter-status">
            <span>{{ 'MSP.UI.column.status' | translate }}</span>
            <nz-select
              nzAllowClear
              nzId="msp-cloud-filter-status"
              data-test="filter-status"
              [nzPlaceHolder]="'MSP.UI.filter.all' | translate"
              [ngModel]="status()"
              (ngModelChange)="setStatus($event ?? null)"
            >
              @for (value of statuses; track value) {
                <nz-option
                  [nzValue]="value"
                  [nzLabel]="'MSP.V.cloud_status.' + value | translate"
                ></nz-option>
              }
            </nz-select>
          </label>
          <label class="field" for="msp-cloud-filter-customer">
            <span>{{ 'MSP.UI.column.customer' | translate }}</span>
            <app-msp-customer-select
              inputId="msp-cloud-filter-customer"
              [value]="customerId()"
              (valueChange)="setCustomer($event)"
            ></app-msp-customer-select>
          </label>
          <label class="field grow" for="msp-cloud-filter-search">
            <span>{{ 'MSP.UI.filter.search' | translate }}</span>
            <input
              nz-input
              id="msp-cloud-filter-search"
              [ngModel]="search()"
              (ngModelChange)="search.set($event)"
              (keydown.enter)="reload()"
            />
          </label>
          <button
            nz-button
            nzType="primary"
            data-test="new-subscription"
            (click)="openDrawer(null)"
          >
            {{ 'MSP.UI.cloud.new' | translate }}
          </button>
        </div>
        <nz-spin [nzSpinning]="store.loading()">
          <nz-table
            #table
            nzSize="small"
            nzFrontPagination="false"
            [nzData]="store.items()"
            [nzTotal]="store.meta()?.total ?? 0"
            [nzPageSize]="store.meta()?.per_page ?? 25"
            [nzPageIndex]="store.meta()?.current_page ?? 1"
            (nzPageIndexChange)="reload($event)"
          >
            <thead>
              <tr>
                <th>{{ 'MSP.UI.cloud.product' | translate }}</th>
                <th>{{ 'MSP.UI.column.customer' | translate }}</th>
                <th class="right">{{ 'MSP.UI.cloud.quantity' | translate }}</th>
                <th class="right">{{ 'MSP.UI.cloud.unitPrice' | translate }}</th>
                <th class="right">{{ 'MSP.UI.cloud.marginColumn' | translate }}</th>
                <th>{{ 'MSP.UI.column.status' | translate }}</th>
                <th>{{ 'MSP.UI.column.actions' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (sub of table.data; track sub.id) {
                <tr data-test="subscription-row">
                  <td>
                    {{ sub.product_name }}
                    <div class="hint">
                      {{ 'MSP.V.cloud_vendor.' + sub.vendor | translate }} · {{ sub.sku }}
                    </div>
                  </td>
                  <td>{{ sub.customer_name }}</td>
                  <td class="right">
                    {{ sub.quantity }} {{ 'MSP.V.license_unit.' + sub.unit | translate }}
                    @if (sub.pending_events > 0) {
                      <app-msp-tag
                        enumName="seat_event_status"
                        value="pending_approval"
                        color="orange"
                        icon="fa-solid fa-clock"
                      ></app-msp-tag>
                    }
                  </td>
                  <td class="right">{{ sub.unit_price | appMoney: sub.currency }}</td>
                  <td class="right">{{ sub.margin_percent }}%</td>
                  <td>
                    <app-msp-tag
                      enumName="cloud_status"
                      [value]="sub.status"
                      [color]="sub.status === 'active' ? 'green' : 'default'"
                    ></app-msp-tag>
                  </td>
                  <td>
                    <button
                      nz-button
                      nzSize="small"
                      data-test="open-subscription"
                      [attr.aria-label]="'MSP.UI.cloud.details' | translate"
                      (click)="openDetail(sub)"
                    >
                      <i class="fa-solid fa-sliders" aria-hidden="true"></i>
                    </button>
                    <button
                      nz-button
                      nzSize="small"
                      data-test="edit-subscription"
                      [attr.aria-label]="'MSP.UI.action.edit' | translate"
                      (click)="openDrawer(sub)"
                    >
                      <i class="fa-solid fa-pen" aria-hidden="true"></i>
                    </button>
                    @if (sub.status === 'active') {
                      <button
                        nz-button
                        nzSize="small"
                        nzDanger
                        data-test="cancel-subscription"
                        [attr.aria-label]="'MSP.UI.cloud.cancel' | translate"
                        (click)="confirmCancel(sub)"
                      >
                        <i class="fa-solid fa-ban" aria-hidden="true"></i>
                      </button>
                    }
                  </td>
                </tr>
              } @empty {
                @if (!store.loading()) {
                  <tr>
                    <td colspan="7" class="hint" data-test="subscriptions-empty">
                      {{ 'MSP.UI.cloud.empty' | translate }}
                    </td>
                  </tr>
                }
              }
            </tbody>
          </nz-table>
        </nz-spin>
      </nz-tab>

      <nz-tab [nzTitle]="'MSP.UI.cloud.tabRequests' | translate">
        <nz-table
          #requests
          nzSize="small"
          [nzData]="store.pendingEvents()"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ 'MSP.UI.column.customer' | translate }}</th>
              <th>{{ 'MSP.UI.cloud.product' | translate }}</th>
              <th class="right">{{ 'MSP.UI.seats.change' | translate }}</th>
              <th>{{ 'MSP.UI.seats.effectiveDate' | translate }}</th>
              <th class="right">{{ 'MSP.UI.seats.prorata' | translate }}</th>
              <th>{{ 'MSP.UI.column.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (event of requests.data; track event.id) {
              <tr data-test="request-row">
                <td>{{ event.customer_name }}</td>
                <td>{{ event.product_name }}</td>
                <td class="right">{{ event.quantity_before }} → {{ event.quantity_after }}</td>
                <td>{{ event.effective_date | date: 'mediumDate' }}</td>
                <td class="right">{{ event.prorata_amount | appMoney: 'EUR' }}</td>
                <td>
                  <button
                    nz-button
                    nzSize="small"
                    nzType="primary"
                    data-test="approve-request"
                    (click)="decide(event.id, true)"
                  >
                    {{ 'MSP.UI.action.approve' | translate }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    nzDanger
                    data-test="reject-request"
                    (click)="decide(event.id, false)"
                  >
                    {{ 'MSP.UI.action.reject' | translate }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="6" class="hint" data-test="requests-empty">
                  {{ 'MSP.UI.cloud.requestsEmpty' | translate }}
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-tab>

      <nz-tab [nzTitle]="'MSP.UI.cloud.tabBilling' | translate">
        <div class="toolbar">
          <span class="hint">{{ 'MSP.UI.billing.hint' | translate }}</span>
          <span class="spacer"></span>
          <button
            nz-button
            nzType="primary"
            data-test="generate-recurring"
            [nzLoading]="generating()"
            (click)="generate()"
          >
            {{ 'MSP.UI.billing.generate' | translate }}
          </button>
        </div>
        <nz-spin [nzSpinning]="store.billingLoading()">
          @for (group of store.billing(); track group.customer_id) {
            <nz-card
              class="section-title"
              data-test="billing-group"
              [nzTitle]="group.customer_name ?? ''"
              [nzExtra]="invoiceAction"
            >
              <nz-table #lines nzSize="small" [nzData]="group.lines" [nzShowPagination]="false">
                <thead>
                  <tr>
                    <th>{{ 'MSP.UI.billing.line' | translate }}</th>
                    <th>{{ 'MSP.UI.column.type' | translate }}</th>
                    <th>{{ 'MSP.UI.column.period' | translate }}</th>
                    <th class="right">{{ 'MSP.UI.billing.net' | translate }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (line of lines.data; track line.id) {
                    <tr data-test="billing-line">
                      <td>{{ line.description }}</td>
                      <td>{{ 'MSP.V.billing_line_kind.' + line.kind | translate }}</td>
                      <td>
                        @if (line.period_start) {
                          {{ line.period_start | date: 'shortDate' }} –
                          {{ line.period_end | date: 'shortDate' }}
                        }
                      </td>
                      <td class="right">{{ line.net_amount | appMoney: line.currency }}</td>
                    </tr>
                  }
                </tbody>
              </nz-table>
              <p class="right">
                <strong
                  >{{ 'MSP.UI.billing.total' | translate }}:
                  {{ group.total_net | appMoney: group.currency }}</strong
                >
              </p>
              <ng-template #invoiceAction>
                <button
                  nz-button
                  nzType="primary"
                  data-test="create-invoice"
                  (click)="createInvoice(group)"
                >
                  {{ 'MSP.UI.billing.createInvoice' | translate }}
                </button>
              </ng-template>
            </nz-card>
          } @empty {
            <p class="hint" data-test="billing-empty">{{ 'MSP.UI.billing.empty' | translate }}</p>
          }
        </nz-spin>
        <p class="hint">
          <a routerLink="/msp/reconciliation">{{ 'NAV.MSP_RECONCILIATION' | translate }}</a>
        </p>
      </nz-tab>
    </nz-tabs>

    <app-msp-cloud-drawer
      [open]="drawerOpen()"
      [subscription]="editing()"
      [saving]="saving()"
      [feedback]="drawerFeedback()"
      (save)="save($event)"
      (closed)="drawerOpen.set(false)"
    ></app-msp-cloud-drawer>

    <app-msp-subscription-drawer
      [subscription]="detail()"
      [history]="store.seatHistory()"
      [busy]="saving()"
      [feedback]="drawerFeedback()"
      (changed)="changeSeats($event)"
      (closed)="detail.set(null)"
    ></app-msp-subscription-drawer>
  `,
})
export class MspCloudComponent implements OnInit {
  protected readonly store = inject(MspCloudStore);
  private readonly modal = inject(NzModalService);
  private readonly i18n = inject(TranslateService);

  protected readonly vendors = MSP_CLOUD_VENDORS;
  protected readonly statuses = MSP_CLOUD_STATUSES;
  protected readonly vendor = signal<MspCloudVendor | null>(null);
  protected readonly status = signal<MspCloudStatus | null>(null);
  protected readonly customerId = signal<string | null>(null);
  protected readonly search = signal('');
  protected readonly feedback = signal<MspFeedback | null>(null);
  protected readonly drawerOpen = signal(false);
  protected readonly editing = signal<MspCloudSubscription | null>(null);
  protected readonly detail = signal<MspCloudSubscription | null>(null);
  protected readonly saving = signal(false);
  protected readonly generating = signal(false);
  protected readonly drawerFeedback = signal<MspFeedback | null>(null);

  ngOnInit(): void {
    void this.reload();
  }

  protected setVendor(vendor: MspCloudVendor | null): void {
    this.vendor.set(vendor);
    void this.reload();
  }

  protected setStatus(status: MspCloudStatus | null): void {
    this.status.set(status);
    void this.reload();
  }

  protected setCustomer(customerId: string | null): void {
    this.customerId.set(customerId);
    void this.reload();
  }

  protected reload(page = 1): Promise<void> {
    return this.store.load({
      vendor: this.vendor(),
      status: this.status(),
      customer_id: this.customerId(),
      search: blankToNull(this.search()),
      page,
    });
  }

  protected openDrawer(subscription: MspCloudSubscription | null): void {
    this.editing.set(subscription);
    this.drawerFeedback.set(null);
    this.drawerOpen.set(true);
  }

  protected async openDetail(subscription: MspCloudSubscription): Promise<void> {
    this.drawerFeedback.set(null);
    this.detail.set(subscription);
    await this.store.loadSeatHistory(subscription.id);
  }

  protected async save(payload: MspCloudPayload): Promise<void> {
    this.saving.set(true);
    const outcome = await this.store.save(payload, this.editing()?.id ?? null);
    this.saving.set(false);
    if (outcome.ok) {
      this.drawerOpen.set(false);
      this.feedback.set(feedbackOf(outcome, 'MSP.UI.cloud.saved'));
    } else {
      this.drawerFeedback.set(feedbackOf(outcome, 'MSP.UI.cloud.saved'));
    }
  }

  protected async changeSeats(payload: MspSeatChangePayload): Promise<void> {
    const current = this.detail();
    if (current === null) {
      return;
    }
    this.saving.set(true);
    const outcome = await this.store.changeSeats(current.id, payload);
    this.saving.set(false);
    if (outcome.ok) {
      this.detail.set(null);
      this.feedback.set(feedbackOf(outcome, 'MSP.UI.seats.changed'));
    } else {
      this.drawerFeedback.set(feedbackOf(outcome, 'MSP.UI.seats.changed'));
    }
  }

  protected confirmCancel(subscription: MspCloudSubscription): void {
    this.modal.confirm({
      nzTitle: this.i18n.translate('MSP.UI.cloud.cancelTitle'),
      nzContent: this.i18n.translate('MSP.UI.cloud.cancelContent', {
        name: subscription.product_name,
      }),
      nzOkText: this.i18n.translate('MSP.UI.cloud.cancel'),
      nzOkDanger: true,
      nzCancelText: this.i18n.translate('MSP.UI.action.close'),
      nzOnOk: async () => {
        const outcome = await this.store.cancel(subscription.id);
        this.feedback.set(feedbackOf(outcome, 'MSP.UI.cloud.cancelled'));
      },
    });
  }

  protected async decide(id: string, approve: boolean): Promise<void> {
    const outcome = await this.store.decideSeatEvent(id, approve);
    this.feedback.set(
      feedbackOf(
        outcome,
        approve ? 'MSP.UI.cloud.requestApproved' : 'MSP.UI.cloud.requestRejected',
      ),
    );
  }

  protected async generate(): Promise<void> {
    this.generating.set(true);
    const { outcome, staged } = await this.store.generateRecurring();
    this.generating.set(false);
    this.feedback.set(
      outcome.ok
        ? {
            type: 'success',
            key: 'MSP.UI.billing.generated',
            params: { count: staged },
            text: null,
          }
        : feedbackOf(outcome, 'MSP.UI.billing.generated'),
    );
  }

  protected async createInvoice(group: MspPendingBillingGroup): Promise<void> {
    const outcome = await this.store.createInvoice(group.customer_id);
    this.feedback.set(feedbackOf(outcome, 'MSP.UI.billing.invoiceCreated'));
  }
}
