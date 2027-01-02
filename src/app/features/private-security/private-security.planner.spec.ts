import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CrmApiService, PermissionsService, PrivateSecurityApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PsContractsComponent } from './ps-contracts.component';
import { PsShiftsComponent } from './ps-shifts.component';
import { isoDate, weekStart } from './private-security.util';

const envelope = <T>(data: T) => of({ success: true, message: '', data });

const refused = (violations: { code: string }[] = []) =>
  throwError(
    () => new HttpErrorResponse({ status: 422, error: { detail: 'Refused', violations } }),
  );

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

// The planner shows the week of today: the shift is placed on its Monday, whatever day the test runs.
const monday = isoDate(weekStart(new Date()));

const shift = {
  id: 'sh1',
  security_guard_id: 'g1',
  guard: { full_name: 'Mario Rossi' },
  site: { name: 'Depot' },
  site_id: 's1',
  patrol_tour_id: null,
  service_type: 'fixed_guarding',
  vehicle_code: null,
  scheduled_start_at: `${monday}T10:00:00`,
  scheduled_end_at: `${monday}T18:00:00`,
  requires_armed_guard: true,
  handover_notes: null,
  shift_status: 'in_progress',
  man_down_alert_active: false,
};

const alarmedShift = { ...shift, id: 'sh2', man_down_alert_active: true };

const contract = {
  id: 'c1',
  contract_code: 'CT-1',
  customer_id: 'cust1',
  customer_name: 'Rossi Srl',
  site_id: 's1',
  site: { name: 'Depot' },
  service_category: 'tele_alarm_monitoring',
  start_date: '2026-01-01',
  end_date: null,
  billing_cycle: 'monthly',
  recurring_fee_amount: 100,
  currency: 'EUR',
  vat_rate: 22,
  included_free_callouts_per_period: 2,
  extra_callout_unit_price: 30,
  false_alarm_surcharge_amount: 0,
  sla_target_minutes: 15,
  status: 'active',
};

const site = {
  id: 's1',
  customer_id: 'cust1',
  site_code: 'S-1',
  name: 'Depot',
  address: null,
  city: null,
  postal_code: null,
  country: 'IT',
  latitude: null,
  longitude: null,
  access_instructions: null,
  is_active: true,
};

describe('private security planner and contracts', () => {
  const createApi = () => ({
    listGuards: vi.fn(() => envelope([{ id: 'g1', full_name: 'Mario Rossi', is_active: true }])),
    listSites: vi.fn(() => envelope([site])),
    listTours: vi.fn(() => envelope([{ id: 't1', tour_code: 'T-1', name: 'Night round' }])),
    listContracts: vi.fn(() => envelope([contract])),
    listShifts: vi.fn(() => envelope([shift, alarmedShift])),
    saveShift: vi.fn(() => envelope(shift)),
    changeShiftStatus: vi.fn(() => envelope(shift)),
    triggerManDown: vi.fn(() => envelope(alarmedShift)),
    acknowledgeManDown: vi.fn(() => envelope(shift)),
    checkEligibility: vi.fn(() => envelope({ eligible: true, violations: [] })),
    saveContract: vi.fn(() => envelope(contract)),
    deleteContract: vi.fn(() => of(undefined)),
    saveSite: vi.fn(() => envelope(site)),
  });

  let api: ReturnType<typeof createApi>;

  const render = async <T>(component: Type<T>): Promise<ComponentFixture<T>> => {
    const fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    await settle(fixture);
    return fixture;
  };

  beforeEach(() => {
    api = createApi();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: PrivateSecurityApiService, useValue: api },
        { provide: CrmApiService, useValue: { getContacts: () => envelope([]) } },
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
      ],
    });
  });

  describe('shift planner', () => {
    it('shows the week by guard and as a table', async () => {
      const fixture = await render(PsShiftsComponent);
      const component = fixture.componentInstance;

      expect(component['days']().length).toBe(7);
      expect(component['groups']().map((group) => group.name)).toEqual(['Mario Rossi']);
      expect(fixture.nativeElement.textContent).toContain('Mario Rossi');

      component['view'].set('table');
      await settle(fixture);
      expect(component['nextStatuses'](shift as never)).not.toContain('in_progress');
    });

    it('checks the eligibility of the chosen guard before saving', async () => {
      const fixture = await render(PsShiftsComponent);
      const component = fixture.componentInstance;

      component['newShift']();
      await settle(fixture);
      expect(component['canSave']()).toBe(false);

      component['patch']({ security_guard_id: 'g1' });
      await vi.waitFor(() => expect(component['eligibility']()?.eligible).toBe(true));
      await settle(fixture);
      expect(component['canSave']()).toBe(true);

      await component['save']();
      expect(api.saveShift).toHaveBeenCalledWith(
        expect.objectContaining({ security_guard_id: 'g1', site_id: null }),
        null,
      );
      expect(component['open']()).toBe(false);
    });

    it('keeps the form open and lists the blocking documents of a refusal', async () => {
      const fixture = await render(PsShiftsComponent);
      const component = fixture.componentInstance;

      component['editShift'](shift as never);
      await vi.waitFor(() => expect(api.checkEligibility).toHaveBeenCalled());
      await settle(fixture);
      api.saveShift.mockReturnValueOnce(refused([{ code: 'document_expired' }]));
      await component['save']();
      await settle(fixture);

      expect(component['open']()).toBe(true);
      expect(component['eligibility']()?.eligible).toBe(false);
      expect(component['canSave']()).toBe(false);
      expect(component['dialogError']()?.text).toBe('Refused');
    });

    it('clears the eligibility when no guard is chosen', async () => {
      const component = (await render(PsShiftsComponent)).componentInstance;

      await component['checkEligibility']();

      expect(component['eligibility']()).toBeNull();
      expect(api.checkEligibility).not.toHaveBeenCalled();
    });

    it('moves a shift through its statuses and the man down alert', async () => {
      const component = (await render(PsShiftsComponent)).componentInstance;

      await component['changeStatus'](shift as never, 'completed' as never);
      expect(component['feedback']()?.key).toBe('PRIVATE_SECURITY.UI.shifts.statusChanged');
      await component['manDown'](shift as never);
      expect(component['feedback']()?.key).toBe('PRIVATE_SECURITY.UI.shifts.manDownSent');
      await component['acknowledgeManDown'](alarmedShift as never);
      expect(api.acknowledgeManDown).toHaveBeenCalledWith('sh2', null);

      component['editShift']({ ...shift, shift_status: 'completed' } as never);
      expect(component['open']()).toBe(false);
    });
  });

  describe('contracts and sites', () => {
    it('saves a contract and reports a refusal', async () => {
      const fixture = await render(PsContractsComponent);
      const component = fixture.componentInstance;

      expect(fixture.nativeElement.textContent).toContain('CT-1');
      component['newContract']();
      await settle(fixture);
      expect(component['contractComplete']()).toBe(false);

      component['editContract'](contract as never);
      component['patchContract']({ contract_code: ' CT-2 ' });
      await settle(fixture);
      expect(component['contractComplete']()).toBe(true);
      await component['saveContract']();
      expect(api.saveContract).toHaveBeenCalledWith(
        expect.objectContaining({ contract_code: 'CT-2', end_date: null }),
        'c1',
      );
      expect(component['contractOpen']()).toBe(false);

      api.saveContract.mockReturnValueOnce(refused());
      await component['saveContract']();
      expect(component['dialogError']()?.text).toBe('Refused');

      await component['removeContract'](contract as never);
      expect(api.deleteContract).toHaveBeenCalledWith('c1');
    });

    it('creates and edits a site', async () => {
      const fixture = await render(PsContractsComponent);
      const component = fixture.componentInstance;

      component['newSite']();
      component['patchSite']({ site_code: ' S-2 ', name: ' Yard ' });
      await settle(fixture);
      await component['saveSite']();
      expect(api.saveSite).toHaveBeenCalledWith(
        expect.objectContaining({ site_code: 'S-2', name: 'Yard', city: null }),
        null,
      );
      expect(component['siteOpen']()).toBe(false);

      component['editSite'](site as never);
      api.saveSite.mockReturnValueOnce(refused());
      await component['saveSite']();
      expect(component['dialogError']()?.text).toBe('Refused');
    });
  });
});
