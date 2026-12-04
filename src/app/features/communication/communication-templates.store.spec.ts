import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CommunicationApiService, InvoicingExtraApiService } from '@core';
import { CommunicationTemplatesStore, templateErrorMessage } from './communication-templates.store';
import { insertAt, placeholderToken } from './communication-templates.component';

const template = { id: 't1', code: 'document.invoice', channel: 'email', locale: 'it', subject: 'S', body: 'B', is_active: true };
const placeholder = { name: 'client_name', group: 'client', sample: 'Rossi', description: 'Client' };
const preview = { subject: 'S', body: 'B', placeholders: [], unresolved: [], uses_sample_data: true, variables: {} };

describe('CommunicationTemplatesStore', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let invoicing: Record<string, ReturnType<typeof vi.fn>>;
  let store: InstanceType<typeof CommunicationTemplatesStore>;

  beforeEach(() => {
    api = {
      getTemplates: vi.fn(() => of({ data: [template], meta: {} })),
      getPlaceholders: vi.fn(() => of({ data: [placeholder] })),
      createTemplate: vi.fn(() => of({ data: template })),
      updateTemplate: vi.fn(() => of({ data: template })),
      deleteTemplate: vi.fn(() => of({ data: { id: 't1' } })),
      livePreview: vi.fn(() => of({ data: preview })),
      downloadLetterPdf: vi.fn(() => of(new Blob(['%PDF']))),
    };
    invoicing = { getInvoices: vi.fn(() => of({ data: [{ id: 'i1', invoice_number: 'FT-1' }], meta: {} })) };
    TestBed.configureTestingModule({
      providers: [
        CommunicationTemplatesStore,
        { provide: CommunicationApiService, useValue: api },
        { provide: InvoicingExtraApiService, useValue: invoicing },
      ],
    });
    store = TestBed.inject(CommunicationTemplatesStore);
  });

  it('loads the templates and the placeholder catalogue once', async () => {
    expect(await store.load()).toBe(true);
    await store.load();
    expect(store.templates()).toHaveLength(1);
    expect(api['getPlaceholders']).toHaveBeenCalledTimes(1);
  });

  it('creates a template without an id and updates one with an id', async () => {
    const payload = { code: 'x.y', channel: 'email', locale: 'it', body: 'B' } as const;
    await store.save(null, payload);
    expect(api['createTemplate']).toHaveBeenCalledWith(payload);
    await store.save('t1', payload);
    expect(api['updateTemplate']).toHaveBeenCalledWith('t1', payload);
  });

  it('deletes a template and refreshes the list', async () => {
    expect(await store.remove('t1')).toBe(true);
    expect(api['getTemplates']).toHaveBeenCalled();
  });

  it('keeps the validation message when a template is refused', async () => {
    api['createTemplate'].mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 422, error: { errors: { body: ['Bad braces.'] } } })),
    );
    expect(await store.save(null, { code: 'x.y', channel: 'email', locale: 'it', body: '{{ A }}' })).toBe(false);
    expect(store.error()).toBe('Bad braces.');
  });

  it('stores the live preview and keeps the last one when a render fails', async () => {
    await store.renderPreview({ body: 'B' });
    expect(store.preview()?.body).toBe('B');
    api['livePreview'].mockReturnValue(throwError(() => new Error('offline')));
    await store.renderPreview({ body: 'B2' });
    expect(store.preview()?.body).toBe('B');
    expect(store.error()).toBe('COMM_TEMPLATES.PREVIEW_ERROR');
    expect(store.previewing()).toBe(false);
  });

  it('returns the letter PDF, or null with an error when it fails', async () => {
    expect(await store.letterPdf({ body: 'B' })).toBeInstanceOf(Blob);
    api['downloadLetterPdf'].mockReturnValue(throwError(() => new Error('x')));
    expect(await store.letterPdf({ body: 'B' })).toBeNull();
    expect(store.error()).toBe('COMM_TEMPLATES.PDF_ERROR');
  });

  it('searches the invoices to preview with and empties the list on failure', async () => {
    await store.searchInvoices('FT');
    expect(invoicing['getInvoices']).toHaveBeenCalledWith({ search: 'FT', per_page: 20 });
    expect(store.invoices()).toHaveLength(1);
    invoicing['getInvoices'].mockReturnValue(throwError(() => new Error('x')));
    await store.searchInvoices('x');
    expect(store.invoices()).toEqual([]);
  });

  it('clears the preview', async () => {
    await store.renderPreview({ body: 'B' });
    store.clearPreview();
    expect(store.preview()).toBeNull();
  });
});

describe('template editor helpers', () => {
  it('writes a placeholder as it appears in a template', () => {
    expect(placeholderToken('client_name')).toBe('{{ client_name }}');
  });

  it('inserts a placeholder at the cursor and appends it without one', () => {
    expect(insertAt('Dear ,', '{{ client_name }}', 5)).toBe('Dear {{ client_name }},');
    expect(insertAt('Dear', ' X', null)).toBe('Dear X');
    expect(insertAt('Dear', ' X', 99)).toBe('Dear X');
  });

  it('returns null for errors that are not HTTP errors', () => {
    expect(templateErrorMessage(new Error('x'))).toBeNull();
  });
});
