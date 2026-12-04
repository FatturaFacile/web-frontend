import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzCardModule } from 'ng-zorro-antd/card';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { TmsFreightInvoice, TransportationExtraApiService } from '@core';
import { PageHeaderComponent, TranslatePipe } from '@shared';

/** One carrier invoice with its audited lines: amount variance, billed against chargeable weight, and the purchase order and delivery note links. */
@Component({
  selector: 'app-tms-invoice-detail',
  styleUrl: './transportation.scss',
  imports: [RouterLink, PageHeaderComponent, TranslatePipe, NzButtonModule, NzCardModule, NzEmptyModule, NzTableModule, NzTagModule],
  template: `
    @if (invoice(); as record) {
      <app-page-header [title]="record.invoice_number" [subtitle]="record.carrier?.name ?? ''">
        <a nz-button routerLink="/transportation/audit">{{ 'TMS.BACK_TO_LIST' | translate }}</a>
      </app-page-header>

      <nz-card class="main-card">
        <dl class="detail-grid">
          <div>
            <dt>{{ 'RES.F.audit_status' | translate }}</dt>
            <dd><nz-tag>{{ 'RES.V.' + record.audit_status | translate }}</nz-tag></dd>
          </div>
          <div>
            <dt>{{ 'RES.F.total_amount' | translate }}</dt>
            <dd>{{ record.total_amount }} {{ record.currency }}</dd>
          </div>
          <div>
            <dt>{{ 'RES.F.expected_total' | translate }}</dt>
            <dd>{{ record.expected_total ?? '-' }}</dd>
          </div>
          <div>
            <dt>{{ 'RES.F.variance_amount' | translate }}</dt>
            <dd>{{ record.variance_amount ?? '-' }}</dd>
          </div>
        </dl>
      </nz-card>

      <nz-card class="main-card" [nzTitle]="'TMS.AUDIT_LINES' | translate">
        <nz-table #table [nzData]="record.lines ?? []" [nzShowPagination]="false" nzSize="small">
          <thead>
            <tr>
              <th>{{ 'TMS.AUDIT_ORDER' | translate }}</th>
              <th class="num">{{ 'RES.F.billed_amount' | translate }}</th>
              <th class="num">{{ 'RES.F.expected_amount' | translate }}</th>
              <th class="num">{{ 'RES.F.billed_weight_kg' | translate }}</th>
              <th class="num">{{ 'RES.F.chargeable_weight_kg' | translate }}</th>
              <th class="num">{{ 'RES.F.weight_variance_kg' | translate }}</th>
              <th>{{ 'RES.F.weight_finding' | translate }}</th>
              <th>{{ 'RES.F.audit_status' | translate }}</th>
              <th>{{ 'RES.F.purchase_order_id' | translate }}</th>
              <th>{{ 'RES.F.delivery_note_reference' | translate }}</th>
            </tr>
          </thead>
          <tbody>
            @for (line of table.data; track line.id) {
              <tr>
                <td>{{ line.order_number ?? '-' }}</td>
                <td class="num">{{ line.billed_amount }}</td>
                <td class="num">{{ line.expected_amount ?? '-' }}</td>
                <td class="num">{{ line.billed_weight_kg ?? '-' }}</td>
                <td class="num">{{ line.chargeable_weight_kg ?? '-' }}</td>
                <td class="num">{{ line.weight_variance_kg ?? '-' }}</td>
                <td>
                  @if (line.weight_finding) {
                    <nz-tag nzColor="warning">{{ 'RES.V.' + line.weight_finding | translate }}</nz-tag>
                  } @else {
                    -
                  }
                </td>
                <td><nz-tag>{{ 'RES.V.' + line.audit_status | translate }}</nz-tag></td>
                <td>{{ line.purchase_order_id ?? '-' }}</td>
                <td>{{ line.delivery_note_reference ?? '-' }}</td>
              </tr>
            }
          </tbody>
        </nz-table>
      </nz-card>
    } @else if (!loading()) {
      <nz-empty [nzNotFoundContent]="'TMS.NOT_FOUND' | translate"></nz-empty>
    }
  `,
})
export class TmsInvoiceDetailComponent implements OnInit {
  private readonly api = inject(TransportationExtraApiService);
  private readonly route = inject(ActivatedRoute);

  readonly invoice = signal<TmsFreightInvoice | null>(null);
  readonly loading = signal(false);

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    this.loading.set(true);
    this.api.getFreightInvoice(id).subscribe({
      next: (response) => {
        this.invoice.set(response.data);
        this.loading.set(false);
      },
      error: () => {
        this.invoice.set(null);
        this.loading.set(false);
      },
    });
  }
}
