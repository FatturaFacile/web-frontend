import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PermissionsService, PrivateSecurityApiService } from '@core';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PsAlarmsComponent } from './ps-alarms.component';
import { PsGuardsComponent } from './ps-guards.component';
import { PsPatrolsComponent } from './ps-patrols.component';

const envelope = <T>(data: T, meta?: Record<string, number>) =>
  of({ success: true, message: '', data, meta });

const refused = () =>
  throwError(() => new HttpErrorResponse({ status: 422, error: { detail: 'Refused' } }));

const settle = async (fixture: ComponentFixture<unknown>): Promise<void> => {
  for (let round = 0; round < 2; round++) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();
  }
};

const license = {
  id: 'lic1',
  document_type: 'prefectural_decree',
  document_number: null,
  issuing_authority: null,
  issue_date: null,
  expiry_date: '2026-01-01',
  grace_days: 0,
  days_remaining: -3,
  verification_status: 'expired',
  stored_status: 'valid',
  notes: null,
};

const guard = {
  id: 'g1',
  badge_number: 'B-1',
  full_name: 'Mario Rossi',
  qualification: 'armed_gpg',
  jurisdiction_profile: 'IT_DM_269_2010',
  availability_status: 'available',
  compliance_level: 'blocked',
  weapon_serial: 'W1',
  weapon_caliber: '9x21',
  radio_terminal_id: null,
  is_active: true,
  licenses: [license],
};

const report = {
  id: 'a1',
  report_number: 'AL-1',
  alarm_type: 'intrusion',
  alarm_received_at: '2026-03-01T10:00:00Z',
  guard_dispatched_at: null,
  guard_arrived_at: null,
  intervention_closed_at: null,
  guard_shift_schedule_id: 'sh1',
  sla_target_minutes: 20,
  sla_met: true,
  total_response_minutes: 12,
  site: { name: 'Depot' },
  guard: { full_name: 'Mario Rossi' },
  alarm_zone: 'North',
  outcome: null,
  is_signed: false,
  billable_extra_callout: true,
  billed_invoice_id: null,
};

const closedReport = {
  ...report,
  id: 'a2',
  report_number: 'AL-2',
  guard_dispatched_at: '2026-03-01T10:02:00Z',
  guard_arrived_at: '2026-03-01T10:30:00Z',
  intervention_closed_at: '2026-03-01T11:00:00Z',
  sla_met: false,
  outcome: 'false_alarm',
  police_notified: true,
  police_case_number: 'P-9',
  findings_summary: 'Nothing found',
};

const tour = {
  id: 't1',
  site_id: 's1',
  tour_code: 'T-1',
  name: 'Night round',
  route_description: null,
  scheduled_start_time: '22:00',
  expected_duration_minutes: 60,
  recurrence: 'daily',
  tolerance_minutes: 10,
  is_active: true,
  checkpoints: [
    {
      id: 'cp1',
      sequence_order: 1,
      checkpoint_name: 'Gate',
      nfc_tag_uid: 'NFC-1',
      qr_fallback_code: null,
      latitude: null,
      longitude: null,
      geofence_radius_meters: 30,
      expected_offset_minutes: 0,
      mandatory_photo: false,
      instructions: null,
    },
  ],
};

const scan = {
  id: 'sc1',
  scanned_at: '2026-03-01T22:10:00Z',
  guard: { full_name: 'Mario Rossi' },
  checkpoint: { sequence_order: 1, checkpoint_name: 'Gate' },
  scan_status: 'on_time',
  sequence_valid: true,
  within_time_window: false,
  gps_distance_meters: 12.4,
};

describe('private security pages', () => {
  const createApi = () => ({
    listGuards: vi.fn(() => envelope([guard])),
    getGuard: vi.fn(() => envelope(guard)),
    saveGuard: vi.fn(() => envelope(guard)),
    saveLicense: vi.fn(() => envelope({})),
    deleteLicense: vi.fn(() => of(undefined)),
    getComplianceMatrix: vi.fn(() =>
      envelope([
        {
          guard_id: 'g1',
          full_name: 'Mario Rossi',
          badge_number: 'B-1',
          level: 'blocked',
          documents: {
            prefectural_decree: { status: 'valid', expiry_date: '2026-09-01', days_remaining: 12 },
          },
        },
      ]),
    ),
    listSites: vi.fn(() =>
      envelope([{ id: 's1', name: 'Depot', customer_id: 'cust1', is_active: true }]),
    ),
    listTours: vi.fn(() => envelope([tour])),
    listContracts: vi.fn(() => envelope([])),
    listShifts: vi.fn(() =>
      envelope([
        {
          id: 'sh1',
          patrol_tour_id: 't1',
          guard: { full_name: 'Mario Rossi' },
          tour: { tour_code: 'T-1' },
        },
      ]),
    ),
    listScans: vi.fn(() => envelope([scan])),
    saveTour: vi.fn(() => envelope(tour)),
    deleteTour: vi.fn(() => of(undefined)),
    getPatrolProgress: vi.fn(() =>
      envelope([
        {
          checkpoint_id: 'cp1',
          sequence_order: 1,
          checkpoint_name: 'Gate',
          expected_at: '2026-03-01T22:00:00Z',
          scan_status: 'late',
        },
      ]),
    ),
    evaluateMissedCheckpoints: vi.fn(() => envelope([], { missed: 2 })),
    listAlarms: vi.fn(() => envelope([report, closedReport])),
    getAlarm: vi.fn(() => envelope(report)),
    saveAlarm: vi.fn(() => envelope(report)),
    dispatchAlarm: vi.fn(() => envelope(report)),
    arriveAlarm: vi.fn(() => envelope(report)),
    closeAlarm: vi.fn(() => envelope(closedReport)),
    signAlarm: vi.fn(() => envelope(closedReport)),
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
        { provide: PermissionsService, useValue: { canWrite: () => true, canRead: () => true } },
      ],
    });
  });

  describe('alarm interventions', () => {
    it('lists the interventions and filters them', async () => {
      const fixture = await render(PsAlarmsComponent);
      const component = fixture.componentInstance;

      expect(fixture.nativeElement.textContent).toContain('AL-1');

      await component['onStatus']('open');
      await component['onType']('intrusion' as never);
      expect(api.listAlarms).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'open', alarm_type: 'intrusion' }),
      );
      await component['onStatus'](null);
      await component['onType'](null);
    });

    it('records an alarm for the customer of the site and reports a refusal', async () => {
      const fixture = await render(PsAlarmsComponent);
      const component = fixture.componentInstance;

      component['newAlarm']();
      component['patchAlarm']({ site_id: 's1', assigned_guard_id: 'g1', alarm_zone: ' Gate ' });
      await settle(fixture);
      await component['createAlarm']();

      expect(api.saveAlarm).toHaveBeenCalledWith(
        expect.objectContaining({ customer_id: 'cust1', alarm_zone: 'Gate' }),
        null,
      );
      expect(component['newOpen']()).toBe(false);

      api.saveAlarm.mockReturnValueOnce(refused());
      component['newAlarm']();
      await component['createAlarm']();
      expect(component['dialogError']()?.text).toBe('Refused');
    });

    it('walks a report from dispatch to signature', async () => {
      const fixture = await render(PsAlarmsComponent);
      const component = fixture.componentInstance;

      await component['openReport'](report as never);
      await settle(fixture);
      expect(component['reportTitle']()).toBe('AL-1');

      component['dispatchGuard'].set('g1');
      await component['dispatch'](report as never);
      expect(api.dispatchAlarm).toHaveBeenCalledWith('a1', 'g1', null, 'sh1');

      await component['arrive'](report as never);
      expect(api.arriveAlarm).toHaveBeenCalledWith('a1', null);

      component['addPhoto']();
      component['photoPath'].set(' door.jpg ');
      component['addPhoto']();
      component['photoPath'].set('window.jpg');
      component['addPhoto']();
      component['removePhoto'](1);
      component['patchClose']({
        outcome: 'false_alarm' as never,
        findings_summary: ' Clear ',
        police_notified: true,
        police_case_number: ' P-1 ',
      });
      expect(component['closeComplete']()).toBe(true);
      await component['closeIntervention'](report as never);
      expect(api.closeAlarm).toHaveBeenCalledWith('a1', {
        outcome: 'false_alarm',
        police_notified: true,
        police_case_number: 'P-1',
        findings_summary: 'Clear',
        photo_attachments: [{ path: 'door.jpg' }],
      });

      await component['sign'](report as never);
      expect(api.signAlarm).not.toHaveBeenCalled();
      expect(component['reportFeedback']()?.type).toBe('error');

      component['signature'].set('data:image/png;base64,AA');
      component['signerName'].set(' Anna ');
      await component['sign'](report as never);
      expect(api.signAlarm).toHaveBeenCalledWith('a1', 'data:image/png;base64,AA', 'Anna');
      await settle(fixture);

      component['closeReport']();
    });
  });

  describe('patrol tours', () => {
    it('shows the tours, the scan log and the progress of a shift', async () => {
      const fixture = await render(PsPatrolsComponent);
      const component = fixture.componentInstance;

      expect(fixture.nativeElement.textContent).toContain('Night round');

      fixture.nativeElement.querySelectorAll('.ant-tabs-tab-btn')[1]?.click();
      await component['loadLog']();
      await component['onStatusFilter']('late' as never);
      await component['onProgressShift']('sh1');
      await settle(fixture);

      expect(api.listScans).toHaveBeenLastCalledWith(
        expect.objectContaining({ scan_status: 'late' }),
      );
      expect(api.getPatrolProgress).toHaveBeenCalledWith('sh1');
      expect(component['patrolShifts']().length).toBe(1);
      expect(component['distanceOf'](scan as never)).toBe('12 m');
      expect(component['distanceOf']({ gps_distance_meters: null } as never)).toBe('—');
    });

    it('edits the checkpoints of a tour and saves it', async () => {
      const fixture = await render(PsPatrolsComponent);
      const component = fixture.componentInstance;

      component['newTour']();
      await settle(fixture);
      expect(component['complete']()).toBe(false);

      component['editTour'](tour as never);
      component['addCheckpoint']();
      component['patchCheckpoint'](1, { checkpoint_name: 'Yard', nfc_tag_uid: 'NFC-2' });
      expect(component['tour']().checkpoints[1].sequence_order).toBe(2);
      expect(component['complete']()).toBe(true);
      component['removeCheckpoint'](1);
      component['patchTour']({ name: ' Late round ' });
      await settle(fixture);
      await component['saveTour']();

      expect(api.saveTour).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'Late round', tour_code: 'T-1' }),
        't1',
      );
      expect(component['open']()).toBe(false);

      api.saveTour.mockReturnValueOnce(refused());
      await component['saveTour']();
      expect(component['dialogError']()?.text).toBe('Refused');
    });

    it('deletes a tour and runs the missed checkpoint check', async () => {
      const component = (await render(PsPatrolsComponent)).componentInstance;

      await component['removeTour'](tour as never);
      expect(component['feedback']()?.key).toBe('PRIVATE_SECURITY.UI.patrols.removed');

      await component['evaluateMissed']();
      expect(component['feedback']()?.key).toBe('PRIVATE_SECURITY.UI.patrols.missedFound');
      api.evaluateMissedCheckpoints.mockReturnValueOnce(envelope([], { missed: 0 }));
      await component['evaluateMissed']();
      expect(component['feedback']()?.key).toBe('PRIVATE_SECURITY.UI.patrols.noMissed');
      api.evaluateMissedCheckpoints.mockReturnValueOnce(refused());
      await component['evaluateMissed']();
      expect(component['feedback']()?.type).toBe('error');
    });
  });

  describe('guard roster', () => {
    it('filters the roster and shows the expiry matrix', async () => {
      const fixture = await render(PsGuardsComponent);
      const component = fixture.componentInstance;

      expect(fixture.nativeElement.textContent).toContain('Mario Rossi');
      component['levelFilter'].set('compliant' as never);
      expect(component['rows']()).toEqual([]);
      component['levelFilter'].set(null);
      expect(component['rows']().length).toBe(1);

      fixture.nativeElement.querySelectorAll('.ant-tabs-tab-btn')[1]?.click();
      component['onTab'](1);
      await settle(fixture);
      expect(api.getComplianceMatrix).toHaveBeenCalled();

      expect(component['daysClass'](-1)).toBe('days-over');
      expect(component['daysClass'](30)).toBe('days-soon');
      expect(component['daysClass'](31)).toBe('days-ok');

      component['onSearch']('ro');
      component['onSearch'](' ross ');
      await vi.waitFor(() =>
        expect(api.listGuards).toHaveBeenLastCalledWith(
          expect.objectContaining({ search: 'ross' }),
        ),
      );
    });

    it('creates and edits a guard', async () => {
      const fixture = await render(PsGuardsComponent);
      const component = fixture.componentInstance;

      component['newGuard']();
      component['patchGuard']({ badge_number: ' B-2 ', full_name: ' Ada ' });
      await settle(fixture);
      await component['saveGuard']();
      expect(api.saveGuard).toHaveBeenCalledWith(
        expect.objectContaining({ badge_number: 'B-2', full_name: 'Ada' }),
        null,
      );
      expect(component['guardOpen']()).toBe(false);

      component['editGuard'](guard as never);
      api.saveGuard.mockReturnValueOnce(refused());
      await component['saveGuard']();
      expect(api.saveGuard).toHaveBeenLastCalledWith(
        expect.objectContaining({ weapon_serial: 'W1' }),
        'g1',
      );
      expect(component['dialogError']()?.text).toBe('Refused');
    });

    it('maintains the documents of a guard', async () => {
      const fixture = await render(PsGuardsComponent);
      const component = fixture.componentInstance;

      await component['openLedger'](guard as never);
      await settle(fixture);
      expect(component['ledgerTitle']()).toBe('Mario Rossi · B-1');

      component['editLicense'](license as never);
      component['patchLicense']({ document_number: ' D-1 ' });
      await settle(fixture);
      await component['saveLicense']('g1');
      expect(api.saveLicense).toHaveBeenCalledWith(
        'g1',
        expect.objectContaining({ document_number: 'D-1', verification_status: 'valid' }),
        'lic1',
      );
      expect(component['license']().id).toBeNull();

      await component['removeLicense']('g1', 'lic1');
      expect(api.deleteLicense).toHaveBeenCalledWith('g1', 'lic1');
      component['closeLedger']();
      expect(component['ledgerOpen']()).toBe(false);
    });
  });
});
