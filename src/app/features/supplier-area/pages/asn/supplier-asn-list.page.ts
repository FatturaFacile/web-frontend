import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { NzButtonModule } from 'ng-zorro-antd/button';
import { NzPaginationModule } from 'ng-zorro-antd/pagination';
import { NzSelectModule } from 'ng-zorro-antd/select';
import { SUPPLIER_AREA_PATH } from '../../core/supplier-area.config';
import { SupplierFormat } from '../../core/supplier-format';
import { SupplierTranslatePipe } from '../../core/supplier-translator.service';
import { AsnStore } from '../../state/asn.store';
import { asnStatusColor } from '../../ui/colors';
import { SupplierStateComponent, SupplierTagComponent } from '../../ui/supplier-ui.components';

const STATUSES: readonly string[] = ['DRAFT', 'SUBMITTED', 'RECEIVING', 'RECEIVED', 'CANCELLED'];

/** `/supplier-area/asns`: the advance shipping notices of the supplier, drafts included. */
@Component({
  selector: 'app-supplier-asn-list-page',
  imports: [
    FormsModule,
    RouterLink,
    NzButtonModule,
    NzPaginationModule,
    NzSelectModule,
    SupplierTranslatePipe,
    SupplierStateComponent,
    SupplierTagComponent,
  ],
  providers: [AsnStore],
  template: `
    <header class="head">
      <h1>{{ 'SUPPLIER_ORDERS.PAGE_TITLE.ASNS' | st }}</h1>
      <a nz-button nzType="primary" [routerLink]="base + '/asns/new'">
        {{ 'SUPPLIER_ORDERS.PAGE_TITLE.ASN_FORM' | st }}
      </a>
    </header>

    <div class="filter">
      <label for="asn-status-filter">{{ 'SUPPLIER_QUALIFICATION.DOSSIER.FILTER.STATUS' | st }}</label>
      <nz-select
        nzId="asn-status-filter"
        [ngModel]="status()"
        (ngModelChange)="filter($event)"
        [nzAllowClear]="false"
        style="min-width: 200px"
      >
        <nz-option [nzValue]="''" [nzLabel]="'SUPPLIER_QUALIFICATION.DOSSIER.FILTER.ALL' | st" />
        @for (value of statuses; track value) {
          <nz-option [nzValue]="value" [nzLabel]="'SUPPLIER_ORDERS.ASN.STATUS.' + value | st" />
        }
      </nz-select>
    </div>

    <app-supplier-state
      [loading]="store.loading() && !store.asns()"
      [error]="store.error()"
      [empty]="(store.asns()?.items ?? []).length === 0"
      emptyKey="SUPPLIER_ORDERS.ASN.NO_ASNS"
      (retry)="load(page())"
    >
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.NUMBER' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_ORDERS.PROPOSAL.ORDER' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.DDT_NUMBER' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.SHIP_DATE' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_ORDERS.ASN.EXPECTED_ARRIVAL' | st }}</th>
              <th scope="col">{{ 'SUPPLIER_ORDERS.WORKSPACE.STATUS' | st }}</th>
            </tr>
          </thead>
          <tbody>
            @for (asn of store.asns()?.items ?? []; track asn.id) {
              <tr>
                <td>
                  <a [routerLink]="base + '/asns/' + asn.id">{{ asn.asnNumber }}</a>
                </td>
                <td>{{ asn.order?.orderNumber }}</td>
                <td>{{ asn.supplierDdtNumber }}</td>
                <td>{{ fmt.date(asn.shipDate) }}</td>
                <td>{{ fmt.date(asn.expectedArrivalDate) }}</td>
                <td>
                  <app-supplier-tag
                    prefix="SUPPLIER_ORDERS.ASN.STATUS"
                    [value]="asn.status"
                    [color]="statusColor(asn.status)"
                  />
                </td>
              </tr>
            }
          </tbody>
        </table>
      </div>
      @if ((store.asns()?.total ?? 0) > (store.asns()?.perPage ?? 25)) {
        <nz-pagination
          [nzPageIndex]="page()"
          [nzPageSize]="store.asns()?.perPage ?? 25"
          [nzTotal]="store.asns()?.total ?? 0"
          (nzPageIndexChange)="load($event)"
        />
      }
    </app-supplier-state>
  `,
  styles: `
    h1 {
      margin: 0;
      font-size: 22px;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
    }
    .filter {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 16px;
    }
    .table-wrap {
      overflow-x: auto;
      background: #fff;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      padding: 8px;
      text-align: left;
      border-bottom: 1px solid #f0f0f0;
    }
  `,
})
export class SupplierAsnListPageComponent implements OnInit {
  protected readonly store = inject(AsnStore);
  protected readonly fmt = inject(SupplierFormat);
  protected readonly base = SUPPLIER_AREA_PATH;
  protected readonly statuses = STATUSES;
  protected readonly statusColor = asnStatusColor;
  protected readonly page = signal(1);
  protected readonly status = signal('');

  ngOnInit(): void {
    this.load(1);
  }

  protected load(page: number): void {
    this.page.set(page);
    void this.store.loadAsns(page, this.status() || null);
  }

  protected filter(status: string): void {
    this.status.set(status);
    this.load(1);
  }
}
