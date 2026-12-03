import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzPopconfirmModule } from 'ng-zorro-antd/popconfirm';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTimelineModule } from 'ng-zorro-antd/timeline';
import { EBILL_HUB_TX_STATUSES, EbillHubTransmission, PermissionsService } from '@core';
import { TranslatePipe } from '@shared';
import { PeBadgeComponent, PeFeedbackComponent } from './pagopa-ebill-shared.components';
import { EbillHubStore } from './pagopa-ebill.stores';
import {
  canRedispatch,
  canTriggerFallback,
  feedbackOf,
  PAGOPA_EBILL_MODULE,
  PeFeedback,
} from './pagopa-ebill.util';

/** Monitor of the eBill transmissions: lifecycle badges, the rejection reason, the timeline and the manual re-dispatch or QR-Bill fallback. */
@Component({
  selector: 'app-ebill-transmissions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe,
    FormsModule,
    NzButtonModule,
    NzDescriptionsModule,
    NzEmptyModule,
    NzModalModule,
    NzPopconfirmModule,
    NzSelectModule,
    NzTableModule,
    NzTimelineModule,
    PeBadgeComponent,
    PeFeedbackComponent,
    TranslatePipe,
  ],
  styleUrl: './pagopa-ebill.scss',
  template: `
    <app-pe-feedback [feedback]="feedback()" scope="EBILL_HUB"></app-pe-feedback>
    <div class="toolbar">
      <div class="field">
        <label for="et-biller">{{ 'EBILL_HUB.FIELD.biller' | translate }}</label>
        <nz-select id="et-biller" nzAllowClear data-test="filter-biller" [ngModel]="billerFilter()" (ngModelChange)="setFilter('biller', $event)">
          @for (biller of store.billers(); track biller.id) {
            <nz-option [nzValue]="biller.id" [nzLabel]="biller.biller_name"></nz-option>
          }
        </nz-select>
      </div>
      <div class="field">
        <label for="et-status">{{ 'EBILL_HUB.FIELD.status' | translate }}</label>
        <nz-select id="et-status" nzAllowClear data-test="filter-status" [ngModel]="statusFilter()" (ngModelChange)="setFilter('status', $event)">
          @for (status of statuses; track status) {
            <nz-option [nzValue]="status" [nzLabel]="'EBILL_HUB.V.TX_STATUS.' + status | translate"></nz-option>
          }
        </nz-select>
      </div>
      <span class="spacer"></span>
      @if (canWrite) {
        <button nz-button data-test="sync" [disabled]="store.working()" (click)="sync()">{{ 'EBILL_HUB.BUTTON.sync' | translate }}</button>
      }
    </div>

    <nz-table #table [nzData]="store.transmissions()" [nzShowPagination]="false" nzSize="small" data-test="transmission-table">
      <thead>
        <tr>
          <th>{{ 'EBILL_HUB.FIELD.invoice' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.customer' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.biller' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.status' | translate }}</th>
          <th>{{ 'EBILL_HUB.FIELD.updated' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (row of table.data; track row.id) {
          <tr data-test="transmission-row">
            <td>{{ row.invoice_number }}</td>
            <td>{{ row.customer_name }}</td>
            <td>{{ row.biller_name }}</td>
            <td>
              <app-pe-badge kind="tx" [value]="row.status"></app-pe-badge>
              @if (row.status === 'fallback_triggered' && row.fallback_method) {
                <span class="hint">{{ 'EBILL_HUB.V.FALLBACK.' + row.fallback_method | translate }}</span>
              }
            </td>
            <td>{{ (row.paid_at || row.approved_at || row.delivered_at || row.created_at) | date: 'medium' }}</td>
            <td>
              <div class="row-actions">
                <button nz-button nzSize="small" data-test="inspect" (click)="inspect(row)">{{ 'EBILL_HUB.BUTTON.details' | translate }}</button>
                @if (canWrite && canRedispatch(row)) {
                  <button nz-button nzSize="small" data-test="redispatch" (click)="redispatch(row)">{{ 'EBILL_HUB.BUTTON.redispatch' | translate }}</button>
                }
                @if (canWrite && canFallback(row)) {
                  <button
                    nz-button
                    nzSize="small"
                    nz-popconfirm
                    data-test="fallback"
                    [nzPopconfirmTitle]="'EBILL_HUB.TX.confirmFallback' | translate"
                    (nzOnConfirm)="fallback(row)"
                  >
                    {{ 'EBILL_HUB.BUTTON.fallback' | translate }}
                  </button>
                }
              </div>
            </td>
          </tr>
        } @empty {
          <tr><td colspan="6"><nz-empty [nzNotFoundContent]="'EBILL_HUB.TX.empty' | translate"></nz-empty></td></tr>
        }
      </tbody>
    </nz-table>

    <nz-modal [(nzVisible)]="detailOpen" [nzTitle]="'EBILL_HUB.TX.details' | translate" [nzFooter]="null" [nzWidth]="640" (nzOnCancel)="detailOpen.set(false)">
      <ng-container *nzModalContent>
        @if (selected(); as item) {
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="1" data-test="detail">
            <nz-descriptions-item [nzTitle]="'EBILL_HUB.FIELD.invoice' | translate">{{ item.invoice_number }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'EBILL_HUB.FIELD.transactionId' | translate"><span class="mono">{{ item.transaction_id || '-' }}</span></nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'EBILL_HUB.FIELD.ebillAccount' | translate"><span class="mono">{{ item.ebill_account_id || '-' }}</span></nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'EBILL_HUB.FIELD.status' | translate"><app-pe-badge kind="tx" [value]="item.status"></app-pe-badge></nz-descriptions-item>
            @if (item.status === 'rejected') {
              <nz-descriptions-item [nzTitle]="'EBILL_HUB.TX.rejectionReason' | translate">
                <span data-test="rejection">{{ item.rejection_reason_code }} — {{ item.rejection_reason_text }}</span>
              </nz-descriptions-item>
            }
            @if (item.fallback_executed_at) {
              <nz-descriptions-item [nzTitle]="'EBILL_HUB.TX.fallbackExecuted' | translate">
                {{ item.fallback_executed_at | date: 'medium' }}
                @if (item.fallback_method) {
                  · {{ 'EBILL_HUB.V.FALLBACK.' + item.fallback_method | translate }}
                }
              </nz-descriptions-item>
            }
          </nz-descriptions>
          @if (item.events?.length) {
            <h4 class="section-title">{{ 'EBILL_HUB.TX.timeline' | translate }}</h4>
            <nz-timeline>
              @for (event of item.events; track event.occurred_at + event.event_type) {
                <nz-timeline-item>{{ event.event_type }} · {{ event.occurred_at | date: 'medium' }}</nz-timeline-item>
              }
            </nz-timeline>
          }
        }
      </ng-container>
    </nz-modal>
  `,
})
export class EbillTransmissionsComponent {
  protected readonly store = inject(EbillHubStore);
  protected readonly canWrite = inject(PermissionsService).canWrite(PAGOPA_EBILL_MODULE);
  protected readonly statuses = EBILL_HUB_TX_STATUSES;

  protected readonly feedback = signal<PeFeedback | null>(null);
  protected readonly billerFilter = signal<string | null>(null);
  protected readonly statusFilter = signal<string | null>(null);
  protected readonly selected = signal<EbillHubTransmission | null>(null);
  protected readonly detailOpen = signal(false);

  protected canRedispatch(row: EbillHubTransmission): boolean {
    return canRedispatch(row.status);
  }

  protected canFallback(row: EbillHubTransmission): boolean {
    return canTriggerFallback(row.status);
  }

  protected async setFilter(kind: 'biller' | 'status', value: string | null): Promise<void> {
    (kind === 'biller' ? this.billerFilter : this.statusFilter).set(value);
    await this.store.setTransmissionFilters({
      biller_profile_id: this.billerFilter() ?? undefined,
      status: this.statusFilter() ?? undefined,
    });
  }

  protected inspect(row: EbillHubTransmission): void {
    this.selected.set(row);
    this.detailOpen.set(true);
  }

  protected async redispatch(row: EbillHubTransmission): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.redispatch(row.id), 'EBILL_HUB.FEEDBACK.redispatched'));
  }

  protected async fallback(row: EbillHubTransmission): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.triggerFallback(row.id), 'EBILL_HUB.FEEDBACK.fallbackTriggered'));
  }

  protected async sync(): Promise<void> {
    this.feedback.set(feedbackOf(await this.store.sync(), 'EBILL_HUB.FEEDBACK.synced'));
  }
}
