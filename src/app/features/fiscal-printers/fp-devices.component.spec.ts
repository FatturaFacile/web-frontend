import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FiscalPrintersApiService, I18nService } from '@core';
import { icons } from '../../icons-provider';
import { FpDevicesComponent } from './fp-devices.component';
import { italianDevice, paged, swissDevice, translateSpy, wrap } from './fiscal-printers.testing';

describe('FpDevicesComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let fixture: ComponentFixture<FpDevicesComponent>;

  const root = () => fixture.nativeElement as HTMLElement;

  async function render(): Promise<void> {
    TestBed.configureTestingModule({
      imports: [FpDevicesComponent],
      providers: [
        provideRouter([]),
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: FiscalPrintersApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
    fixture = TestBed.createComponent(FpDevicesComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = {
      listDevices: vi
        .fn()
        .mockReturnValue(paged([italianDevice(), swissDevice({ status: 'ZClosureRequired' })])),
      testConnection: vi
        .fn()
        .mockReturnValue(
          wrap({ reachable: true, latency_ms: 12, transport: 'simulated', message: 'ok' }),
        ),
      getDeviceStatus: vi.fn().mockReturnValue(
        wrap({
          device_id: 'device-it',
          status: 'Online',
          firmware_version: '1.2.3',
          fiscal_memory_used_percent: 12,
          z_closure_required: false,
          paper_ok: true,
          pending_z_closure_dates: [],
          checked_at: '2027-01-18T09:00:00Z',
          transport: 'simulated',
        }),
      ),
      executeZClosure: vi.fn().mockReturnValue(wrap({ id: 'closure-1' })),
      deleteDevice: vi.fn().mockReturnValue(of({})),
    };
  });

  it('lists the devices with country, driver, matricola, endpoint and status keys', async () => {
    await render();

    const text = root().textContent ?? '';

    expect(api['listDevices']).toHaveBeenCalledWith(expect.objectContaining({ per_page: 100 }));
    expect(text).toContain('Cassa Lugano');
    expect(text).toContain('Kasse Zürich');
    expect(text).toContain('99IEC000123');
    expect(text).toContain('192.168.1.50:80');
    expect(text).toContain('FISCAL_PRINTERS.V.EpsonFiscalXml');
    expect(text).toContain('FISCAL_PRINTERS.V.ZClosureRequired');
  });

  it('filters the list by country and status', async () => {
    await render();
    const component = fixture.componentInstance;

    component.country.set('CH');
    component.status.set('Online');
    component.load();

    expect(api['listDevices']).toHaveBeenLastCalledWith(
      expect.objectContaining({ country_code: 'CH', status: 'Online' }),
    );
  });

  it('tests the connection and reloads the list', async () => {
    await render();

    fixture.componentInstance.test(italianDevice());

    expect(api['testConnection']).toHaveBeenCalledWith('device-it');
    expect(api['listDevices']).toHaveBeenCalledTimes(2);
    expect(fixture.componentInstance.busy()).toBeNull();
  });

  it('shows the status report of a device', async () => {
    await render();

    fixture.componentInstance.check(italianDevice());

    expect(api['getDeviceStatus']).toHaveBeenCalledWith('device-it');
    expect(fixture.componentInstance.report()?.firmware_version).toBe('1.2.3');
  });

  it('runs the Z closure and deletes a device', async () => {
    await render();

    fixture.componentInstance.zClosure(italianDevice());
    fixture.componentInstance.remove(swissDevice());

    expect(api['executeZClosure']).toHaveBeenCalledWith('device-it');
    expect(api['deleteDevice']).toHaveBeenCalledWith('device-ch');
  });

  it('opens the drawer to create and to edit', async () => {
    await render();
    const component = fixture.componentInstance;

    component.openDrawer(null);
    expect(component.drawerOpen()).toBe(true);
    expect(component.editing()).toBeNull();

    component.openDrawer(swissDevice());
    expect(component.editing()?.id).toBe('device-ch');

    component.onSaved();
    expect(component.drawerOpen()).toBe(false);
  });
});
