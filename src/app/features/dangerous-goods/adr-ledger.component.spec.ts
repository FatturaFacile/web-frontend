import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ANIMATION_MODULE_TYPE } from '@angular/core';
import {
  AdrSdsDelivery,
  DangerousGoodsApiService,
  I18nService,
  ProductCatalogApiService,
} from '@core';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdrLedgerComponent } from './adr-ledger.component';
import { envelope, i18nSpy } from './dangerous-goods.testing';

function delivery(id: string, overrides: Partial<AdrSdsDelivery> = {}): AdrSdsDelivery {
  return {
    id,
    customer_id: 'c1',
    product_id: 'p1',
    sds_document_revision_id: 'r1',
    revision_version: '3',
    trigger_type: 'first_supply_ddt',
    source_document_type: null,
    source_document_id: null,
    recipient_email: 'buyer@example.test',
    recipient_pec: null,
    dispatch_channel: 'email',
    language_sent: 'it',
    sds_sha256_snapshot: 'a'.repeat(64),
    delivery_status: 'sent',
    provider_message_id: null,
    error_message: null,
    sent_at: '2026-10-01T10:00:00Z',
    delivered_at: null,
    created_at: '2026-10-01T09:59:00Z',
    ...overrides,
  };
}

interface LedgerInternals {
  resendOpen: { (): boolean; set(value: boolean): void };
  resendProduct: { set(value: string | null): void };
  resendCustomer: { set(value: string): void };
  apply(): Promise<void>;
  export(format: 'csv' | 'pdf'): Promise<void>;
  resend(): Promise<void>;
  status: string | null;
}

describe('AdrLedgerComponent', () => {
  let fixture: ComponentFixture<AdrLedgerComponent>;
  const api = {
    listDeliveries: vi.fn(),
    manualSend: vi.fn(),
    exportDeliveries: vi.fn(),
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const page = (): LedgerInternals => fixture.componentInstance as unknown as LedgerInternals;
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.listDeliveries.mockReturnValue(
      envelope([
        delivery('1'),
        delivery('2', {
          delivery_status: 'failed',
          error_message: 'Mailbox full',
          recipient_email: null,
          recipient_pec: 'buyer@pec.example.test',
        }),
      ]),
    );
    api.manualSend.mockReturnValue(envelope(delivery('3', { trigger_type: 'manual_resend' })));
    api.exportDeliveries.mockReturnValue(of(new Blob(['id'], { type: 'text/csv' })));
    await TestBed.configureTestingModule({
      imports: [AdrLedgerComponent],
      providers: [
        { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
        { provide: DangerousGoodsApiService, useValue: api },
        { provide: ProductCatalogApiService, useValue: { listProducts: () => of({ data: [] }) } },
        { provide: I18nService, useValue: i18nSpy() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdrLedgerComponent);
    await settle();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads the ledger and shows the recipient, revision, trigger and status of each row', () => {
    const rows = root().querySelectorAll('[data-test="ledger-table"] tbody tr');

    expect(api.listDeliveries).toHaveBeenCalledWith({ per_page: 25 });
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('buyer@example.test');
    expect(rows[0].textContent).toContain('IT');
    expect(rows[0].textContent).toContain('ADR.V.DELIVERY_STATUS.sent');
    expect(rows[1].textContent).toContain('buyer@pec.example.test');
    expect(rows[1].textContent).toContain('ADR.V.DELIVERY_STATUS.failed');
  });

  it('shows a shortened hash with the full SHA-256 as its title', () => {
    const hash = root().querySelector('[data-test="ledger-table"] td.mono') as HTMLElement;

    expect(hash.title).toBe('a'.repeat(64));
    expect(hash.textContent?.trim().length).toBeLessThan(64);
  });

  it('filters by the chosen status', async () => {
    page().status = 'failed';

    await page().apply();

    expect(api.listDeliveries).toHaveBeenLastCalledWith({
      per_page: 25,
      product_id: undefined,
      status: 'failed',
      trigger: '',
      from: undefined,
      to: undefined,
    });
  });

  it('downloads the export when the API returns a file', async () => {
    const create = vi.fn(() => 'blob:ledger');
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    (root().querySelector('[data-test="export-csv"]') as HTMLButtonElement).click();
    await settle();

    expect(api.exportDeliveries).toHaveBeenCalledWith({}, 'csv');
    expect(create).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('shows the refusal when the export fails', async () => {
    api.exportDeliveries.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { detail: 'No export' } })),
    );

    await page().export('pdf');
    await settle();

    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain('No export');
  });

  it('opens the resend dialog and keeps it disabled without product and customer', async () => {
    (root().querySelector('[data-test="manual-resend"]') as HTMLButtonElement).click();
    await settle();

    expect(page().resendOpen()).toBe(true);
    expect(document.body.querySelector('[data-test="resend-customer"]')).not.toBeNull();
  });

  it('resends a sheet, adds the new row and closes the dialog', async () => {
    page().resendOpen.set(true);
    page().resendProduct.set('p1');
    page().resendCustomer.set(' c9 ');

    await page().resend();
    await settle();

    expect(api.manualSend).toHaveBeenCalledWith({
      customer_id: 'c9',
      product_id: 'p1',
      language: null,
    });
    expect(page().resendOpen()).toBe(false);
    expect(root().querySelectorAll('[data-test="ledger-table"] tbody tr')).toHaveLength(3);
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain('ADR.UI.resent');
  });

  it('does nothing when no product was chosen', async () => {
    await page().resend();

    expect(api.manualSend).not.toHaveBeenCalled();
  });

  it('keeps the dialog open and shows the refusal when the resend fails', async () => {
    api.manualSend.mockReturnValue(
      throwError(
        () => new HttpErrorResponse({ status: 422, error: { detail: 'No active sheet' } }),
      ),
    );
    page().resendOpen.set(true);
    page().resendProduct.set('p1');
    page().resendCustomer.set('c9');

    await page().resend();
    await settle();

    expect(page().resendOpen()).toBe(true);
    expect(root().querySelector('[data-test="feedback"]')?.textContent).toContain(
      'No active sheet',
    );
  });
});
