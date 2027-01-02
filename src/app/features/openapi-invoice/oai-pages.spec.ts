import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OpenApiInvoiceApiService, PermissionsService } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_PASSWORD } from '../../../testing/credentials';
import { OaiConfigurationsComponent } from './oai-configurations.component';
import { OaiInvoicesComponent } from './oai-invoices.component';
import { OaiReceiptsComponent } from './oai-receipts.component';

const envelope = <T>(data: T, meta?: Record<string, unknown>) =>
  of({ success: true, message: '', data, meta });

const refused = (code: string) =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { code } }));

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

const invoice = {
  id: 'i1',
  country: 'FR',
  remote_id: 'remote-1',
  direction: 'incoming',
  state: 'FAILED',
  external_status: 'REFUSED',
  document_number: 'DOC-1',
  issue_date: '2026-03-01',
  currency: 'EUR',
  total_amount_including_tax: '120.00',
  details: { note: 'raw' },
  attachments: [{ fileName: null }, { fileName: 'annex.pdf' }],
  has_xml: true,
  has_pdf: true,
  simulated: true,
  attempts: 2,
  error_code: 'rejected',
  error_message: 'Rejected by the platform',
  last_synced_at: null,
  events: [
    {
      id: 'e1',
      state: 'SENT',
      external_status: 'OK',
      message: 'Sent',
      source: 'api',
      occurred_at: '2026-03-01T10:00:00Z',
    },
    {
      id: 'e2',
      state: null,
      external_status: null,
      message: null,
      source: 'webhook',
      occurred_at: '2026-03-02T10:00:00Z',
    },
  ],
};

const configuration = {
  id: 'c1',
  country: 'IT',
  fiscal_id: 'IT00000000000',
  name: 'Acme',
  email: 'admin@acme.example',
  active: false,
  flags: { receipts: true },
  stores: [
    {
      store_id: 's1',
      label: 'Shop',
      cash_registers: [{ cr_id: 'cr1', label: 'Till', status: 'active' }],
    },
  ],
  api_configurations: [],
  webhooks_registered_at: null,
  last_synced_at: null,
};

const receipt = {
  id: 'r1',
  kind: 'receipt',
  remote_id: 'rem-1',
  type: 'sale',
  status: 'ready',
  document_number: 'R-1',
  document_date: '2026-03-01T10:00:00Z',
  total_amount: '30.00',
  error_code: 'E1',
  error_message: 'Late',
  queued_window_notice_at: '2026-03-01T23:56:00Z',
  items: [{ id: 'it1', description: 'Coffee', quantity: '3', return: 1 }],
  is_voidable: true,
  is_returnable: true,
  store_id: 's1',
  cr_id: 'cr1',
  cashier_id: 'cash1',
};

describe('OpenAPI invoice pages', () => {
  const createApi = () => ({
    listInvoices: vi.fn(() => envelope([invoice])),
    getInvoice: vi.fn(() => envelope(invoice)),
    validateXml: vi.fn(() => envelope({ valid: false, message: 'Missing field' })),
    sendItalianInvoice: vi.fn(() => envelope({})),
    sendForeignInvoice: vi.fn(() => envelope({})),
    importInvoice: vi.fn(() => envelope({})),
    simulateSupplierInvoice: vi.fn(() => envelope({})),
    syncInvoices: vi.fn(() => envelope({})),
    refreshInvoice: vi.fn(() => envelope(invoice)),
    retryInvoice: vi.fn(() => envelope({})),
    respondToInvoice: vi.fn(() => envelope(invoice)),
    downloadInvoice: vi.fn(() => of(new Blob(['x']))),
    downloadAttachment: vi.fn(() => of(new Blob(['x']))),
    listConfigurations: vi.fn(() => envelope([configuration])),
    syncConfigurations: vi.fn(() => envelope({})),
    createConfiguration: vi.fn(() => envelope(configuration)),
    updateConfiguration: vi.fn(() => envelope(configuration)),
    refreshConfiguration: vi.fn(() => envelope(configuration)),
    deleteConfiguration: vi.fn(() => of(undefined)),
    registerCallbacks: vi.fn(() => envelope(configuration)),
    updateStoreCashRegisters: vi.fn(() => envelope(configuration)),
    updateCashRegister: vi.fn(() => envelope(configuration)),
    getAnnuaire: vi.fn(() => envelope({ siren: '123456789' })),
    updateAnnuaire: vi.fn(() => envelope({})),
    deleteAnnuaire: vi.fn(() => of(undefined)),
    listReceipts: vi.fn(() => envelope([receipt])),
    createReceipt: vi.fn(() => envelope({}, { queue_window: { active: true } })),
    syncReceipts: vi.fn(() => envelope({})),
    refreshReceipt: vi.fn(() => envelope({})),
    returnReceiptItems: vi.fn(() => envelope({})),
    voidReceipt: vi.fn(() => envelope({})),
    getReturnableItems: vi.fn(() =>
      envelope([{ id: 7, description: 'Tea', returnable_quantity: '4' }]),
    ),
  });

  const message = { success: vi.fn(), error: vi.fn(), warning: vi.fn() };
  let api: ReturnType<typeof createApi>;

  const render = async <T>(component: Type<T>): Promise<ComponentFixture<T>> => {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    await settle(fixture);
    return fixture;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: OpenApiInvoiceApiService, useValue: api },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
        { provide: NzMessageService, useValue: message },
      ],
    });
  });

  afterEach(() => vi.restoreAllMocks());

  describe('invoices', () => {
    it('lists the invoices with the chosen filters and shows the detail', async () => {
      const fixture = await render(OaiInvoicesComponent);
      const component = fixture.componentInstance;

      expect(fixture.nativeElement.textContent).toContain('DOC-1');

      component['country'] = 'IT';
      component['direction'] = 'outgoing';
      component['states'] = ['DONE', 'SENT'];
      component['search'] = ' 2026 ';
      await component['reload']();
      expect(api.listInvoices).toHaveBeenLastCalledWith({
        country: 'IT',
        direction: 'outgoing',
        state: 'DONE,SENT',
        document_number: '2026',
      });

      await component['open'](invoice as never);
      await settle(fixture);
      expect(api.getInvoice).toHaveBeenCalledWith('i1');
      expect(component['store'].detail()?.id).toBe('i1');
    });

    it('syncs, refreshes, retries and answers a French invoice', async () => {
      const component = (await render(OaiInvoicesComponent)).componentInstance;

      await component['sync']();
      expect(api.syncInvoices).not.toHaveBeenCalled();
      component['syncCountry'] = 'IT';
      await component['sync']();
      await component['refresh'](invoice as never);
      await component['retry'](invoice as never);
      component['reasonCode'] = 'OTHER';
      component['reason'] = ' wrong amount ';
      await component['respond'](invoice as never);

      expect(api.respondToInvoice).toHaveBeenCalledWith('i1', {
        status: 'accepted',
        reason_code: 'OTHER',
        reason: 'wrong amount',
      });
      expect(message.success).toHaveBeenCalledTimes(4);

      api.syncInvoices.mockReturnValueOnce(refused('remote'));
      await component['sync']();
      expect(message.error).toHaveBeenCalledTimes(1);
    });

    it('downloads the files of an invoice', async () => {
      const component = (await render(OaiInvoicesComponent)).componentInstance;

      await component['download'](invoice as never, 'xml');
      await component['downloadAttachment'](invoice as never, 0, null);
      expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(2);

      api.downloadInvoice.mockReturnValueOnce(refused('gone'));
      api.downloadAttachment.mockReturnValueOnce(refused('gone'));
      await component['download'](invoice as never, 'pdf');
      await component['downloadAttachment'](invoice as never, 1, 'annex.pdf');
      expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(2);
    });

    it('requires the XML or the fiscal id before an XML flow', async () => {
      const fixture = await render(OaiInvoicesComponent);
      const component = fixture.componentInstance;

      await component['submitXml']();
      component['openXml']('send');
      await settle(fixture);
      await component['submitXml']();
      expect(component['formError']()).toBe('openapiInvoice.error.requiredFields');

      component['openXml']('simulate');
      await settle(fixture);
      await component['submitXml']();
      expect(component['formError']()).toBe('openapiInvoice.error.requiredFields');
      expect(api.sendItalianInvoice).not.toHaveBeenCalled();
      expect(api.simulateSupplierInvoice).not.toHaveBeenCalled();
    });

    it('validates, sends, imports and simulates an Italian XML', async () => {
      const fixture = await render(OaiInvoicesComponent);
      const component = fixture.componentInstance;

      component['openXml']('validate');
      await component['pickXml']({
        target: { files: [{ text: () => Promise.resolve('<xml/>') }] },
      } as never);
      await component['submitXml']();
      await settle(fixture);
      expect(api.validateXml).toHaveBeenCalledWith('<xml/>');

      component['openXml']('send');
      component['patchXml']({
        xml: '<a/>',
        signature_user: ' me ',
        signature_password: TEST_PASSWORD,
      });
      await settle(fixture);
      await component['submitXml']();
      expect(api.sendItalianInvoice).toHaveBeenCalledWith({
        xml: '<a/>',
        send_now: true,
        signature_user: 'me',
        signature_password: TEST_PASSWORD,
      });
      expect(component['xmlMode']()).toBeNull();

      component['openXml']('import');
      component['patchXml']({
        xml: '<b/>',
        sdi_status: 'DELIVERED',
        sdi_id: ' 9 ',
        sdi_filename: 'f.xml',
        sdi_message: 'ok',
        invoice_date: '2026-03-01',
      });
      await settle(fixture);
      await component['submitXml']();
      expect(api.importInvoice).toHaveBeenCalledWith({
        invoice: '<b/>',
        details: {
          sdi_status: 'DELIVERED',
          sdi_id: '9',
          sdi_filename: 'f.xml',
          sdi_message: 'ok',
          invoice_date: '2026-03-01',
        },
      });

      component['openXml']('simulate');
      component['patchXml']({ fiscal_id: ' IT1 ' });
      await component['submitXml']();
      expect(api.simulateSupplierInvoice).toHaveBeenCalledWith('IT1', undefined);
    });

    it('builds an EU invoice and refuses an incomplete one', async () => {
      const fixture = await render(OaiInvoicesComponent);
      const component = fixture.componentInstance;

      component['openForeign']();
      await settle(fixture);
      await component['submitForeign']();
      expect(component['formError']()).toBe('openapiInvoice.error.requiredFields');

      component['patchForeign']({
        document_number: ' F-1 ',
        issue_date: '2026-03-01',
        currency: 'eur',
        sender_name: 'Sender',
        sender_country: 'it',
        sender_fiscal_id: 'IT1',
        sender_email: 's@example.com',
        recipient_name: 'Recipient',
        recipient_country: 'fr',
        recipient_vat: 'FR1',
        recipient_email: 'r@example.com',
        extra: 'not json',
      });
      component['addLine']();
      component['removeLine'](1);
      component['patchLine'](0, { description: 'Service', unit_price: 10 });
      await component['submitForeign']();
      expect(component['formError']()).toBe('openapiInvoice.error.invalidJson');

      component['patchForeign']({ extra: '{"local_invoice_id":"L1"}' });
      await component['submitForeign']();
      expect(api.sendForeignInvoice).toHaveBeenCalledWith(
        'FR',
        expect.objectContaining({
          local_invoice_id: 'L1',
          document_number: 'F-1',
          currency: 'EUR',
          recipient: {
            name: 'Recipient',
            country: 'FR',
            vat_id: 'FR1',
            email: 'r@example.com',
          },
        }),
      );
      expect(component['foreignOpen']()).toBe(false);
    });

    it('offers only the invoice and credit note types worldwide', async () => {
      const component = (await render(OaiInvoicesComponent)).componentInstance;

      component['patchForeign']({ type: '384' });
      component['patchForeign']({ country: 'WW' });

      expect(component['typesFor']('WW')).toEqual(['380', '381']);
      expect(component['foreignForm']().type).toBe('380');
    });
  });

  describe('configurations', () => {
    it('lists the companies and runs the row actions', async () => {
      const fixture = await render(OaiConfigurationsComponent);
      const component = fixture.componentInstance;

      expect(fixture.nativeElement.textContent).toContain('Acme');

      await component['sync']();
      await component['refresh'](configuration as never);
      await component['bindCallbacks'](configuration as never);
      await component['remove'](configuration as never);
      expect(message.success).toHaveBeenCalledTimes(4);

      api.syncConfigurations.mockReturnValueOnce(refused('remote'));
      await component['sync']();
      expect(message.error).toHaveBeenCalledTimes(1);
    });

    it('registers an Italian company with its optional data', async () => {
      const fixture = await render(OaiConfigurationsComponent);
      const component = fixture.componentInstance;

      component['openCreate']();
      await settle(fixture);
      await component['create']();
      expect(component['formError']()).toBe('openapiInvoice.error.requiredFields');

      component['patchCreate']({
        fiscal_id: ' IT1 ',
        name: 'Acme',
        email: 'a@acme.example',
        street_address: 'Via Roma',
        province: 'mi',
        tax_code: 'TC',
        password: TEST_PASSWORD,
        pin: '0000',
        stores: 'One, , Two',
      });
      await settle(fixture);
      await component['create']();

      expect(api.createConfiguration).toHaveBeenCalledWith(
        expect.objectContaining({
          fiscal_id: 'IT1',
          merchant_address: expect.objectContaining({ province: 'MI' }),
          receipts_authentication: { taxCode: 'TC', password: TEST_PASSWORD, pin: '0000' },
          stores: [{ label: 'One' }, { label: 'Two' }],
        }),
      );
      expect(component['createOpen']()).toBe(false);
    });

    it('registers a French company with its VAT id and address country', async () => {
      const fixture = await render(OaiConfigurationsComponent);
      const component = fixture.componentInstance;

      component['openCreate']();
      component['patchCreate']({
        country: 'FR',
        fiscal_id: '1',
        name: 'Acme',
        email: 'a@acme.example',
        vat_id: ' FR9 ',
        address_country: 'fr',
      });
      await settle(fixture);
      await component['create']();

      expect(api.createConfiguration).toHaveBeenCalledWith(
        expect.objectContaining({
          vat_id: 'FR9',
          address: expect.objectContaining({ country: 'FR' }),
        }),
      );
    });

    it('saves the flags and the cash registers of a store', async () => {
      const fixture = await render(OaiConfigurationsComponent);
      const component = fixture.componentInstance;

      await component['saveEdit']();
      component['openEdit'](configuration as never);
      await settle(fixture);
      component['patchEdit']('receipts', false);
      await component['saveEdit']();
      expect(api.updateConfiguration).toHaveBeenCalledWith('c1', { receipts: false });
      expect(component['editing']()).toBeNull();

      expect(component['storesOf']()).toBeNull();
      await component['renameRegister']('s1', 'cr1', 'Till');
      component['stores'].set(configuration as never);
      await settle(fixture);
      component['setRegisterLabel']('s1', 'cr1', ' Front ');
      await component['renameRegister']('s1', 'cr1', 'Till');
      expect(api.updateCashRegister).toHaveBeenCalledWith('c1', 's1', 'cr1', 'Front');

      await component['addRegister']('s1', configuration.stores[0].cash_registers);
      expect(api.updateStoreCashRegisters).not.toHaveBeenCalled();
      component['setNewRegister']('s1', 'Back');
      await component['addRegister']('s1', configuration.stores[0].cash_registers);
      expect(api.updateStoreCashRegisters).toHaveBeenCalledWith('c1', 's1', [
        { cr_id: 'cr1', label: 'Till' },
        { label: 'Back' },
      ]);
    });

    it('subscribes and withdraws a French company in the annuaire', async () => {
      const fixture = await render(OaiConfigurationsComponent);
      const component = fixture.componentInstance;

      await component['saveAnnuaire']();
      await component['withdrawAnnuaire']();
      await component['openAnnuaire'](configuration as never);
      await settle(fixture);
      expect(component['annuaireCurrent']()).toEqual({ siren: '123456789' });

      await component['saveAnnuaire']();
      expect(component['formError']()).toBe('openapiInvoice.error.requiredFields');

      await component['pickProof']({ target: { files: [] } } as never);
      await component['pickProof']({
        target: {
          files: [{ arrayBuffer: () => Promise.resolve(new Uint8Array([65, 66]).buffer) }],
        },
      } as never);
      component['patchAnnuaire']({
        legal_form: 'SAS',
        registered_address: 'Rue 1',
        signatory_name: 'A',
        signatory_surname: 'B',
        signatory_title: 'CEO',
        signatory_email: 'a@b.example',
        place: ' Paris ',
        start_date: '2026-03-01',
        previous_name: 'Old',
        previous_siren: '987',
      });
      await component['saveAnnuaire']();
      expect(api.updateAnnuaire).toHaveBeenCalledWith(
        'c1',
        expect.objectContaining({
          proof_of_authority: 'QUI=',
          place: 'Paris',
          previous_platform: { name: 'Old', siren: '987' },
        }),
      );
      expect(component['annuaireRow']()).toBeNull();

      await component['openAnnuaire'](configuration as never);
      await component['withdrawAnnuaire']();
      expect(api.deleteAnnuaire).toHaveBeenCalledWith('c1');
      expect(component['annuaireRow']()).toBeNull();
    });
  });

  describe('receipts', () => {
    it('lists the receipts, filters them and runs the row actions', async () => {
      const fixture = await render(OaiReceiptsComponent);
      const component = fixture.componentInstance;

      expect(fixture.nativeElement.textContent).toContain('R-1');

      component['statuses'] = ['ready', 'failed'];
      component['types'] = ['sale'];
      component['search'] = ' R ';
      await component['reload']();
      expect(api.listReceipts).toHaveBeenLastCalledWith('receipt', {
        status: 'ready,failed',
        type: 'sale',
        document_number: 'R',
      });

      await component['sync']();
      await component['refresh'](receipt as never);
      await component['voidReceipt'](receipt as never);
      expect(message.success).toHaveBeenCalledTimes(3);
      expect(component['voidable']({ ...receipt, status: 'voided' } as never)).toBe(false);
      expect(component['returnable'](receipt as never)).toBe(true);

      await component['switchKind']('e-receipt');
      expect(component['statuses']).toEqual([]);
      expect(component['voidable']({ kind: 'e-receipt', is_voidable: false } as never)).toBe(false);
      expect(component['returnable']({ kind: 'e-receipt', is_returnable: true } as never)).toBe(
        true,
      );
    });

    it('issues an e-receipt with the amounts as text and warns inside the queue window', async () => {
      const fixture = await render(OaiReceiptsComponent);
      const component = fixture.componentInstance;
      await component['switchKind']('e-receipt');

      component['openIssue']();
      await settle(fixture);
      await component['issue']();
      expect(component['formError']()).toBe('openapiInvoice.error.requiredFields');

      component['patchIssue']({
        fiscal_id: ' IT1 ',
        cash: 5,
        electronic: 1,
        ticket_amount: 2,
        ticket_quantity: 1,
        discount: 1,
        lottery_code: 'abc',
        store_id: 's1',
        cr_id: 'cr1',
        cashier_id: 'me',
        customer_tax_code: 'tc',
        additional_text: 'thanks',
      });
      component['addLine']();
      component['removeLine'](1);
      component['patchLine'](0, { description: 'Coffee', unit_price: 5, discount: 1 });
      await settle(fixture);
      await component['issue']();

      expect(api.createReceipt).toHaveBeenCalledWith(
        'e-receipt',
        expect.objectContaining({
          fiscal_id: 'IT1',
          cash_payment_amount: '5.00',
          electronic_payment_amount: '1.00',
          lottery_code: 'ABC',
          customer_tax_code: 'TC',
        }),
      );
      expect(component['issueOpen']()).toBe(false);
      expect(message.warning).toHaveBeenCalledTimes(1);
    });

    it('returns no more than what was sold', async () => {
      const fixture = await render(OaiReceiptsComponent);
      const component = fixture.componentInstance;

      expect(component['returnRows']()).toEqual([]);
      await component['confirmReturn']();
      await component['openReturn'](receipt as never);
      await settle(fixture);
      expect(component['returnRows']()).toEqual([
        { id: 'it1', description: 'Coffee', available: 2 },
      ]);

      component['setReturnQuantity']('it1', 3);
      await component['confirmReturn']();
      expect(component['formError']()).toBe('openapiInvoice.error.returnQuantity');

      component['setReturnQuantity']('it1', 2);
      await component['confirmReturn']();
      expect(api.returnReceiptItems).toHaveBeenCalledWith('receipt', 'r1', {
        items: [{ id: 'it1', quantity: 2 }],
      });
      expect(component['returning']()).toBeNull();
    });

    it('returns the items of an e-receipt with its store and register', async () => {
      const fixture = await render(OaiReceiptsComponent);
      const component = fixture.componentInstance;
      await component['switchKind']('e-receipt');

      await component['openReturn']({ ...receipt, kind: 'e-receipt' } as never);
      await settle(fixture);
      component['setReturnQuantity']('7', 4);
      await component['confirmReturn']();

      expect(api.returnReceiptItems).toHaveBeenCalledWith('e-receipt', 'r1', {
        items: [{ id: 7, quantity: 4 }],
        store_id: 's1',
        cr_id: 'cr1',
        cashier_id: 'cash1',
      });
    });
  });
});
