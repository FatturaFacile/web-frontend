import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { SupplierActivityEntry, SupplierPortalManagementApiService } from '@core';
import { TranslatePipe } from '@shared';
import { supplierActivityKey } from '@shared/utils/supplier-activity-key';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';

/** The supplier activity log: who did what on the portal, from where, and the values that changed. */
@Component({
  selector: 'app-mgmt-activity',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, FormsModule, NzTableModule, NzTagModule, TranslatePipe],
  template: `
    <label>{{ 'SUPPLIER_PORTAL_MGMT.ACTOR' | translate }}
      <select [ngModel]="actor()" (ngModelChange)="setActor($event)">
        <option value="">-</option>
        <option value="supplier">{{ 'SUPPLIER_PORTAL_MGMT.ACTOR_SUPPLIER' | translate }}</option>
        <option value="buyer">{{ 'SUPPLIER_PORTAL_MGMT.ACTOR_BUYER' | translate }}</option>
      </select>
    </label>
    <nz-table #table [nzData]="entries()" [nzLoading]="loading()" [nzPageSize]="25" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.WHEN' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.ACTOR' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.ACTION' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.CHANGES' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.IP_ADDRESS' | translate }}</th>
        </tr>
      </thead>
      <tbody>
        @for (entry of table.data; track entry.id) {
          <tr>
            <td>{{ entry.created_at | date: 'dd/MM/yyyy HH:mm' }}</td>
            <td><nz-tag [nzColor]="entry.actor_type === 'buyer' ? 'purple' : 'blue'">{{ entry.actor_type }}</nz-tag></td>
            <td>{{ key(entry.action) | translate }}</td>
            <td>
              @for (item of diff(entry); track item.field) {
                <div>{{ item.field }}: {{ item.from }} → {{ item.to }}</div>
              }
            </td>
            <td>{{ entry.ip_address }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
})
export class MgmtActivityComponent implements OnInit {
  private readonly api = inject(SupplierPortalManagementApiService);
  private readonly destroyRef = inject(DestroyRef);

  readonly entries = signal<SupplierActivityEntry[]>([]);
  readonly loading = signal(true);
  readonly actor = signal('');
  readonly key = supplierActivityKey;

  diff(entry: SupplierActivityEntry): { field: string; from: string; to: string }[] {
    return Object.entries(entry.diff ?? {}).map(([field, change]) => ({ field, from: String(change.from ?? '-'), to: String(change.to ?? '-') }));
  }

  ngOnInit(): void {
    this.reload();
  }

  setActor(value: string): void {
    this.actor.set(value);
    this.reload();
  }

  private reload(): void {
    this.loading.set(true);
    this.api
      .getActivityLogs({ actor_type: this.actor(), per_page: 100 })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.entries.set(res.data);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }
}
