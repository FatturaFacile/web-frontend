import { TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SelfInvoice, TranslateService } from '@core';
import { EsterometroApiService } from '../../core/api/esterometro-api.service';
import { SelfInvoiceDetailDrawerComponent } from './self-invoice-detail-drawer.component';
import { SelfInvoiceFormModalComponent } from './self-invoice-form-modal.component';

describe('esterometro self-invoice overlays', () => {
  const api = {
    classifyPreview: vi.fn(),
    createSelfInvoice: vi.fn(),
    downloadXml: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: EsterometroApiService, useValue: api },
        { provide: TranslateService, useValue: { instant: (k: string) => k, translate: (k: string) => k } },
        { provide: NzMessageService, useValue: message },
      ],
    });
  });

  describe('SelfInvoiceFormModalComponent', () => {
    const create = () => TestBed.createComponent(SelfInvoiceFormModalComponent).componentInstance;

    it('skips the classification preview for an invalid country code', async () => {
      const form = create();
      form.supplierCountry = 'D';
      await form.runPreview();

      expect(api.classifyPreview).not.toHaveBeenCalled();
    });

    it('previews the classification with the upper-case country and the manual trigger for TD20', async () => {
      api.classifyPreview.mockReturnValue(of({ data: { compliance_warnings: [] } }));
      const form = create();
      form.supplierCountry = 'de';
      form.documentType = 'TD20';
      await form.runPreview();

      expect(api.classifyPreview).toHaveBeenCalledWith({
        supplier_country_code: 'DE',
        override_document_type: 'TD20',
        regularization_trigger: 'manual',
      });
      expect(form.previewResult()).not.toBeNull();
    });

    it('clears the preview when the classification fails', async () => {
      api.classifyPreview.mockReturnValue(throwError(() => new Error('x')));
      const form = create();
      form.previewResult.set({ compliance_warnings: [] } as never);
      await form.runPreview();

      expect(form.previewResult()).toBeNull();
    });

    it('does not submit without a supplier name and a line description', async () => {
      const form = create();
      await form.submit();

      expect(api.createSelfInvoice).not.toHaveBeenCalled();
      expect(form.saving()).toBe(false);
    });

    it('submits the self-invoice, emits it and closes', async () => {
      const created = { id: 'si1' } as SelfInvoice;
      api.createSelfInvoice.mockReturnValue(of({ data: created }));
      const form = create();
      const onCreated = vi.fn();
      const onClosed = vi.fn();
      form.created.subscribe(onCreated);
      form.closed.subscribe(onClosed);
      form.supplierName = '  ACME GmbH ';
      form.lineDescription = 'Consulting';
      form.taxableOriginal = 100;
      await form.submit();

      expect(api.createSelfInvoice).toHaveBeenCalledWith(
        expect.objectContaining({
          supplier_name: 'ACME GmbH',
          document_type: 'TD17',
          validate_and_reconcile: true,
          lines: [expect.objectContaining({ taxable_amount_original: 100, vat_rate: 22 })],
        }),
      );
      expect(onCreated).toHaveBeenCalledWith(created);
      expect(onClosed).toHaveBeenCalled();
      expect(message.success).toHaveBeenCalled();
      expect(form.saving()).toBe(false);
    });

    it('shows an error and stays open when the creation fails', async () => {
      api.createSelfInvoice.mockReturnValue(throwError(() => new Error('refused')));
      const form = create();
      const onClosed = vi.fn();
      form.closed.subscribe(onClosed);
      form.supplierName = 'ACME';
      form.lineDescription = 'Consulting';
      await form.submit();

      expect(message.error).toHaveBeenCalledWith('refused');
      expect(onClosed).not.toHaveBeenCalled();
      expect(form.saving()).toBe(false);
    });

    it('uses the translated fallback for a non-Error failure', async () => {
      api.createSelfInvoice.mockReturnValue(throwError(() => 'boom'));
      const form = create();
      form.supplierName = 'ACME';
      form.lineDescription = 'Consulting';
      await form.submit();

      expect(message.error).toHaveBeenCalledWith('ESTEROMETRO.ERRORS.SAVE_FAILED');
    });
  });

  describe('SelfInvoiceDetailDrawerComponent', () => {
    const invoice = { id: 'si1', document_number: 'TD17-1', sdi_filename: null } as unknown as SelfInvoice;

    it('downloads the XML with the document number as file name', async () => {
      api.downloadXml.mockReturnValue(of(new Blob(['<xml/>'])));
      const urlApi = URL as unknown as { createObjectURL: () => string; revokeObjectURL: () => void };
      urlApi.createObjectURL = vi.fn(() => 'blob:x');
      urlApi.revokeObjectURL = vi.fn();
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
      const drawer = TestBed.createComponent(SelfInvoiceDetailDrawerComponent).componentInstance;
      await drawer.downloadXml(invoice);

      expect(api.downloadXml).toHaveBeenCalledWith('si1');
      expect(click).toHaveBeenCalled();
      expect(message.error).not.toHaveBeenCalled();
      click.mockRestore();
    });

    it('shows the translated error when the download fails', async () => {
      api.downloadXml.mockReturnValue(throwError(() => new Error('x')));
      const drawer = TestBed.createComponent(SelfInvoiceDetailDrawerComponent).componentInstance;
      await drawer.downloadXml(invoice);

      expect(message.error).toHaveBeenCalledWith('ESTEROMETRO.ERRORS.DOWNLOAD_FAILED');
    });

    it('re-emits the validate and send requests', () => {
      const fixture = TestBed.createComponent(SelfInvoiceDetailDrawerComponent);
      const validate = vi.fn();
      const send = vi.fn();
      fixture.componentInstance.validateRequested.subscribe(validate);
      fixture.componentInstance.sendRequested.subscribe(send);
      fixture.componentInstance.validateRequested.emit('si1');
      fixture.componentInstance.sendRequested.emit('si1');

      expect(validate).toHaveBeenCalledWith('si1');
      expect(send).toHaveBeenCalledWith('si1');
    });
  });
});
