import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupplierPortalManagementApiService, SupplierProfileChangeRecord, TranslateService } from '@core';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';

/** Requests of suppliers to change their company data: approve to apply them, or refuse with a reason. */
@Component({
  selector: 'app-mgmt-profile-changes',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalActionsDirective, NzButtonModule, NzModalModule, NzTableModule, NzTagModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <nz-table #table [nzData]="changes()" [nzLoading]="loading()" [nzShowPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.SUPPLIER' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.CHANGES' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.REASON' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.STATUS' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (change of table.data; track change.id) {
          <tr>
            <td>{{ change.supplier_id }}</td>
            <td>
              @for (entry of entries(change); track entry.field) {
                <div>{{ entry.field }}: {{ entry.from ?? '-' }} → {{ entry.to ?? '-' }}</div>
              }
            </td>
            <td>{{ change.reason }}</td>
            <td><nz-tag>{{ change.status }}</nz-tag></td>
            <td>
              @if (change.status === 'pending') {
                <button nz-button nzSize="small" nzType="primary" (click)="approve(change)">{{ 'SUPPLIER_PORTAL_MGMT.APPROVE' | translate }}</button>
                <button nz-button nzSize="small" nzDanger (click)="openReject(change)">{{ 'SUPPLIER_PORTAL_MGMT.REJECT' | translate }}</button>
              }
            </td>
          </tr>
        }
      </tbody>
    </nz-table>

    <nz-modal appModalActions [nzVisible]="rejecting() !== null" [nzTitle]="'SUPPLIER_PORTAL_MGMT.REJECT' | translate" (nzOnCancel)="rejecting.set(null)" (nzOnOk)="reject()" [nzOkDisabled]="note.invalid" [nzOkDanger]="true">
      <ng-container *nzModalContent>
        <label>{{ 'SUPPLIER_PORTAL_MGMT.REJECT_REASON' | translate }}<textarea rows="3" [formControl]="note"></textarea></label>
      </ng-container>
    </nz-modal>
  `,
})
export class MgmtProfileChangesComponent implements OnInit {
  private readonly api = inject(SupplierPortalManagementApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly changes = signal<SupplierProfileChangeRecord[]>([]);
  readonly loading = signal(true);
  readonly rejecting = signal<SupplierProfileChangeRecord | null>(null);
  readonly note = new FormControl('', { nonNullable: true, validators: Validators.required });

  entries(change: SupplierProfileChangeRecord): { field: string; from: string | null; to: string | null }[] {
    return Object.entries(change.requested_values).map(([field, to]) => ({ field, from: change.current_values[field] ?? null, to }));
  }

  ngOnInit(): void {
    this.reload();
  }

  approve(change: SupplierProfileChangeRecord): void {
    this.api
      .approveProfileChange(change.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.done('SUPPLIER_PORTAL_MGMT.CHANGE_APPROVED'), error: () => this.failed() });
  }

  openReject(change: SupplierProfileChangeRecord): void {
    this.note.reset('');
    this.rejecting.set(change);
  }

  reject(): void {
    const change = this.rejecting();
    if (!change || this.note.invalid) {
      return;
    }
    this.api
      .rejectProfileChange(change.id, this.note.value.trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.rejecting.set(null);
          this.done('SUPPLIER_PORTAL_MGMT.CHANGE_REJECTED');
        },
        error: () => this.failed(),
      });
  }

  private done(key: string): void {
    this.message.success(this.translate.instant(key));
    this.reload();
  }

  private failed(): void {
    this.message.error(this.translate.instant('SUPPLIER_PORTAL_MGMT.ACTION_ERROR'));
  }

  private reload(): void {
    this.api
      .getProfileChanges({ status: 'pending' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.changes.set(res.data);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }
}
