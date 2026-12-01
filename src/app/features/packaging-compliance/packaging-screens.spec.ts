import { HttpErrorResponse } from '@angular/common/http';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PkgOptionsResponse } from '@core';
import { ContainersComponent } from './containers.component';
import { DeclarationsComponent } from './declarations.component';
import { PkgDdtPanelComponent } from './packaging-ddt-panel.component';
import { PkgInvoicePanelComponent } from './packaging-invoice-panel.component';
import { PkgPartnerProfileComponent } from './packaging-partner-profile.component';
import { PkgProductTabComponent } from './packaging-product-tab.component';
import { PackagingProfileStore, PackagingSpecStore } from './packaging.stores';
import { periodRange } from './packaging.util';
import { ReturnablesComponent } from './returnables.component';
import { TariffsComponent } from './tariffs.component';
import {
  balance,
  baseProviders,
  container,
  declaration,
  entry,
  OPTIONS,
  paged,
  spec,
  tariff,
  wrapped,
} from './packaging.testing';

type Api = Record<string, ReturnType<typeof vi.fn>>;

/** Lets the stores finish their promise chains, then renders. */
async function settle(fixture: { detectChanges(): void }): Promise<void> {
  for (let round = 0; round < 4; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
}

/** Calls a protected member of a screen the way its template does. */
function call(component: unknown, name: string, ...args: unknown[]): unknown {
  return (component as Record<string, (...values: unknown[]) => unknown>)[name](...args);
}

function apiDouble(options: PkgOptionsResponse = OPTIONS): Api {
  return {
    getOptions: vi.fn(() => wrapped(options)),
    listBalances: vi.fn(() =>
      paged([
        balance('p1', { overdue_qty: 3, oldest_due_date: '2026-11-01' }),
        balance('p2', { partner_name: 'Beta AG' }),
      ]),
    ),
    getStatement: vi.fn(() =>
      wrapped({
        partner: { id: 'p1', name: 'Alpha Srl', country: 'IT' },
        balances: [balance('p1')],
        entries: [entry('e1')],
        totals: { deposit_held: 100, overdue_qty: 3 },
      }),
    ),
    recordMovement: vi.fn(() => wrapped(entry('e2'))),
    reconcile: vi.fn(() =>
      wrapped({
        reference_date: '2026-12-01',
        partners_billed: 1,
        containers_billed: 3,
        invoices: [
          {
            invoice_id: 'inv1',
            invoice_number: 'FA-2026-1',
            partner_id: 'p1',
            partner_name: 'Partner p1',
            status: 'draft',
            total_gross: 450,
            currency: 'EUR',
            containers: [{ container_type_id: 'c1', code: 'EPAL', quantity: 3 }],
          },
        ],
      }),
    ),
    listDeclarations: vi.fn(() =>
      paged([declaration('d1'), declaration('d2', { status: 'FINALIZED' })]),
    ),
    previewDeclaration: vi.fn(() => wrapped(declaration(null))),
    createDeclaration: vi.fn(() => wrapped(declaration('d3'))),
    finalizeDeclaration: vi.fn(() => wrapped(declaration('d1', { status: 'FINALIZED' }))),
    exportDeclaration: vi.fn(() => of(new Blob(['x']))),
    listTariffs: vi.fn(() =>
      paged([
        tariff('t1', { is_global: true, label_key: 'PKG.TARIFF.CONAI_PAPER' }),
        tariff('t2', { tariff_code: 'MINE' }),
      ]),
    ),
    saveTariff: vi.fn(() => wrapped(tariff('t3'))),
    deleteTariff: vi.fn(() => wrapped(null)),
    listContainers: vi.fn(() => wrapped([container('c1'), container('c2', { is_active: false })])),
    saveContainer: vi.fn(() => wrapped(container('c3'))),
    deleteContainer: vi.fn(() => wrapped(null)),
    getSpec: vi.fn(() => wrapped({ product_id: 'p1', levels: [spec('PRIMARY')] })),
    saveSpec: vi.fn(() =>
      wrapped({ product_id: 'p1', levels: [spec('PRIMARY', { packaging_unit_weight_kg: 0.4 })] }),
    ),
    estimate: vi.fn(() =>
      wrapped({
        country: 'IT',
        currency: 'EUR',
        date: '2026-12-01',
        levels: [{ level: 'PRIMARY', material: 'PAPER', packages: 2, weight_kg: 0.5 }],
        contributions: [
          {
            scheme: 'CONAI',
            tariff_code: 'CONAI_PAPER',
            material: 'PAPER',
            weight_kg: 0.5,
            units: 12,
            rate_per_kg: 0.02,
            rate_per_unit: 0,
            gross_amount: 0.01,
            exempt_amount: 0,
            net_amount: 0.01,
            exemption_percentage: 0,
            display_mode: 'ITEMIZED',
            currency: 'EUR',
          },
        ],
        total_net: 0.01,
        total_gross: 0.01,
        total_exempt: 0,
        display_mode: 'ITEMIZED',
        notices: [{ code: 'CONAI_PAID', text: 'Contributo Ambientale CONAI assolto' }],
        warnings: [],
      }),
    ),
    getProfile: vi.fn(() =>
      wrapped({
        conai_status: 'STANDARD_USER',
        exemption_plafond_percentage: null,
        exemption_protocol_reference: null,
        exemption_valid_until: null,
        display_mode: 'ITEMIZED',
      }),
    ),
    saveProfile: vi.fn(() =>
      wrapped({
        conai_status: 'HABITUAL_EXPORTER_6_5',
        exemption_plafond_percentage: 80,
        exemption_protocol_reference: null,
        exemption_valid_until: null,
        display_mode: 'ITEMIZED',
      }),
    ),
    getDdtPackaging: vi.fn(() =>
      wrapped({
        document_id: 'ddt1',
        document_type: 'delivery_note',
        country: 'IT',
        contributions: [],
        display_mode: 'ITEMIZED',
        notices: [{ code: 'N1', text: 'Imballaggi a rendere' }],
        returnables: [entry('e1'), entry('e2', { is_overdue: true })],
      }),
    ),
    getDdtSuggestions: vi.fn(() =>
      wrapped({
        containers: [
          { container_type_id: 'c1', code: 'EPAL', name: 'Pallet', suggested_quantity: 4 },
        ],
      }),
    ),
    getInvoicePackaging: vi.fn(() => wrapped(invoicePanel(true))),
    recalculateInvoice: vi.fn(() => wrapped(invoicePanel(true))),
  };
}

function invoicePanel(canRecalculate: boolean) {
  return {
    document_id: 'i1',
    document_type: 'invoice',
    status: canRecalculate ? 'draft' : 'issued',
    can_recalculate: canRecalculate,
    country: 'IT',
    contributions: [
      {
        scheme: 'CONAI',
        tariff_code: 'CONAI_PAPER',
        material: 'PAPER',
        weight_kg: 12,
        units: 40,
        rate_per_kg: 0.02,
        rate_per_unit: 0,
        gross_amount: 0.24,
        exempt_amount: 0,
        net_amount: 0.24,
        exemption_percentage: 0,
        display_mode: 'ITEMIZED',
        currency: 'EUR',
      },
    ],
    deposit_lines: [
      {
        item_id: 'it1',
        description: 'Deposit EPAL',
        quantity: 4,
        unit_price: 12.5,
        line_total: 50,
        natura: 'N1',
        regime: 'ART_15_N4',
        container_type_id: 'c1',
      },
    ],
    notices: [{ code: 'DEPOSIT', text: 'Cauzione esclusa da IVA' }],
    totals: {
      contribution_net: 0.24,
      contribution_gross: 0.24,
      contribution_exempt: 0,
      deposit_total: 50,
    },
  };
}

async function render<T>(
  component: Type<T>,
  api: Api,
  options: { canWrite?: boolean; inputs?: Record<string, unknown> } = {},
): Promise<{ fixture: ComponentFixture<T>; root: HTMLElement }> {
  TestBed.configureTestingModule({ providers: baseProviders(api, options.canWrite ?? true) });
  const fixture = TestBed.createComponent(component);
  for (const [name, value] of Object.entries(options.inputs ?? {})) {
    fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  await settle(fixture);
  return { fixture, root: fixture.nativeElement as HTMLElement };
}

const hook = (name: string, scope: ParentNode = document): HTMLElement | null =>
  scope.querySelector(`[data-test="${name}"]`);

describe('packaging screens', () => {
  let api: Api;

  beforeEach(() => {
    api = apiDouble();
  });

  describe('ReturnablesComponent', () => {
    it('lists the balances with the totals and the overdue alert', async () => {
      const { root } = await render(ReturnablesComponent, api);

      expect(api['listBalances']).toHaveBeenCalled();
      expect(root.querySelectorAll('[data-test="balances-table"] tbody tr')).toHaveLength(2);
      expect(root.textContent).toContain('PKG.V.ROLE.CUSTOMER');
      expect(hook('overdue-alert', root)).not.toBeNull();
      expect(root.querySelectorAll('nz-statistic')).toHaveLength(4);
    });

    it('offers the write actions only to those who may write', async () => {
      const writer = await render(ReturnablesComponent, api);
      expect(hook('record', writer.root)).not.toBeNull();
      expect(hook('reconcile-all', writer.root)).not.toBeNull();
      expect(hook('reconcile-row', writer.root)).not.toBeNull();

      TestBed.resetTestingModule();
      const reader = await render(ReturnablesComponent, apiDouble(), { canWrite: false });
      expect(hook('record', reader.root)).toBeNull();
      expect(hook('reconcile-all', reader.root)).toBeNull();
      expect(hook('reconcile-row', reader.root)).toBeNull();
    });

    it('reloads with the server filters when the role or the overdue switch changes', async () => {
      const { fixture } = await render(ReturnablesComponent, api);
      api['listBalances'].mockClear();

      call(fixture.componentInstance, 'filter', { partnerRole: 'CARRIER', overdueOnly: true });
      await settle(fixture);

      expect(api['listBalances']).toHaveBeenCalledWith(
        expect.objectContaining({ partner_role: 'CARRIER', overdue: 1 }),
      );
    });

    it('opens the statement of the partner of a row', async () => {
      const { fixture, root } = await render(ReturnablesComponent, api);
      (hook('open-statement', root) as HTMLButtonElement).click();
      await settle(fixture);

      expect(api['getStatement']).toHaveBeenCalledWith('p1');
      expect(document.body.textContent).toContain('Alpha Srl');
    });

    it('asks for the confirmation and then reconciles one partner without emitting, listing the generated invoice', async () => {
      const { fixture, root } = await render(ReturnablesComponent, api);
      (hook('reconcile-row', root) as HTMLButtonElement).click();
      await settle(fixture);
      expect(document.body.textContent).toContain('PKG.UI.reconcile_partner_text');
      expect(api['reconcile']).not.toHaveBeenCalled();

      await call(fixture.componentInstance, 'reconcile');
      await settle(fixture);

      expect(api['reconcile']).toHaveBeenCalledWith({ partner_id: 'p1', emit: false });
      expect(document.body.textContent).toContain('FA-2026-1');
      expect(hook('invoice-link')?.getAttribute('href')).toBe('/sales/invoices');
    });

    it('reconciles every partner when no row is chosen and passes the emit option', async () => {
      const { fixture } = await render(ReturnablesComponent, api);
      call(fixture.componentInstance, 'askReconcile', null);
      (
        fixture.componentInstance as unknown as { emit: { set: (value: boolean) => void } }
      ).emit.set(true);
      await call(fixture.componentInstance, 'reconcile');

      expect(api['reconcile']).toHaveBeenCalledWith({ emit: true });
    });

    it('records a carrier transfer as a delivery with the carrier role', async () => {
      const { fixture } = await render(ReturnablesComponent, api);
      call(fixture.componentInstance, 'openMovement', 'carrier');
      await settle(fixture);
      const preset = (
        fixture.componentInstance as unknown as { preset: () => Record<string, unknown> }
      ).preset();

      expect(preset).toMatchObject({ partner_role: 'CARRIER', movement_type: 'DELIVERY_OUT' });

      await call(fixture.componentInstance, 'record', {
        partner_id: 'p1',
        partner_role: 'CARRIER',
        container_type_id: 'c1',
        movement_type: 'DELIVERY_OUT',
        quantity: 2,
      });
      expect(api['recordMovement']).toHaveBeenCalledWith(
        expect.objectContaining({ partner_role: 'CARRIER' }),
      );
    });
  });

  describe('DeclarationsComponent', () => {
    it('defaults to the country of the tenant, its first form and period type and previews the first month', async () => {
      const { root } = await render(DeclarationsComponent, api);
      const year = new Date().getFullYear();
      const range = periodRange('month', year, 1);

      expect(api['previewDeclaration']).toHaveBeenCalledWith({
        country_iso: 'IT',
        consortium_or_form_code: 'CONAI_MOD_6_1',
        period_type: 'MONTHLY',
        period_start: range.start,
        period_end: range.end,
      });
      expect(hook('preview-lines', root)).not.toBeNull();
      expect(hook('preview-totals', root)).not.toBeNull();
    });

    it('lists the saved declarations with their status and the forms of the country', async () => {
      const { root } = await render(DeclarationsComponent, api);

      expect(root.querySelectorAll('[data-test="declarations-table"] tbody tr')).toHaveLength(2);
      expect(root.textContent).toContain('PKG.V.DECL_STATUS.DRAFT');
      expect(root.textContent).toContain('PKG.V.DECL_STATUS.FINALIZED');
    });

    it('finalizes only drafts and exports only finalized declarations', async () => {
      const { root } = await render(DeclarationsComponent, api);
      const rows = Array.from(root.querySelectorAll('[data-test="declarations-table"] tbody tr'));

      expect(hook('finalize', rows[0] as HTMLElement)).not.toBeNull();
      expect(hook('export-csv', rows[0] as HTMLElement)).toBeNull();
      expect(hook('finalize', rows[1] as HTMLElement)).toBeNull();
      expect(hook('export-csv', rows[1] as HTMLElement)).not.toBeNull();
      expect(hook('export-pdf', rows[1] as HTMLElement)).not.toBeNull();
      expect(hook('export-xml', rows[1] as HTMLElement)).not.toBeNull();
    });

    it('downloads an export as a blob in the chosen format', async () => {
      const createObjectURL = vi.fn(() => 'blob:x');
      Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
      const click = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(() => undefined);
      const { fixture } = await render(DeclarationsComponent, api);

      await call(
        fixture.componentInstance,
        'download',
        declaration('d2', { status: 'FINALIZED' }),
        'xml',
      );

      expect(api['exportDeclaration']).toHaveBeenCalledWith('d2', 'xml');
      expect(createObjectURL).toHaveBeenCalled();
      expect(click).toHaveBeenCalled();
      click.mockRestore();
    });

    it('saves the draft of the selected period', async () => {
      const { fixture } = await render(DeclarationsComponent, api);
      await call(fixture.componentInstance, 'saveDraft');

      expect(api['createDeclaration']).toHaveBeenCalledWith(
        expect.objectContaining({ country_iso: 'IT', consortium_or_form_code: 'CONAI_MOD_6_1' }),
      );
    });

    it('switches to the Swiss forms when the country changes', async () => {
      const { fixture } = await render(DeclarationsComponent, api);
      call(fixture.componentInstance, 'setCountry', 'CH');
      await settle(fixture);

      expect(api['previewDeclaration']).toHaveBeenLastCalledWith(
        expect.objectContaining({ country_iso: 'CH', consortium_or_form_code: 'SWICO' }),
      );
    });
  });

  describe('TariffsComponent', () => {
    it('shows the reference rows read only with a badge and the company rows editable', async () => {
      const { root } = await render(TariffsComponent, api);
      const global = root.querySelector('[data-test="tariff-t1"]') as HTMLElement;
      const mine = root.querySelector('[data-test="tariff-t2"]') as HTMLElement;

      expect(hook('global-badge', global)).not.toBeNull();
      expect(hook('edit', global)).toBeNull();
      expect(hook('delete', global)).toBeNull();
      expect(hook('edit', mine)).not.toBeNull();
      expect(hook('delete', mine)).not.toBeNull();
    });

    it('filters by country, scheme, date and search text from the first page', async () => {
      const { fixture } = await render(TariffsComponent, api);
      const component = fixture.componentInstance as unknown as {
        country: string;
        scheme: string;
        search: string;
        validOn: Date;
      };
      component.country = 'CH';
      component.scheme = 'SWICO';
      component.search = ' glass ';
      component.validOn = new Date(2026, 11, 1);
      await call(fixture.componentInstance, 'apply');

      expect(api['listTariffs']).toHaveBeenLastCalledWith({
        per_page: 20,
        page: 1,
        country_iso: 'CH',
        scheme: 'SWICO',
        active_on: '2026-12-01',
        q: 'glass',
      });
    });

    it('creates a tariff from the drawer form', async () => {
      const { fixture } = await render(TariffsComponent, api);
      call(fixture.componentInstance, 'openForm', null);
      call(fixture.componentInstance, 'patch', {
        scheme: 'CONAI',
        tariff_code: 'NEW',
        basis: 'WEIGHT',
        rate_per_ton: 12,
      });
      await call(fixture.componentInstance, 'save');

      expect(api['saveTariff']).toHaveBeenCalledWith(
        expect.objectContaining({
          scheme: 'CONAI',
          tariff_code: 'NEW',
          rate_per_ton: 12,
          currency: 'EUR',
        }),
        null,
      );
    });

    it('updates a company tariff and deletes another', async () => {
      const { fixture } = await render(TariffsComponent, api);
      call(fixture.componentInstance, 'openForm', tariff('t2', { tariff_code: 'MINE' }));
      await call(fixture.componentInstance, 'save');
      expect(api['saveTariff']).toHaveBeenCalledWith(
        expect.objectContaining({ tariff_code: 'MINE' }),
        't2',
      );

      await call(fixture.componentInstance, 'remove', tariff('t2'));
      expect(api['deleteTariff']).toHaveBeenCalledWith('t2');
    });
  });

  describe('ContainersComponent', () => {
    it('lists the containers with the active badge and the deposit value', async () => {
      const { root } = await render(ContainersComponent, api);
      const rows = root.querySelectorAll('[data-test="containers-table"] tbody tr');

      expect(rows).toHaveLength(2);
      expect(rows[0].textContent).toContain('EPAL-c1');
      expect(rows[0].textContent).toContain('PKG.UI.active');
      expect(rows[1].textContent).toContain('PKG.UI.inactive');
    });

    it('creates a container with the validated form', async () => {
      const { fixture } = await render(ContainersComponent, api);
      call(fixture.componentInstance, 'openForm', null);
      call(fixture.componentInstance, 'patch', {
        code: 'KEG30',
        container_type: 'KEG',
        name: 'Keg 30 l',
        deposit_unit_value: 30,
      });
      await call(fixture.componentInstance, 'save');

      expect(api['saveContainer']).toHaveBeenCalledWith(
        expect.objectContaining({
          code: 'KEG30',
          container_type: 'KEG',
          deposit_unit_value: 30,
          max_return_days: 30,
          is_active: true,
        }),
        null,
      );
    });

    it('hides the write actions from a reader', async () => {
      const { root } = await render(ContainersComponent, api, { canWrite: false });

      expect(hook('new-container', root)).toBeNull();
      expect(hook('edit', root)).toBeNull();
      expect(hook('delete', root)).toBeNull();
    });
  });

  describe('PkgProductTabComponent', () => {
    it('shows the three levels with the totals of the estimate and the legal notice of the server', async () => {
      const { root } = await render(PkgProductTabComponent, api, { inputs: { productId: 'p1' } });

      expect(api['getSpec']).toHaveBeenCalledWith('p1');
      expect(root.querySelectorAll('[data-test^="level-"]')).toHaveLength(3);
      expect(hook('estimate-totals', root)).not.toBeNull();
      expect(root.textContent).toContain('Contributo Ambientale CONAI assolto');
      expect(root.textContent).toContain('PKG.V.LEVEL.PRIMARY');
    });

    it('enables the save only after an edit and sends the levels with a material', async () => {
      const { fixture, root } = await render(PkgProductTabComponent, api, {
        inputs: { productId: 'p1' },
      });
      const save = hook('save-spec', root) as HTMLButtonElement;
      expect(save.disabled).toBe(true);

      fixture.debugElement.injector
        .get(PackagingSpecStore)
        .patchRow('PRIMARY', { packaging_unit_weight_kg: 0.4 });
      await settle(fixture);
      expect((hook('save-spec', root) as HTMLButtonElement).disabled).toBe(false);

      await call(fixture.componentInstance, 'save');
      expect(api['saveSpec']).toHaveBeenCalledWith('p1', [
        expect.objectContaining({ level: 'PRIMARY', packaging_unit_weight_kg: 0.4 }),
      ]);
    });

    it('warns about the missing Swiss code when the tenant sells in Switzerland and keeps the fields editable otherwise', async () => {
      const swiss = apiDouble({ ...OPTIONS, country: 'CH', currency: 'CHF' });
      swiss['getSpec'].mockReturnValue(
        wrapped({ product_id: 'p1', levels: [spec('PRIMARY', { material: 'GLASS' })] }),
      );
      const { root } = await render(PkgProductTabComponent, swiss, { inputs: { productId: 'p1' } });

      expect(hook('swiss-missing-PRIMARY', root)).not.toBeNull();
      expect(hook('swiss-PRIMARY', root)).not.toBeNull();

      TestBed.resetTestingModule();
      const italy = await render(PkgProductTabComponent, apiDouble(), {
        inputs: { productId: 'p1' },
      });
      expect(hook('swiss-missing-PRIMARY', italy.root)).toBeNull();
      expect(hook('swiss-PRIMARY', italy.root)).not.toBeNull();
    });

    it('does not offer the save to a reader', async () => {
      const { root } = await render(PkgProductTabComponent, api, {
        canWrite: true,
        inputs: { productId: 'p1', canWrite: false },
      });

      expect(hook('save-spec', root)).toBeNull();
    });
  });

  describe('PkgPartnerProfileComponent', () => {
    it('shows the exporter fields only for the habitual exporter status and saves the profile', async () => {
      const { fixture, root } = await render(PkgPartnerProfileComponent, api, {
        inputs: { contactId: 'c1' },
      });
      expect(hook('exporter-fields', root)).toBeNull();

      const store = fixture.debugElement.injector.get(PackagingProfileStore);
      store.patchForm({ conai_status: 'HABITUAL_EXPORTER_6_5', exemption_plafond_percentage: 80 });
      await settle(fixture);
      expect(hook('exporter-fields', root)).not.toBeNull();

      await call(fixture.componentInstance, 'save');
      expect(api['saveProfile']).toHaveBeenCalledWith(
        'c1',
        expect.objectContaining({
          conai_status: 'HABITUAL_EXPORTER_6_5',
          exemption_plafond_percentage: 80,
        }),
      );
    });

    it('blocks the save of an exporter without a plafond', async () => {
      const { fixture, root } = await render(PkgPartnerProfileComponent, api, {
        inputs: { contactId: 'c1' },
      });
      fixture.debugElement.injector
        .get(PackagingProfileStore)
        .patchForm({ conai_status: 'HABITUAL_EXPORTER_6_5' });
      await settle(fixture);

      expect((hook('save-profile', root) as HTMLButtonElement).disabled).toBe(true);
    });
  });

  describe('PkgDdtPanelComponent', () => {
    const inputs = { deliveryNoteId: 'ddt1', partnerId: 'p1', partnerName: 'Alpha Srl' };

    it('lists the containers of the delivery note and flags the overdue one', async () => {
      const { root } = await render(PkgDdtPanelComponent, api, { inputs });

      expect(api['getDdtPackaging']).toHaveBeenCalledWith('ddt1');
      expect(root.querySelectorAll('[data-test="ddt-returnables"] tbody tr')).toHaveLength(2);
      expect(root.textContent).toContain('PKG.V.MOVEMENT.DELIVERY_OUT');
      expect(root.textContent).toContain('Imballaggi a rendere');
    });

    it('loads the suggestions and presets the movement with the suggested container and quantity', async () => {
      const { fixture, root } = await render(PkgDdtPanelComponent, api, { inputs });
      (hook('suggest', root) as HTMLButtonElement).click();
      await settle(fixture);
      expect(hook('suggestions', root)).not.toBeNull();

      (hook('use-suggestion-c1', root) as HTMLButtonElement).click();
      await settle(fixture);
      const preset = (
        fixture.componentInstance as unknown as { preset: () => Record<string, unknown> }
      ).preset();

      expect(preset).toMatchObject({
        partner_id: 'p1',
        partner_role: 'CUSTOMER',
        container_type_id: 'c1',
        quantity: 4,
        movement_type: 'DELIVERY_OUT',
      });
    });

    it('records the movement against the delivery note', async () => {
      const { fixture } = await render(PkgDdtPanelComponent, api, { inputs });
      await call(fixture.componentInstance, 'record', {
        partner_id: 'p1',
        partner_role: 'CUSTOMER',
        container_type_id: 'c1',
        movement_type: 'RETURN_IN',
        quantity: 2,
        document_type: 'delivery_note',
        document_id: 'ddt1',
      });

      expect(api['recordMovement']).toHaveBeenCalledWith(
        expect.objectContaining({ document_type: 'delivery_note', document_id: 'ddt1' }),
      );
      expect(api['getDdtPackaging']).toHaveBeenCalledTimes(2);
    });

    it('offers no write action to a reader', async () => {
      const { root } = await render(PkgDdtPanelComponent, api, {
        inputs: { ...inputs, canWrite: false },
      });

      expect(hook('record', root)).toBeNull();
      expect(hook('suggest', root)).toBeNull();
    });
  });

  describe('PkgInvoicePanelComponent', () => {
    it('shows the contribution lines, the deposit lines and the legal notices', async () => {
      const { root } = await render(PkgInvoicePanelComponent, api, {
        inputs: { invoiceId: 'i1', currency: 'EUR' },
      });

      expect(api['getInvoicePackaging']).toHaveBeenCalledWith('i1');
      expect(root.querySelectorAll('[data-test="invoice-contributions"] tbody tr')).toHaveLength(1);
      expect(root.querySelectorAll('[data-test="invoice-deposits"] tbody tr')).toHaveLength(1);
      expect(root.textContent).toContain('Cauzione esclusa da IVA');
      expect(root.textContent).toContain('N1');
    });

    it('enables the recalculation of a draft invoice and replaces the panel with the answer', async () => {
      const { fixture, root } = await render(PkgInvoicePanelComponent, api, {
        inputs: { invoiceId: 'i1' },
      });

      expect((hook('recalculate', root) as HTMLButtonElement).disabled).toBe(false);
      await call(fixture.componentInstance, 'recalculate');

      expect(api['recalculateInvoice']).toHaveBeenCalledWith('i1');
    });

    it('disables the recalculation when the API says it is not possible', async () => {
      api['getInvoicePackaging'].mockReturnValue(wrapped(invoicePanel(false)));
      const { fixture, root } = await render(PkgInvoicePanelComponent, api, {
        inputs: { invoiceId: 'i1' },
      });

      expect((hook('recalculate', root) as HTMLButtonElement).disabled).toBe(true);
      expect(hook('recalculate-locked', root)).not.toBeNull();
      await call(fixture.componentInstance, 'recalculate');
      expect(api['recalculateInvoice']).not.toHaveBeenCalled();
    });

    it('reports a refused recalculation with the detail of the API', async () => {
      api['recalculateInvoice'].mockReturnValue(
        throwError(
          () => new HttpErrorResponse({ status: 422, error: { detail: 'Invoice is locked' } }),
        ),
      );
      const { fixture } = await render(PkgInvoicePanelComponent, api, {
        inputs: { invoiceId: 'i1' },
      });
      await call(fixture.componentInstance, 'recalculate');

      expect(TestBed.inject(NzMessageService).error).toHaveBeenCalledWith('Invoice is locked');
    });
  });
});
