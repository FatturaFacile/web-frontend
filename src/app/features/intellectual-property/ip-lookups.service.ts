import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import {
  AssetApiService,
  CrmApiService,
  HrApiService,
  ProductCatalogApiService,
  ProjectApiService,
} from '@core';
import { PurchasesExtraApiService } from '@core/api/purchases-extra-api.service';
import { contactLabel } from './intellectual-property.util';

export interface IpLookupOption {
  id: string;
  label: string;
}

/** A searchable list of records of another module, with the lookup of one record by id (to label a saved value). */
export interface IpLookup {
  search(term: string): Observable<IpLookupOption[]>;
  resolve(id: string): Observable<IpLookupOption>;
}

const PAGE = 20;

/** The records the IP screens link to: counterparties and patent attorneys, employees, fixed assets, R&D projects, expense invoices, catalog items. */
@Injectable({ providedIn: 'root' })
export class IpLookupsService {
  private readonly crm = inject(CrmApiService);
  private readonly hr = inject(HrApiService);
  private readonly assets = inject(AssetApiService);
  private readonly projects = inject(ProjectApiService);
  private readonly purchases = inject(PurchasesExtraApiService);
  private readonly catalog = inject(ProductCatalogApiService);

  readonly contacts: IpLookup = {
    search: (term) =>
      this.crm
        .getContacts({ search: term, per_page: PAGE })
        .pipe(map((page) => page.data.map((c) => ({ id: c.id, label: contactLabel(c) })))),
    resolve: (id) =>
      this.crm.getContactById(id).pipe(map((r) => ({ id, label: contactLabel(r.data) }))),
  };

  readonly employees: IpLookup = {
    search: (term) =>
      this.hr
        .getEmployees({ search: term, per_page: PAGE })
        .pipe(
          map((page) =>
            page.data.map((e) => ({ id: e.id, label: `${e.employee_number} ${e.full_name}` })),
          ),
        ),
    resolve: (id) =>
      this.hr
        .getEmployee(id)
        .pipe(map((r) => ({ id, label: `${r.data.employee_number} ${r.data.full_name}` }))),
  };

  readonly assetsLookup: IpLookup = {
    search: (term) =>
      this.assets.getAssets({ search: term, per_page: PAGE }).pipe(
        map((page) =>
          page.data.map((a) => ({
            id: a.id,
            label: [a.asset_number, a.name].filter(Boolean).join(' '),
          })),
        ),
      ),
    resolve: (id) =>
      this.assets
        .getAssetById(id)
        .pipe(
          map((r) => ({ id, label: [r.data.asset_number, r.data.name].filter(Boolean).join(' ') })),
        ),
  };

  readonly rdProjects: IpLookup = {
    search: (term) =>
      this.projects
        .getProjects({ search: term, per_page: PAGE })
        .pipe(
          map((page) =>
            page.data.map((p) => ({ id: p.id, label: `${p.project_number} ${p.name}` })),
          ),
        ),
    resolve: (id) =>
      this.projects
        .getProjectById(id)
        .pipe(map((r) => ({ id, label: `${r.data.project_number} ${r.data.name}` }))),
  };

  readonly expenseInvoices: IpLookup = {
    search: (term) =>
      this.purchases.getPassiveInvoices({ search: term, per_page: PAGE }).pipe(
        map((page) =>
          page.data.map((i) => ({
            id: i.id,
            label: [i.invoice_number, i.supplier_name].filter(Boolean).join(' '),
          })),
        ),
      ),
    resolve: (id) =>
      this.purchases
        .getSupplierInvoice(id)
        .pipe(
          map((r) => ({
            id,
            label: [r.data.invoice_number, r.data.supplier_name].filter(Boolean).join(' '),
          })),
        ),
  };

  /** Catalog items by SKU, for the picker of the protected products and the covered SKUs. */
  searchSkus(term: string): Observable<IpLookupOption[]> {
    return this.catalog
      .listProducts({ q: term, kind: 'all', per_page: PAGE })
      .pipe(map((page) => page.data.map((p) => ({ id: p.sku, label: `${p.sku} ${p.name}` }))));
  }
}
