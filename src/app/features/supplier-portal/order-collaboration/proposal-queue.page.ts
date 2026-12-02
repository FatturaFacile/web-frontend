import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { PROPOSAL_STATUSES, ProposalStatus } from '@domain/supplier-portal/order-collaboration.models';
import { DateFormatPipe, DecimalFormatPipe, MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { PROPOSAL_COLORS, proposalStatusKey } from '../shared/sp-labels';
import { OrderCollaborationStore } from './order-collaboration.store';

const PAGE_SIZE = 25;

/** Queue of the change proposals the suppliers sent on their purchase orders, pending ones first by default. */
@Component({
  selector: 'app-proposal-queue-page',
  imports: [
    DateFormatPipe,
    DecimalFormatPipe,
    FormsModule,
    MoneyPipe,
    NzButtonModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    RouterLink,
    TranslatePipe,
  ],
  providers: [OrderCollaborationStore],
  template: `
    <app-page-header [title]="'SUPPLIER_ORDERS.PAGE_TITLE.PROPOSALS' | translate" />

    <app-sp-problem-alert [problem]="store.error()" prefix="SUPPLIER_ORDERS.ERROR." [upperCase]="true" />

    <div class="filters">
      <label for="proposal-status">{{ 'COMMON.STATUS' | translate }}</label>
      <nz-select
        nzId="proposal-status"
        nzAllowClear
        [ngModel]="status()"
        (ngModelChange)="setStatus($event)"
        [nzPlaceHolder]="'COMMON.ALL_STATUSES' | translate"
      >
        @for (item of statuses; track item) {
          <nz-option [nzValue]="item" [nzLabel]="statusKey(item) | translate" />
        }
      </nz-select>
    </div>

    <nz-table
      #table
      nzSize="small"
      [nzData]="store.proposals()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.proposalsMeta().total"
      [nzPageIndex]="store.proposalsMeta().currentPage"
      [nzPageSize]="store.proposalsMeta().perPage"
      (nzPageIndexChange)="load($event)"
    >
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.ORDER' | translate }}</th>
          <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.SUPPLIER' | translate }}</th>
          <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.SUBMITTED_AT' | translate }}</th>
          <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.TOTAL_ORIGINAL' | translate }}</th>
          <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.TOTAL_PROPOSED' | translate }}</th>
          <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.VARIANCE' | translate }}</th>
          <th>{{ 'COMMON.STATUS' | translate }}</th>
          <th><span class="sr-only">{{ 'COMMON.ACTIONS' | translate }}</span></th>
        </tr>
      </thead>
      <tbody>
        @for (proposal of table.data; track proposal.id) {
          <tr data-testid="proposal-row">
            <td>{{ proposal.purchaseOrder?.orderNumber }}</td>
            <td>{{ proposal.supplierName }}</td>
            <td>{{ proposal.submittedAt | appDate: 'dateTime' }}</td>
            <td>{{ proposal.originalTotalNet | money: proposal.purchaseOrder?.currency }}</td>
            <td>{{ proposal.proposedTotalNet | money: proposal.purchaseOrder?.currency }}</td>
            <td>
              @if (proposal.totalVariancePercent !== null) {
                <span [class.up]="proposal.totalVariancePercent > 0" [class.down]="proposal.totalVariancePercent < 0">
                  {{ proposal.totalVariancePercent > 0 ? '+' : '' }}{{ proposal.totalVariancePercent | appDecimal: 2 }} %
                </span>
              }
            </td>
            <td>
              <nz-tag [nzColor]="colors[proposal.status]">{{ statusKey(proposal.status) | translate }}</nz-tag>
            </td>
            <td>
              <a nz-button nzSize="small" [nzType]="proposal.status === 'PENDING' ? 'primary' : 'default'" [routerLink]="['/supplier-portal/order-collaboration/proposals', proposal.id]">
                {{ 'COMMON.VIEW' | translate }}
              </a>
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="8" class="empty">{{ 'SUPPLIER_ORDERS.PROPOSAL.NO_PROPOSALS' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
  styles: `
    .filters {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 12px;
    }
    .filters nz-select {
      min-width: 220px;
    }
    .up {
      color: var(--ant-color-error, #cf1322);
    }
    .down {
      color: var(--ant-color-success, #389e0d);
    }
    .empty {
      text-align: center;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class ProposalQueuePageComponent implements OnInit {
  protected readonly store = inject(OrderCollaborationStore);
  protected readonly statuses = PROPOSAL_STATUSES;
  protected readonly colors = PROPOSAL_COLORS;
  protected readonly statusKey = proposalStatusKey;

  /** The queue opens on the proposals waiting for a decision. */
  readonly status = signal<ProposalStatus | null>('PENDING');

  ngOnInit(): void {
    this.load(1);
  }

  setStatus(status: ProposalStatus | null): void {
    this.status.set(status);
    this.load(1);
  }

  load(page: number): void {
    this.store.loadProposals({ status: this.status(), page, perPage: PAGE_SIZE });
  }
}
