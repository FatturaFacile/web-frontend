import { TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { describe, expect, it, vi } from 'vitest';
import { FiscalPrintersApiService, I18nService, PermissionsService } from '@core';
import { icons } from '../../icons-provider';
import { FiscalCheckoutLauncherComponent } from './fp-checkout-launcher.component';
import { italianDevice, paged, translateSpy } from './fiscal-printers.testing';

function setup(allowed: boolean, devices = [italianDevice()]) {
  const api = { listDevices: vi.fn().mockReturnValue(paged(devices)) };

  TestBed.configureTestingModule({
    imports: [FiscalCheckoutLauncherComponent],
    providers: [
      provideNzIcons(icons),
      provideNzI18n(en_US),
      { provide: FiscalPrintersApiService, useValue: api },
      { provide: PermissionsService, useValue: { hasAccess: vi.fn(() => allowed) } },
      { provide: I18nService, useValue: translateSpy() },
    ],
  });
  const fixture = TestBed.createComponent(FiscalCheckoutLauncherComponent);
  fixture.componentRef.setInput('posOrderId', 'sale-1');
  fixture.componentRef.setInput('total', '10.00');
  fixture.detectChanges();

  return { api, component: fixture.componentInstance, fixture };
}

describe('FiscalCheckoutLauncherComponent', () => {
  it('stays hidden and calls nothing without access to the module', () => {
    const { api, component, fixture } = setup(false);

    expect(component.available()).toBe(false);
    expect(api.listDevices).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).querySelector('button')).toBeNull();
  });

  it('stays hidden when no fiscal device is configured', () => {
    const { component } = setup(true, []);

    expect(component.available()).toBe(false);
  });

  it('shows the button once a device exists and opens the checkout', () => {
    const { component, fixture } = setup(true);
    fixture.detectChanges();

    expect(component.available()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).querySelector('button')).not.toBeNull();

    component.open.set(true);
    expect(component.open()).toBe(true);
  });
});
