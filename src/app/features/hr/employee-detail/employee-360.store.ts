import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom, Observable } from 'rxjs';
import {
  EmployeeEmergencyContact,
  EmployeeResidencePermit,
  EmployeeResource,
  HrApiService,
  HrEmployeeApiService,
  HrLeaveApiService,
  HrTimeApiService,
  LeaveBalanceResource,
  LeaveManagementApiService,
  Mod074LeaveRequestRecord,
  PayrollEmployeeApiService,
  PayrollEmployeeProfilePayload,
  PayrollEmployeeProfileRecord,
  TimeEventResource,
} from '@core';
import { HseApiService } from '../../hse/hse-api.service';
import { PpeDistribution } from '../../hse/hse.models';
import { Employee360ApiService } from './employee-360-api.service';
import {
  EmergencyContactPayload,
  MedicalVisit,
  ResidencePermitPayload,
  SafetyAppointment,
  SafetyCertificate,
  StatusAction,
  StatusPeriodPayload,
  TimeBankAdjustmentPayload,
  TimeBankBalance,
  TimeBankConversionResult,
  TimeBankLedgerLine,
} from './employee-360.models';

/** Why a section could not be read: no access, no record, or a failure. */
export type SliceError = 'forbidden' | 'missing' | 'failed';

/** The state of one lazily loaded section of the file. */
export interface Slice<T> {
  data: T;
  loading: boolean;
  loaded: boolean;
  error: SliceError | null;
}

export interface OrgNames {
  department: string | null;
  position: string | null;
  manager: string | null;
}

export interface LeaveBalanceRow extends LeaveBalanceResource {
  leave_type_name: string | null;
}

export interface TimeBankState {
  balance: TimeBankBalance | null;
  ledger: TimeBankLedgerLine[];
}

export interface Employee360State {
  employeeId: string;
  contacts: Slice<EmployeeEmergencyContact[]>;
  permits: Slice<EmployeeResidencePermit[]>;
  payroll: Slice<PayrollEmployeeProfileRecord | null>;
  org: Slice<OrgNames>;
  timeBank: Slice<TimeBankState>;
  leaveBalances: Slice<LeaveBalanceRow[]>;
  leaveRequests: Slice<Mod074LeaveRequestRecord[]>;
  events: Slice<TimeEventResource[]>;
  appointments: Slice<SafetyAppointment[]>;
  certificates: Slice<SafetyCertificate[]>;
  visits: Slice<MedicalVisit[]>;
  ppe: Slice<PpeDistribution[]>;
}

type SliceKey = Exclude<keyof Employee360State, 'employeeId'>;

function slice<T>(data: T): Slice<T> {
  return { data, loading: false, loaded: false, error: null };
}

function initialState(employeeId = ''): Employee360State {
  return {
    employeeId,
    contacts: slice([]),
    permits: slice([]),
    payroll: slice(null),
    org: slice({ department: null, position: null, manager: null }),
    timeBank: slice({ balance: null, ledger: [] }),
    leaveBalances: slice([]),
    leaveRequests: slice([]),
    events: slice([]),
    appointments: slice([]),
    certificates: slice([]),
    visits: slice([]),
    ppe: slice([]),
  };
}

/** Maps an HTTP failure to the reason shown in the section. */
export function sliceError(err: unknown): SliceError {
  const status = err instanceof HttpErrorResponse ? err.status : 0;

  return status === 403 ? 'forbidden' : status === 404 ? 'missing' : 'failed';
}

/** Data of an array endpoint, tolerant of a body that is not a list. */
function list<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/**
 * Signal state of the Employee 360 file. Each tab loads its sections on first use (`load*` is a no-op once a section is
 * loaded unless `force` is set); a section that fails keeps the reason in `error` so the tab can say why it is empty. The
 * write methods return the promise of the call and reload the affected section; the components report the failure.
 */
export const Employee360Store = signalStore(
  withState<Employee360State>(initialState()),
  withComputed((store) => ({
    primaryContact: computed(() => [...store.contacts.data()].sort((a, b) => a.priority - b.priority)[0] ?? null),
  })),
  withMethods((store) => {
    const api = inject(Employee360ApiService);
    const hrApi = inject(HrApiService);
    const employeeApi = inject(HrEmployeeApiService);
    const payrollApi = inject(PayrollEmployeeApiService);
    const leaveApi = inject(HrLeaveApiService);
    const leaveManagement = inject(LeaveManagementApiService);
    const timeApi = inject(HrTimeApiService);
    const hseApi = inject(HseApiService);

    const patch = (key: SliceKey, value: Partial<Slice<unknown>>): void =>
      patchState(store, { [key]: { ...store[key](), ...value } } as Partial<Employee360State>);

    /** Runs a section load once; `force` reloads it. A failure is kept as the reason, never thrown. */
    async function load<K extends SliceKey, R>(
      key: K,
      force: boolean,
      request: () => Promise<R>,
      toData: (response: R) => Employee360State[K]['data'],
    ): Promise<void> {
      const current = store[key]();

      if (current.loading || (current.loaded && !force)) {
        return;
      }

      patch(key, { loading: true, error: null });

      try {
        patch(key, { data: toData(await request()), loading: false, loaded: true });
      } catch (err) {
        patch(key, { loading: false, loaded: true, error: sliceError(err) });
      }
    }

    const one = <T>(request: Observable<{ data: T }>): Promise<T> => firstValueFrom(request).then((res) => res.data);

    /** Balance and ledger of a user in one go (both calls leave together). */
    const fetchTimeBank = async (userId: string): Promise<TimeBankState> => {
      const [balance, ledger] = await Promise.all([one(api.timeBankBalance(userId)), one(api.timeBankLedger(userId))]);

      return { balance, ledger: list<TimeBankLedgerLine>(ledger) };
    };

    return {
      /** Forgets every section when the file shows another employee. */
      reset: (employeeId: string): void => patchState(store, initialState(employeeId)),

      // --- Profile ---

      loadContacts: (force = false): Promise<void> =>
        load('contacts', force, () => one(api.listContacts(store.employeeId())), (data) => list<EmployeeEmergencyContact>(data)),

      saveContact: async (payload: EmergencyContactPayload, contactId?: string): Promise<void> => {
        const employeeId = store.employeeId();
        await firstValueFrom(contactId ? api.updateContact(employeeId, contactId, payload) : api.createContact(employeeId, payload));
        await load('contacts', true, () => one(api.listContacts(employeeId)), (data) => list<EmployeeEmergencyContact>(data));
      },

      removeContact: async (contactId: string): Promise<void> => {
        const employeeId = store.employeeId();
        await firstValueFrom(api.deleteContact(employeeId, contactId));
        await load('contacts', true, () => one(api.listContacts(employeeId)), (data) => list<EmployeeEmergencyContact>(data));
      },

      loadPermits: (force = false): Promise<void> =>
        load('permits', force, () => one(api.listPermits(store.employeeId())), (data) => list<EmployeeResidencePermit>(data)),

      savePermit: async (payload: ResidencePermitPayload, permitId?: string): Promise<void> => {
        const employeeId = store.employeeId();
        await firstValueFrom(permitId ? api.updatePermit(employeeId, permitId, payload) : api.createPermit(employeeId, payload));
        await load('permits', true, () => one(api.listPermits(employeeId)), (data) => list<EmployeeResidencePermit>(data));
      },

      removePermit: async (permitId: string): Promise<void> => {
        const employeeId = store.employeeId();
        await firstValueFrom(api.deletePermit(employeeId, permitId));
        await load('permits', true, () => one(api.listPermits(employeeId)), (data) => list<EmployeeResidencePermit>(data));
      },

      loadPayroll: (force = false): Promise<void> =>
        load(
          'payroll',
          force,
          () => one(payrollApi.getProfile(store.employeeId())),
          (data) => (data && !Array.isArray(data) ? data : null),
        ),

      /** Saves the IBAN and the QR-IBAN; the response carries the soft IBAN warnings. */
      saveBankDetails: async (payload: PayrollEmployeeProfilePayload): Promise<void> => {
        const profile = await one(payrollApi.saveProfile(store.employeeId(), payload));
        patch('payroll', { data: profile, loaded: true, error: null });
      },

      /** Names of the department, the position and the line manager of the employee. */
      loadOrg: (employee: EmployeeResource, force = false): Promise<void> =>
        load(
          'org',
          force,
          async () => {
            const [departments, positions, manager] = await Promise.all([
              employee.department_id
                ? firstValueFrom(employeeApi.getDepartments({ per_page: 200 })).then((res) => list<{ id: string; name: string }>(res.data))
                : Promise.resolve([]),
              employee.position_id
                ? firstValueFrom(employeeApi.getPositions({ per_page: 200 })).then((res) => list<{ id: string; title: string }>(res.data))
                : Promise.resolve([]),
              employee.manager_id
                ? firstValueFrom(hrApi.getEmployee(employee.manager_id)).then((res) => res.data as EmployeeResource | null)
                : Promise.resolve(null),
            ]);

            return {
              department: employee.department_name ?? departments.find((d) => d.id === employee.department_id)?.name ?? null,
              position: employee.position_name ?? positions.find((p) => p.id === employee.position_id)?.title ?? null,
              manager: manager?.full_name ?? null,
            };
          },
          (names) => names,
        ),

      /** Suspension, reinstatement and parental leave; resolves with the updated employee. */
      changeStatus: async (action: StatusAction, payload: StatusPeriodPayload): Promise<EmployeeResource> =>
        one(api.changeStatus(store.employeeId(), action, payload)),

      // --- Attendance and leave ---

      loadTimeBank: (userId: string, force = false): Promise<void> =>
        load('timeBank', force, () => fetchTimeBank(userId), (state) => state),

      adjustTimeBank: async (payload: TimeBankAdjustmentPayload): Promise<void> => {
        await firstValueFrom(api.adjustTimeBank(payload));
        await load('timeBank', true, () => fetchTimeBank(payload.employee_id), (state) => state);
      },

      convertOvertime: async (userId: string, month: string): Promise<TimeBankConversionResult> => {
        const result = await one(api.convertOvertime(userId, month));
        await load('timeBank', true, () => fetchTimeBank(userId), (state) => state);

        return result;
      },

      loadLeaveBalances: (force = false): Promise<void> =>
        load(
          'leaveBalances',
          force,
          async () => {
            const [balances, types] = await Promise.all([
              firstValueFrom(leaveApi.getLeaveBalances(store.employeeId(), { per_page: 100 })),
              firstValueFrom(leaveApi.getLeaveTypes({ per_page: 100 })).catch(() => null),
            ]);
            const names = new Map(list<{ id: string; name: string }>(types?.data).map((type) => [type.id, type.name]));

            return list<LeaveBalanceResource>(balances.data).map((balance) => ({
              ...balance,
              leave_type_name: names.get(balance.leave_type_id) ?? null,
            }));
          },
          (rows) => rows,
        ),

      /** Requests of the employee with their approval chain (`approval_steps`). */
      loadLeaveRequests: (force = false): Promise<void> =>
        load(
          'leaveRequests',
          force,
          () => firstValueFrom(leaveManagement.getRequests({ employee_id: store.employeeId() })),
          (res) => list<Mod074LeaveRequestRecord>(res.data).slice(0, 10),
        ),

      /** Latest clock events of the user, with the work location of each. */
      loadEvents: (userId: string, force = false): Promise<void> =>
        load(
          'events',
          force,
          () => firstValueFrom(timeApi.getEvents({ employee_id: userId, per_page: 10 })),
          (res) => list<TimeEventResource>(res.data),
        ),

      // --- Safety and PPE ---

      loadSafety: async (force = false): Promise<void> => {
        const employeeId = store.employeeId();

        await Promise.all([
          load('appointments', force, () => one(api.appointments(employeeId)), (data) => list<SafetyAppointment>(data)),
          load('certificates', force, () => one(api.certificates(employeeId)), (data) => list<SafetyCertificate>(data)),
          load('visits', force, () => one(api.medicalVisits(employeeId)), (data) => list<MedicalVisit>(data)),
          load('ppe', force, () => one(hseApi.ppeDistributions(employeeId)), (data) => list<PpeDistribution>(data)),
        ]);
      },
    };
  }),
);

export type Employee360StoreType = InstanceType<typeof Employee360Store>;
