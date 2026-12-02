import { EnvironmentProviders, Provider, signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { Observable, of } from 'rxjs';
import { vi } from 'vitest';
import {
  CrmApiService,
  I18nService,
  PackagingComplianceApiService,
  PermissionsService,
  PkgBalance,
  PkgContainer,
  PkgDeclaration,
  PkgEnvelope,
  PkgLedgerEntry,
  PkgOptionsResponse,
  PkgSpec,
  PkgTariff,
  ProductCatalogApiService,
} from '@core';
import { icons } from '../../icons-provider';

/** Wraps data in the envelope the API answers. */
export function wrap<T>(data: T): PkgEnvelope<T> {
  return { success: true, message: 'ok', data };
}

export function wrapped<T>(data: T): Observable<PkgEnvelope<T>> {
  return of(wrap(data));
}

export function paged<T>(data: T[], total = data.length): Observable<PkgEnvelope<T[]>> {
  return of({
    success: true,
    message: 'ok',
    data,
    meta: { current_page: 1, per_page: 20, total, last_page: 1 },
  });
}

/** The i18n double of the screens: keys come back as they are, so the specs assert on dictionary keys. */
export function i18nDouble() {
  return {
    translate: vi.fn((key: string) => key),
    instant: vi.fn((key: string) => key),
    currentLanguage: signal('en'),
    locale: signal('de-CH'),
    formatOverrides: signal(null),
  };
}

export function container(id: string, overrides: Partial<PkgContainer> = {}): PkgContainer {
  return {
    id,
    code: `EPAL-${id}`,
    container_type: 'PALLET',
    name: `Pallet ${id}`,
    product_id: null,
    deposit_unit_value: 12.5,
    currency: 'EUR',
    max_return_days: 30,
    is_active: true,
    ...overrides,
  };
}

export const OPTIONS: PkgOptionsResponse = {
  country: 'IT',
  currency: 'EUR',
  materials: ['STEEL', 'PAPER', 'PLASTIC_A1', 'NONE'],
  levels: ['PRIMARY', 'SECONDARY', 'TERTIARY'],
  schemes: ['CONAI', 'SWICO'],
  tariff_bases: ['WEIGHT', 'UNIT'],
  conai_statuses: ['STANDARD_USER', 'HABITUAL_EXPORTER_6_5'],
  display_modes: ['ITEMIZED', 'LEGEND'],
  container_kinds: ['PALLET', 'KEG'],
  partner_roles: ['CUSTOMER', 'SUPPLIER', 'CARRIER'],
  movement_types: ['DELIVERY_OUT', 'RETURN_IN', 'ADJUSTMENT'],
  billing_statuses: ['OPEN', 'BILLED'],
  deposit_regimes: ['ART_15_N4'],
  period_types: ['MONTHLY', 'QUARTERLY', 'ANNUAL'],
  declaration_forms: { IT: ['CONAI_MOD_6_1', 'CONAI_MOD_6_10'], CH: ['SWICO', 'SENS'] },
  tariff_codes: {
    SWICO: ['SWICO_1'],
    SENS: ['SENS_A'],
    INOBAT: ['INOBAT_LI'],
    VETROSWISS: ['PRS_GLASS'],
  },
  containers: [container('c1'), container('c2', { is_active: false })],
};

export function spec(level: string, overrides: Partial<PkgSpec> = {}): PkgSpec {
  return {
    level,
    material: 'PAPER',
    units_per_package: 6,
    packaging_unit_weight_kg: 0.25,
    returnable_container_type_id: null,
    swico_sens_tariff_code_ch: null,
    inobat_battery_category_ch: null,
    vetroswiss_prs_code_ch: null,
    battery_weight_kg: null,
    units_subject_to_vrg: null,
    conai_paid_upstream: false,
    ...overrides,
  };
}

export function balance(partnerId: string, overrides: Partial<PkgBalance> = {}): PkgBalance {
  return {
    partner_id: partnerId,
    partner_name: `Partner ${partnerId}`,
    partner_role: 'CUSTOMER',
    container_type_id: 'c1',
    container_code: 'EPAL-c1',
    container_name: 'Pallet c1',
    container_type: 'PALLET',
    delivered_qty: 20,
    returned_qty: 12,
    billed_qty: 0,
    open_qty: 8,
    deposit_held: 100,
    overdue_qty: 0,
    oldest_due_date: null,
    currency: 'EUR',
    ...overrides,
  };
}

export function entry(id: string, overrides: Partial<PkgLedgerEntry> = {}): PkgLedgerEntry {
  return {
    id,
    partner_id: 'p1',
    partner_name: 'Partner p1',
    partner_role: 'CUSTOMER',
    document_type: 'delivery_note',
    document_id: 'ddt1',
    document_date: '2026-11-01',
    due_return_date: '2026-12-01',
    container_type_id: 'c1',
    container_code: 'EPAL-c1',
    container_name: 'Pallet c1',
    container_type: 'PALLET',
    movement_type: 'DELIVERY_OUT',
    delivered_qty: 10,
    returned_qty: 4,
    billed_qty: 0,
    open_unreturned_qty: 6,
    balance_at_partner: 6,
    deposit_unit_value: 12.5,
    deposit_total_amount: 75,
    currency: 'EUR',
    vat_exempt_regime: null,
    billing_status: 'OPEN',
    is_overdue: false,
    billed_invoice_id: null,
    deposit_invoice_id: null,
    notes: null,
    ...overrides,
  };
}

export function tariff(id: string, overrides: Partial<PkgTariff> = {}): PkgTariff {
  return {
    id,
    country_iso: 'IT',
    scheme: 'CONAI',
    tariff_code: 'CONAI_PAPER',
    material: 'PAPER',
    basis: 'WEIGHT',
    rate_per_ton: 20,
    rate_per_kg: null,
    rate_per_unit: null,
    currency: 'EUR',
    valid_from: '2026-01-01',
    valid_to: null,
    label_key: null,
    custom_label: null,
    is_global: false,
    ...overrides,
  };
}

export function declaration(
  id: string | null,
  overrides: Partial<PkgDeclaration> = {},
): PkgDeclaration {
  return {
    id,
    country_iso: 'IT',
    period_type: 'MONTHLY',
    period_start: '2026-10-01',
    period_end: '2026-10-31',
    consortium_or_form_code: 'CONAI_MOD_6_1',
    total_weight_kg: 1200,
    total_units: 300,
    exempt_amount: 0,
    total_amount: 24,
    currency: 'EUR',
    status: 'DRAFT',
    finalized_at: null,
    exported_at: null,
    lines: [
      {
        tariff_code: 'CONAI_PAPER',
        material: 'PAPER',
        total_weight_kg: 1200,
        total_weight_tons: 1.2,
        total_units: 300,
        exempt_weight_kg: 0,
        exempt_amount: 0,
        net_weight_kg: 1200,
        net_units: 300,
        contribution_amount: 24,
      },
    ],
    ...overrides,
  };
}

/** The providers every screen of the module needs, with the API double and the write permission switch. */
export function baseProviders(api: unknown, canWrite = true): (Provider | EnvironmentProviders)[] {
  return [
    provideRouter([]),
    provideNzDateFnsAdapter(),
    { provide: PackagingComplianceApiService, useValue: api },
    {
      provide: CrmApiService,
      useValue: {
        getContacts: () =>
          of({
            success: true,
            message: 'ok',
            data: [],
            meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 },
          }),
      },
    },
    {
      provide: ProductCatalogApiService,
      useValue: {
        listProducts: () =>
          of({
            success: true,
            message: 'ok',
            data: [],
            meta: { current_page: 1, per_page: 20, total: 0, last_page: 1 },
          }),
      },
    },
    { provide: PermissionsService, useValue: { canWrite: () => canWrite, canRead: () => true } },
    { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
    { provide: I18nService, useValue: i18nDouble() },
    provideNzIcons(icons),
  ];
}
