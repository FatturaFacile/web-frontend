import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FiscalPrintersApiService, I18nService } from '@core';
import { icons } from '../../icons-provider';
import { FpReceiptsComponent } from './fp-receipts.component';
import { FpReversalModalComponent } from './fp-reversal-modal.component';
import {
  italianDevice,
  paged,
  receipt,
  swissDevice,
  translateSpy,
  wrap,
} from './fiscal-printers.testing';

describe('FpReceiptsComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let fixture: ComponentFixture<FpReceiptsComponent>;

  async function render(): Promise<FpReceiptsComponent> {
    TestBed.configureTestingModule({
      imports: [FpReceiptsComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: FiscalPrintersApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
    fixture = TestBed.createComponent(FpReceiptsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return fixture.componentInstance;
  }

  beforeEach(() => {
    api = {
      listDevices: vi.fn().mockReturnValue(paged([italianDevice(), swissDevice()])),
      listReceipts: vi
        .fn()
        .mockReturnValue(
          paged([
            receipt(),
            receipt({ id: 'receipt-2', document_type: 'VoidReceipt' }),
            receipt({ id: 'receipt-3', voided: true }),
          ]),
        ),
      getReceipt: vi
        .fn()
        .mockReturnValue(
          wrap(receipt({ raw_request_payload: '<xml/>', raw_device_response: '<ok/>' })),
        ),
      confirmReceipt: vi.fn().mockReturnValue(wrap(receipt())),
      voidReceipt: vi.fn().mockReturnValue(wrap(receipt({ document_type: 'VoidReceipt' }))),
      returnReceipt: vi.fn().mockReturnValue(wrap(receipt({ document_type: 'ReturnReceipt' }))),
    };
  });

  it('lists the receipts and allows void or return only on an open sale receipt', async () => {
    const component = await render();
    const [sale, voidReceipt, voided] = component.receipts();

    expect(component.receipts()).toHaveLength(3);
    expect(component.reversible(sale)).toBe(true);
    expect(component.reversible(voidReceipt)).toBe(false);
    expect(component.reversible(voided)).toBe(false);
  });

  it('records the device answer of a pending receipt and reloads the list', async () => {
    api['listReceipts'].mockReturnValue(
      paged([receipt({ id: 'receipt-9', transmission_status: 'Pending' })]),
    );
    const component = await render();
    const button = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-test="confirm-receipt-9"]',
    ) as HTMLButtonElement;
    button.click();
    expect(component.confirming()?.id).toBe('receipt-9');

    component.confirmReceipt();
    expect(api['confirmReceipt']).not.toHaveBeenCalled();

    component.deviceResponse.set(' <response success="true"/> ');
    component.confirmReceipt();

    expect(api['confirmReceipt']).toHaveBeenCalledWith('receipt-9', '<response success="true"/>');
    expect(component.confirming()).toBeNull();
    expect(api['listReceipts']).toHaveBeenCalledTimes(2);
  });

  it('filters by device, document type and dates', async () => {
    const component = await render();

    component.deviceId.set('device-it');
    component.documentType.set('VoidReceipt');
    component.from.set('2027-01-01');
    component.reload();

    expect(api['listReceipts']).toHaveBeenLastCalledWith(
      expect.objectContaining({
        fiscal_device_id: 'device-it',
        document_type: 'VoidReceipt',
        from: '2027-01-01',
        page: 1,
      }),
    );
  });

  it('opens the inspector with the raw payload', async () => {
    const component = await render();

    component.inspect(receipt());

    expect(api['getReceipt']).toHaveBeenCalledWith('receipt-1');
    expect(component.detail()?.raw_request_payload).toBe('<xml/>');
  });

  it('finds the device and the currency of a receipt', async () => {
    const component = await render();

    expect(component.deviceOf(receipt())?.matricola_rt).toBe('99IEC000123');
    expect(component.deviceOf(null)).toBeNull();
    expect(component.currencyOf(receipt({ fiscal_device_id: 'device-ch' }))).toBe('CHF');
  });

  it('opens the reversal modal and reloads after it is done', async () => {
    const component = await render();

    component.reverse(receipt(), 'return');
    expect(component.kind()).toBe('return');
    expect(component.reversing()?.id).toBe('receipt-1');

    component.onReversed();
    expect(component.reversing()).toBeNull();
    expect(api['listReceipts']).toHaveBeenCalledTimes(2);
  });
});

describe('FpReversalModalComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  function create(kind: 'void' | 'return'): FpReversalModalComponent {
    api = {
      voidReceipt: vi.fn().mockReturnValue(wrap(receipt({ document_type: 'VoidReceipt' }))),
      returnReceipt: vi.fn().mockReturnValue(wrap(receipt({ document_type: 'ReturnReceipt' }))),
    };
    TestBed.configureTestingModule({
      imports: [FpReversalModalComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: FiscalPrintersApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
    const fixture = TestBed.createComponent(FpReversalModalComponent);
    fixture.componentRef.setInput('receipt', receipt());
    fixture.componentRef.setInput('device', italianDevice());
    fixture.componentRef.setInput('kind', kind);
    fixture.detectChanges();

    return fixture.componentInstance;
  }

  it('pre-fills the original reference from the receipt and its device', () => {
    const component = create('void');

    expect(component.reference()).toEqual({
      matricola: '99IEC000123',
      date: '2027-01-18',
      zNumber: '12',
      receiptNumber: '34',
    });
    expect(component.currency()).toBe('EUR');
  });

  it('voids the receipt with the reason', () => {
    const component = create('void');
    const done = vi.fn();
    component.done.subscribe(done);

    component.reason.set('wrong item');
    component.submit();

    expect(api['voidReceipt']).toHaveBeenCalledWith('receipt-1', { reason: 'wrong item' });
    expect(done).toHaveBeenCalled();
  });

  it('records a return without a reason as null', () => {
    const component = create('return');

    component.submit();

    expect(api['returnReceipt']).toHaveBeenCalledWith('receipt-1', { reason: null });
  });
});
