import { DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { firstValueFrom } from 'rxjs';
import {
  MspCloudSubscription,
  MspPortalApiService,
  MspSeatChangePayload,
  MspSeatEvent,
} from '@core';
import { AppMoneyPipe, TranslatePipe } from '@shared';
import {
  MspSeatChangeFormComponent,
  MspSeatPreviewLoader,
} from '../../msp/components/msp-seat-change-form.component';
import { attempt, feedbackOf, MspFeedback, errorKey, failureOf } from '../../msp/msp.util';

/**
 * `/portal/msp-licenses`: the customer's cloud subscriptions, a seat change request with the pro-rata cost shown before it is sent,
 * and the changes proposed by the provider that wait for the customer's answer.
 */
@Component({
  selector: 'app-portal-msp-licenses',
  imports: [
    AppMoneyPipe,
    DatePipe,
    MspSeatChangeFormComponent,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzSpinModule,
    NzTableModule,
    TranslatePipe,
  ],
  template: `
    <h2>{{ 'MSP.PORTAL.licensesTitle' | translate }}</h2>
    @if (error(); as key) {
      <nz-alert nzType="error" nzShowIcon data-test="portal-error" [nzMessage]="key | translate" />
    }
    @if (feedback(); as f) {
      <nz-alert
        class="gap"
        data-test="portal-feedback"
        nzShowIcon
        [nzType]="f.type"
        [nzMessage]="f.text ?? (f.key | translate: f.params)"
      />
    }

    <nz-spin [nzSpinning]="loading()">
      @if (proposals().length > 0) {
        <nz-card class="gap" [nzTitle]="'MSP.PORTAL.proposalsTitle' | translate">
          @for (event of proposals(); track event.id) {
            <div class="proposal" data-test="portal-proposal">
              <span>
                {{
                  'MSP.PORTAL.proposalLine'
                    | translate
                      : {
                          product: event.product_name ?? '',
                          from: event.quantity_before,
                          to: event.quantity_after,
                          date: (event.effective_date | date: 'mediumDate') ?? '',
                        }
                }}
              </span>
              <span class="actions">
                <button
                  nz-button
                  nzType="primary"
                  nzSize="small"
                  data-test="approve-proposal"
                  (click)="decide(event.id, true)"
                >
                  {{ 'MSP.PORTAL.approve' | translate }}
                </button>
                <button
                  nz-button
                  nzSize="small"
                  data-test="reject-proposal"
                  (click)="decide(event.id, false)"
                >
                  {{ 'MSP.PORTAL.reject' | translate }}
                </button>
              </span>
            </div>
          }
        </nz-card>
      }

      <nz-table #table nzSize="small" [nzData]="subscriptions()" [nzShowPagination]="false">
        <thead>
          <tr>
            <th>{{ 'MSP.PORTAL.product' | translate }}</th>
            <th>{{ 'MSP.PORTAL.quantity' | translate }}</th>
            <th>{{ 'MSP.PORTAL.unitPrice' | translate }}</th>
            <th>{{ 'MSP.PORTAL.nextBilling' | translate }}</th>
            <th>
              <span class="visually-hidden">{{ 'MSP.PORTAL.actions' | translate }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          @for (sub of table.data; track sub.id) {
            <tr data-test="portal-subscription">
              <td>{{ sub.product_name }}</td>
              <td>{{ sub.quantity }} {{ 'MSP.V.license_unit.' + sub.unit | translate }}</td>
              <td>{{ sub.unit_price | appMoney: sub.currency }}</td>
              <td>{{ sub.current_period?.end | date: 'mediumDate' }}</td>
              <td>
                @if (sub.status === 'active') {
                  <button
                    nz-button
                    nzSize="small"
                    data-test="request-change"
                    (click)="startChange(sub)"
                  >
                    {{ 'MSP.PORTAL.requestChange' | translate }}
                  </button>
                }
              </td>
            </tr>
          } @empty {
            @if (!loading()) {
              <tr>
                <td colspan="5" data-test="portal-empty">
                  {{ 'MSP.PORTAL.licensesEmpty' | translate }}
                </td>
              </tr>
            }
          }
        </tbody>
      </nz-table>

      @if (changing(); as sub) {
        <nz-card
          class="gap"
          data-test="seat-card"
          [nzTitle]="'MSP.PORTAL.changeTitle' | translate: { product: sub.product_name }"
        >
          <app-msp-seat-change-form
            [subscription]="sub"
            [loadPreview]="loadPreview"
            [busy]="busy()"
            [feedback]="formFeedback()"
            (submitted)="submit(sub, $event)"
          ></app-msp-seat-change-form>
          <button nz-button (click)="changing.set(null)">
            {{ 'MSP.PORTAL.cancel' | translate }}
          </button>
        </nz-card>
      }
    </nz-spin>
  `,
  styles: `
    .gap {
      display: block;
      margin: 16px 0;
    }
    .proposal {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 0;
    }
    .actions {
      display: inline-flex;
      gap: 8px;
    }
    .visually-hidden {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class PortalMspLicensesComponent implements OnInit {
  private readonly api = inject(MspPortalApiService);

  protected readonly subscriptions = signal<MspCloudSubscription[]>([]);
  protected readonly proposals = signal<MspSeatEvent[]>([]);
  protected readonly changing = signal<MspCloudSubscription | null>(null);
  protected readonly loading = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly feedback = signal<MspFeedback | null>(null);
  protected readonly formFeedback = signal<MspFeedback | null>(null);

  protected readonly loadPreview: MspSeatPreviewLoader = (id, query) =>
    this.api.previewSeatChange(id, query);

  ngOnInit(): void {
    void this.load();
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [subscriptions, proposals] = await Promise.all([
        firstValueFrom(this.api.listSubscriptions()),
        firstValueFrom(this.api.listSeatRequests()),
      ]);
      this.subscriptions.set(subscriptions.data);
      // The endpoint lists the changes proposed by the provider that wait for the customer.
      this.proposals.set(proposals.data.filter((event) => event.status === 'pending_approval'));
    } catch (failure) {
      this.error.set(errorKey(failureOf(failure).code));
    }
    this.loading.set(false);
  }

  protected startChange(subscription: MspCloudSubscription): void {
    this.formFeedback.set(null);
    this.changing.set(subscription);
  }

  protected async submit(
    subscription: MspCloudSubscription,
    payload: MspSeatChangePayload,
  ): Promise<void> {
    this.busy.set(true);
    const outcome = await attempt(async () => {
      await firstValueFrom(
        this.api.requestSeatChange(subscription.id, {
          new_quantity: payload.new_quantity,
          effective_date: payload.effective_date,
          reason: payload.reason ?? null,
        }),
      );
    });
    this.busy.set(false);
    if (outcome.ok) {
      this.changing.set(null);
      this.feedback.set(feedbackOf(outcome, 'MSP.PORTAL.requestSent'));
      await this.load();
    } else {
      this.formFeedback.set(feedbackOf(outcome, 'MSP.PORTAL.requestSent'));
    }
  }

  protected async decide(id: string, approve: boolean): Promise<void> {
    const outcome = await attempt(async () => {
      await firstValueFrom(
        approve ? this.api.approveSeatRequest(id) : this.api.rejectSeatRequest(id),
      );
    });
    this.feedback.set(feedbackOf(outcome, approve ? 'MSP.PORTAL.approved' : 'MSP.PORTAL.rejected'));
    if (outcome.ok) {
      await this.load();
    }
  }
}
