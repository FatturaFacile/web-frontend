import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { SUPPLIER_AREA_PATH } from '../../core/supplier-area.config';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslatePipe, SupplierTranslator } from '../../core/supplier-translator.service';
import { ChangeProposal } from '../../domain/orders.model';
import { OrdersStore } from '../../state/orders.store';
import { proposalStatusColor } from '../../ui/colors';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

const STATUSES: readonly string[] = ['PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN'];

/** `/supplier-area/proposals`: the change proposals of the supplier with their decision; a pending one can be withdrawn. */
@Component({
  selector: 'app-supplier-proposals-page',
  imports: [
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzPaginationModule,
    NzPopconfirmModule,
    NzSelectModule,
    SupplierTranslatePipe,
    SupplierStateComponent,
    SupplierTagComponent,
  ],
  providers: [OrdersStore],
  template: `
    <h1>{{ 'SUPPLIER_ORDERS.PAGE_TITLE.PROPOSALS' | st }}</h1>

    <div class="filter">
      <label for="proposal-status-filter">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.FILTER.STATUS' | st }}</label>
      <nz-select
        nzId="proposal-status-filter"
        [ngModel]="status()"
        (ngModelChange)="filter($event)"
        [nzAllowClear]="false"
        style="min-width: 200px"
      >
        <nz-option [nzValue]="''" [nzLabel]="'SUPPLIER_QUALIFICATION.DOSSIER.FILTER.ALL' | st" />
        @for (value of statuses; track value) {
          <nz-option [nzValue]="value" [nzLabel]="'SUPPLIER_ORDERS.PROPOSAL.STATUS.' + value | st" />
        }
      </nz-select>
    </div>

    <app-supplier-state
      [loading]="store.proposalsLoading() && !store.proposals()"
      [error]="store.proposalsError()"
      [empty]="(store.proposals()?.items ?? []).length === 0"
      emptyKey="SUPPLIER_ORDERS.PROPOSAL.NO_PROPOSALS"
      (retry)="load(page())"
    >
      @for (proposal of store.proposals()?.items ?? []; track proposal.id) {
        <article class="card" [attr.data-proposal]="proposal.id">
          <header>
            <h2>
              <a [routerLink]="base + '/orders/' + proposal.purchaseOrderId">{{
                proposal.order?.orderNumber ?? proposal.purchaseOrderId
              }}</a>
            </h2>
            <app-supplier-tag
              prefix="SUPPLIER_ORDERS.PROPOSAL.STATUS"
              [value]="proposal.status"
              [color]="statusColor(proposal.status)"
            />
            <span class="muted">
              {{ 'SUPPLIER_ORDERS.PROPOSAL.SUBMITTED_AT' | st }}: {{ fmt.dateTime(proposal.submittedAt) }}
            </span>
          </header>
          <p>
            {{ 'SUPPLIER_ORDERS.PROPOSAL.TOTAL_ORIGINAL' | st }}:
            {{ fmt.money(proposal.originalTotalNet, proposal.order?.currency ?? 'EUR') }} -
            {{ 'SUPPLIER_ORDERS.PROPOSAL.TOTAL_PROPOSED' | st }}:
            {{ fmt.money(proposal.proposedTotalNet, proposal.order?.currency ?? 'EUR') }}
            @if (proposal.totalVariancePercent !== null) {
              ({{ fmt.percent(proposal.totalVariancePercent) }})
            }
          </p>
          @if (proposal.headerNote) {
            <p class="muted">{{ 'SUPPLIER_ORDERS.PROPOSAL.HEADER_NOTE' | st }}: {{ proposal.headerNote }}</p>
          }
          @if (proposal.decidedAt) {
            <p class="muted">
              {{ 'SUPPLIER_ORDERS.PROPOSAL.DECIDED_AT' | st }}: {{ fmt.dateTime(proposal.decidedAt) }}
              @if (proposal.decisionReason) {
                - {{ 'SUPPLIER_ORDERS.PROPOSAL.DECISION_REASON' | st }}: {{ proposal.decisionReason }}
              }
            </p>
          }
          <details>
            <summary>{{ 'SUPPLIER_ORDERS.PAGE_TITLE.PROPOSAL' | st }}</summary>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.LINE_NUMBER' | st }}</th>
                    <th scope="col">{{ 'SUPPLIER_ORDERS.PROPOSAL.QUANTITY' | st }}</th>
                    <th scope="col">{{ 'SUPPLIER_ORDERS.PROPOSAL.UNIT_PRICE' | st }}</th>
                    <th scope="col">{{ 'SUPPLIER_ORDERS.PROPOSAL.DELIVERY_DATE' | st }}</th>
                    <th scope="col">{{ 'SUPPLIER_ORDERS.PROPOSAL.LINE_NOTE' | st }}</th>
                  </tr>
                </thead>
                <tbody>
                  @for (line of proposal.lines; track line.id) {
                    <tr>
                      <td>
                        {{ line.lineNumber }}
                        <div class="muted">{{ line.description }}</div>
                      </td>
                      <td>
                        {{ fmt.number(line.original.quantity) }}
                        @if (line.proposed.quantity !== null) {
                          &rarr; <strong>{{ fmt.number(line.proposed.quantity) }}</strong>
                          <span class="muted"> ({{ fmt.percent(line.variance.quantityPercent) }})</span>
                        }
                      </td>
                      <td>
                        {{ fmt.number(line.original.unitPrice) }}
                        @if (line.proposed.unitPrice !== null) {
                          &rarr; <strong>{{ fmt.number(line.proposed.unitPrice) }}</strong>
                          <span class="muted"> ({{ fmt.percent(line.variance.pricePercent) }})</span>
                        }
                      </td>
                      <td>
                        {{ fmt.date(line.original.deliveryDate) }}
                        @if (line.proposed.deliveryDate) {
                          &rarr; <strong>{{ fmt.date(line.proposed.deliveryDate) }}</strong>
                          @if (line.variance.deliveryDays !== null) {
                            <span class="muted"> ({{ line.variance.deliveryDays }})</span>
                          }
                        }
                      </td>
                      <td>{{ line.note }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </details>
          @if (proposal.canWithdraw) {
            <button
              nz-button
              nzDanger
              type="button"
              nz-popconfirm
              [nzPopconfirmTitle]="'SUPPLIER_ORDERS.ACTION.WITHDRAW' | st"
              [nzOkText]="'SUPPLIER_ORDERS.ACTION.WITHDRAW' | st"
              [nzCancelText]="'SUPPLIER_ORDERS.ACTION.CANCEL' | st"
              [nzLoading]="store.withdrawing() === proposal.id"
              (nzOnConfirm)="withdraw(proposal)"
            >
              {{ 'SUPPLIER_ORDERS.ACTION.WITHDRAW' | st }}
            </button>
          }
        </article>
      }
      @if ((store.proposals()?.total ?? 0) > (store.proposals()?.perPage ?? 25)) {
        <nz-pagination
          [nzPageIndex]="page()"
          [nzPageSize]="store.proposals()?.perPage ?? 25"
          [nzTotal]="store.proposals()?.total ?? 0"
          (nzPageIndexChange)="load($event)"
        />
      }
    </app-supplier-state>
  `,
  styles: `
    h1 {
      margin-bottom: 16px;
      font-size: 22px;
    }
    .filter {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
    }
    .card {
      margin-bottom: 12px;
      padding: 16px;
      background: #fff;
      border-radius: 8px;
    }
    .card header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .card h2 {
      margin: 0;
      font-size: 18px;
    }
    .muted {
      color: #595959;
      font-size: 13px;
    }
    .table-wrap {
      overflow-x: auto;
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
  `,
})
export class SupplierProposalsPageComponent implements OnInit {
  protected readonly store = inject(OrdersStore);
  protected readonly fmt = inject(SupplierFormat);
  private readonly translator = inject(SupplierTranslator);
  private readonly message = inject(NzMessageService);

  protected readonly base = SUPPLIER_AREA_PATH;
  protected readonly statuses = STATUSES;
  protected readonly statusColor = proposalStatusColor;
  protected readonly page = signal(1);
  protected readonly status = signal('');

  ngOnInit(): void {
    this.load(1);
  }

  protected load(page: number): void {
    this.page.set(page);
    void this.store.loadProposals(page, this.status() || null);
  }

  protected filter(status: string): void {
    this.status.set(status);
    this.load(1);
  }

  protected async withdraw(proposal: ChangeProposal): Promise<void> {
    const outcome = await this.store.withdraw(proposal);
    if (outcome.ok) {
      this.message.success(this.translator.t('SUPPLIER_ORDERS.PROPOSAL.WITHDRAWN_OK'));
    } else {
      this.message.error(outcome.message);
    }
  }
}
