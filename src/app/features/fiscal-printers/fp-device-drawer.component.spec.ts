import { ComponentFixture, TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FiscalPrintersApiService, I18nService } from '@core';
import { icons } from '../../icons-provider';
import { FpDeviceDrawerComponent } from './fp-device-drawer.component';
import { italianDevice, swissDevice, translateSpy, wrap } from './fiscal-printers.testing';

describe('FpDeviceDrawerComponent', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;
  let fixture: ComponentFixture<FpDeviceDrawerComponent>;

  async function render(
    device = italianDevice() as ReturnType<typeof italianDevice> | null,
  ): Promise<FpDeviceDrawerComponent> {
    TestBed.configureTestingModule({
      imports: [FpDeviceDrawerComponent],
      providers: [
        provideNzIcons(icons),
        provideNzI18n(en_US),
        { provide: FiscalPrintersApiService, useValue: api },
        { provide: I18nService, useValue: translateSpy() },
      ],
    });
    fixture = TestBed.createComponent(FpDeviceDrawerComponent);
    fixture.componentRef.setInput('device', device);
    fixture.componentRef.setInput('visible', true);
    fixture.detectChanges();
    await fixture.whenStable();

    return fixture.componentInstance;
  }

  beforeEach(() => {
    api = { saveDevice: vi.fn().mockReturnValue(wrap(italianDevice())) };
  });

  it('loads the device into the form and keeps the Italian fields', async () => {
    const component = await render();

    expect(component.form().matricola_rt).toBe('99IEC000123');
    expect(component.italian()).toBe(true);
    expect(component.drivers()).toContain('RchProtocol');
    expect(component.errors()).toEqual([]);
  });

  it('switches the driver list and the port when the country changes', async () => {
    const component = await render(null);

    component.changeCountry('CH');

    expect(component.italian()).toBe(false);
    expect(component.drivers()).toEqual(['SwissEscPos']);
    expect(component.form().driver_protocol).toBe('SwissEscPos');
    expect(component.errors()).toContain('FISCAL_PRINTERS.ERR.uid_invalid');
  });

  it('validates the UID and previews the 5-Rappen rounding', async () => {
    const component = await render(swissDevice());

    expect(component.uidValid()).toBe(true);

    component.patch({ uid_mwst: 'CHE-116.268.024 MWST' });
    expect(component.uidValid()).toBe(false);

    component.sample.set(10.03);
    expect(component.rounding()).toEqual({ rounded: '10.05', delta: '+0.02' });
    component.sample.set(10.02);
    expect(component.rounding()).toEqual({ rounded: '10.00', delta: '-0.02' });
  });

  it('formats the UID digits typed by the user', async () => {
    const component = await render(null);

    expect(component.formatUid('116268023')).toBe('CHE-116.268.023 MWST');
  });

  it('edits a department and saves the device through the API', async () => {
    const component = await render();
    const saved = vi.fn();
    component.saved.subscribe(saved);

    component.setDepartment('22', 11);
    component.save();

    expect(api['saveDevice']).toHaveBeenCalledWith(
      expect.objectContaining({ vat_department_mapping: expect.objectContaining({ '22': 11 }) }),
      'device-it',
    );
    expect(saved).toHaveBeenCalled();
  });

  it('does not save an invalid form', async () => {
    const component = await render(null);

    component.save();

    expect(api['saveDevice']).not.toHaveBeenCalled();
  });
});
