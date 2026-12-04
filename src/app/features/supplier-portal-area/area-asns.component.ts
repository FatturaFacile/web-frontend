import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { SupplierAsnRecord, SupplierPortalAreaApiService, TranslateService } from '@core';
import { TranslatePipe } from '@shared';
import { NzAlertModule } from 'ng-zorro-antd/alert';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzEmptyModule } from 'ng-zorro-antd/empty';
import { NzMessageService } from 'ng-zorro-antd/message';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { apiErrorMessage, ASN_STATUSES, statusStyle } from './supplier-area.utils';

/** The advance shipping notices of the supplier: follow, expand the lines, submit a draft or cancel. */
@Component({
  selector: 'app-area-asns',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzAlertModule, NzButtonModule, NzEmptyModule, NzTableModule, NzTagModule, RouterLink, TranslatePipe],
  template: `
    <h2>{{ 'SUPPLIER_AREA.ASNS_TITLE' | translate }}</h2>
    <a nz-button nzType="primary" routerLink="/supplier-portal-area/asns/new">{{ 'SUPPLIER_AREA.NEW_ASN' | translate }}</a>
    @if (error()) {
      <nz-alert nzType="error" nzShowIcon [nzMessage]="'SUPPLIER_AREA.LOAD_ERROR' | translate" />
    }
    <nz-table #table [nzData]="asns()" [nzLoading]="loading()" [nzShowPagination]="false" nzSize="small">
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_AREA.ASN_NUMBER' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.CARRIER' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.WAYBILL' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.ETA' | translate }}</th>
          <th>{{ 'SUPPLIER_AREA.STATUS' | translate }}</th>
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
            <td><nz-tag [nzColor]="style(asn).color">{{ style(asn).label | translate }}</nz-tag></td>
            <td class="row-actions">
              <button nz-button nzSize="small" (click)="toggle(asn)">{{ 'SUPPLIER_AREA.DETAILS' | translate }}</button>
              @if (asn.status === 'draft') {
                <button nz-button nzSize="small" nzType="primary" (click)="submit(asn)">{{ 'SUPPLIER_AREA.SUBMIT' | translate }}</button>
              }
              @if (asn.status === 'draft' || asn.status === 'submitted') {
                <button nz-button nzSize="small" nzDanger (click)="cancel(asn)">{{ 'SUPPLIER_AREA.CANCEL' | translate }}</button>
              }
            </td>
          </tr>
          @if (expanded()?.id === asn.id) {
            <tr>
              <td colspan="6">
                @for (line of expanded()?.lines ?? []; track $index) {
                  <div>{{ line.quantity_shipped }} · {{ 'SUPPLIER_AREA.BATCH' | translate }} {{ line.batch_number ?? '-' }} · {{ 'SUPPLIER_AREA.EXPIRY' | translate }} {{ line.expiry_date ?? '-' }}</div>
                }
              </td>
            </tr>
          }
        }
      </tbody>
    </nz-table>
    @if (!loading() && asns().length === 0) {
      <nz-empty [nzNotFoundContent]="'SUPPLIER_AREA.ASNS_EMPTY' | translate" />
    }
  `,
  styles: `
    .row-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }
  `,
})
export class AreaAsnsComponent implements OnInit {
  private readonly api = inject(SupplierPortalAreaApiService);
  private readonly message = inject(NzMessageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  readonly asns = signal<SupplierAsnRecord[]>([]);
  readonly loading = signal(true);
  readonly error = signal(false);
  readonly expanded = signal<SupplierAsnRecord | null>(null);

  style(asn: SupplierAsnRecord) {
    return statusStyle(ASN_STATUSES, asn.status);
  }

  ngOnInit(): void {
    this.reload();
  }

  toggle(asn: SupplierAsnRecord): void {
    if (this.expanded()?.id === asn.id) {
      this.expanded.set(null);
      return;
    }
    this.api
      .getAsn(asn.id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (res) => this.expanded.set(res.data), error: () => this.message.error(this.translate.instant('SUPPLIER_AREA.LOAD_ERROR')) });
  }

  submit(asn: SupplierAsnRecord): void {
    this.act(this.api.submitAsn(asn.id), 'SUPPLIER_AREA.ASN_SUBMITTED_DONE');
  }

  cancel(asn: SupplierAsnRecord): void {
    this.act(this.api.cancelAsn(asn.id), 'SUPPLIER_AREA.ASN_CANCELLED_DONE');
  }

  private act(call: ReturnType<SupplierPortalAreaApiService['submitAsn']>, doneKey: string): void {
    call.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.message.success(this.translate.instant(doneKey));
        this.reload();
      },
      error: (err: unknown) => this.message.error(apiErrorMessage(err) ?? this.translate.instant('SUPPLIER_AREA.ACTION_ERROR')),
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
        error: () => {
          this.error.set(true);
          this.loading.set(false);
        },
      });
  }
}
