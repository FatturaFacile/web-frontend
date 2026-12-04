import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FiscalPrintersApiService, I18nService } from '@core';
import { icons } from '../../icons-provider';
import { FpClosuresComponent } from './fp-closures.component';
import {
  closure,
  italianDevice,
  paged,
  swissDevice,
  translateSpy,
  wrap,
} from './fiscal-printers.testing';

const KPIS = {
  total_cash: '100.00',
  total_electronic: '50.00',
  total_amount: '150.00',
  total_vat: '27.05',
  pending_transmissions: 2,
};

describe('FpClosuresComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let fixture: ComponentFixture<FpClosuresComponent>;

  async function render(): Promise<FpClosuresComponent> {
    TestBed.configureTestingModule({
      imports: [FpClosuresComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: FiscalPrintersApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
    fixture = TestBed.createComponent(FpClosuresComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return fixture.componentInstance;
  }

  beforeEach(() => {
    api = {
      listDevices: vi.fn().mockReturnValue(paged([italianDevice(), swissDevice()])),
      listClosures: vi.fn().mockReturnValue(paged([closure()], { kpis: KPIS, total: 40 })),
      downloadClosureXml: vi.fn().mockReturnValue(of(new Blob(['<z/>']))),
      retryTransmission: vi
        .fn()
        .mockReturnValue(wrap(closure({ transmission_status: 'Transmitted' }))),
      executeZClosure: vi.fn().mockReturnValue(wrap(closure())),
    };
  });

  it('loads the closures and shows the KPIs of the filtered ledger', async () => {
    const component = await render();

    expect(component.closures()).toHaveLength(1);
    expect(component.total()).toBe(40);
    expect(component.kpis().pending_transmissions).toBe(2);
    expect(component.kpis().total_vat).toBe('27.05');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'FISCAL_PRINTERS.V.Pending',
    );
  });

  it('falls back to zero KPIs without a server total', async () => {
    api['listClosures'].mockReturnValue(paged([]));
    const component = await render();

    expect(component.kpis().total_cash).toBe('0.00');
    expect(component.kpis().pending_transmissions).toBe(0);
  });

  it('passes the filters and goes back to the first page when one changes', async () => {
    const component = await render();

    component.changePage(3);
    expect(api['listClosures']).toHaveBeenLastCalledWith(expect.objectContaining({ page: 3 }));

    component.from.set('2027-01-01');
    component.status.set('Rejected');
    component.deviceId.set('device-it');
    component.reload();

    expect(component.page()).toBe(1);
    expect(api['listClosures']).toHaveBeenLastCalledWith(
      expect.objectContaining({
        from: '2027-01-01',
        transmission_status: 'Rejected',
        fiscal_device_id: 'device-it',
        page: 1,
      }),
    );
  });

  it('expands the VAT breakdown of a row', async () => {
    const component = await render();

    expect(component.isExpanded('closure-1')).toBe(false);
    component.toggle('closure-1', true);
    expect(component.isExpanded('closure-1')).toBe(true);
    component.toggle('closure-1', false);
    expect(component.isExpanded('closure-1')).toBe(false);
  });

  it('uses the currency of the device country', async () => {
    const component = await render();

    expect(component.currencyOf(closure())).toBe('EUR');
    expect(component.currencyOf(closure({ fiscal_device_id: 'device-ch' }))).toBe('CHF');
  });

  it('retries a transmission and downloads the XML', async () => {
    const component = await render();
    URL.createObjectURL = vi.fn(() => 'blob:z');
    URL.revokeObjectURL = vi.fn();

    component.retry(closure());
    component.download(closure());

    expect(api['retryTransmission']).toHaveBeenCalledWith('closure-1');
    expect(api['downloadClosureXml']).toHaveBeenCalledWith('closure-1');
  });

  it('runs a daily Z closure for the chosen device and date', async () => {
    const component = await render();

    component.openRun();
    expect(component.runOpen()).toBe(true);
    expect(component.runDevice()).toBe('device-it');

    component.runDate.set('2027-01-17');
    component.run();

    expect(api['executeZClosure']).toHaveBeenCalledWith('device-it', '2027-01-17');
    expect(component.runOpen()).toBe(false);
  });

  it('does not run a closure without a device', async () => {
    const component = await render();

    component.run();

    expect(api['executeZClosure']).not.toHaveBeenCalled();
  });
});
