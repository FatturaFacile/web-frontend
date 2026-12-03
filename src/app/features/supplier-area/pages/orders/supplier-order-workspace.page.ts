import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzTooltipModule } from 'ng-zorro-antd/tooltip';
import { SUPPLIER_AREA_PATH } from '../../core/supplier-area.config';
import { formatFileSize } from '../../core/supplier-file-download';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslatePipe, SupplierTranslator } from '../../core/supplier-translator.service';
import { ConfirmationState, OrderAttachment, OrderLine } from '../../domain/orders.model';
import { OrdersStore } from '../../state/orders.store';
import { orderStatusColor, proposalStatusColor } from '../../ui/colors';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';
import { SupplierProposalFormComponent } from './supplier-proposal-form.component';

/**
 * `/supplier-area/orders/:id`: the collaboration workspace of one order: confirm as it is, propose line changes (one open
 * proposal at a time), prepare a shipping notice and download the technical files the buyer shared.
 */
@Component({
  selector: 'app-supplier-order-workspace-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzPopconfirmModule,
    NzTooltipModule,
    SupplierTranslatePipe,
    SupplierStateComponent,
    SupplierTagComponent,
    SupplierProposalFormComponent,
  ],
  providers: [OrdersStore],
  template: `
    <p><a [routerLink]="base + '/orders'">{{ 'SUPPLIER_ORDERS.NAV.ORDERS' | st }}</a></p>
    <app-supplier-state
      [loading]="store.workspaceLoading()"
      [error]="store.workspaceError()"
      (retry)="reload()"
    >
      @if (store.workspace(); as order) {
        <header class="head">
          <h1>{{ 'SUPPLIER_ORDERS.PAGE_TITLE.WORKSPACE' | st }} {{ order.orderNumber }}</h1>
          <app-supplier-tag
            prefix="SUPPLIER_ORDERS.ORDER_STATUS"
            [value]="order.status"
            [color]="orderColor(order.status)"
            [upper]="true"
          />
          <app-supplier-tag
            prefix="SUPPLIER_ORDERS.CONFIRMATION_STATE"
            [value]="order.collaboration.confirmationState"
            [upper]="true"
            [color]="confirmationColor(order.collaboration.confirmationState)"
          />
        </header>

        <dl class="facts">
          <div>
            <dt>{{ 'SUPPLIER_ORDERS.WORKSPACE.DATE' | st }}</dt>
            <dd>{{ fmt.date(order.date) }}</dd>
          </div>
          <div>
            <dt>{{ 'SUPPLIER_ORDERS.WORKSPACE.EXPECTED_DELIVERY' | st }}</dt>
            <dd>{{ fmt.date(order.expectedDeliveryDate) }}</dd>
          </div>
          @if (order.promisedDeliveryDate) {
            <div>
              <dt>{{ 'SUPPLIER_ORDERS.WORKSPACE.PROMISED_DELIVERY' | st }}</dt>
              <dd>{{ fmt.date(order.promisedDeliveryDate) }}</dd>
            </div>
          }
          <div>
            <dt>{{ 'SUPPLIER_ORDERS.WORKSPACE.TOTAL_NET' | st }}</dt>
            <dd>{{ fmt.money(order.totalNet, order.currency) }}</dd>
          </div>
          <div>
            <dt>{{ 'SUPPLIER_ORDERS.WORKSPACE.TOTAL_GROSS' | st }}</dt>
            <dd>{{ fmt.money(order.totalGross, order.currency) }}</dd>
          </div>
          @if (order.paymentTermsCode) {
            <div>
              <dt>{{ 'SUPPLIER_ORDERS.WORKSPACE.PAYMENT_TERMS' | st }}</dt>
              <dd>{{ order.paymentTermsCode }}</dd>
            </div>
          }
          @if (order.incoterms) {
            <div>
              <dt>{{ 'SUPPLIER_ORDERS.WORKSPACE.INCOTERMS' | st }}</dt>
              <dd>{{ order.incoterms }}</dd>
            </div>
          }
          @if (order.confirmation; as confirmation) {
            <div>
              <dt>{{ 'SUPPLIER_ORDERS.WORKSPACE.CONFIRMATION' | st }}</dt>
              <dd>
                {{ confirmation.confirmationNumber }} {{ fmt.dateTime(confirmation.confirmedAt) }}
              </dd>
            </div>
          }
        </dl>

        @if (order.collaboration.latestProposal; as latest) {
          <p class="latest">
            {{ 'SUPPLIER_ORDERS.PAGE_TITLE.PROPOSAL' | st }}:
            <app-supplier-tag
              prefix="SUPPLIER_ORDERS.PROPOSAL.STATUS"
              [value]="latest.status"
              [color]="proposalColor(latest.status)"
            />
            @if (latest.decisionReason) {
              <span>{{ 'SUPPLIER_ORDERS.PROPOSAL.DECISION_REASON' | st }}: {{ latest.decisionReason }}</span>
            }
          </p>
        }

        <section class="actions">
          @if (order.collaboration.canConfirm) {
            <div class="confirm">
              <label for="order-confirmation-number">{{ 'SUPPLIER_ORDERS.WORKSPACE.CONFIRMATION_NUMBER' | st }}</label>
              <input nz-input id="order-confirmation-number" maxlength="80" [formControl]="confirmationNumber" />
              <button
                nz-button
                nzType="primary"
                type="button"
                nz-popconfirm
                [nzPopconfirmTitle]="'SUPPLIER_ORDERS.WORKSPACE.CONFIRM_QUESTION' | st"
                [nzOkText]="'SUPPLIER_ORDERS.ACTION.CONFIRM' | st"
                [nzCancelText]="'SUPPLIER_ORDERS.ACTION.CANCEL' | st"
                [nzLoading]="store.busy()"
                (nzOnConfirm)="confirm(order.id)"
              >
                {{ 'SUPPLIER_ORDERS.ACTION.CONFIRM' | st }}
              </button>
            </div>
          } @else if (store.block() === 'openProposal') {
            <p class="hint" role="note">{{ 'SUPPLIER_ORDERS.TOOLTIP.CONFIRM_BLOCKED' | st }}</p>
          }

          @if (store.block() === null) {
            <button
              nz-button
              type="button"
              [attr.aria-expanded]="proposing()"
              (click)="proposing.set(!proposing())"
            >
              {{ 'SUPPLIER_ORDERS.ACTION.PROPOSE_CHANGE' | st }}
            </button>
          } @else if (store.block() === 'openProposal') {
            <nz-alert nzType="info" nzShowIcon [nzMessage]="'SUPPLIER_ORDERS.TOOLTIP.ONE_OPEN_PROPOSAL' | st" />
            @if (order.collaboration.openProposalId; as proposalId) {
              <button
                nz-button
                type="button"
                [nzLoading]="store.withdrawing() === proposalId"
                (click)="withdraw(proposalId, order.id)"
              >
                {{ 'SUPPLIER_ORDERS.ACTION.WITHDRAW' | st }}
              </button>
            }
          } @else {
            <p class="hint" role="note">
              {{ 'SUPPLIER_ORDERS.ERROR.ORDER_STATUS_NOT_ALLOWED' | st: { status: statusText(order.status) } }}
            </p>
          }

          @if (order.collaboration.canCreateAsn) {
            <a nz-button [routerLink]="base + '/asns/new'" [queryParams]="{ order: order.id }">
              {{ 'SUPPLIER_ORDERS.ACTION.CREATE_ASN' | st }}
            </a>
          }
        </section>

        @if (proposing() && store.block() === null) {
          <app-supplier-proposal-form [workspace]="order" (sent)="onProposalSent()" (cancelled)="proposing.set(false)" />
        }

        <h2>{{ 'SUPPLIER_ORDERS.WORKSPACE.LINES' | st }}</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.LINE_NUMBER' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.DESCRIPTION' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.QTY_ORDERED' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.QTY_RECEIVED' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.QTY_OPEN' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.QTY_ON_ASN' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.QTY_SHIPPABLE' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.UNIT_PRICE' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.LINE_NET' | st }}</th>
                <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.EXPECTED_DELIVERY' | st }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of order.lines; track line.id) {
                <tr>
                  <td>{{ line.lineNumber }}</td>
                  <td>
                    {{ line.description }}
                    @if (line.supplierPartNumber) {
                      <div class="muted">
                        {{ 'SUPPLIER_ORDERS.WORKSPACE.PART_NUMBER' | st }}: {{ line.supplierPartNumber }}
                      </div>
                    }
                    @if (line.lotRequired) {
                      <span class="flag" nz-tooltip [nzTooltipTitle]="'SUPPLIER_ORDERS.TOOLTIP.LOT_REQUIRED' | st">
                        {{ 'SUPPLIER_ORDERS.ASN.LOT' | st }}
                      </span>
                    }
                    @if (line.expiryRequired) {
                      <span class="flag" nz-tooltip [nzTooltipTitle]="'SUPPLIER_ORDERS.TOOLTIP.EXPIRY_REQUIRED' | st">
                        {{ 'SUPPLIER_ORDERS.ASN.LOT_EXPIRY' | st }}
                      </span>
                    }
                    @if (line.confirmedQuantity !== null || line.confirmedDeliveryDate) {
                      <div class="muted">
                        {{ 'SUPPLIER_ORDERS.WORKSPACE.CONFIRMED_QTY' | st }}: {{ fmt.number(line.confirmedQuantity) }}
                        {{ 'SUPPLIER_ORDERS.WORKSPACE.CONFIRMED_DATE' | st }}: {{ fmt.date(line.confirmedDeliveryDate) }}
                      </div>
                    }
                  </td>
                  <td>{{ fmt.number(line.quantityOrdered) }} {{ line.uom }}</td>
                  <td>{{ fmt.number(line.quantityReceived) }}</td>
                  <td>{{ fmt.number(line.openQuantity) }}</td>
                  <td>{{ fmt.number(line.quantityOnShippingNotices) }}</td>
                  <td>{{ fmt.number(line.shippableQuantity) }}</td>
                  <td>{{ fmt.unitPrice(line.unitPrice, order.currency) }}</td>
                  <td>{{ fmt.money(line.lineNetAmount, order.currency) }}</td>
                  <td>{{ fmt.date(line.expectedDeliveryDate) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <h2>{{ 'SUPPLIER_ORDERS.NAV.ATTACHMENTS' | st }}</h2>
        @if (store.attachments().length === 0) {
          <p class="muted">{{ 'SUPPLIER_ORDERS.ATTACHMENT.NONE' | st }}</p>
        } @else {
          <ul class="files">
            @for (file of store.attachments(); track file.id) {
              <li>
                <strong>{{ file.title ?? file.fileName }}</strong>
                <app-supplier-tag prefix="SUPPLIER_ORDERS.ATTACHMENT.KIND" [value]="file.kind" [upper]="true" />
                <span class="muted">{{ scopeText(file, order.lines) }} - {{ size(file) }}</span>
                <button nz-button nzSize="small" type="button" (click)="download(order.id, file)">
                  {{ 'SUPPLIER_ORDERS.ACTION.DOWNLOAD' | st }}
                </button>
              </li>
            }
          </ul>
        }
      }
    </app-supplier-state>
  `,
  styles: `
    h1 {
      margin: 0;
      font-size: 22px;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .facts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
      margin: 16px 0;
    }
    .facts dt {
      color: #595959;
      font-size: 13px;
    }
    .facts dd {
      margin: 0;
      font-weight: 600;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 16px;
    }
    .confirm {
      display: grid;
      gap: 4px;
    }
    .hint,
    .muted {
      color: #595959;
      font-size: 13px;
    }
    .table-wrap {
      overflow-x: auto;
      background: #fff;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 8px;
      text-align: left;
      vertical-align: top;
      border-bottom: 1px solid #f0f0f0;
    }
    .flag {
      display: inline-block;
      margin-right: 8px;
      padding: 0 6px;
      font-size: 12px;
      background: #fff7e6;
      border: 1px solid #ffd591;
      border-radius: 4px;
    }
    .files {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 8px;
    }
    .files li {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
  `,
})
export class SupplierOrderWorkspacePageComponent {
  protected readonly store = inject(OrdersStore);
  protected readonly fmt = inject(SupplierFormat);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);
  private readonly route = inject(ActivatedRoute);

  protected readonly base = SUPPLIER_AREA_PATH;
  protected readonly orderColor = orderStatusColor;
  protected readonly proposalColor = proposalStatusColor;
  protected readonly proposing = signal(false);
  protected readonly confirmationNumber = new FormControl('', {
    nonNullable: true,
    validators: [Validators.maxLength(80)],
  });

  private orderId = '';

  constructor() {
    this.route.paramMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      this.orderId = params.get('id') ?? '';
      this.proposing.set(false);
      void this.store.loadWorkspace(this.orderId);
    });
  }

  protected reload(): void {
    void this.store.loadWorkspace(this.orderId);
  }

  protected confirmationColor(state: ConfirmationState): string {
    if (state === 'confirmed') {
      return 'green';
    }
    return state === 'change_pending' ? 'blue' : 'orange';
  }

  protected statusText(status: string): string {
    return this.translator.find(`SUPPLIER_ORDERS.ORDER_STATUS.${status.toUpperCase()}`) ?? status;
  }

  protected size(file: OrderAttachment): string {
    return formatFileSize(file.size);
  }

  protected scopeText(file: OrderAttachment, lines: readonly OrderLine[]): string {
    if (file.purchaseOrderLineId === null) {
      return this.translator.t('SUPPLIER_ORDERS.ATTACHMENT.SCOPE_ORDER');
    }
    const line = lines.find((item) => item.id === file.purchaseOrderLineId);
    return `${this.translator.t('SUPPLIER_ORDERS.ATTACHMENT.SCOPE_LINE')} ${line?.lineNumber ?? ''}`.trim();
  }

  protected async confirm(orderId: string): Promise<void> {
    if (this.confirmationNumber.invalid) {
      return;
    }
    const outcome = await this.store.confirm(orderId, {
      confirmationNumber: this.confirmationNumber.value || null,
      notes: null,
    });
    if (outcome.ok) {
      this.message.success(this.translator.t('SUPPLIER_ORDERS.WORKSPACE.CONFIRMED_OK'));
    } else {
      this.message.error(outcome.message);
    }
  }

  protected onProposalSent(): void {
    this.proposing.set(false);
    this.message.success(this.translator.t('SUPPLIER_ORDERS.PROPOSAL.SENT_OK'));
  }

  protected async withdraw(proposalId: string, orderId: string): Promise<void> {
    const outcome = await this.store.withdraw({ id: proposalId, purchaseOrderId: orderId });
    if (outcome.ok) {
      this.message.success(this.translator.t('SUPPLIER_ORDERS.PROPOSAL.WITHDRAWN_OK'));
    } else {
      this.message.error(outcome.message);
    }
  }

  protected async download(orderId: string, file: OrderAttachment): Promise<void> {
    const outcome = await this.store.downloadAttachment(orderId, file);
    if (!outcome.ok) {
      this.message.error(outcome.message);
    }
  }
}
