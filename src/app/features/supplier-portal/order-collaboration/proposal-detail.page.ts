import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { I18nService } from '@core';
import { isDecidable, ProposalLine } from '@domain/supplier-portal/order-collaboration.models';
import { DateFormatPipe, DecimalFormatPipe, ModalActionsDirective, MoneyPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { PROPOSAL_COLORS, proposalStatusKey } from '../shared/sp-labels';
import { OrderCollaborationStore } from './order-collaboration.store';

function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() === '' ? { required: true } : null;
}

/** One change proposal side by side with the order: current and proposed values per line, variances, approve and reject. */
@Component({
  selector: 'app-proposal-detail-page',
  imports: [
    DateFormatPipe,
    DecimalFormatPipe,
    ModalActionsDirective,
    MoneyPipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzInputModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [OrderCollaborationStore],
  template: `
    <app-page-header [title]="title()" [subtitle]="'SUPPLIER_ORDERS.PAGE_TITLE.PROPOSAL' | translate">
      <a header-actions nz-button routerLink="/supplier-portal/order-collaboration/proposals">{{ 'COMMON.BACK' | translate }}</a>
    </app-page-header>

    @if (!rejectVisible()) {
      <app-sp-problem-alert [problem]="store.error()" prefix="SUPPLIER_ORDERS.ERROR." [upperCase]="true" />
    }

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.proposal(); as proposal) {
        <nz-card class="gap">
          <dl class="facts">
            <dt>{{ 'SUPPLIER_ORDERS.PROPOSAL.SUPPLIER' | translate }}</dt>
            <dd>{{ proposal.supplierName }}</dd>
            <dt>{{ 'COMMON.STATUS' | translate }}</dt>
            <dd>
              <nz-tag [nzColor]="colors[proposal.status]" data-testid="status-tag">{{ statusKey(proposal.status) | translate }}</nz-tag>
            </dd>
            <dt>{{ 'SUPPLIER_ORDERS.PROPOSAL.SUBMITTED_AT' | translate }}</dt>
            <dd>{{ proposal.submittedAt | appDate: 'dateTime' }}</dd>
            <dt>{{ 'SUPPLIER_ORDERS.PROPOSAL.TOTAL_ORIGINAL' | translate }}</dt>
            <dd>{{ proposal.originalTotalNet | money: proposal.purchaseOrder?.currency }}</dd>
            <dt>{{ 'SUPPLIER_ORDERS.PROPOSAL.TOTAL_PROPOSED' | translate }}</dt>
            <dd>
              {{ proposal.proposedTotalNet | money: proposal.purchaseOrder?.currency }}
              @if (proposal.totalVariancePercent !== null) {
                ({{ proposal.totalVariancePercent > 0 ? '+' : '' }}{{ proposal.totalVariancePercent | appDecimal: 2 }} %)
              }
            </dd>
            @if (proposal.headerNote) {
              <dt>{{ 'SUPPLIER_ORDERS.PROPOSAL.HEADER_NOTE' | translate }}</dt>
              <dd>{{ proposal.headerNote }}</dd>
            }
            @if (proposal.decidedAt) {
              <dt>{{ 'SUPPLIER_ORDERS.PROPOSAL.DECIDED_AT' | translate }}</dt>
              <dd>{{ proposal.decidedAt | appDate: 'dateTime' }}</dd>
            }
            @if (proposal.decisionReason) {
              <dt>{{ 'SUPPLIER_ORDERS.PROPOSAL.DECISION_REASON' | translate }}</dt>
              <dd data-testid="decision-reason">{{ proposal.decisionReason }}</dd>
            }
          </dl>
        </nz-card>

        <nz-table #table nzSize="small" [nzData]="proposal.lines" [nzShowPagination]="false" class="gap">
          <thead>
            <tr>
              <th rowspan="2">{{ 'SUPPLIER_ORDERS.WORKSPACE.LINE_NUMBER' | translate }}</th>
              <th rowspan="2">{{ 'SUPPLIER_ORDERS.WORKSPACE.DESCRIPTION' | translate }}</th>
              <th colspan="2">{{ 'SUPPLIER_ORDERS.PROPOSAL.QUANTITY' | translate }}</th>
              <th colspan="2">{{ 'SUPPLIER_ORDERS.PROPOSAL.UNIT_PRICE' | translate }}</th>
              <th colspan="2">{{ 'SUPPLIER_ORDERS.PROPOSAL.DELIVERY_DATE' | translate }}</th>
              <th rowspan="2">{{ 'SUPPLIER_ORDERS.PROPOSAL.LINE_NOTE' | translate }}</th>
            </tr>
            <tr>
              <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.ORIGINAL' | translate }}</th>
              <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.PROPOSED' | translate }}</th>
              <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.ORIGINAL' | translate }}</th>
              <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.PROPOSED' | translate }}</th>
              <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.ORIGINAL' | translate }}</th>
              <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.PROPOSED' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (line of table.data; track line.id) {
              <tr data-testid="proposal-line">
                <td>{{ line.lineNumber }}</td>
                <td>{{ line.description }}</td>
                <td>{{ line.original.quantity | appDecimal: 4 }}</td>
                <td [class.changed]="line.proposed.quantity !== null" data-testid="proposed-quantity">
                  @if (line.proposed.quantity !== null) {
                    {{ line.proposed.quantity | appDecimal: 4 }}
                    <small [class]="variationClass(line.variance.quantityPercent)">{{ percent(line.variance.quantityPercent) }}</small>
                  } @else {
                    <span class="unchanged">-</span>
                  }
                </td>
                <td>{{ line.original.unitPrice | appDecimal: 4 }}</td>
                <td [class.changed]="line.proposed.unitPrice !== null" data-testid="proposed-price">
                  @if (line.proposed.unitPrice !== null) {
                    {{ line.proposed.unitPrice | appDecimal: 4 }}
                    <small [class]="variationClass(line.variance.pricePercent)">{{ percent(line.variance.pricePercent) }}</small>
                  } @else {
                    <span class="unchanged">-</span>
                  }
                </td>
                <td>{{ line.original.deliveryDate | appDate: 'shortDate' }}</td>
                <td [class.changed]="line.proposed.deliveryDate !== null" data-testid="proposed-date">
                  @if (line.proposed.deliveryDate !== null) {
                    {{ line.proposed.deliveryDate | appDate: 'shortDate' }}
                    @if (line.variance.deliveryDays !== null) {
                      <small [class]="variationClass(line.variance.deliveryDays)">{{ days(line) }}</small>
                    }
                  } @else {
                    <span class="unchanged">-</span>
                  }
                </td>
                <td>{{ line.note }}</td>
              </tr>
            }
          </tbody>
        </nz-table>

        @if (decidable()) {
          <nz-alert class="gap" nzType="info" nzShowIcon [nzMessage]="'SUPPLIER_ORDERS.TOOLTIP.APPROVE_APPLIES' | translate" />
          <div class="buttons">
            <button
              nz-button
              nzType="primary"
              type="button"
              nz-popconfirm
              [nzPopconfirmTitle]="'SUPPLIER_ORDERS.TOOLTIP.APPROVE_APPLIES' | translate"
              (nzOnConfirm)="approve()"
              [disabled]="store.saving()"
              data-testid="approve-button"
            >
              {{ 'SUPPLIER_ORDERS.ACTION.APPROVE' | translate }}
            </button>
            <button nz-button nzDanger type="button" (click)="openReject()" [disabled]="store.saving()" data-testid="reject-button">
              {{ 'SUPPLIER_ORDERS.ACTION.REJECT' | translate }}
            </button>
          </div>
        }
      }
    </nz-spin>

    <nz-modal
      appModalActions
      okAction="confirm"
      [nzVisible]="rejectVisible()"
      [nzTitle]="'SUPPLIER_ORDERS.ACTION.REJECT' | translate"
      [nzOkDisabled]="store.saving()"
      (nzOnCancel)="rejectVisible.set(false)"
      (nzOnOk)="reject()"
    >
      <ng-container *nzModalContent>
        <app-sp-problem-alert [problem]="store.error()" prefix="SUPPLIER_ORDERS.ERROR." [upperCase]="true" />
        <label for="reject-reason">{{ 'SUPPLIER_ORDERS.PROPOSAL.REJECT_REASON' | translate }}</label>
        <textarea nz-input id="reject-reason" rows="4" maxlength="1000" [formControl]="reason" data-testid="reject-reason"></textarea>
        @if (reason.touched && reason.invalid) {
          <small class="error" data-testid="reason-required">{{ 'SUPPLIER_ORDERS.VALIDATION.REASON_REQUIRED' | translate }}</small>
        }
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .gap {
      display: block;
      margin-bottom: 16px;
    }
    .facts {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 4px 16px;
      margin: 0;
    }
    dd {
      margin: 0;
    }
    .changed {
      background: var(--ant-color-warning-bg, #fffbe6);
    }
    .unchanged {
      color: var(--ant-color-text-quaternary, #bfbfbf);
    }
    small {
      display: block;
    }
    .worse {
      color: var(--ant-color-error, #cf1322);
    }
    .better {
      color: var(--ant-color-success, #389e0d);
    }
    .buttons {
      display: flex;
      gap: 8px;
    }
    label {
      display: block;
      margin-bottom: 4px;
      font-weight: 600;
    }
    .error {
      color: var(--ant-color-error, #cf1322);
    }
  `,
})
export class ProposalDetailPageComponent {
  protected readonly store = inject(OrderCollaborationStore);
  private readonly params = toSignal(inject(ActivatedRoute).paramMap, { requireSync: true });
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly colors = PROPOSAL_COLORS;
  protected readonly statusKey = proposalStatusKey;

  readonly proposalId = computed(() => this.params().get('id') ?? '');
  readonly rejectVisible = signal(false);
  /** Why the proposal is rejected: required, the supplier is told. */
  readonly reason = this.fb.control('', [Validators.required, notBlank, Validators.maxLength(1000)]);
  readonly decidable = computed(() => {
    const proposal = this.store.proposal();
    return proposal !== null && isDecidable(proposal);
  });
  readonly title = computed(() => this.store.proposal()?.purchaseOrder?.orderNumber ?? this.i18n.translate('SUPPLIER_ORDERS.PAGE_TITLE.PROPOSAL'));

  constructor() {
    effect(() => {
      const id = this.proposalId();
      if (id) {
        untracked(() => this.store.loadProposal(id));
      }
    });
  }

  protected percent(value: number | null): string {
    return value === null ? '' : `${value > 0 ? '+' : ''}${value.toFixed(2)} %`;
  }

  protected days(line: ProposalLine): string {
    const value = line.variance.deliveryDays;
    return value === null ? '' : `${value > 0 ? '+' : ''}${value}`;
  }

  /** A higher price, a larger quantity or a later date costs the buyer more or delays it: shown as the worse direction. */
  protected variationClass(value: number | null): string {
    if (value === null || value === 0) {
      return '';
    }
    return value > 0 ? 'worse' : 'better';
  }

  approve(): void {
    this.store
      .approveProposal(this.proposalId(), null)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.message.success(this.i18n.translate('SUPPLIER_ORDERS.PROPOSAL.APPROVED_OK'));
        }
      });
  }

  openReject(): void {
    this.store.clearError();
    this.reason.reset('');
    this.rejectVisible.set(true);
  }

  /** Rejecting needs a reason: without one nothing is sent. */
  reject(): void {
    this.reason.markAsTouched();
    if (this.reason.invalid) {
      return;
    }
    this.store
      .rejectProposal(this.proposalId(), this.reason.value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        if (ok) {
          this.rejectVisible.set(false);
          this.message.success(this.i18n.translate('SUPPLIER_ORDERS.PROPOSAL.REJECTED_OK'));
        }
      });
  }
}
