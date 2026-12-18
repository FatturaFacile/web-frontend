import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { InvoiceDocumentKind } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTabsModule } from 'ng-zorro-antd/tabs';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { DOCUMENT_KINDS, SalesDocumentsStore } from './sales-documents.store';

/**
 * Proforma, credit notes and self-invoices of the company in one place, one tab per kind. A self-invoice (TD16-TD23,
 * TD27-TD29) records VAT without opening a receivable, a credit note (TD04) reduces one, a proforma is no tax document.
 */
@Component({
  selector: 'app-sales-documents',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [SalesDocumentsStore],
  imports: [DatePipe, PageHeaderComponent, TranslatePipe, NzAlertModule, NzEmptyModule, NzSpinModule, NzTableModule, NzTabsModule, NzTagModule],
  template: `
    <app-page-header [title]="'SALES_DOCUMENTS.TITLE' | translate" [subtitle]="'SALES_DOCUMENTS.SUBTITLE' | translate"></app-page-header>

    @if (store.error(); as error) {
      <nz-alert class="card" nzType="error" nzShowIcon [nzMessage]="error | translate"></nz-alert>
    }

    <nz-tabs [nzSelectedIndex]="selectedIndex()" (nzSelectedIndexChange)="select($event)">
      @for (kind of kinds; track kind) {
        <nz-tab [nzTitle]="'SALES_DOCUMENTS.KIND.' + kind | translate"></nz-tab>
      }
    </nz-tabs>

    <p class="hint">{{ 'SALES_DOCUMENTS.HINT.' + store.kind() | translate }}</p>

    <nz-spin [nzSpinning]="store.loading()">
      @if (store.rows().length === 0 && !store.loading()) {
        <nz-empty [nzNotFoundContent]="'SALES_DOCUMENTS.EMPTY' | translate"></nz-empty>
      } @else {
        <nz-table
          #table
          nzFrontPagination="false"
          [nzData]="store.rows()"
          [nzTotal]="store.meta()?.total ?? 0"
          [nzPageSize]="store.meta()?.per_page ?? 25"
          [nzPageIndex]="store.meta()?.current_page ?? 1"
          (nzPageIndexChange)="onPageChange($event)"
          nzSize="middle"
        >
          <thead>
            <tr>
              <th>{{ 'SALES_DOCUMENTS.COL_NUMBER' | translate }}</th>
              <th>{{ 'SALES_DOCUMENTS.COL_SDI_TYPE' | translate }}</th>
              <th>{{ 'SALES_DOCUMENTS.COL_DATE' | translate }}</th>
              <th>{{ 'SALES_DOCUMENTS.COL_DUE' | translate }}</th>
              <th>{{ 'SALES_DOCUMENTS.COL_TOTAL' | translate }}</th>
              <th>{{ 'SALES_DOCUMENTS.COL_STATE' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (row of table.data; track row.id) {
              <tr>
                <td>{{ row.invoice_number }}</td>
                <td>
                  @if (row.document_type) {
                    <code>{{ row.document_type }}</code>
                  }
                </td>
                <td>{{ row.date | date: 'dd.MM.yyyy' }}</td>
                <td>{{ row.due_date | date: 'dd.MM.yyyy' }}</td>
                <td>{{ row.total_gross }} {{ row.currency }}</td>
                <td>
                  <nz-tag>{{ row.status }}</nz-tag>
                </td>
              </tr>
            }
          </tbody>
        </nz-table>
      }
    </nz-spin>
  `,
  styles: `
    .hint {
      opacity: 0.7;
      margin: 8px 0 12px;
    }
  `,
})
export class SalesDocumentsComponent implements OnInit {
  protected readonly store = inject(SalesDocumentsStore);
  protected readonly kinds = DOCUMENT_KINDS;

  protected selectedIndex(): number {
    return DOCUMENT_KINDS.indexOf(this.store.kind());
  }

  ngOnInit(): void {
    void this.store.show('proforma');
  }

  protected onPageChange(page: number): void {
    if (page === (this.store.meta()?.current_page ?? 1)) {
      return;
    }
    void this.store.goToPage(page);
  }

  protected select(index: number): void {
    const kind: InvoiceDocumentKind | undefined = DOCUMENT_KINDS[index];
    if (kind) {
      void this.store.show(kind);
    }
  }
}
