import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { EmployeeResource } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmployeeProfileTabComponent } from './employee-profile-tab.component';
import { Employee360Store } from './employee-360.store';
import { answerRequests, envelope, provideKeyTranslations } from './employee-360.testing';

const API = environment.apiBaseUrl;

const employee = {
  id: 'e1',
  first_name: 'Mario',
  last_name: 'Rossi',
  full_name: 'Mario Rossi',
  employee_number: 'EMP-1',
  work_email: 'mario@example.test',
  employment_status: 'active',
  employment_type: 'full_time',
  hire_date: '2024-01-15',
  fte_ratio: 1,
  department_id: 'd1',
  position_id: 'p1',
  manager_id: 'm1',
  is_eu_eea_ch_citizen: false,
  swiss_permit: { type: 'B', number: 'B-778899', valid_until: '2099-06-30' },
} as EmployeeResource;

const routes = {
  '/emergency-contacts': envelope([{ id: 'c1', employee_id: 'e1', name: 'Anna Rossi', relationship: 'spouse', phone: '+41 79 111 22 33', alternate_phone: null, email: null, priority: 1, notes: null }]),
  '/residence-permits': envelope([{ id: 'p1', employee_id: 'e1', permit_type: 'employment', permit_number: 'L-1', issued_on: '2025-01-01', expires_on: '2099-01-01', renewal_requested: false, renewal_requested_on: null, is_expired: false, notes: null }]),
  '/payroll/employee-profiles/e1': envelope({ employee_id: 'e1', social_security_number: '756.1234.5678.97', iban: 'CH9300762011623852957', qr_iban: null, iban_warnings: ['iban_checksum_invalid'], street: 'Via Roma', house_number: '1', postal_code: '6900', city: 'Lugano', residence_country: 'CH' }),
  '/hr/departments': { data: [{ id: 'd1', name: 'Finance' }], meta: {} },
  '/hr/positions': { data: [{ id: 'p1', title: 'Controller' }], meta: {} },
  '/hr/employees/m1': envelope({ id: 'm1', full_name: 'Marta Bianchi' }),
};

describe('EmployeeProfileTabComponent', () => {
  let http: HttpTestingController;
  let message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    message = { success: vi.fn(), error: vi.fn() };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        ...provideKeyTranslations(),
        Employee360Store,
        { provide: NzMessageService, useValue: message },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Employee360Store).reset('e1');
  });

  afterEach(() => {
    http.verify();
    document.body.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = ''));
  });

  async function render(inputs: Record<string, unknown> = {}, answers: Record<string, unknown> = routes): Promise<ComponentFixture<EmployeeProfileTabComponent>> {
    const fixture = TestBed.createComponent(EmployeeProfileTabComponent);

    fixture.componentRef.setInput('employee', employee);

    for (const [name, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(name, value);
    }

    fixture.detectChanges();
    await settle();
    answerRequests(http, answers);
    await settle();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    return fixture;
  }

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const q = (fixture: ComponentFixture<unknown>, id: string): HTMLElement | null => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`);

  it('loads its sections when it is shown and shows personal data, organisation and the status', async () => {
    const fixture = await render();
    const el = fixture.nativeElement as HTMLElement;

    expect(q(fixture, 'personal-data')?.textContent).toContain('Mario');
    expect(q(fixture, 'personal-data')?.textContent).toContain('Via Roma 1, 6900 Lugano');
    expect(q(fixture, 'eu-flag')?.textContent).toContain('HCM360.CITIZEN_NO');
    expect(q(fixture, 'organisation')?.textContent).toContain('Finance');
    expect(q(fixture, 'organisation')?.textContent).toContain('Controller');
    expect(q(fixture, 'organisation')?.textContent).toContain('Marta Bianchi');
    expect(el.textContent).toContain('Anna Rossi');
    expect(el.textContent).toContain('HCM_MD.PERMIT_EMPLOYMENT');
    expect(q(fixture, 'swiss-permit')?.textContent).toContain('B-778899');
  });

  it('masks the identifiers and warns about the IBAN checksum without refusing it', async () => {
    const fixture = await render();

    expect(q(fixture, 'ssn')?.textContent).toContain('•');
    expect(q(fixture, 'ssn')?.textContent).not.toContain('756.1234');
    expect(q(fixture, 'iban-warning')?.textContent).toContain('HCM360.IBAN_WARNING_CHECKSUM');
  });

  it('says the payroll profile is not available when the module is off', async () => {
    const fixture = await render({}, { ...routes, '/payroll/employee-profiles/e1': { status: 403 } });

    expect(q(fixture, 'payroll-unavailable')?.textContent).toContain('HCM360.NOT_AVAILABLE');
    expect(q(fixture, 'personal-data')?.textContent).toContain('Mario');
  });

  it('shows a section that failed as unavailable and keeps the rest', async () => {
    const fixture = await render({}, { ...routes, '/emergency-contacts': { status: 500 } });

    expect(q(fixture, 'section-error')?.textContent).toContain('HCM360.LOAD_ERROR');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('HCM_MD.PERMIT_EMPLOYMENT');
  });

  it('offers the lifecycle actions to a writer only, by status', async () => {
    const reader = await render({ canWrite: false });

    expect(q(reader, 'status-actions')).toBeNull();

    const writer = await render({ canWrite: true });

    expect(q(writer, 'status-suspend')).not.toBeNull();
    expect(q(writer, 'status-parental_start')).not.toBeNull();
    expect(q(writer, 'status-reinstate')).toBeNull();
  });

  it('offers the way back for a suspended employee', async () => {
    const fixture = TestBed.createComponent(EmployeeProfileTabComponent);

    fixture.componentRef.setInput('employee', { ...employee, employment_status: 'suspended', status_period: { started_on: '2026-11-02', ends_on: null, reason: 'x', previous_status: 'active' } });
    fixture.componentRef.setInput('canWrite', true);
    fixture.detectChanges();
    await settle();
    answerRequests(http, routes);
    await settle();
    fixture.detectChanges();

    expect(q(fixture, 'status-reinstate')).not.toBeNull();
    expect(q(fixture, 'status-suspend')).toBeNull();
    expect(q(fixture, 'period-status-tag')?.textContent).toContain('HCM_MD.STATUS_SUSPENDED');
  });

  it('suspends the employee through the dialog, reports it and asks the page to reload', async () => {
    const fixture = await render({ canWrite: true });
    const changed = vi.fn();

    fixture.componentInstance.changed.subscribe(changed);
    (q(fixture, 'status-suspend') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();

    const internals = fixture.componentInstance as unknown as { changeStatus(action: string, payload: unknown): Promise<void> };
    const done = internals.changeStatus('suspend', { effective_date: '2026-11-02', ends_on: null, reason: 'Investigation' });

    const request = http.expectOne({ method: 'POST', url: `${API}/hr/employees/e1/suspend` });

    expect(request.request.body).toEqual({ effective_date: '2026-11-02', ends_on: null, reason: 'Investigation' });
    request.flush(envelope({ ...employee, employment_status: 'suspended' }));
    await done;

    expect(message.success).toHaveBeenCalledWith('HCM360.STATUS_DONE');
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('reports a refused transition with the server detail', async () => {
    const fixture = await render({ canWrite: true });
    const internals = fixture.componentInstance as unknown as { changeStatus(action: string, payload: unknown): Promise<void> };
    const done = internals.changeStatus('reinstate', {});

    http.expectOne({ method: 'POST', url: `${API}/hr/employees/e1/reinstate` }).flush({ detail: 'Only a suspended employee can be reinstated.' }, { status: 422, statusText: 'Unprocessable' });
    await done;

    expect(message.error).toHaveBeenCalledWith('Only a suspended employee can be reinstated.');
  });

  it('saves a contact, reloads the list and confirms', async () => {
    const fixture = await render({ canWrite: true });
    const internals = fixture.componentInstance as unknown as { saveContact(event: unknown): Promise<void>; removeContact(id: string): Promise<void> };
    const saved = internals.saveContact({ id: null, payload: { name: 'Luca', phone: '+39 333 1234567' } });

    http.expectOne({ method: 'POST', url: `${API}/hr/employees/e1/emergency-contacts` }).flush(envelope({ id: 'c2' }));
    await settle();
    http.expectOne({ method: 'GET', url: `${API}/hr/employees/e1/emergency-contacts` }).flush(envelope([]));
    await saved;

    expect(message.success).toHaveBeenCalledWith('hrmCommon.saved');

    const removed = internals.removeContact('c1');

    http.expectOne({ method: 'DELETE', url: `${API}/hr/employees/e1/emergency-contacts/c1` }).flush(null);
    await settle();
    http.expectOne({ method: 'GET', url: `${API}/hr/employees/e1/emergency-contacts` }).flush(envelope([]));
    await removed;

    expect(message.success).toHaveBeenCalledWith('hrmCommon.deleted');
  });

  it('shows the API refusal of a permit for a citizen who needs none', async () => {
    const fixture = await render({ canWrite: true });
    const internals = fixture.componentInstance as unknown as { savePermit(event: unknown): Promise<void> };
    const saved = internals.savePermit({ id: null, payload: { permit_type: 'employment' } });

    http.expectOne({ method: 'POST', url: `${API}/hr/employees/e1/residence-permits` }).flush({ detail: 'An EU citizen needs no residence permit.' }, { status: 422, statusText: 'Unprocessable' });
    await saved;

    expect(message.error).toHaveBeenCalledWith('An EU citizen needs no residence permit.');
  });

  it('saves the bank details and keeps the soft warning of the answer', async () => {
    const fixture = await render({ canWrite: true });
    const internals = fixture.componentInstance as unknown as { saveBank(payload: unknown): Promise<void> };
    const saved = internals.saveBank({ iban: 'CH9300762011623852958', qr_iban: null });

    http.expectOne({ method: 'PUT', url: `${API}/payroll/employee-profiles/e1` }).flush(envelope({ employee_id: 'e1', iban: 'CH9300762011623852958', iban_warnings: ['iban_checksum_invalid'] }));
    await saved;
    fixture.detectChanges();

    expect(message.success).toHaveBeenCalledWith('hrmCommon.saved');
    expect(q(fixture, 'iban-warning')).not.toBeNull();
  });
});
