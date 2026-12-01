import { Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ASN_STATUSES, AsnStatus } from '@domain/supplier-portal/order-collaboration.models';
import { DateFormatPipe, PageHeaderComponent, TranslatePipe } from '@shared';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzInputModule } from 'ng-zorro-antd/input';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { NzTableModule } from 'ng-zorro-antd/table';
import { NzTagModule } from 'ng-zorro-antd/tag';
import { ProblemAlertComponent } from '../shared/problem-alert.component';
import { ASN_COLORS, asnStatusKey } from '../shared/sp-labels';
import { OrderCollaborationStore } from './order-collaboration.store';

const PAGE_SIZE = 25;

/** Incoming advance shipping notices of the suppliers, with a lookup by SSCC, notice number or delivery note. */
@Component({
  selector: 'app-asn-list-page',
  imports: [
    DateFormatPipe,
    NzButtonModule,
    NzInputModule,
    NzSelectModule,
    NzTableModule,
    NzTagModule,
    PageHeaderComponent,
    ProblemAlertComponent,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  providers: [OrderCollaborationStore],
  template: `
    <app-page-header [title]="'SUPPLIER_ORDERS.PAGE_TITLE.ASNS' | translate" [subtitle]="'SUPPLIER_ORDERS.PAGE_TITLE.RECEIVING_LOOKUP' | translate" />

    <app-sp-problem-alert [problem]="store.error()" prefix="SUPPLIER_ORDERS.ERROR." [upperCase]="true" />

    <form class="lookup" (ngSubmit)="lookup()">
      <label for="asn-lookup">{{ 'SUPPLIER_ORDERS.ASN.LOOKUP_CODE' | translate }}</label>
      <input nz-input id="asn-lookup" [formControl]="lookupCode" data-testid="lookup-input" />
      <button nz-button nzType="primary" type="submit" [disabled]="lookupCode.value.trim() === '' || store.saving()" data-testid="lookup-button">
        {{ 'SUPPLIER_ORDERS.ACTION.LOOKUP' | translate }}
      </button>
    </form>

    <form class="filters" [formGroup]="filters" (ngSubmit)="load(1)">
      <div>
        <label for="asn-status">{{ 'COMMON.STATUS' | translate }}</label>
        <nz-select nzId="asn-status" formControlName="status" nzAllowClear [nzPlaceHolder]="'COMMON.ALL_STATUSES' | translate">
          @for (status of statuses; track status) {
            <nz-option [nzValue]="status" [nzLabel]="statusKey(status) | translate" />
          }
        </nz-select>
      </div>
      <div>
        <label for="asn-ddt">{{ 'SUPPLIER_ORDERS.ASN.DDT_NUMBER' | translate }}</label>
        <input nz-input id="asn-ddt" formControlName="ddt" />
      </div>
      <div>
        <label for="asn-sscc">{{ 'SUPPLIER_ORDERS.ASN.SSCC' | translate }}</label>
        <input nz-input id="asn-sscc" formControlName="sscc" inputmode="numeric" />
      </div>
      <button nz-button type="submit">{{ 'COMMON.SEARCH' | translate }}</button>
    </form>

    <nz-table
      #table
      nzSize="small"
      [nzData]="store.asns()"
      [nzLoading]="store.loading()"
      [nzFrontPagination]="false"
      [nzTotal]="store.asnsMeta().total"
      [nzPageIndex]="store.asnsMeta().currentPage"
      [nzPageSize]="store.asnsMeta().perPage"
      (nzPageIndexChange)="load($event)"
    >
      <thead>
        <tr>
          <th>{{ 'SUPPLIER_ORDERS.ASN.NUMBER' | translate }}</th>
          <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.SUPPLIER' | translate }}</th>
          <th>{{ 'SUPPLIER_ORDERS.PROPOSAL.ORDER' | translate }}</th>
          <th>{{ 'SUPPLIER_ORDERS.ASN.DDT_NUMBER' | translate }}</th>
          <th>{{ 'SUPPLIER_ORDERS.ASN.EXPECTED_ARRIVAL' | translate }}</th>
          <th>{{ 'SUPPLIER_ORDERS.ASN.UNITS' | translate }}</th>
          <th>{{ 'COMMON.STATUS' | translate }}</th>
          <th><span class="sr-only">{{ 'COMMON.ACTIONS' | translate }}</span></th>
        </tr>
      </thead>
      <tbody>
        @for (asn of table.data; track asn.id) {
          <tr data-testid="asn-row">
            <td>{{ asn.asnNumber }}</td>
            <td>{{ asn.supplierName }}</td>
            <td>{{ asn.purchaseOrderNumber }}</td>
            <td>{{ asn.supplierDdtNumber }} <small>{{ asn.supplierDdtDate | appDate: 'shortDate' }}</small></td>
            <td>{{ asn.expectedArrivalDate | appDate: 'shortDate' }}</td>
            <td>{{ asn.units.length }}</td>
            <td>
              <nz-tag [nzColor]="colors[asn.status]">{{ statusKey(asn.status) | translate }}</nz-tag>
            </td>
            <td>
              <a nz-button nzSize="small" [routerLink]="['/supplier-portal/order-collaboration/asns', asn.id]">{{ 'COMMON.VIEW' | translate }}</a>
            </td>
          </tr>
        } @empty {
          <tr>
            <td colspan="8" class="empty">{{ 'SUPPLIER_ORDERS.ASN.NO_ASNS' | translate }}</td>
          </tr>
        }
      </tbody>
    </nz-table>
  `,
  styles: `
    .lookup,
    .filters {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      gap: 12px;
      margin-bottom: 12px;
    }
    .lookup input {
      width: 280px;
    }
    .filters nz-select {
      min-width: 200px;
    }
    label {
      display: block;
      margin-bottom: 4px;
    }
    .empty {
      text-align: center;
    }
    .sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
    }
  `,
})
export class AsnListPageComponent implements OnInit {
  protected readonly store = inject(OrderCollaborationStore);
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly statuses = ASN_STATUSES;
  protected readonly colors = ASN_COLORS;
  protected readonly statusKey = asnStatusKey;

  readonly lookupCode = this.fb.control('');
  readonly filters = this.fb.group({
    status: this.fb.control<AsnStatus | null>(null),
    ddt: [''],
    sscc: [''],
  });

  ngOnInit(): void {
    this.load(1);
  }

  load(page: number): void {
    const value = this.filters.getRawValue();
    this.store.loadAsns({ status: value.status, ddt: value.ddt.trim(), sscc: value.sscc.trim(), page, perPage: PAGE_SIZE });
  }

  /** Finds the notice of a scanned pallet label (or a typed number) and opens it with its receiving data. */
  lookup(): void {
    const code = this.lookupCode.value.trim();
    if (!code) {
      return;
    }
    this.store
      .lookup(code)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((ok) => {
        const receiving = this.store.receiving();
        if (ok && receiving) {
          void this.router.navigate(['/supplier-portal/order-collaboration/asns', receiving.asnId], {
            queryParams: receiving.logisticUnit ? { sscc: receiving.logisticUnit.sscc } : {},
          });
        }
      });
  }
}
