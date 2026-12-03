import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';
import {
  CatalogApiService,
  CrmApiService,
  ProductCatalogApiService,
  ProductCategory,
  QiLookups,
  QualityInspectionApiService,
  SettingsApiService,
} from '@core';
import { contactLabel, failureOf, QiPickerOption } from './quality-inspection.util';

export interface ReferenceState {
  lookups: QiLookups | null;
  members: QiPickerOption[];
  categories: QiPickerOption[];
  /** The products and suppliers seen so far (search results and resolved ids), by id. */
  products: Record<string, string>;
  suppliers: Record<string, string>;
  productOptions: QiPickerOption[];
  supplierOptions: QiPickerOption[];
  error: string | null;
}

/**
 * The reference data of the quality screens: the enumerations of the module, the members of the company, the product
 * categories, and the products and suppliers behind the pickers (searched on demand, resolved by id for the tables).
 */
export const ReferenceStore = signalStore(
  { providedIn: 'root' },
  withState<ReferenceState>({
    lookups: null,
    members: [],
    categories: [],
    products: {},
    suppliers: {},
    productOptions: [],
    supplierOptions: [],
    error: null,
  }),
  withMethods(
    (
      store,
      api = inject(QualityInspectionApiService),
      settings = inject(SettingsApiService),
      catalog = inject(CatalogApiService),
      products = inject(ProductCatalogApiService),
      crm = inject(CrmApiService),
    ) => {
      const productLabelOf = (sku: string, name: string): string =>
        sku ? `${sku} · ${name}` : name;

      return {
        async loadLookups(): Promise<void> {
          if (store.lookups() !== null) {
            return;
          }
          try {
            patchState(store, { lookups: (await firstValueFrom(api.getLookups())).data });
          } catch (error) {
            patchState(store, { error: failureOf(error).errorKey });
          }
        },

        /** The members of the company for the owner pickers; a role without access to the user list gets an empty list. */
        async loadMembers(): Promise<void> {
          if (store.members().length > 0) {
            return;
          }
          try {
            const response = await firstValueFrom(settings.getTenantUsers());
            patchState(store, {
              members: response.data.map((user) => ({ id: user.id, label: user.name })),
            });
          } catch {
            patchState(store, { members: [] });
          }
        },

        async loadCategories(): Promise<void> {
          if (store.categories().length > 0) {
            return;
          }
          try {
            const response = await firstValueFrom(catalog.getCategories());
            patchState(store, {
              categories: response.data.map((category: ProductCategory) => ({
                id: category.id,
                label: category.name,
              })),
            });
          } catch {
            patchState(store, { categories: [] });
          }
        },

        async searchProducts(query: string): Promise<void> {
          try {
            const page = await firstValueFrom(
              products.listProducts({ q: query, per_page: 30, kind: 'catalog' }),
            );
            const options = page.data.map((product) => ({
              id: product.id,
              label: productLabelOf(product.sku, product.name),
            }));
            patchState(store, {
              productOptions: options,
              products: {
                ...store.products(),
                ...Object.fromEntries(options.map((option) => [option.id, option.label])),
              },
            });
          } catch {
            patchState(store, { productOptions: [] });
          }
        },

        async searchSuppliers(query: string): Promise<void> {
          try {
            const page = await firstValueFrom(crm.getSuppliers({ search: query, per_page: 30 }));
            const options = page.data.map((supplier) => ({
              id: supplier.id,
              label: contactLabel(supplier),
            }));
            patchState(store, {
              supplierOptions: options,
              suppliers: {
                ...store.suppliers(),
                ...Object.fromEntries(options.map((option) => [option.id, option.label])),
              },
            });
          } catch {
            patchState(store, { supplierOptions: [] });
          }
        },

        /** Resolves the names of product ids the tables show (one request per id not seen yet, at most thirty). */
        async ensureProducts(ids: readonly (string | null)[]): Promise<void> {
          const missing = [
            ...new Set(ids.filter((id): id is string => !!id && !(id in store.products()))),
          ].slice(0, 30);
          if (missing.length === 0) {
            return;
          }
          const resolved: Record<string, string> = {};
          await Promise.all(
            missing.map(async (id) => {
              try {
                const product = (await firstValueFrom(products.getProduct(id))).data;
                resolved[id] = productLabelOf(product.sku, product.name);
              } catch {
                resolved[id] = id;
              }
            }),
          );
          patchState(store, { products: { ...store.products(), ...resolved } });
        },

        async ensureSuppliers(ids: readonly (string | null)[]): Promise<void> {
          const missing = [
            ...new Set(ids.filter((id): id is string => !!id && !(id in store.suppliers()))),
          ].slice(0, 30);
          if (missing.length === 0) {
            return;
          }
          const resolved: Record<string, string> = {};
          await Promise.all(
            missing.map(async (id) => {
              try {
                resolved[id] =
                  contactLabel((await firstValueFrom(crm.getContactById(id))).data) || id;
              } catch {
                resolved[id] = id;
              }
            }),
          );
          patchState(store, { suppliers: { ...store.suppliers(), ...resolved } });
        },

        productLabel(id: string | null): string {
          return id === null ? '' : (store.products()[id] ?? '');
        },

        supplierLabel(id: string | null): string {
          return id === null ? '' : (store.suppliers()[id] ?? '');
        },

        memberLabel(id: string | null): string {
          return id === null
            ? ''
            : (store.members().find((member) => member.id === id)?.label ?? '');
        },

        categoryLabel(id: string | null): string {
          return id === null
            ? ''
            : (store.categories().find((category) => category.id === id)?.label ?? '');
        },
      };
    },
  ),
);
