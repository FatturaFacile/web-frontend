import { DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { WtsPickingRow } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { WtsPickingStore } from './workshop-tire-shop.stores';
import {
  depositColor,
  feedbackOf,
  pickingTiming,
  T,
  WtsFeedback,
  WtsOutcome,
} from './workshop-tire-shop.util';
import { WtsFeedbackComponent } from './wts-feedback.component';

/** The queue refreshes by itself: the warehouse keeps the page open on a screen. */
export const PICKING_REFRESH_MS = 60_000;

/**
 * Warehouse picking queue: the stored sets that a booking asked for, ordered by the time of the appointment, with the bin to go to, the bay the
 * set is for and how late or how soon the appointment is. The warehouse marks a set prepared when it stands at the bay.
 */
@Component({
  selector: 'app-wts-picking',
  imports: [
    DatePipe,
    RouterLink,
    NzButtonModule,
    NzCardModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
    WtsFeedbackComponent,
  ],
  providers: [WtsPickingStore],
  styleUrl: './workshop-tire-shop.scss',
  template: `
    <app-page-header [title]="'PAGE_TITLE.WTS_PICKING' | translate"></app-page-header>
    <app-wts-feedback [feedback]="feedback()"></app-wts-feedback>

    <nz-card>
      <div class="toolbar">
        <span class="spacer"></span>
        <button nz-button type="button" data-test="picking-refresh" (click)="store.load()">
          {{ T + '.btn.refresh' | translate }}
        </button>
      </div>
      <nz-spin [nzSpinning]="store.loading()">
        <nz-table
          #table
          nzSize="small"
          data-test="picking"
          [nzData]="store.rows()"
          [nzShowPagination]="false"
        >
          <thead>
            <tr>
              <th>{{ T + '.picking.appointment' | translate }}</th>
              <th>{{ T + '.vehicle.plate' | translate }}</th>
              <th>{{ T + '.general.customer' | translate }}</th>
              <th>{{ T + '.deposit.size' | translate }}</th>
              <th>{{ T + '.deposit.bin' | translate }}</th>
              <th>{{ T + '.picking.workOrder' | translate }}</th>
              <th>{{ T + '.picking.bay' | translate }}</th>
              <th>{{ T + '.general.status' | translate }}</th>
              <th>{{ T + '.general.actions' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.deposit_id) {
              <tr [attr.data-test]="'pick-' + row.deposit_code">
                <td>
                  @if (row.appointment_at) {
                    <div>{{ row.appointment_at | date: 'short' }}</div>
                  }
                  @switch (timing(row).kind) {
                    @case ('late') {
                      <nz-tag nzColor="red" data-test="timing-late">{{
                        T + '.picking.late' | translate: { minutes: timing(row).minutes }
                      }}</nz-tag>
                    }
                    @case ('upcoming') {
                      <nz-tag nzColor="blue" data-test="timing-upcoming">{{
                        T + '.picking.minutesUntil' | translate: { minutes: timing(row).minutes }
                      }}</nz-tag>
                    }
                    @default {
                      <nz-tag>{{ T + '.picking.noAppointment' | translate }}</nz-tag>
                    }
                  }
                </td>
                <td>{{ row.license_plate }}</td>
                <td>{{ row.customer_name }}</td>
                <td>
                  {{ T + '.enum.SEASON_TYPE.' + row.season_type | translate }} · {{ row.tire_size }}
                </td>
                <td>
                  <strong>{{ row.bin }}</strong>
                </td>
                <td>
                  @if (row.work_order; as order) {
                    <a [routerLink]="['/workshop-tire-shop/work-orders', order.id]">{{
                      order.order_number
                    }}</a>
                  }
                </td>
                <td>{{ row.work_order?.bay_code }}</td>
                <td>
                  <nz-tag [nzColor]="statusColor(row.status)">{{
                    T + '.enum.DEPOSIT_STATUS.' + row.status | translate
                  }}</nz-tag>
                </td>
                <td class="actions">
                  @if (row.status === 'picking_requested') {
                    <button
                      nz-button
                      nzType="primary"
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'prepare-' + row.deposit_code"
                      (click)="act(store.prepare(row.deposit_id), T + '.message.deposit_prepared')"
                    >
                      {{ T + '.btn.markPrepared' | translate }}
                    </button>
                  }
                  @if (row.status === 'prepared_for_bay') {
                    <button
                      nz-button
                      nzSize="small"
                      type="button"
                      [attr.data-test]="'checkout-' + row.deposit_code"
                      (click)="
                        act(store.checkOut(row.deposit_id), T + '.message.deposit_checked_out')
                      "
                    >
                      {{ T + '.btn.checkOut' | translate }}
                    </button>
                  }
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [attr.data-test]="'return-' + row.deposit_code"
                    (click)="
                      act(store.returnToRack(row.deposit_id), T + '.message.deposit_returned')
                    "
                  >
                    {{ T + '.btn.returnToRack' | translate }}
                  </button>
                </td>
              </tr>
            } @empty {
              <tr>
                <td colspan="9" data-test="picking-empty">
                  {{ T + '.picking.empty' | translate }}
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-spin>
    </nz-card>
  `,
})
export class WtsPickingComponent implements OnInit {
  protected readonly store = inject(WtsPickingStore);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly T = T;
  protected readonly statusColor = depositColor;
  protected readonly feedback = signal<WtsFeedback | null>(null);

  ngOnInit(): void {
    void this.store.load();
    const timer = setInterval(() => void this.store.load(), PICKING_REFRESH_MS);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected timing(row: WtsPickingRow) {
    return pickingTiming(row);
  }

  protected async act(work: Promise<WtsOutcome>, successKey: string): Promise<void> {
    this.feedback.set(feedbackOf(await work, successKey));
  }
}
