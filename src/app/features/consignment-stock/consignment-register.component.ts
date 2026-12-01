import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzSpinModule } from 'ng-zorro-antd/spin';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import {
  CONSIGNMENT_INTRASTAT_SECTIONS,
  CONSIGNMENT_MOVEMENT_TYPES,
  ConsignmentIntrastatSection,
  ConsignmentMovementType,
} from '@core';
import { downloadBlob, PageHeaderComponent, TranslatePipe } from '@shared';
import { ConsignmentPartnerSelectComponent } from './consignment-selects.component';
import { ConsignmentRegisterStore } from './consignment-stock.stores';
import { activeFilters, isoDate } from './consignment-stock.util';

/**
 * Official register of the goods held by third parties and for third parties (Art. 50 DL 331/93): entry number, partner with VAT number and country, DDT,
 * quantities loaded / unloaded / returned, the invoice that closed the movement and the INTRASTAT section (1-sexies / 2-quinquies) of cross border ones.
 */
@Component({
  selector: 'app-consignment-register',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ConsignmentPartnerSelectComponent,
    DecimalPipe,
    FormsModule,
    NzAlertModule,
    NzButtonModule,
    NzDatePickerModule,
    NzSelectModule,
    NzSpinModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    TranslatePipe,
  ],
  providers: [ConsignmentRegisterStore],
  styleUrl: './consignment-stock.scss',
  template: `
    <app-page-header
      [title]="'PAGE_TITLE.CONSIGNMENT_REGISTER' | translate"
      [subtitle]="'CONSIGNMENT.UI.register_hint' | translate"
    >
      <button nz-button type="button" header-actions data-test="export-csv" (click)="export('csv')">
        {{ 'CONSIGNMENT.UI.export_csv' | translate }}
      </button>
      <button nz-button type="button" header-actions data-test="export-pdf" (click)="export('pdf')">
        {{ 'CONSIGNMENT.UI.export_pdf' | translate }}
      </button>
    </app-page-header>

    @if (exportError(); as failure) {
      <nz-alert
        class="feedback"
        data-test="export-error"
        nzType="error"
        nzShowIcon
        nzCloseable
        [nzMessage]="failure.text ?? ('CONSIGNMENT.UI.save_error' | translate)"
        (nzOnClose)="exportError.set(null)"
      ></nz-alert>
    }
    @if (store.error(); as error) {
      <nz-alert
        class="feedback"
        data-test="load-error"
        nzType="error"
        nzShowIcon
        [nzMessage]="error.detail ?? ('CONSIGNMENT.UI.load_error' | translate)"
      ></nz-alert>
    }

    <div class="toolbar">
      <label class="field">
        <span>{{ 'CONSIGNMENT.UI.from' | translate }}</span>
        <nz-date-picker data-test="filter-from" [(ngModel)]="from"></nz-date-picker>
      </label>
      <label class="field">
        <span>{{ 'CONSIGNMENT.UI.to' | translate }}</span>
        <nz-date-picker data-test="filter-to" [(ngModel)]="to"></nz-date-picker>
      </label>
      <div class="field">
        <span>{{ 'CONSIGNMENT.UI.col_partner' | translate }}</span>
        <app-consignment-partner-select testId="filter-partner" [(value)]="partnerId" />
      </div>
      <label class="field">
        <span>{{ 'CONSIGNMENT.UI.f_movement' | translate }}</span>
        <nz-select nzAllowClear data-test="filter-movement" [(ngModel)]="movement">
          @for (value of movements; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'CONSIGNMENT.V.MOVEMENT.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <label class="field">
        <span>{{ 'CONSIGNMENT.UI.f_intrastat' | translate }}</span>
        <nz-select nzAllowClear data-test="filter-intrastat" [(ngModel)]="intrastat">
          @for (value of sections; track value) {
            <nz-option
              [nzValue]="value"
              [nzLabel]="'CONSIGNMENT.V.INTRASTAT.' + value | translate"
            ></nz-option>
          }
        </nz-select>
      </label>
      <button nz-button type="button" data-test="apply" (click)="reload(1)">
        {{ 'CONSIGNMENT.UI.search' | translate }}
      </button>
    </div>

    <nz-spin [nzSpinning]="store.loading()">
      <nz-table
        nzSize="small"
        data-test="register-table"
        [nzData]="store.items()"
        [nzFrontPagination]="false"
        [nzScroll]="{ x: '1400px' }"
        [nzTotal]="store.meta()?.total ?? store.items().length"
        [nzPageIndex]="store.meta()?.current_page ?? 1"
        [nzPageSize]="store.meta()?.per_page ?? 25"
        [nzNoResult]="'CONSIGNMENT.UI.empty' | translate"
        (nzPageIndexChange)="reload($event)"
      >
        <thead>
          <tr>
            <th>{{ 'CONSIGNMENT.UI.col_entry_number' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_entry_date' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_movement' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_partner' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_vat' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_country' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_ddt' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_product' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_batch' | translate }}</th>
            <th class="num">{{ 'CONSIGNMENT.UI.col_loaded' | translate }}</th>
            <th class="num">{{ 'CONSIGNMENT.UI.col_unloaded' | translate }}</th>
            <th class="num">{{ 'CONSIGNMENT.UI.col_returned' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_invoice' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_intrastat' | translate }}</th>
            <th>{{ 'CONSIGNMENT.UI.col_fiscal_note' | translate }}</th>
          </tr>
        </thead>
        <tbody>
          @for (entry of store.items(); track entry.id) {
            <tr>
              <td>{{ entry.entry_number }}</td>
              <td>{{ entry.entry_date }}</td>
              <td>{{ 'CONSIGNMENT.V.MOVEMENT.' + entry.movement_type | translate }}</td>
              <td>{{ entry.partner_name }}</td>
              <td>{{ entry.partner_vat_number ?? '' }}</td>
              <td>{{ entry.partner_country ?? '' }}</td>
              <td>
                {{ entry.ddt_number ?? '' }}{{ entry.ddt_date ? ' · ' + entry.ddt_date : '' }}
              </td>
              <td>{{ entry.sku }} — {{ entry.product_name }}</td>
              <td>{{ entry.batch_or_serial_number ?? '' }}</td>
              <td class="num">{{ entry.quantity_loaded | number: '1.0-3' }}</td>
              <td class="num">{{ entry.quantity_unloaded | number: '1.0-3' }}</td>
              <td class="num">{{ entry.quantity_returned | number: '1.0-3' }}</td>
              <td>{{ entry.invoice_reference ?? '' }}</td>
              <td>
                @if (entry.intrastat_section; as section) {
                  <nz-tag nzColor="blue" data-test="intrastat-tag">
                    {{ 'CONSIGNMENT.V.INTRASTAT.' + section | translate }}
                  </nz-tag>
                }
              </td>
              <td>{{ entry.fiscal_note ?? '' }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </nz-spin>
    <p class="hint" data-test="legal-note">
      {{ 'CONSIGNMENT.UI.register_legal_note' | translate }}
    </p>
  `,
})
export class ConsignmentRegisterComponent implements OnInit {
  protected readonly store = inject(ConsignmentRegisterStore);

  protected readonly movements = CONSIGNMENT_MOVEMENT_TYPES;
  protected readonly sections = CONSIGNMENT_INTRASTAT_SECTIONS;

  protected from: Date | null = null;
  protected to: Date | null = null;
  protected readonly partnerId = signal<string | null>(null);
  protected movement: ConsignmentMovementType | null = null;
  protected intrastat: ConsignmentIntrastatSection | null = null;
  protected readonly exportError = signal<{ text: string | null } | null>(null);

  ngOnInit(): void {
    void this.reload(1);
  }

  protected reload(page = 1): Promise<void> {
    return this.store.load(
      activeFilters({
        from: this.from ? isoDate(this.from) : undefined,
        to: this.to ? isoDate(this.to) : undefined,
        partner_id: this.partnerId() ?? undefined,
        movement_type: this.movement ?? undefined,
        intrastat_section: this.intrastat ?? undefined,
        page,
      }),
    );
  }

  protected async export(format: 'csv' | 'pdf'): Promise<void> {
    const outcome = await this.store.export(format);
    if (outcome.value !== null) {
      downloadBlob(outcome.value, `consignment-register.${format}`);
      this.exportError.set(null);
    } else {
      this.exportError.set({ text: outcome.problem?.detail ?? null });
    }
  }
}
