import { HttpErrorResponse } from '@angular/common/http';
import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DockSchedulingPublicApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { kioskAppointment, wrap } from '../dock-scheduling.testing';
import { DockKioskComponent } from './dock-kiosk.component';
import { DockSignaturePadComponent } from './dock-signature-pad.component';

const PNG = 'data:image/png;base64,AAAA';

describe('DockKioskComponent', () => {
  let fixture: ComponentFixture<DockKioskComponent>;
  const api = { getDictionary: vi.fn(), kioskLookup: vi.fn(), kioskCheckIn: vi.fn() };

  const el = (selector: string): HTMLElement | null =>
    (fixture.nativeElement as HTMLElement).querySelector(selector);
  const click = (selector: string): void => {
    (el(selector) as HTMLElement).click();
    fixture.detectChanges();
  };
  const type = (selector: string, value: string): void => {
    const input = el(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const settle = async (): Promise<void> => {
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    // Texts stay empty: the page then shows the dictionary keys, which the specs read.
    api.getDictionary.mockImplementation((locale: string, scope: string) =>
      of(wrap({ locale, scope, version: 'v1', texts: {} })),
    );
    api.kioskLookup.mockReturnValue(of(wrap(kioskAppointment())));
    api.kioskCheckIn.mockReturnValue(
      of({
        success: true,
        message: 'Welcome',
        data: {
          booking_reference: 'BK-1',
          tractor_plate: 'AB123CD',
          waiting_bay: 'W-3',
          gate_check_in_at: null,
          status: 'checked_in',
        },
      }),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    await TestBed.configureTestingModule({
      imports: [DockKioskComponent],
      providers: [{ provide: DockSchedulingPublicApiService, useValue: api }],
    }).compileComponents();
    fixture = TestBed.createComponent(DockKioskComponent);
    fixture.detectChanges();
    await settle();
  });

  it('loads the kiosk dictionary and offers the six languages', () => {
    expect(api.getDictionary).toHaveBeenCalledWith(expect.any(String), 'kiosk');
    const codes = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('[data-test="lang"]'),
    ).map((button) => button.getAttribute('data-lang'));

    expect(codes).toEqual(['it', 'de', 'fr', 'en', 'pl', 'ro']);
  });

  it('asks the dictionary again in the language of the button', async () => {
    click('[data-lang="pl"]');
    await settle();

    expect(api.getDictionary).toHaveBeenLastCalledWith('pl', 'kiosk');
    expect(el('[data-lang="pl"]')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('starts at the scan step with the manual inputs and no camera button without BarcodeDetector', () => {
    expect(el('[data-test="step-scan"]')).not.toBeNull();
    expect(el('[data-test="manual-code"]')).not.toBeNull();
    expect(el('[data-test="reference"]')).not.toBeNull();
    expect(el('[data-test="start-camera"]')).toBeNull();
    expect((el('[data-test="lookup-code"]') as HTMLButtonElement).disabled).toBe(true);
  });

  it('looks the vehicle up with the typed code and shows it for verification', async () => {
    type('[data-test="manual-code"]', 'QR-1');
    click('[data-test="lookup-code"]');
    await settle();

    expect(api.kioskLookup).toHaveBeenCalledWith({ qr_code: 'QR-1' });
    expect(el('[data-test="step-verify"]')?.textContent).toContain('BK-1');
    expect(el('[data-test="step-verify"]')?.textContent).toContain('AB123CD');
  });

  it('looks the vehicle up with the booking reference and the plate', async () => {
    type('[data-test="reference"]', 'BK-1');
    type('[data-test="plate"]', 'ab 123 cd');
    click('[data-test="lookup-reference"]');
    await settle();

    expect(api.kioskLookup).toHaveBeenCalledWith({ reference: 'BK-1', plate: 'AB123CD' });
  });

  it('shows the text of the refusal and stays on the scan step', async () => {
    api.kioskLookup.mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 404,
            error: { code: 'booking_not_found', message: 'No booking' },
          }),
      ),
    );
    type('[data-test="manual-code"]', 'WRONG');
    click('[data-test="lookup-code"]');
    await settle();

    expect(el('[data-test="step-scan"]')).not.toBeNull();
    expect(el('[data-test="error"]')?.textContent).toContain(
      'DOCK_SCHEDULING.KIOSK.ERR.booking_not_found',
    );
  });

  it('walks the driver through the safety rules, the equipment and the signature to the waiting bay', async () => {
    type('[data-test="manual-code"]', 'QR-1');
    click('[data-test="lookup-code"]');
    await settle();
    click('[data-test="confirm-vehicle"]');
    await settle();

    expect(el('[data-test="step-safety"]')).not.toBeNull();
    expect(el('[data-test="rules"]')?.querySelectorAll('li')).toHaveLength(6);
    expect((el('[data-test="check-in"]') as HTMLButtonElement).disabled).toBe(true);

    for (const field of ['hi_vis_vest', 'safety_shoes', 'helmet']) {
      (
        (el(`[data-test="ppe-${field}"]`) as HTMLElement).querySelector('input') as HTMLInputElement
      ).click();
      fixture.detectChanges();
    }
    expect((el('[data-test="check-in"]') as HTMLButtonElement).disabled).toBe(true);

    fixture.debugElement
      .query(By.directive(DockSignaturePadComponent))
      .componentInstance.signed.emit(PNG);
    await settle();
    expect((el('[data-test="check-in"]') as HTMLButtonElement).disabled).toBe(false);

    click('[data-test="check-in"]');
    await settle();

    expect(api.kioskCheckIn).toHaveBeenCalledWith(
      expect.objectContaining({
        qr_code: 'QR-1',
        signature_data: PNG,
        safety_rules_version: 'v1',
        ppe: { hi_vis_vest: true, safety_shoes: true, helmet: true },
      }),
    );
    expect(el('[data-test="bay"]')?.textContent).toContain('W-3');
    expect(el('[data-test="message"]')?.textContent).toContain('Welcome');
  });

  it('goes back to the scan step for the next driver', async () => {
    type('[data-test="manual-code"]', 'QR-1');
    click('[data-test="lookup-code"]');
    await settle();
    expect(el('[data-test="step-verify"]')).not.toBeNull();

    click('[data-test="back"]');

    expect(el('[data-test="step-scan"]')).not.toBeNull();
  });
});
