import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FiscalPrintersApiService, I18nService } from '@core';
import { icons } from '../../icons-provider';
import { FiscalCheckoutComponent } from './fp-checkout.component';
import {
  italianDevice,
  paged,
  preview,
  receipt,
  swissDevice,
  transaction,
  translateSpy,
  wrap,
} from './fiscal-printers.testing';

describe('FiscalCheckoutComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let fixture: ComponentFixture<FiscalCheckoutComponent>;

  async function render(
    devices = [italianDevice()],
    total = '22.20',
    cashPaid = '10.00',
  ): Promise<FiscalCheckoutComponent> {
    api['listDevices'].mockReturnValue(paged(devices));
    TestBed.configureTestingModule({
      imports: [FiscalCheckoutComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: FiscalPrintersApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
    fixture = TestBed.createComponent(FiscalCheckoutComponent);
    fixture.componentRef.setInput('posOrderId', 'sale-1');
    fixture.componentRef.setInput('total', total);
    fixture.componentRef.setInput('cashPaid', cashPaid);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();

    return fixture.componentInstance;
  }

  beforeEach(() => {
    api = {
      listDevices: vi.fn(),
      previewReceipt: vi.fn().mockReturnValue(wrap(preview())),
      emitReceipt: vi.fn().mockReturnValue(wrap(receipt())),
      initiateTerminalTransaction: vi.fn().mockReturnValue(wrap(transaction())),
      getTerminalTransaction: vi.fn(),
      cancelTerminalTransaction: vi
        .fn()
        .mockReturnValue(wrap(transaction({ status: 'Cancelled', is_final: true }))),
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts from the cash taken at the till and derives the electronic part', async () => {
    const component = await render();

    expect(component.deviceId()).toBe('device-it');
    expect(component.italian()).toBe(true);
    expect(component.cashCents()).toBe(1000);
    expect(component.electronicCents()).toBe(1220);
    expect(component.cashPercent()).toBe(45);
  });

  it('upper-cases the lottery code, accepts a scanner paste and blocks an invalid or cash-only code', async () => {
    const component = await render();

    component.setLottery('ab12cd34');
    expect(component.lottery()).toBe('AB12CD34');
    expect(component.lotteryValid()).toBe(true);
    expect(component.canEmit()).toBe(true);

    component.setLottery('ab12');
    expect(component.lotteryValid()).toBe(false);
    expect(component.canEmit()).toBe(false);

    const event = {
      clipboardData: { getData: () => 'zz99-yy88' },
      preventDefault: vi.fn(),
    } as unknown as ClipboardEvent;
    component.onPaste(event);
    expect(component.lottery()).toBe('ZZ99YY88');

    component.setCash(22.2);
    expect(component.electronicCents()).toBe(0);
    expect(component.canEmit()).toBe(false);
  });

  it('validates the customer tax id', async () => {
    const component = await render();

    component.setTaxId('rssmra80a01h501u');
    expect(component.taxIdValid()).toBe(true);
    component.setTaxId('123');
    expect(component.canEmit()).toBe(false);
  });

  it('emits the receipt with the split, the lottery code and the tax id', async () => {
    const component = await render();
    const emitted = vi.fn();
    component.emittedReceipt.subscribe(emitted);

    component.setLottery('AB12CD34');
    component.setTaxId('12345678901');
    component.emit();

    expect(api['emitReceipt']).toHaveBeenCalledWith(
      expect.objectContaining({
        fiscal_device_id: 'device-it',
        pos_order_id: 'sale-1',
        cash_amount: 10,
        electronic_amount: 12.2,
        lottery_code: 'AB12CD34',
        customer_tax_id: '12345678901',
      }),
    );
    expect(component.emitted()?.id).toBe('receipt-1');
    expect(emitted).toHaveBeenCalled();
  });

  it('rounds only the cash portion on a Swiss till and sends no Italian fields', async () => {
    const component = await render(
      [swissDevice({ payment_terminal_config: null })],
      '22.23',
      '10.03',
    );

    expect(component.italian()).toBe(false);
    expect(component.currency()).toBe('CHF');
    expect(component.rounding().roundedCashCents).toBe(1005);
    expect(component.rounding().deltaCents).toBe(2);
    expect(component.rounding().electronicCents).toBe(1220);

    component.setCash(10.03);
    component.emit();

    const request = api['emitReceipt'].mock.calls[0][0] as Record<string, unknown>;
    expect(request['cash_amount']).toBe(10.03);
    expect(request).not.toHaveProperty('lottery_code');
  });

  it('requires the terminal approval before the receipt when a terminal is configured', async () => {
    const component = await render([swissDevice()], '22.20', '10.00');

    expect(component.canUseTerminal()).toBe(true);
    expect(component.canEmit()).toBe(false);
  });

  it('sends the electronic amount to the terminal and emits the receipt once it is approved', async () => {
    const component = await render([swissDevice()], '22.20', '10.00');
    api['initiateTerminalTransaction'].mockReturnValue(
      wrap(transaction({ status: 'Approved', is_final: true, authorization_code: 'A1' })),
    );

    component.sendToTerminal();

    expect(api['initiateTerminalTransaction']).toHaveBeenCalledWith({
      fiscal_device_id: 'device-ch',
      pos_order_id: 'sale-1',
      amount: 12.2,
      currency: 'CHF',
    });
    expect(api['emitReceipt']).toHaveBeenCalledWith(
      expect.objectContaining({ payment_terminal_transaction_id: 'tx-1' }),
    );
    expect(component.emitted()).not.toBeNull();
  });

  it('polls the terminal every two seconds until the payment is final', async () => {
    const component = await render([swissDevice()], '22.20', '10.00');
    vi.useFakeTimers();
    api['getTerminalTransaction']
      .mockReturnValueOnce(wrap(transaction({ status: 'AwaitingCustomer' })))
      .mockReturnValueOnce(wrap(transaction({ status: 'Declined', is_final: true })));

    component.sendToTerminal();
    expect(component.transaction()?.status).toBe('AwaitingCustomer');

    vi.advanceTimersByTime(2000);
    expect(api['getTerminalTransaction']).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);

    expect(component.transaction()?.status).toBe('Declined');
    expect(component.emitted()).toBeNull();

    vi.advanceTimersByTime(10000);
    expect(api['getTerminalTransaction']).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });

  it('cancels a pending terminal payment', async () => {
    const component = await render([swissDevice()], '22.20', '10.00');

    component.sendToTerminal();
    component.cancelTransaction();

    expect(api['cancelTerminalTransaction']).toHaveBeenCalledWith('tx-1');
    expect(component.transaction()?.status).toBe('Cancelled');
  });

  it('shows the no-device notice when none is configured', async () => {
    await render([]);

    expect((fixture.nativeElement as HTMLElement).ownerDocument.body.textContent).toContain(
      'FISCAL_PRINTERS.CHECKOUT.no_device',
    );
  });
});
