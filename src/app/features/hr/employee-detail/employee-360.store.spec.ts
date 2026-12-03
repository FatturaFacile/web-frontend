import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { EmployeeResource } from '@core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Employee360Store, sliceError } from './employee-360.store';
import { HttpErrorResponse } from '@angular/common/http';

const API = environment.apiBaseUrl;
const envelope = <T>(data: T) => ({ success: true, message: '', data });

describe('Employee360Store', () => {
  let store: InstanceType<typeof Employee360Store>;
  let http: HttpTestingController;

  /** Lets the pending promise chains run so the next request is on the wire. */
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), Employee360Store],
    });
    store = TestBed.inject(Employee360Store);
    http = TestBed.inject(HttpTestingController);
    store.reset('e1');
  });

  afterEach(() => http.verify());

  it('maps an HTTP failure to the reason shown in the section', () => {
    expect(sliceError(new HttpErrorResponse({ status: 403 }))).toBe('forbidden');
    expect(sliceError(new HttpErrorResponse({ status: 404 }))).toBe('missing');
    expect(sliceError(new HttpErrorResponse({ status: 500 }))).toBe('failed');
    expect(sliceError(new Error('x'))).toBe('failed');
  });

  it('loads a section once and reloads it only when forced', async () => {
    const first = store.loadContacts();

    expect(store.contacts.loading()).toBe(true);
    http.expectOne(`${API}/hr/employees/e1/emergency-contacts`).flush(
      envelope([
        { id: 'c2', priority: 2, name: 'B' },
        { id: 'c1', priority: 1, name: 'A' },
      ]),
    );
    await first;

    expect(store.contacts.loaded()).toBe(true);
    expect(store.contacts.data()).toHaveLength(2);
    expect(store.primaryContact()?.id).toBe('c1');

    await store.loadContacts();
    http.expectNone(`${API}/hr/employees/e1/emergency-contacts`);

    const forced = store.loadContacts(true);

    http.expectOne(`${API}/hr/employees/e1/emergency-contacts`).flush(envelope([]));
    await forced;
    expect(store.contacts.data()).toEqual([]);
  });

  it('tolerates a body that is not a list', async () => {
    const contacts = store.loadContacts();

    http.expectOne(`${API}/hr/employees/e1/emergency-contacts`).flush(envelope({}));
    await contacts;

    expect(store.contacts.data()).toEqual([]);
    expect(store.contacts.error()).toBeNull();
  });

  it('records forbidden, missing and failed sections', async () => {
    const permits = store.loadPermits();

    http.expectOne(`${API}/hr/employees/e1/residence-permits`).flush({}, { status: 403, statusText: 'Forbidden' });
    await permits;
    expect(store.permits.error()).toBe('forbidden');
    expect(store.permits.loading()).toBe(false);

    const payroll = store.loadPayroll();

    http.expectOne(`${API}/payroll/employee-profiles/e1`).flush({}, { status: 404, statusText: 'Not Found' });
    await payroll;
    expect(store.payroll.error()).toBe('missing');
    expect(store.payroll.data()).toBeNull();

    const contacts = store.loadContacts();

    http.expectOne(`${API}/hr/employees/e1/emergency-contacts`).flush({}, { status: 500, statusText: 'Server Error' });
    await contacts;
    expect(store.contacts.error()).toBe('failed');
  });

  it('saves a contact and reloads the list', async () => {
    const saved = store.saveContact({ name: 'Anna', phone: '+41 79 111 22 33' });

    http.expectOne({ method: 'POST', url: `${API}/hr/employees/e1/emergency-contacts` }).flush(envelope({ id: 'c1' }));
    await settle();
    http.expectOne({ method: 'GET', url: `${API}/hr/employees/e1/emergency-contacts` }).flush(envelope([{ id: 'c1', priority: 1 }]));
    await saved;

    expect(store.contacts.data()).toEqual([{ id: 'c1', priority: 1 }]);
  });

  it('updates a contact with PUT and removes one with DELETE', async () => {
    const updated = store.saveContact({ name: 'Anna', phone: '+41 79 111 22 33' }, 'c1');

    http.expectOne({ method: 'PUT', url: `${API}/hr/employees/e1/emergency-contacts/c1` }).flush(envelope({ id: 'c1' }));
    await settle();
    http.expectOne({ method: 'GET', url: `${API}/hr/employees/e1/emergency-contacts` }).flush(envelope([]));
    await updated;

    const removed = store.removeContact('c1');

    http.expectOne({ method: 'DELETE', url: `${API}/hr/employees/e1/emergency-contacts/c1` }).flush(null);
    await settle();
    http.expectOne({ method: 'GET', url: `${API}/hr/employees/e1/emergency-contacts` }).flush(envelope([]));
    await removed;
  });

  it('rejects when the save fails so the component can report it', async () => {
    const saved = store.savePermit({ permit_type: 'employment' });
    const outcome = saved.then(
      () => 'saved',
      (err: HttpErrorResponse) => err.status,
    );

    http.expectOne({ method: 'POST', url: `${API}/hr/employees/e1/residence-permits` }).flush({ message: 'Invalid' }, { status: 422, statusText: 'Unprocessable' });

    expect(await outcome).toBe(422);
  });

  it('keeps the payroll profile returned by a save, with its soft IBAN warnings', async () => {
    const saved = store.saveBankDetails({ iban: 'CH9300762011623852958', qr_iban: null });

    const request = http.expectOne({ method: 'PUT', url: `${API}/payroll/employee-profiles/e1` });

    expect(request.request.body).toEqual({ iban: 'CH9300762011623852958', qr_iban: null });
    request.flush(envelope({ employee_id: 'e1', iban: 'CH9300762011623852958', iban_warnings: ['iban_checksum_invalid'] }));
    await saved;

    expect(store.payroll.data()?.iban_warnings).toEqual(['iban_checksum_invalid']);
  });

  it('resolves the names of department, position and line manager', async () => {
    const employee = { id: 'e1', department_id: 'd1', position_id: 'p1', manager_id: 'm1' } as EmployeeResource;
    const org = store.loadOrg(employee);

    http.expectOne((r) => r.url === `${API}/hr/departments`).flush({ data: [{ id: 'd1', name: 'Finance' }], meta: {} });
    http.expectOne((r) => r.url === `${API}/hr/positions`).flush({ data: [{ id: 'p1', title: 'Controller' }], meta: {} });
    http.expectOne(`${API}/hr/employees/m1`).flush(envelope({ id: 'm1', full_name: 'Marta Bianchi' }));
    await org;

    expect(store.org.data()).toEqual({ department: 'Finance', position: 'Controller', manager: 'Marta Bianchi' });
  });

  it('does not ask for what the employee does not have', async () => {
    const org = store.loadOrg({ id: 'e1' } as EmployeeResource);

    await org;
    http.expectNone((r) => r.url.includes('/departments'));
    expect(store.org.data()).toEqual({ department: null, position: null, manager: null });
  });

  it('changes the status and returns the updated employee', async () => {
    const changed = store.changeStatus('suspend', { reason: 'Why' });

    http.expectOne({ method: 'POST', url: `${API}/hr/employees/e1/suspend` }).flush(envelope({ id: 'e1', employment_status: 'suspended' }));

    expect((await changed).employment_status).toBe('suspended');
  });

  it('loads the balance and the ledger of the time bank together', async () => {
    const bank = store.loadTimeBank('u1');

    http.expectOne((r) => r.url === `${API}/hr/time-bank/balance`).flush(envelope({ employee_id: 'u1', balance_minutes: 135, expiring: [] }));
    http.expectOne((r) => r.url === `${API}/hr/time-bank/ledger`).flush(envelope([{ id: 'l1', minutes: 135 }]));
    await bank;

    expect(store.timeBank.data().balance?.balance_minutes).toBe(135);
    expect(store.timeBank.data().ledger).toHaveLength(1);
  });

  it('adjusts the bank and reloads it, and returns the conversion result', async () => {
    const adjusted = store.adjustTimeBank({ employee_id: 'u1', minutes: -30, reason: 'Correction' });

    http.expectOne({ method: 'POST', url: `${API}/hr/time-bank/adjustments` }).flush(envelope({ id: 'l2' }));
    await settle();
    http.expectOne((r) => r.url === `${API}/hr/time-bank/balance`).flush(envelope({ balance_minutes: 105 }));
    http.expectOne((r) => r.url === `${API}/hr/time-bank/ledger`).flush(envelope([]));
    await adjusted;
    expect(store.timeBank.data().balance?.balance_minutes).toBe(105);

    const converted = store.convertOvertime('u1', '2026-11');

    http.expectOne({ method: 'POST', url: `${API}/hr/time-bank/conversions` }).flush(envelope({ month: '2026-11', credited_minutes: 90, capped_minutes: 0, entries: [] }));
    await settle();
    http.expectOne((r) => r.url === `${API}/hr/time-bank/balance`).flush(envelope({ balance_minutes: 195 }));
    http.expectOne((r) => r.url === `${API}/hr/time-bank/ledger`).flush(envelope([]));

    expect((await converted).credited_minutes).toBe(90);
  });

  it('names the leave type of each balance', async () => {
    const balances = store.loadLeaveBalances();

    http.expectOne((r) => r.url === `${API}/hr/leave-balances`).flush({ data: [{ id: 'b1', leave_type_id: 't1', fiscal_year: 2026 }, { id: 'b2', leave_type_id: 'tX', fiscal_year: 2026 }], meta: {} });
    http.expectOne((r) => r.url === `${API}/hr/leave-types`).flush({ data: [{ id: 't1', name: 'Vacation' }], meta: {} });
    await balances;

    expect(store.leaveBalances.data().map((row) => row.leave_type_name)).toEqual(['Vacation', null]);
  });

  it('still shows the balances when the leave types cannot be read', async () => {
    const balances = store.loadLeaveBalances();

    http.expectOne((r) => r.url === `${API}/hr/leave-balances`).flush({ data: [{ id: 'b1', leave_type_id: 't1' }], meta: {} });
    http.expectOne((r) => r.url === `${API}/hr/leave-types`).flush({}, { status: 500, statusText: 'Server Error' });
    await balances;

    expect(store.leaveBalances.data()[0].leave_type_name).toBeNull();
    expect(store.leaveBalances.error()).toBeNull();
  });

  it('keeps the latest ten leave requests with their approval steps', async () => {
    const requests = store.loadLeaveRequests();
    const rows = Array.from({ length: 12 }, (_, index) => ({ id: `r${index}`, approval_steps: [] }));

    http.expectOne((r) => r.url === `${API}/leave-management/requests`).flush(envelope(rows));
    await requests;

    expect(store.leaveRequests.data()).toHaveLength(10);
  });

  it('loads the clock events of the user', async () => {
    const events = store.loadEvents('u1');
    const request = http.expectOne((r) => r.url === `${API}/hr/time/events`);

    expect(request.request.params.get('employee_id')).toBe('u1');
    expect(request.request.params.get('per_page')).toBe('10');
    request.flush({ data: [{ id: 'ev1', work_location: 'remote' }], meta: {} });
    await events;

    expect(store.events.data()[0].work_location).toBe('remote');
  });

  it('loads the four safety sections and reports a missing HSE access on each', async () => {
    const safety = store.loadSafety();

    for (const path of ['appointments', 'certificates', 'medical-visits', 'ppe-distributions']) {
      http.expectOne((r) => r.url === `${API}/hse/${path}`).flush({}, { status: 403, statusText: 'Forbidden' });
    }
    await safety;

    expect(store.appointments.error()).toBe('forbidden');
    expect(store.certificates.error()).toBe('forbidden');
    expect(store.visits.error()).toBe('forbidden');
    expect(store.ppe.error()).toBe('forbidden');
  });

  it('forgets every section when another employee is shown', async () => {
    const contacts = store.loadContacts();

    http.expectOne(`${API}/hr/employees/e1/emergency-contacts`).flush(envelope([{ id: 'c1', priority: 1 }]));
    await contacts;

    store.reset('e2');

    expect(store.employeeId()).toBe('e2');
    expect(store.contacts.loaded()).toBe(false);
    expect(store.contacts.data()).toEqual([]);
  });
});
