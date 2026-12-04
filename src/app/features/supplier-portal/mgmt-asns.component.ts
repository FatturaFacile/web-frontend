import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { SupplierAsnRecord, SupplierPortalManagementApiService, TranslateService } from '@core';
import { ModalActionsDirective, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzModalModule } from 'ng-zorro-antd/modal';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';

/** Inbound goods announced by suppliers: the warehouse receives a submitted notice, which books the goods receipts. */
@Component({
  selector: 'app-mgmt-asns',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalActionsDirective, NzButtonModule, NzModalModule, NzTableModule, NzTagModule, ReactiveFormsModule, TranslatePipe],
  template: `
    <nz-table #table [nzData]="asns()" [nzLoading]="loading()" [nzShowPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.ASN_NUMBER' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.CARRIER' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.WAYBILL' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.ETA' | translate }}</th>
          <th>{{ 'SUPPLIER_PORTAL_MGMT.STATUS' | translate }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (asn of table.data; track asn.id) {
          <tr>
            <td>{{ asn.asn_number }}</td>
            <td>{{ asn.carrier_name }}</td>
            <td>{{ asn.waybill_number ?? asn.tracking_number }}</td>
            <td>{{ asn.estimated_arrival_date }}</td>
            <td><nz-tag [nzColor]="asn.status === 'received' ? 'green' : 'blue'">{{ asn.status }}</nz-tag></td>
            <td>
              <button nz-button nzSize="small" (click)="toggle(asn)">{{ 'SUPPLIER_PORTAL_MGMT.DETAILS' | translate }}</button>
              @if (asn.status === 'submitted') {
                <button nz-button nzSize="small" nzType="primary" (click)="open(asn)">{{ 'SUPPLIER_PORTAL_MGMT.RECEIVE' | translate }}</button>
              }
            </td>
          </tr>
          @if (detail()?.id === asn.id) {
            <tr>
              <td colspan="6">
                @for (line of detail()?.lines ?? []; track $index) {
                  <div>{{ line.quantity_shipped }} · {{ 'SUPPLIER_PORTAL_MGMT.BATCH' | translate }} {{ line.batch_number ?? '-' }} · {{ 'SUPPLIER_PORTAL_MGMT.EXPIRY' | translate }} {{ line.expiry_date ?? '-' }}</div>
                }
              </td>
            </tr>
          }
        }
      </tbody>
    </nz-table>

    <nz-modal appModalActions [nzVisible]="receiving() !== null" [nzTitle]="'SUPPLIER_PORTAL_MGMT.RECEIVE' | translate" (nzOnCancel)="receiving.set(null)" (nzOnOk)="receive()" okAction="create">
      <ng-container *nzModalContent>
        <form [formGroup]="form" class="form">
          <label>{{ 'SUPPLIER_PORTAL_MGMT.RECEIVED_DATE' | translate }}<input type="date" formControlName="received_date" /></label>
          <label>{{ 'SUPPLIER_PORTAL_MGMT.WAREHOUSE_ID' | translate }}<input formControlName="warehouse_id" /></label>
          <label><input type="checkbox" formControlName="inspection_required" /> {{ 'SUPPLIER_PORTAL_MGMT.INSPECTION_REQUIRED' | translate }}</label>
        </form>
      </ng-container>
    </nz-modal>
  `,
  styles: `
    .form {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
  `,
})
export class MgmtAsnsComponent implements OnInit {
  private readonly api = inject(SupplierPortalManagementApiService);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly asns = signal<SupplierAsnRecord[]>([]);
  readonly detail = signal<SupplierAsnRecord | null>(null);
  readonly loading = signal(true);
  readonly receiving = signal<SupplierAsnRecord | null>(null);

  readonly form = this.fb.group({ received_date: [''], warehouse_id: [''], inspection_required: [false] });

  ngOnInit(): void {
    this.reload();
  }

  toggle(asn: SupplierAsnRecord): void {
    if (this.detail()?.id === asn.id) {
      this.detail.set(null);
      return;
    }
    this.api
      .getAsn(asn.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.detail.set(res.data), error: () => this.message.error(this.translate.instant('SUPPLIER_PORTAL_MGMT.ACTION_ERROR')) });
  }

  open(asn: SupplierAsnRecord): void {
    this.form.reset();
    this.receiving.set(asn);
  }

  receive(): void {
    const asn = this.receiving();
    if (!asn) {
      return;
    }
    const raw = this.form.getRawValue();
    this.api
      .receiveAsn(asn.id, { received_date: raw.received_date || null, warehouse_id: raw.warehouse_id || null, inspection_required: raw.inspection_required })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.receiving.set(null);
          this.message.success(this.translate.instant('SUPPLIER_PORTAL_MGMT.ASN_RECEIVED'));
          this.reload();
        },
        error: () => this.message.error(this.translate.instant('SUPPLIER_PORTAL_MGMT.ACTION_ERROR')),
      });
  }

  private reload(): void {
    this.api
      .getAsns()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.asns.set(res.data);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
  }
}
