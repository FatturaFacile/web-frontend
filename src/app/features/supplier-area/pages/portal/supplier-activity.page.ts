import { ChangeDetectionStrategy, Component, inject, OnInit, signal } from '@angular/core';
import { NzTableModule } from 'ng-zorro-antd/table';
import { supplierActivityKey } from '@shared/utils/supplier-activity-key';
import { SupplierErrorFormatter } from '../../core/supplier-api-error';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { ActivityEntry } from '../../domain/portal-extras.model';
import { SupplierStateComponent } from '../../ui/supplier-ui.components';

/** `/supplier-area/activity`: the own activity on the portal (sign-ins, downloads, quotes, shipments, documents, invoices). */
@Component({
  selector: 'app-supplier-activity-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzTableModule, SupplierTranslatePipe, SupplierStateComponent],
  template: `
    <h1>{{ 'SUPPLIER_SELF.ACTIVITY.TITLE' | st }}</h1>
    <app-supplier-state [loading]="loading()" [error]="error()" [empty]="entries().length === 0" (retry)="load()">
      <nz-table #table [nzData]="entries()" [nzPageSize]="25" nzSize="small">
        <thead>
          <tr>
            <th>{{ 'SUPPLIER_SELF.ACTIVITY.WHEN' | st }}</th>
            <th>{{ 'SUPPLIER_SELF.ACTIVITY.ACTION' | st }}</th>
            <th>{{ 'SUPPLIER_SELF.ACTIVITY.ADDRESS' | st }}</th>
          </tr>
        </thead>
        <tbody>
          @for (entry of table.data; track entry.id) {
            <tr>
              <td>{{ fmt.dateTime(entry.created_at) }}</td>
              <td>{{ key(entry.action) | st }}</td>
              <td>{{ entry.ip_address }}</td>
            </tr>
          }
        </tbody>
      </nz-table>
    </app-supplier-state>
  `,
})
export class SupplierActivityPageComponent implements OnInit {
  private readonly repository = inject(SupplierPortalExtrasRepository);
  private readonly errors = inject(SupplierErrorFormatter);
  protected readonly fmt = inject(SupplierFormat);

  protected readonly entries = signal<ActivityEntry[]>([]);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly key = supplierActivityKey;

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.repository.activity().subscribe({
      next: (entries) => {
        this.entries.set(entries);
        this.loading.set(false);
      },
      error: (cause: unknown) => {
        this.error.set(this.errors.message(cause));
        this.loading.set(false);
      },
    });
  }
}
