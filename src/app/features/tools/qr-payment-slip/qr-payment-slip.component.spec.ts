import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToolDraftsApiService } from '@core/api/tool-drafts-api.service';
import { ToolQrApiService } from '@core/api/tool-qr-api.service';
import { PdfPreviewRenderer } from '../../../shared/components/pdf-preview/pdf-preview-renderer.service';
import { toolDraftsApiMock } from '../../../../testing/tool-drafts';
import { TOOL_CALCULATION_DELAY_MS } from '../tool-calculation';
import { QrPaymentSlipComponent } from './qr-payment-slip.component';

const answer = {
  issues: [] as string[],
  reference_type: 'QRR',
  reference: '00 00000 00000 00000 00000 12348',
  payload: 'SPC',
};

describe('QrPaymentSlipComponent', () => {
  let fixture: ComponentFixture<QrPaymentSlipComponent>;
  let component: QrPaymentSlipComponent;
  let api: { paymentSlip: ReturnType<typeof vi.fn>; paymentSlipPdf: ReturnType<typeof vi.fn> };
  let downloads: string[];

  const rest = async () => {
    for (let step = 0; step < 2; step++) {
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(TOOL_CALCULATION_DELAY_MS);
    }
    fixture.detectChanges();
  };

  const fill = async () => {
    component['patchParty']('creditor', 'name', 'Test SA');
    component['patch']({ iban: 'CH4431999123000889012' });
    await rest();
  };

  beforeEach(async () => {
    vi.useFakeTimers();
    api = {
      paymentSlip: vi.fn(() => of({ data: answer })),
      paymentSlipPdf: vi.fn(() => of(new Blob(['%PDF']))),
    };
    downloads = [];
    URL.createObjectURL = vi.fn(() => 'blob:slip');
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(this.download);
    });
    TestBed.overrideProvider(PdfPreviewRenderer, {
      useValue: {
        open: () => Promise.resolve(1),
        render: () => Promise.resolve(),
        close: () => undefined,
      },
    });
    await TestBed.configureTestingModule({
      imports: [QrPaymentSlipComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ToolQrApiService, useValue: api },
        { provide: ToolDraftsApiService, useValue: toolDraftsApiMock() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(QrPaymentSlipComponent);
    component = fixture.componentInstance;
    await rest();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('asks for nothing before a creditor or an account is entered', async () => {
    component['patch']({ message: 'Hello' });
    await rest();

    expect(api.paymentSlip).not.toHaveBeenCalled();
    expect(component['ready']()).toBe(false);
  });

  it('checks the slip and previews it when complete', async () => {
    component['patch']({ amount: "1'234.50" });
    component['patchMessage']('two\nlines');
    await fill();

    expect(api.paymentSlip).toHaveBeenLastCalledWith(
      expect.objectContaining({
        iban: 'CH4431999123000889012',
        amount: 1234.5,
        currency: 'CHF',
        message: 'two lines',
        creditor: expect.objectContaining({ name: 'Test SA', country: 'CH' }),
      }),
    );
    expect(api.paymentSlip.mock.lastCall?.[0].auto_reference).toMatch(/^\d{18}$/);
    expect(api.paymentSlipPdf).toHaveBeenCalledTimes(1);
    expect(component['ready']()).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-testid="slip-reference-printed"]'),
    ).not.toBeNull();
  });

  it('holds back a slip with an unreadable amount', async () => {
    component['patch']({ amount: 'abc' });
    await fill();

    expect(component['invalidAmount']()).toBe(true);
    expect(api.paymentSlip).not.toHaveBeenCalled();
  });

  it('lists what is wrong and prints nothing', async () => {
    api.paymentSlip.mockReturnValue(
      of({ data: { ...answer, issues: ['iban_invalid'], reference: '', payload: null } }),
    );
    await fill();

    expect(component['issueKeys']()).toEqual(['TOOLS.PAYMENT_SLIP.ISSUE_IBAN_INVALID']);
    expect(api.paymentSlipPdf).not.toHaveBeenCalled();
    component['exportPdf']();
    expect(downloads).toEqual([]);
  });

  it('downloads the slip and reports a failure', async () => {
    await fill();

    component['exportPdf']();
    expect(downloads).toEqual(['qr-payment-slip.pdf']);

    api.paymentSlipPdf.mockReturnValue(throwError(() => new Error('down')));
    component['exportPdf']();
    expect(component['exportFailed']()).toBe(true);
    expect(component['exporting']()).toBeNull();
  });

  it('keeps the creditor and takes a new reference for the next slip', async () => {
    await fill();
    component['patch']({ reference: '12', autoReference: '1' });

    await component['startNew']({ close: () => Promise.resolve() } as never);

    const state = component['state']();
    expect(state.creditor.name).toBe('Test SA');
    expect(state.reference).toBe('');
    expect(state.autoReference).not.toBe('1');
  });

  it('refills from a draft and drops what does not fit', () => {
    component['restore']({
      creditor: { name: 'Test SA', town: 3 },
      currency: 'USD',
      language: 'xx',
      autoReference: '42',
    });

    const state = component['state']();
    expect(state.creditor).toEqual(expect.objectContaining({ name: 'Test SA', town: '' }));
    expect(state.currency).toBe('CHF');
    expect(state.language).toBe('');
    expect(state.autoReference).toBe('42');
  });
});
