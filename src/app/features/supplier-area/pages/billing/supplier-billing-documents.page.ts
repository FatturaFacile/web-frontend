import { Component, inject, OnInit } from '@angular/core';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { DocumentFormat, SelfBillingDocument } from '../../domain/billing.model';
import { BillingStore } from '../../state/rating-billing.stores';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

/**
 * `/supplier-area/self-billing/documents`: invoices (Italy, FatturaPA) and credit notes (Switzerland) the buyer issued on
 * behalf of the supplier, with the PDF and the XML to download.
 */
@Component({
  selector: 'app-supplier-billing-documents-page',
  imports: [NzButtonModule, SupplierTranslatePipe, SupplierStateComponent, SupplierTagComponent],
  providers: [BillingStore],
  template: `
    <h1>{{ 'SELF_BILLING.PAGE_TITLE.PORTAL_DOCUMENTS' | st }}</h1>
    <p class="muted">{{ 'SELF_BILLING.MESSAGE.ISSUED_ON_BEHALF' | st }}</p>

    <app-supplier-state
      [loading]="store.documentsLoading()"
      [error]="store.documentsError()"
      [empty]="store.documents().length === 0"
      emptyKey="SELF_BILLING.MESSAGE.EMPTY_DOCUMENTS"
      (retry)="store.loadDocuments()"
    >
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">{{ 'SELF_BILLING.FIELD.DOCUMENT_NUMBER' | st }}</th>
              <th scope="col">{{ 'SELF_BILLING.FIELD.DOCUMENT_TYPE' | st }}</th>
              <th scope="col">{{ 'SELF_BILLING.FIELD.DOCUMENT_DATE' | st }}</th>
              <th scope="col">{{ 'SELF_BILLING.FIELD.PERIOD_FROM' | st }}</th>
              <th scope="col">{{ 'SELF_BILLING.FIELD.TOTAL_NET' | st }}</th>
              <th scope="col">{{ 'SELF_BILLING.FIELD.TOTAL_TAX' | st }}</th>
              <th scope="col">{{ 'SELF_BILLING.FIELD.TOTAL_GROSS' | st }}</th>
              <th scope="col">{{ 'SELF_BILLING.FIELD.PAYMENT_DUE_DATE' | st }}</th>
              <th scope="col">{{ 'SELF_BILLING.FIELD.SDI_STATUS' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.COLUMN.ACTIONS' | st }}</th>
            </tr>
          </thead>
          <tbody>
            @for (document of store.documents(); track document.id) {
              <tr [attr.data-document]="document.documentNumber">
                <td>
                  <strong>{{ document.documentNumber }}</strong>
                  <div class="muted">{{ document.agreementNumber }}</div>
                </td>
                <td>
                  @if (document.documentType) {
                    {{ 'SELF_BILLING.DOCUMENT_TYPE.' + document.documentType | st }}
                  } @else {
                    {{ 'SELF_BILLING.REGIME.' + document.fiscalRegime | st }}
                  }
                </td>
                <td>{{ fmt.date(document.documentDate) }}</td>
                <td>{{ fmt.date(document.periodFrom) }} - {{ fmt.date(document.periodTo) }}</td>
                <td>{{ fmt.money(document.totalNet, document.currency) }}</td>
                <td>
                  {{ fmt.money(document.totalTax, document.currency) }}
                  @for (vat of document.vatBreakdown; track $index) {
                    <div class="muted">
                      {{ 'SELF_BILLING.FIELD.VAT_RATE' | st }} {{ fmt.number(vat.rate, 2) }} %:
                      {{ fmt.money(vat.taxable, document.currency) }}
                    </div>
                  }
                </td>
                <td>{{ fmt.money(document.totalGross, document.currency) }}</td>
                <td>{{ fmt.date(document.paymentDueDate) }}</td>
                <td>
                  @if (document.sdiStatus) {
                    <app-supplier-tag prefix="SELF_BILLING.SDI_STATUS" [value]="document.sdiStatus" />
                  }
                </td>
                <td class="actions">
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [disabled]="!document.hasPdf"
                    [nzLoading]="store.downloading() === document.id + ':pdf'"
                    (click)="download(document, 'pdf')"
                  >
                    {{ 'SELF_BILLING.ACTION.DOWNLOAD_PDF' | st }}
                  </button>
                  <button
                    nz-button
                    nzSize="small"
                    type="button"
                    [disabled]="!document.hasXml"
                    [nzLoading]="store.downloading() === document.id + ':xml'"
                    (click)="download(document, 'xml')"
                  >
                    {{ 'SELF_BILLING.ACTION.DOWNLOAD_XML' | st }}
                  </button>
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </app-supplier-state>
  `,
  styles: `
    h1 {
      margin-bottom: 8px;
      font-size: 22px;
    }
    .muted {
      color: #595959;
      font-size: 13px;
    }
    .table-wrap {
      overflow-x: auto;
      background: #fff;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 8px;
      text-align: left;
      vertical-align: top;
      border-bottom: 1px solid #f0f0f0;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
  `,
})
export class SupplierBillingDocumentsPageComponent implements OnInit {
  protected readonly store = inject(BillingStore);
  protected readonly fmt = inject(SupplierFormat);
  private readonly message = inject(NzMessageService);

  ngOnInit(): void {
    void this.store.loadDocuments();
  }

  protected async download(document: SelfBillingDocument, format: DocumentFormat): Promise<void> {
    const outcome = await this.store.download(document, format);
    if (!outcome.ok) {
      this.message.error(outcome.message);
    }
  }
}
