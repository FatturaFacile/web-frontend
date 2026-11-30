import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { SurgeryClinicApiService } from '@core';
import { throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SurgeryBillingStore,
  SurgeryBoardStore,
  SurgeryDashboardStore,
  SurgeryFeesStore,
  SurgeryLookupStore,
  SurgeryMasterStore,
  SurgeryPortalStore,
  SurgeryProcedureStore,
} from './surgery-clinic.stores';
import { checklists, paged, procedure, wrap } from './surgery-clinic.testing';

const problem = (code: string, detail: string, status = 422) =>
  throwError(() => new HttpErrorResponse({ status, error: { code, detail } }));

describe('surgery clinic stores', () => {
  let api: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    api = {};
    for (const name of [
      'getDictionary',
      'getDoctorDictionary',
      'getDashboard',
      'getBoard',
      'listMaster',
      'saveMaster',
      'deleteMaster',
      'sterilizeKit',
      'listKitCycles',
      'listProcedures',
      'getProcedure',
      'scheduleProcedure',
      'checkAvailability',
      'rescheduleProcedure',
      'cancelProcedure',
      'advanceProcedure',
      'recordCounts',
      'saveAnesthesia',
      'getChecklists',
      'completeChecklist',
      'listImplants',
      'logImplant',
      'listDrugs',
      'logDrug',
      'getNarcoticsRegister',
      'getBillingProfile',
      'saveBillingProfile',
      'listClaims',
      'previewBilling',
      'splitBilling',
      'invoiceClaims',
      'exportFlow',
      'downloadPayload',
      'listFeeSplits',
      'getFeeOverview',
      'calculateFees',
      'reconcileFees',
      'settleFees',
      'listSettlements',
      'getDoctorPortal',
    ]) {
      api[name] = vi.fn();
    }
    TestBed.configureTestingModule({
      providers: [{ provide: SurgeryClinicApiService, useValue: api }],
    });
  });

  describe('lookups', () => {
    it('loads the dictionary catalogs and the master data once', async () => {
      api['getDictionary'].mockReturnValue(
        wrap({ locale: 'en', texts: {}, catalogs: { tariff_codes: [], payer_conventions: [] } }),
      );
      api['listMaster'].mockImplementation((entity: string) =>
        wrap(
          entity === 'rooms'
            ? [
                { id: 'r1', code: 'OR1', room_type: 'operating_room', is_active: true },
                { id: 'b1', code: 'RB1', room_type: 'recovery_bed', is_active: true },
                { id: 'r2', code: 'OR2', room_type: 'operating_room', is_active: false },
              ]
            : entity === 'staff'
              ? [
                  { id: 's1', name: 'A', role: 'surgeon', is_active: true },
                  { id: 's2', name: 'B', role: 'anesthesiologist', is_active: true },
                ]
              : [],
        ),
      );
      const store = TestBed.runInInjectionContext(() => new SurgeryLookupStore());

      await store.load();
      await store.load();

      expect(api['getDictionary']).toHaveBeenCalledTimes(1);
      expect(store.operatingRooms().map((room) => room.code)).toEqual(['OR1']);
      expect(store.recoveryBeds().map((room) => room.code)).toEqual(['RB1']);
      expect(
        store
          .staffOf()('surgeon')
          .map((member) => member.id),
      ).toEqual(['s1']);
      expect(store.catalogs()).not.toBeNull();
    });
  });

  describe('dashboard', () => {
    it('loads the figures and the procedures', async () => {
      api['getDashboard'].mockReturnValue(wrap({ today_procedures: 3 }));
      api['listProcedures'].mockReturnValue(paged([procedure()]));
      const store = TestBed.runInInjectionContext(() => new SurgeryDashboardStore());

      await store.load({ status: 'scheduled' });

      expect(api['listProcedures']).toHaveBeenCalledWith({ status: 'scheduled' });
      expect(store.dashboard()?.today_procedures).toBe(3);
      expect(store.procedures()).toHaveLength(1);
      expect(store.loading()).toBe(false);
    });

    it('keeps the refusal when the load fails', async () => {
      api['getDashboard'].mockReturnValue(problem('forbidden', 'No access', 403));
      api['listProcedures'].mockReturnValue(paged([]));
      const store = TestBed.runInInjectionContext(() => new SurgeryDashboardStore());

      await store.load();

      expect(store.error()?.code).toBe('forbidden');
    });
  });

  describe('board', () => {
    it('loads a day, previews the availability and reloads after a booking', async () => {
      api['getBoard'].mockReturnValue(wrap({ date: '2028-03-01', rooms: [] }));
      api['checkAvailability'].mockReturnValue(
        wrap({
          available: false,
          conflicts: [
            {
              resource: 'operating_room',
              resource_id: 'r1',
              code: 'room_not_available',
              procedure_id: 'p2',
            },
          ],
          timeline: {},
        }),
      );
      api['scheduleProcedure'].mockReturnValue(wrap(procedure()));
      const store = TestBed.runInInjectionContext(() => new SurgeryBoardStore());

      await store.load('2028-03-01');
      await store.checkAvailability({} as never);
      const outcome = await store.schedule({} as never);

      expect(store.availability()?.conflicts[0].code).toBe('room_not_available');
      expect(outcome.ok).toBe(true);
      expect(api['getBoard']).toHaveBeenCalledTimes(2);
    });

    it('returns the refusal of a booking and does not reload', async () => {
      api['getBoard'].mockReturnValue(wrap({ date: '2028-03-01', rooms: [] }));
      api['scheduleProcedure'].mockReturnValue(problem('room_not_available', 'Booked'));
      const store = TestBed.runInInjectionContext(() => new SurgeryBoardStore());
      await store.load('2028-03-01');

      const outcome = await store.schedule({} as never);

      expect(outcome).toMatchObject({ ok: false, code: 'room_not_available' });
      expect(api['getBoard']).toHaveBeenCalledTimes(1);
    });
  });

  describe('procedure registry', () => {
    function arrange() {
      api['getProcedure'].mockReturnValue(wrap(procedure()));
      api['getChecklists'].mockReturnValue(wrap(checklists()));
      api['listImplants'].mockReturnValue(wrap([]));
      api['listDrugs'].mockReturnValue(wrap([]));

      return TestBed.runInInjectionContext(() => new SurgeryProcedureStore());
    }

    it('loads the procedure with its checklists, implants and drugs', async () => {
      const store = arrange();

      await store.load('p-1');

      expect(store.procedure()?.id).toBe('p-1');
      expect(store.checklists()).toHaveLength(3);
      expect(store.checklistOf()('time_out')?.phase).toBe('time_out');
    });

    it('signs a phase and refreshes the registry', async () => {
      const store = arrange();
      await store.load('p-1');
      api['completeChecklist'].mockReturnValue(wrap(procedure({ status: 'signed_in' })));

      const outcome = await store.signPhase('sign_in', [{ key: 'a', checked: true }]);

      expect(outcome.ok).toBe(true);
      expect(api['completeChecklist']).toHaveBeenCalledWith('p-1', 'sign_in', [
        { key: 'a', checked: true },
      ]);
      expect(api['getProcedure']).toHaveBeenCalledTimes(2);
      expect(store.busy()).toBe(false);
    });

    it('returns the gate refusal of the incision without reloading', async () => {
      const store = arrange();
      await store.load('p-1');
      api['advanceProcedure'].mockReturnValue(problem('time_out_required', 'Time-Out first'));

      const outcome = await store.advance('in_surgery');

      expect(outcome).toMatchObject({ ok: false, code: 'time_out_required' });
      expect(api['getProcedure']).toHaveBeenCalledTimes(1);
    });

    it('keeps the last logged implant and clears it when a scan is refused', async () => {
      const store = arrange();
      await store.load('p-1');
      api['logImplant'].mockReturnValue(wrap({ id: 'i1', device_name: 'Knee', lot_number: 'L1' }));

      await store.logImplant({ udi_barcode: '(01)04012345678901(10)L1' });
      expect(store.lastImplant()?.device_name).toBe('Knee');

      api['logImplant'].mockReturnValue(problem('udi_stock_unavailable', 'No stock'));
      const outcome = await store.logImplant({ udi_barcode: '(01)04012345678901(10)L2' });

      expect(outcome.code).toBe('udi_stock_unavailable');
      expect(store.lastImplant()).toBeNull();
    });

    it('loads the narcotics register', async () => {
      const store = arrange();
      api['getNarcoticsRegister'].mockReturnValue(wrap([{ id: 'd1', register_number: 7 }]));

      await store.loadRegister();

      expect(store.register()).toHaveLength(1);
    });
  });

  describe('billing', () => {
    function arrange() {
      api['getBillingProfile'].mockReturnValue(wrap({ id: 'bp', zsr_number: null }));
      api['getProcedure'].mockReturnValue(wrap(procedure({ status: 'completed' })));
      api['listClaims'].mockReturnValue(wrap([]));

      return TestBed.runInInjectionContext(() => new SurgeryBillingStore());
    }

    it('previews the split, saves it and reloads the claims', async () => {
      const store = arrange();
      await store.load('p-1');
      api['previewBilling'].mockReturnValue(
        wrap({ total: 1200, insurer_total: 800, patient_total: 400, claims: [] }),
      );
      api['splitBilling'].mockReturnValue(wrap({}));

      await store.previewSplit([{ convention_code: 'LAMAL' }]);
      const outcome = await store.saveSplit([{ convention_code: 'LAMAL' }]);

      expect(store.preview()?.patient_total).toBe(400);
      expect(outcome.ok).toBe(true);
      expect(api['listClaims']).toHaveBeenCalledTimes(2);
    });

    it('keeps the generated files of a flow', async () => {
      const store = arrange();
      await store.load('p-1');
      api['exportFlow'].mockReturnValue(
        wrap([{ flow: 'medidata', filename: 'm.xml', payload: '<x/>' }]),
      );

      await store.generate('medidata', {});

      expect(store.files()[0].filename).toBe('m.xml');
    });

    it('returns the refusal of an incomplete profile', async () => {
      const store = arrange();
      await store.load('p-1');
      api['exportFlow'].mockReturnValue(
        problem('billing_profile_incomplete', 'Complete the profile'),
      );

      const outcome = await store.generate('medidata', {});

      expect(outcome.code).toBe('billing_profile_incomplete');
      expect(store.busy()).toBe(false);
    });
  });

  describe('fees', () => {
    it('loads the overview and settles a doctor, then reloads', async () => {
      api['getFeeOverview'].mockReturnValue(
        wrap([{ role: 'lead_surgeon', staff_member_id: 's1', liquidatable: 100 }]),
      );
      api['listFeeSplits'].mockReturnValue(wrap([]));
      api['listSettlements'].mockReturnValue(wrap([]));
      api['settleFees'].mockReturnValue(wrap({ id: 'st1' }));
      const store = TestBed.runInInjectionContext(() => new SurgeryFeesStore());

      await store.load();
      const outcome = await store.settle('s1');

      expect(outcome.ok).toBe(true);
      expect(api['getFeeOverview']).toHaveBeenCalledTimes(2);
    });

    it('returns the refusal when nothing is collected', async () => {
      api['settleFees'].mockReturnValue(problem('nothing_to_settle', 'Nothing'));
      const store = TestBed.runInInjectionContext(() => new SurgeryFeesStore());

      expect((await store.settle('s1')).code).toBe('nothing_to_settle');
    });
  });

  describe('master data', () => {
    it('loads an entity, saves and removes a record', async () => {
      api['listMaster'].mockReturnValue(wrap([{ id: 'r1' }]));
      api['saveMaster'].mockReturnValue(wrap({ id: 'r1' }));
      api['deleteMaster'].mockReturnValue(wrap(null));
      const store = TestBed.runInInjectionContext(() => new SurgeryMasterStore());

      await store.load('staff');
      await store.save({ name: 'A' }, null);
      await store.remove('r1');

      expect(store.entity()).toBe('staff');
      expect(api['saveMaster']).toHaveBeenCalledWith('staff', { name: 'A' }, null);
      expect(api['listMaster']).toHaveBeenCalledTimes(3);
    });

    it('refuses to delete a record that a procedure uses', async () => {
      api['listMaster'].mockReturnValue(wrap([]));
      api['deleteMaster'].mockReturnValue(problem('master_in_use', 'In use'));
      const store = TestBed.runInInjectionContext(() => new SurgeryMasterStore());
      await store.load('rooms');

      expect((await store.remove('r1')).code).toBe('master_in_use');
    });
  });

  describe('doctor portal', () => {
    it('loads the portal of the doctor', async () => {
      api['getDoctorPortal'].mockReturnValue(
        wrap({ staff_member: { id: 's1', name: 'Dr. B', role: 'surgeon' }, fees: {} }),
      );
      api['getDoctorDictionary'].mockReturnValue(wrap({ locale: 'en', texts: {}, catalogs: {} }));
      const store = TestBed.runInInjectionContext(() => new SurgeryPortalStore());

      await store.load();

      expect(store.portal()?.staff_member.name).toBe('Dr. B');
    });

    it('keeps the refusal of a user without a linked doctor', async () => {
      api['getDoctorPortal'].mockReturnValue(problem('not_found', 'No doctor', 404));
      api['getDoctorDictionary'].mockReturnValue(wrap({}));
      const store = TestBed.runInInjectionContext(() => new SurgeryPortalStore());

      await store.load();

      expect(store.error()?.code).toBe('not_found');
    });
  });
});
