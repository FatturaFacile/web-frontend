import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { GoodsReceipt } from '@domain/goods-receiving/goods-receiving.models';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { GrToleranceBadgeComponent } from './gr-tolerance-badge.component';

/**
 * Banner of a receipt waiting for the buyer, with the modal where the buyer sees the variance of every blocked line and
 * approves or rejects it with a mandatory justification. The buttons follow the abilities of the receipt.
 */
@Component({
  selector: 'app-gr-tolerance-approval',
  imports: [
    FormsModule,
    GrToleranceBadgeComponent,
    NzAlertModule,
    NzButtonModule,
    NzInputModule,
    NzModalModule,
    NzTableModule,
    TranslatePipe,
  ],
  template: `
    @if (pending()) {
      <nz-alert
        class="banner"
        nzType="warning"
        nzShowIcon
        [nzMessage]="'GR.APPROVAL.BANNER_TITLE' | translate"
        [nzDescription]="description"
        data-testid="tolerance-banner"
      />
      <ng-template #description>
        <p>{{ 'GR.APPROVAL.BANNER_TEXT' | translate }}</p>
        @if (canDecide()) {
          <button nz-button nzType="primary" type="button" (click)="openModal()" data-testid="open-approval">
            {{ 'GR.APPROVAL.REVIEW' | translate }}
          </button>
        } @else {
          <small>{{ 'GR.APPROVAL.WAITING_BUYER' | translate }}</small>
        }
      </ng-template>
    }
    @if (receipt().tolerance_decision === 'rejected' && receipt().status === 'draft') {
      <nz-alert class="banner" nzType="error" nzShowIcon [nzMessage]="'GR.APPROVAL.REJECTED_BANNER' | translate" />
    }
    @if (receipt().tolerance_decision === 'approved' && receipt().status === 'draft') {
      <nz-alert
        class="banner"
        nzType="success"
        nzShowIcon
        [nzMessage]="'GR.APPROVAL.APPROVED_BANNER' | translate"
        [nzDescription]="receipt().tolerance_approval_notes"
      />
    }

    <nz-modal
      [nzVisible]="open()"
      [nzTitle]="'GR.APPROVAL.MODAL_TITLE' | translate"
      [nzFooter]="footer"
      [nzWidth]="720"
      (nzOnCancel)="open.set(false)"
    >
      <ng-container *nzModalContent>
        <nz-table #table nzSize="small" [nzData]="receipt().tolerance_warnings" [nzShowPagination]="false">
          <thead>
            <tr>
              <th>{{ 'GR.COL.LINE' | translate }}</th>
              <th>{{ 'GR.COL.TOLERANCE' | translate }}</th>
              <th class="num">{{ 'GR.APPROVAL.VARIANCE' | translate }}</th>
              <th class="num">{{ 'GR.APPROVAL.ALLOWED' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (warning of table.data; track warning.purchase_order_line_id) {
              <tr data-testid="warning-row">
                <td>{{ warning.line_number }}</td>
                <td><app-gr-tolerance-badge [status]="warning.status" /></td>
                <td class="num">{{ warning.variance_pct }}%</td>
                <td class="num">{{ warning.allowed_pct }}%</td>
              </tr>
            }
          </tbody>
        </nz-table>
        <label for="gr-approval-notes" class="notes-label">{{ 'GR.APPROVAL.JUSTIFICATION' | translate }}</label>
        <textarea
          nz-input
          id="gr-approval-notes"
          rows="3"
          [ngModel]="notes()"
          (ngModelChange)="notes.set($event)"
          [placeholder]="'GR.APPROVAL.JUSTIFICATION_PLACEHOLDER' | translate"
          data-testid="approval-notes"
        ></textarea>
      </ng-container>
    </nz-modal>
    <ng-template #footer>
      <button nz-button type="button" (click)="open.set(false)">{{ 'GR.ACTION.CLOSE' | translate }}</button>
      @if (receipt().abilities.reject_tolerance) {
        <button
          nz-button
          nzDanger
          type="button"
          [disabled]="!hasNotes() || saving()"
          (click)="decide('reject')"
          data-testid="reject-tolerance"
        >
          {{ 'GR.APPROVAL.REJECT' | translate }}
        </button>
      }
      @if (receipt().abilities.approve_tolerance) {
        <button
          nz-button
          nzType="primary"
          type="button"
          [disabled]="!hasNotes() || saving()"
          (click)="decide('approve')"
          data-testid="approve-tolerance"
        >
          {{ 'GR.APPROVAL.APPROVE' | translate }}
        </button>
      }
    </ng-template>
  `,
  styles: `
    .banner {
      display: block;
      margin-bottom: 16px;
    }
    .notes-label {
      display: block;
      margin: 16px 0 4px;
    }
    .num {
      text-align: end;
    }
  `,
})
export class GrToleranceApprovalComponent {
  readonly receipt = input.required<GoodsReceipt>();
  readonly saving = input(false);
  /** The buyer approves with the justification. */
  readonly approved = output<string>();
  /** The buyer rejects with the justification. */
  readonly rejected = output<string>();

  protected readonly open = signal(false);
  protected readonly notes = signal('');

  protected readonly pending = computed(() => this.receipt().status === 'pending_tolerance_approval');
  protected readonly canDecide = computed(
    () => this.receipt().abilities.approve_tolerance || this.receipt().abilities.reject_tolerance,
  );
  protected readonly hasNotes = computed(() => this.notes().trim() !== '');

  openModal(): void {
    this.notes.set('');
    this.open.set(true);
  }

  decide(decision: 'approve' | 'reject'): void {
    const text = this.notes().trim();
    if (text === '') {
      return;
    }
    this.open.set(false);
    if (decision === 'approve') {
      this.approved.emit(text);
    } else {
      this.rejected.emit(text);
    }
  }
}
