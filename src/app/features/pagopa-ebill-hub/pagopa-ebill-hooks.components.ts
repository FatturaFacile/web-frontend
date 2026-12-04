import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { firstValueFrom, Observable } from 'rxjs';
import {
  EbillHubSubscription,
  EbillHubTransmission,
  PagoPaDebtPosition,
  PagoPaEbillApiService,
  PeEnvelope,
} from '@core';
import { TranslatePipe } from '@shared';
import { PeBadgeComponent } from './pagopa-ebill-shared.components';
import { downloadAs, formatNoticeNumber } from './pagopa-ebill.util';

/** Loads a resource that may not exist: a 404 of the API means "none yet", every other failure is surfaced as `failed`. */
async function loadOptional<T>(call: Observable<PeEnvelope<T>>): Promise<{ data: T | null; failed: boolean }> {
  try {
    return { data: (await firstValueFrom(call)).data, failed: false };
  } catch (error) {
    return { data: null, failed: !(error instanceof HttpErrorResponse && error.status === 404) };
  }
}

/** The best state of the subscriptions of a customer: an active one wins, then pending consent, blocked, not subscribed. */
export function bestSubscription(rows: readonly EbillHubSubscription[]): EbillHubSubscription | null {
  const order = ['active', 'pending_consent', 'blocked', 'not_subscribed'];
  return (
    [...rows].sort(
      (a, b) => order.indexOf(a.subscription_status) - order.indexOf(b.subscription_status),
    )[0] ?? null
  );
}

/** PagoPA block of an Italian invoice: IUV, notice number, GPD status and the notice PDF. Shows nothing while the invoice has no debt position. */
@Component({
  selector: 'app-pagopa-invoice-notice',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzButtonModule, PeBadgeComponent, TranslatePipe],
  template: `
    @if (position(); as notice) {
      <div class="pagopa-invoice" data-test="pagopa-invoice">
        <span>IUV <span class="mono" data-test="iuv">{{ notice.iuv }}</span></span>
        <span class="mono" data-test="notice-number">{{ format(notice) }}</span>
        <app-pe-badge kind="gpd" [value]="notice.gpd_sync_status"></app-pe-badge>
        <app-pe-badge kind="payment" [value]="notice.payment_status"></app-pe-badge>
        <button nz-button nzSize="small" data-test="download-notice" [disabled]="busy()" (click)="download(notice)">
          {{ 'PAGOPA.BUTTON.download' | translate }}
        </button>
      </div>
    } @else if (failed()) {
      <span class="hint" data-test="pagopa-failed">{{ 'PAGOPA.HOOK.failed' | translate }}</span>
    }
  `,
  styles: [
    ':host{display:block}.pagopa-invoice{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.mono{font-family:ui-monospace,Menlo,Consolas,monospace}.hint{font-size:12px;opacity:.75}',
  ],
})
export class PagoPaInvoiceNoticeComponent {
  private readonly api = inject(PagoPaEbillApiService);

  readonly invoiceId = input.required<string>();

  protected readonly position = signal<PagoPaDebtPosition | null>(null);
  protected readonly failed = signal(false);
  protected readonly busy = signal(false);

  constructor() {
    effect(() => {
      const id = this.invoiceId();
      void this.load(id);
    });
  }

  private async load(id: string): Promise<void> {
    const result = await loadOptional(this.api.getDebtPositionByInvoice(id));
    this.position.set(result.data);
    this.failed.set(result.failed);
  }

  protected format(notice: PagoPaDebtPosition): string {
    return formatNoticeNumber(notice.notice_number);
  }

  protected async download(notice: PagoPaDebtPosition): Promise<void> {
    this.busy.set(true);
    try {
      downloadAs(await firstValueFrom(this.api.downloadNotice(notice.id)), `avviso-${notice.notice_number}.pdf`, 'application/pdf');
    } catch {
      this.failed.set(true);
    } finally {
      this.busy.set(false);
    }
  }
}

/** eBill hub status of a Swiss invoice: the lifecycle badge of the latest transmission and the QR-Bill fallback, with a link to the monitor. */
@Component({
  selector: 'app-ebill-hub-invoice-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PeBadgeComponent, RouterLink, TranslatePipe],
  template: `
    @if (transmission(); as tx) {
      <div class="ebill-status" data-test="ebill-hub-status">
        <app-pe-badge kind="tx" [value]="tx.status"></app-pe-badge>
        @if (tx.status === 'fallback_triggered' && tx.fallback_method) {
          <span class="hint">{{ 'EBILL_HUB.V.FALLBACK.' + tx.fallback_method | translate }}</span>
        }
        @if (tx.status === 'rejected' && tx.rejection_reason_text) {
          <span class="hint" data-test="rejection">{{ tx.rejection_reason_text }}</span>
        }
        <a routerLink="/fiscal/pagopa-ebill/ebill">{{ 'EBILL_HUB.HOOK.openMonitor' | translate }}</a>
      </div>
    } @else if (failed()) {
      <span class="hint" data-test="ebill-hub-failed">{{ 'EBILL_HUB.HOOK.failed' | translate }}</span>
    }
  `,
  styles: [':host{display:block}.ebill-status{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.hint{font-size:12px;opacity:.75}'],
})
export class EbillHubInvoiceStatusComponent {
  private readonly api = inject(PagoPaEbillApiService);

  readonly invoiceId = input.required<string>();

  protected readonly transmission = signal<EbillHubTransmission | null>(null);
  protected readonly failed = signal(false);

  constructor() {
    effect(() => {
      const id = this.invoiceId();
      void this.load(id);
    });
  }

  private async load(id: string): Promise<void> {
    const result = await loadOptional(this.api.getTransmissionByInvoice(id));
    this.transmission.set(result.data);
    this.failed.set(result.failed);
  }
}

/** Recipient lookup indicator of a customer (registry view): the best SIX Paynet subscription state the hub knows, or "not verified". */
@Component({
  selector: 'app-ebill-hub-recipient-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PeBadgeComponent, TranslatePipe],
  template: `
    <div class="recipient" data-test="ebill-hub-recipient">
      <span>{{ 'EBILL_HUB.HOOK.recipient' | translate }}</span>
      @if (best(); as row) {
        <app-pe-badge kind="subscription" [value]="row.subscription_status"></app-pe-badge>
        @if (row.standing_approval_active) {
          <span class="hint" data-test="standing">{{ 'EBILL_HUB.FIELD.standingApproval' | translate }}</span>
        }
      } @else {
        <span class="hint" data-test="not-verified">{{ 'EBILL_HUB.HOOK.notVerified' | translate }}</span>
      }
    </div>
  `,
  styles: [':host{display:block}.recipient{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.hint{font-size:12px;opacity:.75}'],
})
export class EbillHubRecipientIndicatorComponent {
  private readonly api = inject(PagoPaEbillApiService);

  readonly customerId = input.required<string>();

  protected readonly rows = signal<EbillHubSubscription[]>([]);
  protected readonly best = computed(() => bestSubscription(this.rows()));

  constructor() {
    effect(() => {
      const id = this.customerId();
      void this.load(id);
    });
  }

  private async load(id: string): Promise<void> {
    const result = await loadOptional(this.api.getRecipientsOfCustomer(id));
    this.rows.set(result.data ?? []);
  }
}
