import { DatePipe } from '@angular/common';
import { Component, inject, input, output } from '@angular/core';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzDrawerModule } from 'ng-zorro-antd/drawer';
import { NzTableModule } from 'ng-zorro-antd/table';
import { MspApiService, MspCloudSubscription, MspSeatChangePayload, MspSeatEvent } from '@core';
import { AppMoneyPipe, TranslatePipe } from '@shared';
import {
  MspSeatChangeFormComponent,
  MspSeatPreviewLoader,
} from './components/msp-seat-change-form.component';
import { MspTagComponent } from './components/msp-tag.component';
import { MspFeedback } from './msp.util';

/** Detail of a subscription: its figures, the history of the seat events and the form of a seat / GB change with the live cost. */
@Component({
  selector: 'app-msp-subscription-drawer',
  imports: [
    AppMoneyPipe,
    DatePipe,
    MspSeatChangeFormComponent,
    MspTagComponent,
    NzDescriptionsModule,
    NzDrawerModule,
    NzTableModule,
    TranslatePipe,
  ],
  styleUrl: './msp.scss',
  template: `
    <nz-drawer
      nzPlacement="right"
      [nzWidth]="680"
      [nzVisible]="subscription() !== null"
      [nzTitle]="subscription()?.product_name ?? ''"
      (nzOnClose)="closed.emit()"
    >
      <ng-container *nzDrawerContent>
        @if (subscription(); as sub) {
          <nz-descriptions nzSize="small" [nzColumn]="{ xs: 1, sm: 2 }">
            <nz-descriptions-item [nzTitle]="'MSP.UI.column.customer' | translate">{{
              sub.customer_name
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.cloud.vendor' | translate">{{
              'MSP.V.cloud_vendor.' + sub.vendor | translate
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.cloud.quantity' | translate">{{
              sub.quantity
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.cloud.unitPrice' | translate">{{
              sub.unit_price | appMoney: sub.currency
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.cloud.monthlyEquivalent' | translate">{{
              sub.monthly_equivalent | appMoney: sub.currency
            }}</nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'MSP.UI.cloud.currentPeriod' | translate">
              @if (sub.current_period; as period) {
                {{ period.start | date: 'mediumDate' }} – {{ period.end | date: 'mediumDate' }}
              } @else {
                –
              }
            </nz-descriptions-item>
          </nz-descriptions>

          @if (sub.status === 'active') {
            <h4 class="section-title">{{ 'MSP.UI.seats.changeTitle' | translate }}</h4>
            <app-msp-seat-change-form
              [subscription]="sub"
              [loadPreview]="loadPreview"
              [showApproval]="true"
              [busy]="busy()"
              [feedback]="feedback()"
              (submitted)="changed.emit($event)"
            ></app-msp-seat-change-form>
          }

          <h4 class="section-title">{{ 'MSP.UI.seats.history' | translate }}</h4>
          <nz-table #events nzSize="small" [nzData]="history()" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'MSP.UI.seats.effectiveDate' | translate }}</th>
                <th>{{ 'MSP.UI.column.type' | translate }}</th>
                <th class="right">{{ 'MSP.UI.seats.change' | translate }}</th>
                <th class="right">{{ 'MSP.UI.seats.prorata' | translate }}</th>
                <th>{{ 'MSP.UI.column.status' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (event of events.data; track event.id) {
                <tr data-test="seat-event-row">
                  <td>{{ event.effective_date | date: 'mediumDate' }}</td>
                  <td>{{ 'MSP.V.seat_event_type.' + event.event_type | translate }}</td>
                  <td class="right">{{ event.quantity_before }} → {{ event.quantity_after }}</td>
                  <td class="right">{{ event.prorata_amount | appMoney: sub.currency }}</td>
                  <td>
                    <app-msp-tag
                      enumName="seat_event_status"
                      [value]="event.status"
                      [color]="statusColor(event)"
                    ></app-msp-tag>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="hint">{{ 'MSP.UI.seats.historyEmpty' | translate }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
        }
      </ng-container>
    </nz-drawer>
  `,
})
export class MspSubscriptionDrawerComponent {
  private readonly api = inject(MspApiService);

  readonly subscription = input<MspCloudSubscription | null>(null);
  readonly history = input<MspSeatEvent[]>([]);
  readonly busy = input(false);
  readonly feedback = input<MspFeedback | null>(null);
  readonly changed = output<MspSeatChangePayload>();
  readonly closed = output<void>();

  protected readonly loadPreview: MspSeatPreviewLoader = (id, query) =>
    this.api.previewSeatChange(id, query);

  protected statusColor(event: MspSeatEvent): string {
    switch (event.status) {
      case 'applied':
        return 'green';
      case 'rejected':
        return 'red';
      default:
        return 'orange';
    }
  }
}
