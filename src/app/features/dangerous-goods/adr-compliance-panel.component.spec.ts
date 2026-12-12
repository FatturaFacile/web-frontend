import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ANIMATION_MODULE_TYPE } from '@angular/core';
import { AdrEvaluation, DangerousGoodsApiService, I18nService } from '@core';
import { of, throwError } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdrCompliancePanelComponent } from './adr-compliance-panel.component';
import { envelope, evaluation, i18nSpy } from './dangerous-goods.testing';

describe('AdrCompliancePanelComponent', () => {
  let fixture: ComponentFixture<AdrCompliancePanelComponent>;
  const api = {
    getDeliveryNoteSummary: vi.fn(),
    listDrivers: vi.fn(),
    listVehicles: vi.fn(),
    assignTransport: vi.fn(),
    downloadInstructions: vi.fn(),
  };

  const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
  const has = (test: string): boolean => root().querySelector(`[data-test="${test}"]`) !== null;
  const settle = async (): Promise<void> => {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  };
  const show = async (value: AdrEvaluation): Promise<void> => {
    api.getDeliveryNoteSummary.mockReturnValue(envelope(value));
    fixture.componentRef.setInput('deliveryNoteId', 'dn1');
    await settle();
  };

  beforeEach(async () => {
    vi.resetAllMocks();
    api.listDrivers.mockReturnValue(
      envelope([
        {
          id: 'd1',
          employee_id: null,
          driver_name: 'Anna',
          cfp_adr_number: 'C1',
          cfp_adr_classes: ['3'],
          cfp_adr_expiry_date: '2027-01-01',
          is_expired: false,
        },
      ]),
    );
    api.listVehicles.mockReturnValue(envelope([]));
    api.assignTransport.mockReturnValue(envelope(evaluation(600)));
    api.downloadInstructions.mockReturnValue(of(new Blob(['pdf'])));
    await TestBed.configureTestingModule({
      imports: [AdrCompliancePanelComponent],
      providers: [
        { provide: ANIMATION_MODULE_TYPE, useValue: 'NoopAnimations' },
        { provide: DangerousGoodsApiService, useValue: api },
        { provide: I18nService, useValue: i18nSpy() },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdrCompliancePanelComponent);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stays hidden when the delivery note has no dangerous goods', async () => {
    await show(evaluation(0, { has_dangerous_goods: false }));

    expect(has('adr-panel')).toBe(false);
  });

  it('loads the summary of the note and shows the points, the exemption and the tunnel code', async () => {
    await show(evaluation(600));

    expect(api.getDeliveryNoteSummary).toHaveBeenCalledWith('dn1', null);
    expect(root().querySelector('[data-test="adr-points"]')?.textContent).toContain('600');
    expect(has('adr-exempt')).toBe(true);
    expect(has('adr-full')).toBe(false);
    expect(has('adr-tunnel')).toBe(true);
    expect(has('adr-mixed-ok')).toBe(true);
    expect(root().querySelector('[data-test="adr-lines"]')?.textContent).toContain('UN 1263');
  });

  it('flags full ADR above 1,000 points', async () => {
    await show(evaluation(1200));

    expect(has('adr-full')).toBe(true);
    expect(has('adr-exempt')).toBe(false);
  });

  it('blocks on prohibited mixed loading and lists the violation', async () => {
    await show(
      evaluation(600, {
        blocked: true,
        mixed_loading: {
          has_prohibited: true,
          has_conditional: false,
          violations: [
            {
              line_a: 'l1',
              line_b: 'l2',
              class_a: '3',
              class_b: '5.1',
              rule: 'prohibited',
              reason_code: 'OXIDISER_FLAMMABLE_LIQUID',
              source: 'ADR 7.5.2',
              reason: 'Oxidiser with flammable liquid',
            },
          ],
        },
      }),
    );

    expect(has('adr-blocked')).toBe(true);
    expect(has('adr-mixed-ok')).toBe(false);
    expect(root().querySelector('[data-test="adr-violation"]')?.textContent).toContain('3 / 5.1');
  });

  it('warns about a conditional mixed loading without blocking', async () => {
    await show(
      evaluation(600, {
        mixed_loading: { has_prohibited: false, has_conditional: true, violations: [] },
      }),
    );

    expect(has('adr-conditional')).toBe(true);
    expect(has('adr-blocked')).toBe(false);
  });

  it('shows the driver check result', async () => {
    await show(evaluation(600, { driver: { checked: true, valid: false } }));

    expect(root().querySelector('[data-test="adr-driver-check"]')?.textContent).toContain(
      'ADR.UI.driver_invalid',
    );
  });

  it('shows the load error', async () => {
    api.getDeliveryNoteSummary.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 500, error: { detail: 'Down' } })),
    );
    fixture.componentRef.setInput('deliveryNoteId', 'dn1');
    await settle();

    expect(has('adr-panel')).toBe(false);
  });

  it('recalculates on demand and when the refresh token changes', async () => {
    await show(evaluation(600));
    const calls = api.getDeliveryNoteSummary.mock.calls.length;

    (root().querySelector('[data-test="adr-recalculate"]') as HTMLButtonElement).click();
    await settle();
    expect(api.getDeliveryNoteSummary.mock.calls.length).toBe(calls + 1);

    fixture.componentRef.setInput('refreshToken', 1);
    await settle();
    expect(api.getDeliveryNoteSummary.mock.calls.length).toBe(calls + 2);
  });

  it('downloads the written instructions', async () => {
    await show(evaluation(600));
    const create = vi.fn(() => 'blob:adr');
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    (root().querySelector('[data-test="adr-instructions"]') as HTMLButtonElement).click();
    await settle();

    expect(api.downloadInstructions).toHaveBeenCalledWith('dn1', null);
    expect(create).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('assigns the chosen driver and vehicle to the transport', async () => {
    await show(evaluation(600));
    const panel = fixture.componentInstance as unknown as {
      assign(driverId: string | null, vehicleId: string | null): void;
    };

    panel.assign('d1', null);
    await settle();

    expect(api.assignTransport).toHaveBeenCalledWith('dn1', 'd1', null);
  });
});
