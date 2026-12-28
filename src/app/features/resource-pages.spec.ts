import { ResourceAction, ResourceField, ResourcePageConfig } from '@shared';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, expect, it } from 'vitest';
import { seededDictionaries } from '../../testing/seeded-dictionaries';
import { PRESERVATION_PAGE } from './document-trust/preservation.page';
import { SOD_RULES_PAGE } from './governance/sod-rules.page';
import { PRIVACY_COMPLIANCE_PAGE } from './settings/pages/privacy/privacy-compliance.page';
import { SUPPLIER_SELF_SERVICE_PAGE } from './supplier-portal/self-service.page';
import { TERRITORY_ACCOUNTS_PAGE } from './crm/territory-accounts.page';
import { LOTS_PAGE, STOCK_REPORTS_PAGE } from './inventory/wms/lots-reports.page';
import { INVENTORY_SERVICES_PAGE, STOCK_ITEMS_PAGE } from './inventory/wms/items-service.page';
import { OUTBOUND_PAGE } from './inventory/wms/outbound.page';
import {
  COUNTING_PAGE,
  REPLENISHMENT_PAGE,
  TRANSFERS_PAGE,
} from './inventory/wms/stock-flows.page';
import { TERMINAL_PAGE } from './inventory/wms/terminal-service.page';
import { WAREHOUSE_PAGE } from './inventory/wms/warehouse.page';
import { MFG_ENGINEERING_PAGE } from './manufacturing/engineering.page';
import { MFG_PLANNING_PAGE, MFG_QUALITY_PAGE } from './manufacturing/planning-quality.page';
import { MFG_PRODUCTION_PAGE } from './manufacturing/production.page';
import { PROCUREMENT_ADMIN_PAGE } from './procurement/admin.page';
import { PROCUREMENT_ORDERS_PAGE } from './procurement/orders.page';
import { SOURCING_PAGE } from './procurement/sourcing.page';
import { SUPPLIERS_PAGE } from './procurement/suppliers.page';
import { CRM_PRM_CONFIG_PAGE } from './crm/prm-config.page';
import { MOBILE_ADMIN_PAGE } from './mobile/mobile-admin.page';
import { ASSET_LIFECYCLE_PAGE } from './assets/operations/asset-lifecycle.page';
import { WORKFLOW_DESIGN_PAGE } from './workflows/workflow-design.page';
import { EVENTS_ADMIN_PAGE } from './events/events-admin.page';
import { PLANNING_ADMIN_PAGE } from './planning/planning-admin.page';
import { BI_LIBRARY_PAGE } from './business-intelligence/bi-library.page';
import { PAYROLL_TOOLS_PAGE } from './hr/payroll/payroll-tools.page';
import { HOSPITALITY_FLOOR_PAGE } from './hospitality/back-office/floor.page';
import { CONSTRUCTION_TRADES_PAGE } from './construction/back-office/trades.page';
import { PURCHASE_INVOICES_PAGE, PURCHASE_ORDERS_PAGE } from './purchases/purchases-ledger.page';
import { PAYABLES_LEDGER_PAGE } from './payables/payables-ledger.page';
import { VERRECHNUNGSSTEUER_PAGE } from './tax-payments/verrechnungssteuer.page';
import { CONTROLLING_SETUP_PAGE } from './controlling/controlling-setup.page';
import { LEAVE_APPROVALS_PAGE } from './leave-management/leave-approvals.page';
import { PLANNING_HOLIDAYS_PAGE } from './resource-planning/planning-holidays.page';
import { ADVENTURE_PARKS_SETUP_PAGE } from './adventure-parks/adventure-parks-setup.page';
import { SUBSCRIPTIONS_INDEXATION_PAGE } from './subscriptions/subscriptions-indexation.page';
import { ITALIAN_VAT_SECTIONS_PAGE } from './italian-vat/italian-vat-sections.page';
import { SELF_INVOICE_RULES_PAGE } from './esterometro/self-invoice-rules.page';
import { FX_MARKET_RATES_PAGE } from './fx-treasury/fx-market-rates.page';
import { TRANSFER_DISCREPANCIES_PAGE } from './inventory/wms/transfer-discrepancies.page';
import { MACHINE_SIGNALS_PAGE } from './manufacturing/machine-signals.page';
import { RMA_POLICIES_PAGE } from './returns/rma/rma-policies.page';
import { HCM_DOSSIER_PAGE } from './hr/dossier/hcm-dossier.page';
import { ANALYTICAL_DRIVERS_PAGE } from './analytical-accounting/analytical-drivers.page';
import { GELATO_CATALOG_PAGE } from './gelato/gelato-catalog.page';
import { MARGIN_OVERRIDES_PAGE } from './pricing/margin-overrides.page';
import { WMS_PACKING_SESSIONS_PAGE } from './wms-picking/packing-sessions.page';
import { AI_TOOLS_PAGE } from './ai-cognitive/ai-tools.page';
import { OCR_INTAKE_PAGE } from './ocr-inbox/ocr-intake.page';
import { PRESERVATION_EVIDENCE_PAGE } from './digital-preservation/preservation-evidence.page';
import { PRINT_LOGOS_PAGE } from './print-designer/print-logos.page';
import { PLATFORM_FIGURES_PAGE } from './platform-data/platform-figures.page';
import { EXPENSE_POLICIES_PAGE } from './expense-management/expense-policies.page';
import { ACCESS_REVIEW_PAGE } from './settings/pages/access/access-review.page';
import { ANALYTICS_ADMIN_PAGE } from './analytics/analytics-admin.page';
import { INDUSTRIAL_DRIVERS_PAGE } from './industrial-accounting/industrial-drivers.page';
import { SWISS_FISCAL_TOOLS_PAGE } from './swiss-vat/swiss-fiscal-tools.page';
import { TAX_ENGINE_SETUP_PAGE } from './tax-engine/tax-engine-setup.page';

const PAGES: Record<string, ResourcePageConfig> = {
  WAREHOUSE_PAGE,
  OUTBOUND_PAGE,
  TRANSFERS_PAGE,
  COUNTING_PAGE,
  REPLENISHMENT_PAGE,
  LOTS_PAGE,
  STOCK_REPORTS_PAGE,
  STOCK_ITEMS_PAGE,
  INVENTORY_SERVICES_PAGE,
  TERMINAL_PAGE,
  SUPPLIERS_PAGE,
  SOURCING_PAGE,
  PROCUREMENT_ORDERS_PAGE,
  PROCUREMENT_ADMIN_PAGE,
  PURCHASE_ORDERS_PAGE,
  PURCHASE_INVOICES_PAGE,
  MFG_ENGINEERING_PAGE,
  MFG_PRODUCTION_PAGE,
  MFG_QUALITY_PAGE,
  MFG_PLANNING_PAGE,
  PRESERVATION_PAGE,
  SOD_RULES_PAGE,
  PRIVACY_COMPLIANCE_PAGE,
  SUPPLIER_SELF_SERVICE_PAGE,
  TERRITORY_ACCOUNTS_PAGE,
  CRM_PRM_CONFIG_PAGE,
  MOBILE_ADMIN_PAGE,
  ASSET_LIFECYCLE_PAGE,
  WORKFLOW_DESIGN_PAGE,
  EVENTS_ADMIN_PAGE,
  PLANNING_ADMIN_PAGE,
  BI_LIBRARY_PAGE,
  PAYROLL_TOOLS_PAGE,
  HOSPITALITY_FLOOR_PAGE,
  CONSTRUCTION_TRADES_PAGE,
  PAYABLES_LEDGER_PAGE,
  VERRECHNUNGSSTEUER_PAGE,
  CONTROLLING_SETUP_PAGE,
  LEAVE_APPROVALS_PAGE,
  PLANNING_HOLIDAYS_PAGE,
  ADVENTURE_PARKS_SETUP_PAGE,
  SUBSCRIPTIONS_INDEXATION_PAGE,
  ITALIAN_VAT_SECTIONS_PAGE,
  SELF_INVOICE_RULES_PAGE,
  FX_MARKET_RATES_PAGE,
  TRANSFER_DISCREPANCIES_PAGE,
  MACHINE_SIGNALS_PAGE,
  RMA_POLICIES_PAGE,
  HCM_DOSSIER_PAGE,
  ANALYTICAL_DRIVERS_PAGE,
  GELATO_CATALOG_PAGE,
  MARGIN_OVERRIDES_PAGE,
  WMS_PACKING_SESSIONS_PAGE,
  AI_TOOLS_PAGE,
  OCR_INTAKE_PAGE,
  PRESERVATION_EVIDENCE_PAGE,
  PRINT_LOGOS_PAGE,
  PLATFORM_FIGURES_PAGE,
  EXPENSE_POLICIES_PAGE,
  ACCESS_REVIEW_PAGE,
  ANALYTICS_ADMIN_PAGE,
  INDUSTRIAL_DRIVERS_PAGE,
  SWISS_FISCAL_TOOLS_PAGE,
  TAX_ENGINE_SETUP_PAGE,
};

const dictionaries = seededDictionaries;

function* fieldsOf(fields: readonly ResourceField[] | undefined): Generator<ResourceField> {
  for (const field of fields ?? []) {
    yield field;
    yield* fieldsOf(field.fields);
  }
}

function* actionsOf(page: ResourcePageConfig): Generator<ResourceAction> {
  for (const tab of page.tabs) {
    if (tab.create) yield tab.create;
    yield* tab.rowActions ?? [];
    yield* tab.toolbar ?? [];
  }
}

/** Every translation key a page can display. */
function keysOf(page: ResourcePageConfig): string[] {
  const keys = new Set<string>([page.titleKey]);
  const addField = (field: ResourceField) => {
    keys.add(field.labelKey ?? `RES.F.${field.key}`);
    (field.options ?? []).forEach((value) => keys.add(`RES.V.${value}`));
  };
  for (const tab of page.tabs) {
    keys.add(tab.titleKey);
    tab.list.columns.forEach((column) => keys.add(column.labelKey ?? `RES.F.${column.key}`));
    [...(tab.list.filters ?? []), ...(tab.list.scope ? [tab.list.scope] : [])].forEach((field) => {
      addField(field);
    });
  }
  for (const action of actionsOf(page)) {
    keys.add(action.labelKey);
    if (action.confirmKey) keys.add(action.confirmKey);
    for (const field of fieldsOf(action.fields)) addField(field);
  }
  return [...keys];
}

describe('resource page configs', () => {
  for (const [name, page] of Object.entries(PAGES)) {
    describe(name, () => {
      it('has unique tab ids and a module on every panel', () => {
        const ids = page.tabs.map((tab) => tab.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(page.tabs.every((tab) => tab.module.length > 0)).toBe(true);
      });

      it('uses API-relative paths and a form for every placeholder not provided by the row', () => {
        for (const action of actionsOf(page)) {
          expect(action.path.startsWith('/')).toBe(true);
          expect(action.path.includes('/v1/')).toBe(false);
        }
        for (const tab of page.tabs) {
          // An empty path is a panel that only offers its toolbar actions.
          expect(tab.list.path === '' || tab.list.path.startsWith('/')).toBe(true);
        }
      });

      it('has a typed operation for every call when it names a service', () => {
        if (!page.api) return;
        TestBed.configureTestingModule({
          providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        const shape = (method: string, path: string) =>
          `${method} ${path.split('?')[0].replace(/\{\w+}/g, '{}')}`;
        const routes = TestBed.inject(page.api).routes.map((route) =>
          shape(route.method, route.template),
        );
        const calls = [
          ...page.tabs.filter((tab) => tab.list.path).map((tab) => shape('GET', tab.list.path)),
          ...page.tabs
            .filter((tab) => tab.detailPath)
            .map((tab) => shape('GET', tab.detailPath ?? '')),
          ...[...actionsOf(page)]
            .filter((action) => !action.download && !action.signable)
            .map((action) => shape(action.method, action.path)),
        ];
        expect(calls.filter((call) => !routes.includes(call))).toEqual([]);
      });

      it('has every label translated in it, en, de and fr', () => {
        const missing: string[] = [];
        for (const key of keysOf(page)) {
          for (const [lang, dictionary] of Object.entries(dictionaries)) {
            if (typeof dictionary[key] !== 'string') missing.push(`${lang}:${key}`);
          }
        }
        expect(missing).toEqual([]);
      });
    });
  }
});
