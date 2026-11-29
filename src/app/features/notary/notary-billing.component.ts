import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { NtBillingDocument, NtBillingKind } from '@core';
import { TranslatePipe } from '@shared';
import { NotaryDossierStore } from './notary.stores';
import { feedbackOf, NtFeedback, toNumber } from './notary.util';

/** Channel label key of a billing document: FatturaPA in Italy, QR-bill in Switzerland. */
export function channelKey(channel: string): string {
  return channel === 'qr_bill' ? 'NOTARY.UI.billing.channelQrBill' : 'NOTARY.UI.billing.channelFatturaPa';
}

/** Whether a line is an anticipated expense ex art. 15 D.P.R. 633/72 (VAT nature N1) rather than a taxable professional line. */
export function isAnticipated(line: { vat_nature: string | null }): boolean {
  return line.vat_nature === 'N1';
}

/** Quote (preventivo) and invoice (parcella art. 15, FatturaPA / QR-bill) of the dossier. */
@Component({
  selector: 'app-notary-billing',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CurrencyPipe,
    DatePipe,
    NzAlertModule,
    NzButtonModule,
    NzCardModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
  ],
  styleUrl: './notary.scss',
  template: `
    <nz-card [nzTitle]="'NOTARY.UI.billing.title' | translate">
      @if (feedback(); as message) {
        <nz-alert
          class="feedback"
          data-test="billing-feedback"
          [nzType]="message.type"
          nzShowIcon
          [nzMessage]="message.text ?? (message.key | translate)"
        ></nz-alert>
      }
      @if (store.dossier(); as dossier) {
        @if (!dossier.client_contact_id) {
          <nz-alert
            class="feedback"
            data-test="client-missing"
            nzType="info"
            nzShowIcon
            [nzMessage]="'NOTARY.UI.billing.clientMissing' | translate"
          ></nz-alert>
        }
      }
      <div class="row-actions">
        <button
          nz-button
          data-test="create-quote"
          [nzLoading]="store.busy()"
          (click)="create('quote')"
        >
          {{ 'NOTARY.UI.billing.createQuote' | translate }}
        </button>
        <button
          nz-button
          nzType="primary"
          data-test="create-invoice"
          [nzLoading]="store.busy()"
          [disabled]="!canInvoice()"
          (click)="create('invoice')"
        >
          {{ 'NOTARY.UI.billing.createInvoice' | translate }}
        </button>
      </div>

      @for (document of documents(); track document.id) {
        <nz-card
          class="bill"
          nzSize="small"
          data-test="billing-document"
          [nzTitle]="('NOTARY.V.' + document.kind | translate) + ' · ' + (document.created_at | date: 'short')"
          [nzExtra]="channel"
        >
          <ng-template #channel>
            <nz-tag>{{ channelOf(document) | translate }}</nz-tag>
            @if (document.invoice_id) {
              <nz-tag nzColor="green" data-test="invoice-tag">{{
                'NOTARY.UI.billing.invoiced' | translate
              }}</nz-tag>
            }
          </ng-template>
          <nz-table nzSize="small" [nzData]="document.lines" [nzShowPagination]="false">
            <thead>
              <tr>
                <th>{{ 'NOTARY.UI.field.description' | translate }}</th>
                <th>{{ 'NOTARY.UI.billing.vat' | translate }}</th>
                <th class="amount">{{ 'NOTARY.UI.mui.amount' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (line of document.lines; track line.code) {
                <tr data-test="bill-line">
                  <td>{{ line.description }}</td>
                  <td>
                    @if (anticipated(line)) {
                      <nz-tag nzColor="blue">N1 · {{ 'NOTARY.UI.billing.art15' | translate }}</nz-tag>
                    } @else {
                      {{ line.tax_rate }} %
                    }
                  </td>
                  <td class="amount">{{ line.amount | currency: document.currency }}</td>
                </tr>
              }
              <tr>
                <td colspan="2">{{ 'NOTARY.UI.billing.anticipatedTotal' | translate }}</td>
                <td class="amount">{{ number(document.anticipated_total) | currency: document.currency }}</td>
              </tr>
              <tr>
                <td colspan="2">{{ 'NOTARY.UI.billing.taxableTotal' | translate }}</td>
                <td class="amount">{{ number(document.taxable_total) | currency: document.currency }}</td>
              </tr>
              <tr>
                <td colspan="2">{{ 'NOTARY.UI.simulator.vat' | translate }}</td>
                <td class="amount">{{ number(document.vat_total) | currency: document.currency }}</td>
              </tr>
              <tr class="total-row" data-test="bill-gross">
                <td colspan="2">{{ 'NOTARY.UI.simulator.grandTotal' | translate }}</td>
                <td class="amount">{{ number(document.gross_total) | currency: document.currency }}</td>
              </tr>
              @if (number(document.withholding_total) > 0) {
                <tr data-test="bill-withholding">
                  <td colspan="2">{{ 'NOTARY.UI.simulator.withholding' | translate }}</td>
                  <td class="amount">
                    −{{ number(document.withholding_total) | currency: document.currency }}
                  </td>
                </tr>
                <tr class="total-row">
                  <td colspan="2">{{ 'NOTARY.UI.simulator.payable' | translate }}</td>
                  <td class="amount">
                    {{ number(document.payable_total) | currency: document.currency }}
                  </td>
                </tr>
              }
            </tbody>
          </nz-table>
        </nz-card>
      } @empty {
        <p class="hint" data-test="no-documents">{{ 'NOTARY.UI.empty.billing' | translate }}</p>
      }
    </nz-card>
  `,
})
export class NotaryBillingComponent {
  protected readonly store = inject(NotaryDossierStore);

  protected readonly feedback = signal<NtFeedback | null>(null);
  protected readonly documents = computed(() => this.store.dossier()?.billing_documents ?? []);
  protected readonly canInvoice = computed(() => {
    const dossier = this.store.dossier();
    return (
      !!dossier &&
      this.store.stipulated() &&
      !!dossier.client_contact_id &&
      !dossier.billing_documents.some((document) => document.kind === 'invoice')
    );
  });

  protected anticipated(line: { vat_nature: string | null }): boolean {
    return isAnticipated(line);
  }

  protected channelOf(document: NtBillingDocument): string {
    return channelKey(document.channel);
  }

  protected number(value: string): number {
    return toNumber(value);
  }

  protected async create(kind: NtBillingKind): Promise<void> {
    const outcome = await this.store.createBilling(kind);
    this.feedback.set(
      feedbackOf(outcome, kind === 'quote' ? 'NOTARY.UI.msg.quoteCreated' : 'NOTARY.UI.msg.invoiceCreated'),
    );
  }
}
