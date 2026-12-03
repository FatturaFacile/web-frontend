import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { SupplierAmendment, SupplierPortalManagementApiService, TranslateService } from '@core';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';

/** Counter-proposals of suppliers on purchase orders, waiting for the buyer. */
@Component({
  selector: 'app-mgmt-amendments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalActionsDirective, NzButtonModule, NzModalModule, NzTableModule, NzTagModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <nz-table #table [nzData]="amendments()" [nzLoading]="loading()" [nzShowPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.ORDER' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.REASON' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.PROPOSED_DATE' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.LINES' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.STATUS' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (amendment of table.data; track amendment.id) {
          <tr>
            <td>{{ amendment.order_number ?? amendment.purchase_order_id }}</td>
            <td>{{ amendment.reason }} @if (amendment.supplier_note) { <div>{{ amendment.supplier_note }}</div> }</td>
            <td>{{ amendment.proposed_delivery_date }}</td>
            <td>
              @for (line of amendment.lines ?? []; track $index) {
                <div>{{ line.proposed_quantity ?? '-' }} · {{ line.proposed_unit_price ?? '-' }} · {{ line.proposed_delivery_date ?? '-' }}</div>
              }
            </td>
            <td><nz-tag>{{ amendment.status }}</nz-tag></td>
            <td>
              @if (amendment.status === 'pending') {
                <button nz-button nzSize="small" nzType="primary" (click)="approve(amendment)">{{ 'SUPPLIER_PORTAL_MGMT.APPROVE' | translate }}</button>
                <button nz-button nzSize="small" nzDanger (click)="openReject(amendment)">{{ 'SUPPLIER_PORTAL_MGMT.REJECT' | translate }}</button>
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
export class MgmtAmendmentsComponent implements OnInit {
  private readonly api = inject(SupplierPortalManagementApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly amendments = signal<SupplierAmendment[]>([]);
  readonly loading = signal(true);
  readonly rejecting = signal<SupplierAmendment | null>(null);
  readonly note = new FormControl('', { nonNullable: true, validators: Validators.required });

  ngOnInit(): void {
    this.reload();
  }

  approve(amendment: SupplierAmendment): void {
    this.api
      .approveAmendment(amendment.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: () => this.done('SUPPLIER_PORTAL_MGMT.AMENDMENT_APPROVED'), error: () => this.failed() });
  }

  openReject(amendment: SupplierAmendment): void {
    this.note.reset('');
    this.rejecting.set(amendment);
  }

  reject(): void {
    const amendment = this.rejecting();
    if (!amendment || this.note.invalid) {
      return;
    }
    this.api
      .rejectAmendment(amendment.id, this.note.value.trim())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.rejecting.set(null);
          this.done('SUPPLIER_PORTAL_MGMT.AMENDMENT_REJECTED');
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
      .getAmendments({ status: 'pending' })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.amendments.set(res.data);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }
}
