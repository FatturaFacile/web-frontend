import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDescriptionsModule } from 'ng-zorro-antd/descriptions';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { catchError, map, of } from 'rxjs';
import { AuthStore, CatalogApiService, DocumentEmailRecord, I18nService, InvoiceApiService, InvoiceDetailResource, PermissionsService } from '@core';
import { EbillInvoicePanelComponent } from '../../../swiss-ebill/ebill-invoice-panel.component';
import { SWISS_EBILL_MODULE } from '../../../swiss-ebill/swiss-ebill.util';
import {
  EbillHubInvoiceStatusComponent,
  PagoPaInvoiceNoticeComponent,
} from '../../../pagopa-ebill-hub/pagopa-ebill-hooks.components';
import { PAGOPA_EBILL_MODULE } from '../../../pagopa-ebill-hub/pagopa-ebill.util';
import { downloadBlob, IconActionDirective, ModalActionsDirective, MoneyPipe, TranslatePipe, GridExportDirective, GridSortPipe, GridFilterListPipe, GridFilterFnPipe } from '@shared';
import { OmnichannelSendActionComponent } from '../../../omnichannel/components/omnichannel-send-action.component';
import { RecordHistoryTabComponent } from '../../../settings/pages/audit/record-history-tab.component';
import { CrossBorderReadinessComponent } from '../../../customs/cross-border/cross-border-readiness.component';
import { packagingAccess } from '../../../packaging-compliance/packaging.access';
import { PkgInvoicePanelComponent } from '../../../packaging-compliance/packaging-invoice-panel.component';
import { InvoiceOriginDeclarationComponent, isCrossBorderInvoice } from './invoice-origin-declaration.component';
import { EntityDossierComponent } from '../../../dms/dossier/entity-dossier.component';

/**
 * Read-only detail of an invoice: number (assigned by the server), payment term and, for a foreign-currency invoice,
 * the exchange rate with its source and date.
 */
@Component({
  selector: 'app-invoice-detail-modal',
  styleUrl: './invoice-detail-modal.component.scss',
  imports: [
    EntityDossierComponent,
    GridExportDirective,
    GridSortPipe, GridFilterListPipe, GridFilterFnPipe,
    ModalActionsDirective,
    IconActionDirective,
    DatePipe,
    MoneyPipe,
    NzModalModule,
    NzDescriptionsModule,
    NzButtonModule,
    NzTableModule,
    NzTagModule,
    TranslatePipe,
    InvoiceOriginDeclarationComponent,
    PkgInvoicePanelComponent,
    CrossBorderReadinessComponent,
    RecordHistoryTabComponent,
    EbillInvoicePanelComponent,
    EbillHubInvoiceStatusComponent,
    PagoPaInvoiceNoticeComponent,
    OmnichannelSendActionComponent,
  ],
  template: `
    <nz-modal appModalActions
      [nzVisible]="open()"
      [nzTitle]="'SALES.INVOICES.DETAIL.TITLE' | translate"
      nzWidth="860px"
      [nzFooter]="footer"
      (nzOnCancel)="open.set(false)"
    >
      <ng-container *nzModalContent>
        @if (invoice(); as inv) {
          <nz-descriptions nzBordered nzSize="small" [nzColumn]="1">
            <nz-descriptions-item [nzTitle]="'SALES.INVOICES.FORM.NUMBER' | translate">
              <strong>{{ inv.invoice_number }}</strong>
            </nz-descriptions-item>
            <nz-descriptions-item [nzTitle]="'SALES.INVOICES.FORM.CURRENCY' | translate">
              {{ inv.currency }}
            </nz-descriptions-item>
            @if (inv.locale) {
              <nz-descriptions-item [nzTitle]="'document.locale.label' | translate">
                {{ localeLabelKey(inv.locale) | translate }}
              </nz-descriptions-item>
            }
            <nz-descriptions-item [nzTitle]="'SALES.INVOICES.FORM.PAYMENT_TERM' | translate">
              {{ paymentTermLabel() || '-' }}
            </nz-descriptions-item>
            @if (isForeignCurrency()) {
              <nz-descriptions-item [nzTitle]="'SALES.INVOICES.DETAIL.EXCHANGE_RATE' | translate">
                {{ inv.exchange_rate ?? '-' }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'SALES.INVOICES.DETAIL.EXCHANGE_RATE_SOURCE' | translate">
                {{ inv.exchange_rate_source || '-' }}
              </nz-descriptions-item>
              <nz-descriptions-item [nzTitle]="'SALES.INVOICES.DETAIL.EXCHANGE_RATE_DATE' | translate">
                {{ inv.exchange_rate_date ? (inv.exchange_rate_date | date: 'dd.MM.yyyy') : '-' }}
              </nz-descriptions-item>
            }
            <nz-descriptions-item [nzTitle]="'SALES.INVOICES.TOTALS.GROSS' | translate">
              <strong>{{ inv.total | money: inv.currency }}</strong>
            </nz-descriptions-item>
          </nz-descriptions>
          @if (!isForeignCurrency()) {
            <p class="hint">{{ 'SALES.INVOICES.DETAIL.NO_FX_NEEDED' | translate }}</p>
          }
          @if (inv.items?.length) {
            <h4 class="emails-title">{{ 'CUSTOMS_CODES.INVOICE.LINES' | translate }}</h4>
            <nz-table appGridExport #lineTable [nzData]="inv.items ?? []" [nzFrontPagination]="false" nzSize="small">
              <thead>
                <tr>
                  <th>{{ 'SALES.INVOICES.ITEM.DESCRIPTION' | translate }}</th>
                  @if (crossBorder()) {
                    <th>{{ 'CUSTOMS_CODES.PRODUCT.TARIC_CODE' | translate }}</th>
                    <th>{{ 'CUSTOMS_CODES.PRODUCT.COUNTRY' | translate }}</th>
                    <th>{{ 'CUSTOMS_CODES.PRODUCT.ORIGIN_TYPE' | translate }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (line of lineTable.data; track $index) {
                  <tr>
                    <td>{{ line.description }}</td>
                    @if (crossBorder()) {
                      <td>
                        @if (line.taric_code) {
                          <code>{{ line.taric_code }}</code>
                        } @else {
                          -
                        }
                      </td>
                      <td>
                        {{ line.country_of_origin || '-' }}
                        @if (line.made_in_label) {
                          <div class="hint">{{ line.made_in_label }}</div>
                        }
                      </td>
                      <td>
                        @if (line.origin_type) {
                          <nz-tag [nzColor]="line.origin_type === 'preferential' ? 'green' : 'default'">
                            {{ (line.origin_type === 'preferential' ? 'CUSTOMS_CODES.PRODUCT.PREFERENTIAL' : 'CUSTOMS_CODES.PRODUCT.NON_PREFERENTIAL') | translate }}
                          </nz-tag>
                        }
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </nz-table>
          }
          @if (crossBorder()) {
            <app-cross-border-readiness [invoiceId]="inv.id" />
            <app-invoice-origin-declaration [invoice]="inv" />
          }
          @if (showEbill && inv.status !== 'draft') {
            <h4 class="emails-title">{{ 'NAV.SWISS_EBILL' | translate }}</h4>
            <app-ebill-invoice-panel [invoiceId]="inv.id" />
          }
          @if (showPagoPa() && inv.status !== 'draft') {
            <h4 class="emails-title">{{ 'PAGOPA.HOOK.title' | translate }}</h4>
            <app-pagopa-invoice-notice [invoiceId]="inv.id" />
          }
          @if (showEbillHub() && inv.status !== 'draft') {
            <h4 class="emails-title">{{ 'EBILL_HUB.HOOK.title' | translate }}</h4>
            <app-ebill-hub-invoice-status [invoiceId]="inv.id" />
          }
          @if (packaging.canRead) {
            <h4 class="emails-title">{{ 'PKG.UI.invoice_title' | translate }}</h4>
            <app-pkg-invoice-panel [invoiceId]="inv.id" [currency]="inv.currency" [canWrite]="packaging.canWrite" />
          }
          <h4 class="emails-title">{{ 'SALES.INVOICES.DETAIL.EMAILS' | translate }}</h4>
          <nz-table appGridExport #emailTable [nzData]="emails()" [nzFrontPagination]="false" nzSize="small" [nzLoading]="emailsLoading()">
            <thead>
              <tr>
                <th [nzSortFn]="'recipient' | gridSort" [nzFilters]="'recipient' | gridFilterList: emailTable.nzData" [nzFilterFn]="'recipient' | gridFilterFn">{{ 'SALES.INVOICES.DETAIL.EMAIL_RECIPIENT' | translate }}</th>
                <th [nzSortFn]="'status' | gridSort" [nzFilters]="'status' | gridFilterList: emailTable.nzData" [nzFilterFn]="'status' | gridFilterFn">{{ 'SALES.INVOICES.DETAIL.EMAIL_STATUS' | translate }}</th>
                <th>{{ 'SALES.INVOICES.DETAIL.EMAIL_SENT_AT' | translate }}</th>
              </tr>
            </thead>
            <tbody>
              @for (mail of emailTable.data; track mail.id) {
                <tr>
                  <td>{{ mail.recipient }}</td>
                  <td>
                    <nz-tag [nzColor]="mail.status === 'sent' ? 'green' : mail.status === 'failed' ? 'red' : 'default'">
                      {{ mail.status }}
                    </nz-tag>
                    @if (mail.error) {
                      <div class="hint">{{ mail.error }}</div>
                    }
                  </td>
                  <td>{{ mail.sent_at ? (mail.sent_at | date: 'dd.MM.yyyy HH:mm') : '-' }}</td>
                </tr>
              }
            </tbody>
          </nz-table>
          <h4 class="emails-title">{{ 'dmsDossier.title' | translate }}</h4>
          <app-entity-dossier entityType="invoice" [entityId]="inv.id" />
          <app-record-history-tab resourceType="Invoice" [resourceId]="inv.id" />
        }
      </ng-container>
      <ng-template #footer>
        @if (canPrintItalianTranslation()) {
          <button nz-button type="button" data-testid="print-italian-translation" (click)="printItalianTranslation()">
            {{ 'document.translation.print_italian' | translate }}
          </button>
        }
        <button nz-button appIconAction="close" nzType="primary" type="button" (click)="open.set(false)"></button>
      </ng-template>
    </nz-modal>
  `,
})
export class InvoiceDetailModalComponent {
  private readonly authStore = inject(AuthStore);
  private readonly catalogApi = inject(CatalogApiService);
  private readonly invoiceApi = inject(InvoiceApiService);
  private readonly message = inject(NzMessageService);
  private readonly i18n = inject(I18nService);
  /** The eBill block shows to members who may read the Swiss eBill module. */
  protected readonly showEbill = inject(PermissionsService).canRead(SWISS_EBILL_MODULE);
  /** The environmental contributions and deposits panel (Mod 151) shows to the roles with access to the packaging module. */
  protected readonly packaging = packagingAccess();

  private readonly canReadHub = inject(PermissionsService).canRead(PAGOPA_EBILL_MODULE);
  /** The PagoPA notice belongs to the Italian jurisdiction, the eBill hub status to the Swiss one. */
  protected readonly showPagoPa = computed(() => this.canReadHub && this.authStore.activeJurisdiction() === 'IT');
  protected readonly showEbillHub = computed(() => this.canReadHub && this.authStore.activeJurisdiction() === 'CH');

  readonly open = model(false);
  readonly invoice = input<InvoiceDetailResource | null>(null);

  /** E-mails sent for the invoice, loaded when the modal opens. */
  protected readonly emails = signal<DocumentEmailRecord[]>([]);
  protected readonly emailsLoading = signal(false);

  constructor() {
    effect(() => {
      const id = this.open() ? this.invoice()?.id : null;
      untracked(() => this.loadEmails(id ?? null));
    });
  }

  private loadEmails(id: string | null): void {
    this.emails.set([]);
    if (!id) {
      return;
    }
    this.emailsLoading.set(true);
    this.invoiceApi.getDocumentEmails('invoice', id).subscribe({
      next: (res) => {
        this.emails.set(res.data);
        this.emailsLoading.set(false);
      },
      error: () => this.emailsLoading.set(false),
    });
  }

  private readonly paymentTerms = toSignal(
    this.catalogApi.getPaymentTerms().pipe(
      map((res) => res.data),
      catchError(() => of([])),
    ),
    { initialValue: [] },
  );

  /** Customs data (TARIC code, origin) and the origin declaration are shown when the customer is in another country. */
  protected readonly crossBorder = computed(() => isCrossBorderInvoice(this.invoice()));

  /** A foreign-currency invoice carries the server-assigned rate against the accounting currency. */
  protected readonly isForeignCurrency = computed(() => {
    const inv = this.invoice();
    return !!inv && inv.currency !== this.authStore.activeCurrency();
  });

  protected readonly paymentTermLabel = computed(() => {
    const id = this.invoice()?.payment_term_id;
    const term = this.paymentTerms().find((t) => t.id === id);
    return term ? `${term.code} - ${term.name}` : '';
  });

  /**
   * "Stampa traduzione italiana": an Italian company must be able to print the Italian translation of an issued invoice
   * written in another language (Art. 21 DPR 633/72), so the action shows for those invoices only.
   */
  protected readonly canPrintItalianTranslation = computed(() => {
    const inv = this.invoice();
    return (
      !!inv?.locale &&
      inv.status !== 'draft' &&
      !inv.locale.toLowerCase().startsWith('it') &&
      this.authStore.activeJurisdiction() === 'IT'
    );
  });

  protected localeLabelKey(locale: string): string {
    return `common.locale.${locale.replace('-', '_')}`;
  }

  protected printItalianTranslation(): void {
    const inv = this.invoice();
    if (!inv) {
      return;
    }
    this.invoiceApi.downloadItalianTranslation(inv.id).subscribe({
      next: (blob) => downloadBlob(blob, `${inv.invoice_number}-it.pdf`),
      error: () => this.message.error(this.i18n.translate('document.translation.print_failed')),
    });
  }
}
