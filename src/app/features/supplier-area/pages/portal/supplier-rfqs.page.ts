import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NzTableModule } from 'ng-zorro-antd/table';
import { SupplierErrorFormatter } from '../../core/supplier-api-error';
import { SUPPLIER_AREA_PATH } from '../../core/supplier-area.config';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { PortalRfqRow } from '../../domain/portal-extras.model';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

/** `/supplier-area/rfqs`: the requests for quotation the supplier was invited to, with the deadline and whether it can still quote. */
@Component({
  selector: 'app-supplier-rfqs-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzTableModule, RouterLink, SupplierTranslatePipe, SupplierStateComponent, SupplierTagComponent],
  template: `
    <h1>{{ 'SUPPLIER_SELF.RFQ.TITLE' | st }}</h1>
    <app-supplier-state [loading]="loading()" [error]="error()" [empty]="rows().length === 0" (retry)="load()">
      <nz-table #table [nzData]="rows()" [nzShowPagination]="false" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'SUPPLIER_SELF.RFQ.NUMBER' | st }}</th>
            <th>{{ 'SUPPLIER_SELF.RFQ.SUBJECT' | st }}</th>
            <th>{{ 'SUPPLIER_SELF.RFQ.DEADLINE' | st }}</th>
            <th>{{ 'SUPPLIER_SELF.RFQ.INVITATION' | st }}</th>
          </tr>
        </thead>
        <tbody>
          @for (row of table.data; track row.id) {
            <tr>
              <td>
                <a [routerLink]="base + '/rfqs/' + row.id">{{ row.rfq_number }}</a>
              </td>
              <td>{{ row.title }}</td>
              <td>{{ fmt.date(row.response_deadline) }}</td>
              <td>
                <app-supplier-tag prefix="SUPPLIER_SELF.RFQ.INVITATION_STATUS" [value]="row.invitation_status" [color]="row.can_quote ? 'blue' : 'default'" />
              </td>
            </tr>
          }
        </tbody>
      </nz-table>
    </app-supplier-state>
  `,
})
export class SupplierRfqsPageComponent implements OnInit {
  private readonly repository = inject(SupplierPortalExtrasRepository);
  private readonly errors = inject(SupplierErrorFormatter);
  protected readonly fmt = inject(SupplierFormat);
  protected readonly base = SUPPLIER_AREA_PATH;

  protected readonly rows = signal<PortalRfqRow[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.rfqs().subscribe({
      next: (rows) => {
        this.rows.set(rows);
        this.loading.set(false);
      },
      error: (cause: unknown) => {
        this.error.set(this.errors.message(cause));
        this.loading.set(false);
      },
    });
  }
}
