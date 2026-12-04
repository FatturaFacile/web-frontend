import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { SupplierActivityEntry, SupplierPortalAreaApiService } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzTableModule } from 'ng-zorro-antd/table';

/** The activity of the supplier on the portal: sign-ins, downloads, quotes, confirmations, shipments, documents and changes. */
@Component({
  selector: 'app-area-activity',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, NzAlertModule, NzEmptyModule, NzTableModule, TranslatePipe],
  template: `
    <h2>{{ 'SUPPLIER_AREA.ACTIVITY_TITLE' | translate }}</h2>
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'SUPPLIER_AREA.LOAD_ERROR' | translate" />
    }
    <nz-table #table [nzData]="entries()" [nzLoading]="loading()" [nzPageSize]="20" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_AREA.WHEN' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.ACTION' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.IP_ADDRESS' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (entry of table.data; track entry.id) {
          <tr>
            <td>{{ entry.created_at | date: 'dd/MM/yyyy HH:mm' }}</td>
            <td>{{ entry.action }}</td>
            <td>{{ entry.ip_address }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
    @if (!loading() && entries().length === 0) {
      <nz-empty [nzNotFoundContent]="'SUPPLIER_AREA.ACTIVITY_EMPTY' | translate" />
    }
  `,
})
export class AreaActivityComponent implements OnInit {
  private readonly api = inject(SupplierPortalAreaApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly entries = signal<SupplierActivityEntry[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);

  ngOnInit(): void {
    this.api
      .getActivity()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.entries.set(res.data);
          this.loading.set(false);
        },
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
