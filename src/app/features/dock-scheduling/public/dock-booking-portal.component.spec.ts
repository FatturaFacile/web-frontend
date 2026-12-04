import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { provideNzDateFnsAdapter } from 'ng-zorro-antd/core/time';
import { DockSchedulingPublicApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { accessPass, portalBooking, wrap } from '../dock-scheduling.testing';
import { DockBookingPortalComponent } from './dock-booking-portal.component';

describe('DockBookingPortalComponent', () => {
  let fixture: ComponentFixture<DockBookingPortalComponent>;
  const api = {
    getDictionary: vi.fn(),
    getBooking: vi.fn(),
    getPass: vi.fn(),
    confirmBooking: vi.fn(),
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const el = (selector: string): HTMLElement | null => root().querySelector<HTMLElement>(selector);
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const type = (selector: string, value: string): void => {
    const input = el(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };

  async function create(): Promise<void> {
    await TestBed.configureTestingModule({
      imports: [DockBookingPortalComponent],
      providers: [
        provideNzDateFnsAdapter(),
        { provide: DockSchedulingPublicApiService, useValue: api },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ token: 'tok' }) } },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(DockBookingPortalComponent);
    fixture.detectChanges();
    await settle();
  }

  beforeEach(() => {
    vi.resetAllMocks();
    // The texts stay empty on purpose: the page then writes the dictionary keys, which the specs read.
    api.getDictionary.mockImplementation((locale: string, scope: string) =>
      of(wrap({ locale, scope, version: '1', texts: {} })),
    );
  });

  it('reads the portal dictionary and the booking behind the link of the route', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking())));
    await create();

    expect(api.getDictionary).toHaveBeenCalledWith(expect.any(String), 'portal');
    expect(api.getBooking).toHaveBeenCalledWith(
      'tok',
      expect.any(String),
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    );
    expect(el('[data-test="summary"]')?.textContent).toContain('BK-1');
    expect(el('[data-test="summary"]')?.textContent).toContain('Milano');
  });

  it('lists the free slots of every dock and enables the next step once one is picked', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking())));
    await create();

    expect(root().querySelectorAll('[data-test="slot"]')).toHaveLength(3);
    expect((el('[data-test="next"]') as HTMLButtonElement).disabled).toBe(true);

    (root().querySelectorAll('[data-test="slot"]')[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(root().querySelectorAll('[data-test="slot"]')[1].classList.contains('picked')).toBe(
      true,
    );
    expect((el('[data-test="next"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('says that no slot is free on a day without slots', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking({ slots: [] }))));
    await create();

    expect(el('[data-test="no-slots"]')?.textContent).toContain('DOCK_SCHEDULING.PORTAL.NO_SLOTS');
  });

  it('needs the plate, the driver and the phone before it confirms', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking())));
    await create();
    (root().querySelectorAll('[data-test="slot"]')[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    (el('[data-test="next"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(el('[data-test="details-step"]')).not.toBeNull();
    expect((el('[data-test="confirm"]') as HTMLButtonElement).disabled).toBe(true);

    type('[data-test="tractor-plate"]', 'ab-123 cd');
    type('[data-test="driver-name"]', 'Luca');
    type('[data-test="driver-phone"]', '+39 333 1234567');

    expect((el('[data-test="confirm"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('books the slot and shows the access pass with its QR code', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking())));
    api.confirmBooking.mockReturnValue(of(wrap(accessPass())));
    await create();
    (root().querySelectorAll('[data-test="slot"]')[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    (el('[data-test="next"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    type('[data-test="tractor-plate"]', 'ab-123 cd');
    type('[data-test="driver-name"]', 'Luca');
    type('[data-test="driver-phone"]', '333');

    (el('[data-test="confirm"]') as HTMLButtonElement).click();
    await settle();

    expect(api.confirmBooking).toHaveBeenCalledWith(
      'tok',
      expect.objectContaining({
        slot_start: '2026-06-10T08:00:00+02:00',
        dock_id: '1',
        tractor_plate: 'AB123CD',
        driver_name: 'Luca',
        driver_phone: '333',
      }),
    );
    expect(el('[data-test="pass"]')).not.toBeNull();
    expect(el('[data-test="qr"]')?.getAttribute('src')).toBe('data:image/png;base64,AAAA');
    expect(el('[data-test="qr-code"]')?.textContent).toContain('QR-ABC');
    expect(el('[data-test="instructions"]')?.textContent).toContain('Show the QR code at the gate');
    expect(el('[data-test="download"]')).not.toBeNull();
    expect(el('[data-test="print"]')).not.toBeNull();
  });

  it('shows the pass of a booking the carrier already confirmed', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking({ confirmed: true }))));
    api.getPass.mockReturnValue(of(wrap(accessPass())));
    await create();

    expect(el('[data-test="pass"]')).not.toBeNull();
    expect(el('[data-test="slot-step"]')).toBeNull();
  });

  it('draws the QR code delivered as SVG markup when there is no data URI', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking({ confirmed: true }))));
    api.getPass.mockReturnValue(
      of(
        wrap(
          accessPass({
            qr_data_uri: null,
            qr_svg: '<svg xmlns="http://www.w3.org/2000/svg"></svg>',
          }),
        ),
      ),
    );
    await create();

    expect(el('[data-test="qr"]')?.getAttribute('src')).toContain('data:image/svg+xml;base64,');
  });

  it.each([
    [404, 'DOCK_SCHEDULING.PORTAL.ERR.not_found'],
    [410, 'DOCK_SCHEDULING.PORTAL.ERR.expired'],
  ])('shows the text of a link answered with %s', async (status, key) => {
    api.getBooking.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
    await create();

    expect(el('[data-test="failure"]')?.textContent).toContain(key);
    expect(el('[data-test="summary"]')).toBeNull();
  });

  it('reads the dictionary again in the language chosen at the top', async () => {
    api.getBooking.mockReturnValue(of(wrap(portalBooking())));
    await create();

    await (
      fixture.componentInstance as unknown as { changeLanguage(code: string): Promise<void> }
    ).changeLanguage('ro');
    await settle();

    expect(api.getDictionary).toHaveBeenLastCalledWith('ro', 'portal');
    expect(api.getBooking).toHaveBeenLastCalledWith('tok', 'ro', expect.any(String));
  });
});
