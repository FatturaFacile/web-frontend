import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EmployeeResource, PermissionsService } from '@core';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EmployeeSafetyTabComponent } from './employee-safety-tab.component';
import { Employee360Store } from './employee-360.store';
import { answerRequests, envelope, provideKeyTranslations } from './employee-360.testing';

const employee = { id: 'e1', full_name: 'Anna Rossi' } as EmployeeResource;

const routes = {
  '/hse/appointments': envelope([
    { id: 'a1', employee_id: 'e1', role: 'first_aid_officer', valid_from: '2027-01-01', valid_to: '2099-12-31', appointing_document_reference: 'Appointment letter 12/2027', revoked_at: null, is_active: true, required_certificate_types: ['first_aid_primo_soccorso'], lacks_valid_certificate: true, missing_certificate_types: ['first_aid_primo_soccorso'] },
    { id: 'a2', employee_id: 'e1', role: 'rls', valid_from: '2024-01-01', valid_to: null, appointing_document_reference: null, revoked_at: null, is_active: true, required_certificate_types: [], lacks_valid_certificate: false, missing_certificate_types: [] },
    { id: 'a3', employee_id: 'e1', role: 'preposto', valid_from: '2023-01-01', valid_to: '2024-01-01', appointing_document_reference: null, revoked_at: '2023-06-01T00:00:00+00:00', is_active: false, required_certificate_types: ['general_safety_accordo_stato_regioni'], lacks_valid_certificate: true, missing_certificate_types: ['general_safety_accordo_stato_regioni'] },
  ]),
  '/hse/certificates': envelope([{ id: 'c1', employee_id: 'e1', certificate_type: 'fire_safety_antincendio', certificate_number: 'FS-1', training_provider_name: 'Training Ltd', hours_completed: 8, issued_at: '2024-01-01', expires_at: '2099-01-01', document_id: null, status: 'valid' }]),
  '/hse/medical-visits': envelope([{ id: 'm1', employee_id: 'e1', doctor_name: 'Dr. Bianchi', visit_type: 'periodic', visit_date: '2026-03-01', next_visit_due_date: '2099-03-01', fitness_outcome: 'fit_idoneo', restrictions_summary: 'No night work', certificate_document_id: null, has_clinical_notes: false }]),
  '/hse/ppe-distributions': envelope([{ id: 'd1', employee_id: 'e1', product_id: 'p1', warehouse_id: 'w1', quantity: '2', ce_marking_standard: 'EN 397', handed_over_at: '2026-02-01T09:00:00+00:00', replacement_due_at: '2099-02-01' }]),
};

describe('EmployeeSafetyTabComponent', () => {
  let http: HttpTestingController;
  let canWriteHse: boolean;

  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

  beforeEach(() => {
    canWriteHse = true;
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        ...provideKeyTranslations(),
        Employee360Store,
        { provide: PermissionsService, useValue: { canWrite: () => canWriteHse } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Employee360Store).reset('e1');
  });

  afterEach(() => {
    http.verify();
    document.body.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = ''));
  });

  async function render(answers: Record<string, unknown> = routes, inputs: Record<string, unknown> = {}): Promise<ComponentFixture<EmployeeSafetyTabComponent>> {
    const fixture = TestBed.createComponent(EmployeeSafetyTabComponent);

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

  const rows = (fixture: ComponentFixture<unknown>, id: string): HTMLElement[] => [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];

  it('lists the appointments with the role, the period and the state', async () => {
    const fixture = await render();
    const appointments = rows(fixture, 'appointment-row');

    expect(appointments).toHaveLength(3);
    expect(appointments[0].textContent).toContain('HCM_MD.ROLE_FIRST_AID_OFFICER');
    expect(appointments[0].textContent).toContain('Appointment letter 12/2027');
    expect(appointments[0].textContent).toContain('hrmCommon.status.active');
    expect(appointments[2].textContent).toContain('HCM360.APPOINTMENT_REVOKED');
  });

  it('warns about an active appointment without the certificate its role needs, never about a revoked one', async () => {
    const fixture = await render();
    const warnings = rows(fixture, 'missing-certificate');

    expect(warnings).toHaveLength(1);
    expect(warnings[0].textContent).toContain('HCM_MD.MISSING_CERTIFICATE');
    expect(warnings[0].textContent).toContain('HCM_MD.ROLE_FIRST_AID_OFFICER');
    expect(warnings[0].textContent).toContain('HSE.CERT_FIRST_AID');
    expect(warnings[0].querySelector('.ant-alert-warning')).not.toBeNull();
  });

  it('shows no warning when every certificate is in place', async () => {
    const fixture = await render({ ...routes, '/hse/appointments': envelope([]) });

    expect(rows(fixture, 'missing-certificate')).toHaveLength(0);
  });

  it('lists certificates, PPE hand-overs and medical visits with their expiry tags', async () => {
    const fixture = await render();
    const certificate = rows(fixture, 'certificate-row');
    const ppe = rows(fixture, 'ppe-row');
    const visit = rows(fixture, 'visit-row');

    expect(certificate[0].textContent).toContain('HSE.CERT_FIRE_SAFETY');
    expect(certificate[0].textContent).toContain('Training Ltd');
    expect(certificate[0].querySelector('[data-testid="expiry-tag"]')).not.toBeNull();
    expect(ppe[0].textContent).toContain('EN 397');
    expect(ppe[0].querySelector('[data-testid="expiry-tag"]')).not.toBeNull();
    expect(visit[0].textContent).toContain('HSE.FITNESS_FIT');
    expect(visit[0].textContent).toContain('No night work');
    expect(visit[0].querySelector('[data-testid="expiry-tag"]')).not.toBeNull();
  });

  it('shows an unknown certificate type as written and an unknown fitness outcome as written', async () => {
    const fixture = await render({
      ...routes,
      '/hse/certificates': envelope([{ id: 'c9', certificate_type: 'custom_license', issued_at: '2024-01-01', expires_at: null }]),
      '/hse/medical-visits': envelope([{ id: 'm9', visit_date: '2026-01-01', fitness_outcome: 'something_new', next_visit_due_date: null }]),
    });

    expect(rows(fixture, 'certificate-row')[0].textContent).toContain('custom_license');
    expect(rows(fixture, 'visit-row')[0].textContent).toContain('something_new');
  });

  it('explains that the HSE module is not available instead of showing empty tables', async () => {
    const fixture = await render({
      '/hse/appointments': { status: 403 },
      '/hse/certificates': { status: 403 },
      '/hse/medical-visits': { status: 403 },
      '/hse/ppe-distributions': { status: 403 },
    });

    expect(rows(fixture, 'section-error')).toHaveLength(4);
    expect(rows(fixture, 'section-error')[0].textContent).toContain('HCM360.NOT_AVAILABLE');
    expect(rows(fixture, 'appointment-row')).toHaveLength(0);
  });

  it('offers the PPE hand-over to HSE writers only and opens the HSE drawer', async () => {
    canWriteHse = false;
    const reader = await render();

    expect(rows(reader, 'issue-ppe')).toHaveLength(0);

    canWriteHse = true;
    const writer = await render();

    expect(rows(writer, 'issue-ppe')).toHaveLength(1);
    expect(writer.nativeElement.querySelector('app-hse-ppe-drawer')).not.toBeNull();
  });

  it('chooses the regime of the PPE notice from the Swiss permit', async () => {
    const italian = await render();

    expect((italian.componentInstance as unknown as { jurisdiction(): string }).jurisdiction()).toBe('IT');

    const swiss = await render(routes, { employee: { ...employee, swiss_permit: { type: 'B', number: 'B-1', valid_until: null } } });

    expect((swiss.componentInstance as unknown as { jurisdiction(): string }).jurisdiction()).toBe('CH');
  });

  it('reloads the PPE list after a hand-over', async () => {
    const fixture = await render();
    const internals = fixture.componentInstance as unknown as { onIssued(): void };

    internals.onIssued();
    await settle();
    const requested = answerRequests(http, routes);

    expect(requested.filter((url) => url.includes('/hse/'))).toHaveLength(4);
  });
});
