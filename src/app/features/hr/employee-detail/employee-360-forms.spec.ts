import { HttpErrorResponse } from '@angular/common/http';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EmployeeEmergencyContact, EmployeeResidencePermit, PayrollEmployeeProfileRecord } from '@core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmployeeBankDetailsComponent } from './employee-bank-details.component';
import { ContactSave, EmployeeEmergencyContactsComponent } from './employee-emergency-contacts.component';
import { EmployeeResidencePermitsComponent, PermitSave } from './employee-residence-permits.component';
import { EmployeeStatusDialogComponent } from './employee-status-dialog.component';
import { provideKeyTranslations } from './employee-360.testing';

interface FormInternals {
  form: {
    patchValue(value: Record<string, unknown>): void;
    invalid: boolean;
    value: Record<string, unknown>;
    controls: Record<string, { errors: Record<string, unknown> | null }>;
  };
  formOpen?: () => boolean;
  openForm?(value: unknown): void;
  submit(): void;
}

async function render<T>(component: Type<T>, inputs: Record<string, unknown>): Promise<{ fixture: ComponentFixture<T>; internals: FormInternals }> {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [...provideKeyTranslations()] });

  const fixture = TestBed.createComponent(component);

  for (const [name, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(name, value);
  }

  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return { fixture, internals: fixture.componentInstance as unknown as FormInternals };
}

const text = (): string => document.body.textContent ?? '';

afterEach(() => {
  document.body.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = ''));
});

describe('EmployeeEmergencyContactsComponent', () => {
  const contacts = [
    { id: 'c1', priority: 1, name: 'Anna Rossi', relationship: 'spouse', phone: '+41 79 111 22 33', alternate_phone: '+41 79 000 00 00', email: 'anna@example.test' },
    { id: 'c2', priority: 2, name: 'Luca Rossi', relationship: 'brother', phone: '+39 333 1234567', alternate_phone: null, email: null },
  ] as EmployeeEmergencyContact[];

  it('lists the contacts and offers no write action to a reader', async () => {
    const { fixture } = await render(EmployeeEmergencyContactsComponent, { contacts, canWrite: false });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('[data-testid="contact-row"]')).toHaveLength(2);
    expect(el.textContent).toContain('Anna Rossi');
    expect(el.textContent).toContain('+41 79 000 00 00');
    expect(el.querySelector('[data-testid="add-contact"]')).toBeNull();
    expect(el.querySelector('[data-testid="delete-contact"]')).toBeNull();
  });

  it('shows the actions to a writer', async () => {
    const { fixture } = await render(EmployeeEmergencyContactsComponent, { contacts, canWrite: true });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="add-contact"]')).not.toBeNull();
    expect(el.querySelectorAll('[data-testid="edit-contact"]')).toHaveLength(2);
    expect(el.querySelectorAll('[data-testid="delete-contact"]')).toHaveLength(2);
  });

  it('needs a name and a valid phone before it emits', async () => {
    const { fixture, internals } = await render(EmployeeEmergencyContactsComponent, { contacts: [], canWrite: true });
    const saved = vi.fn();

    fixture.componentInstance.save.subscribe(saved);
    (fixture.nativeElement.querySelector('[data-testid="add-contact"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(internals.form.invalid).toBe(true);
    internals.submit();
    expect(saved).not.toHaveBeenCalled();

    internals.form.patchValue({ name: 'Anna', phone: 'call me' });
    expect(internals.form.controls['phone'].errors).toEqual({ phone: true });
    internals.submit();
    expect(saved).not.toHaveBeenCalled();
  });

  it('emits the trimmed payload of a new contact with empty fields as null', async () => {
    const { fixture, internals } = await render(EmployeeEmergencyContactsComponent, { contacts: [], canWrite: true });
    const saved = vi.fn<(event: ContactSave) => void>();

    fixture.componentInstance.save.subscribe(saved);
    internals.openForm?.(null);
    internals.form.patchValue({ name: '  Anna Rossi ', phone: ' +41 79 111 22 33 ', relationship: 'spouse', priority: 1 });
    internals.submit();

    expect(saved).toHaveBeenCalledWith({
      id: null,
      payload: {
        name: 'Anna Rossi',
        phone: '+41 79 111 22 33',
        relationship: 'spouse',
        alternate_phone: null,
        email: null,
        priority: 1,
        notes: null,
      },
    });
  });

  it('prefills an edit and emits the id of the contact', async () => {
    const { fixture, internals } = await render(EmployeeEmergencyContactsComponent, { contacts, canWrite: true });
    const saved = vi.fn<(event: ContactSave) => void>();

    fixture.componentInstance.save.subscribe(saved);
    internals.openForm?.(contacts[0]);
    expect(internals.form.value['name']).toBe('Anna Rossi');
    internals.form.patchValue({ priority: 3 });
    internals.submit();

    expect(saved.mock.calls[0][0].id).toBe('c1');
    expect(saved.mock.calls[0][0].payload.priority).toBe(3);
  });

  it('refuses a priority beyond 99 and an invalid e-mail', async () => {
    const { internals } = await render(EmployeeEmergencyContactsComponent, { contacts: [], canWrite: true });

    internals.form.patchValue({ name: 'A', phone: '+41 79 111 22 33', priority: 100, email: 'nope' });

    expect(internals.form.controls['priority'].errors).toHaveProperty('max');
    expect(internals.form.controls['email'].errors).toHaveProperty('email');
  });

  it('translates the headings through the dictionary', async () => {
    await render(EmployeeEmergencyContactsComponent, { contacts, canWrite: true });

    expect(text()).toContain('HCM_MD.EMERGENCY_CONTACTS');
    expect(text()).toContain('HCM_MD.PRIORITY');
    expect(text()).toContain('HCM360.ADD_CONTACT');
  });
});

describe('EmployeeResidencePermitsComponent', () => {
  const permits = [
    { id: 'p1', permit_type: 'eu_blue_card', permit_number: 'IT-123456', issued_on: '2025-01-10', expires_on: '2099-01-09', renewal_requested: true, renewal_requested_on: '2098-10-01', is_expired: false },
  ] as EmployeeResidencePermit[];

  it('shows the permits with an expiry tag and the renewal flag', async () => {
    const { fixture } = await render(EmployeeResidencePermitsComponent, { permits, canWrite: true });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelectorAll('[data-testid="permit-row"]')).toHaveLength(1);
    expect(el.textContent).toContain('HCM_MD.PERMIT_EU_BLUE_CARD');
    expect(el.querySelector('[data-testid="expiry-tag"]')).not.toBeNull();
    expect(el.querySelector('[data-testid="renewal-tag"]')?.textContent).toContain('HCM_MD.PERMIT_RENEWAL_REQUESTED');
  });

  it('reads the Swiss permit through with its expiry', async () => {
    const { fixture } = await render(EmployeeResidencePermitsComponent, {
      permits: [],
      swissPermit: { type: 'B', number: 'B-778899', valid_until: '2099-06-30' },
    });
    const swiss = fixture.nativeElement.querySelector('[data-testid="swiss-permit"]') as HTMLElement;

    expect(swiss.textContent).toContain('B-778899');
    expect(swiss.querySelector('[data-testid="expiry-tag"]')).not.toBeNull();
  });

  it('explains that EU, EEA and Swiss citizens need no permit and hides the add button', async () => {
    const { fixture } = await render(EmployeeResidencePermitsComponent, { permits: [], isEuCitizen: true, canWrite: true });
    const el = fixture.nativeElement as HTMLElement;

    expect(el.querySelector('[data-testid="eu-no-permit"]')?.textContent).toContain('HCM360.PERMIT_NOT_REQUIRED');
    expect(el.querySelector('[data-testid="add-permit"]')).toBeNull();
  });

  it('needs both dates for a permit and emits the payload when they are given', async () => {
    const { fixture, internals } = await render(EmployeeResidencePermitsComponent, { permits: [], canWrite: true });
    const saved = vi.fn<(event: PermitSave) => void>();

    fixture.componentInstance.save.subscribe(saved);
    internals.openForm?.(null);
    internals.submit();
    expect(saved).not.toHaveBeenCalled();

    internals.form.patchValue({ permit_type: 'employment', permit_number: ' L-1 ', issued_on: '2026-01-01', expires_on: '2027-01-01' });
    internals.submit();

    expect(saved).toHaveBeenCalledWith({
      id: null,
      payload: {
        permit_type: 'employment',
        permit_number: 'L-1',
        issued_on: '2026-01-01',
        expires_on: '2027-01-01',
        renewal_requested: false,
        renewal_requested_on: null,
        notes: null,
      },
    });
  });

  it('lets an EU long-term permit go without dates and refuses an inverted period', async () => {
    const { fixture, internals } = await render(EmployeeResidencePermitsComponent, { permits: [], canWrite: true });
    const saved = vi.fn<(event: PermitSave) => void>();

    fixture.componentInstance.save.subscribe(saved);
    internals.openForm?.(null);
    internals.form.patchValue({ permit_type: 'eu_long_term' });
    expect(internals.form.invalid).toBe(false);
    internals.submit();
    expect(saved).toHaveBeenCalledTimes(1);

    internals.form.patchValue({ issued_on: '2026-05-01', expires_on: '2026-04-01' });
    expect(internals.form.invalid).toBe(true);
  });

  it('asks for the date of a requested renewal', async () => {
    const { internals } = await render(EmployeeResidencePermitsComponent, { permits: [], canWrite: true });

    internals.openForm?.(null);
    internals.form.patchValue({ issued_on: '2026-01-01', expires_on: '2027-01-01', renewal_requested: true });
    expect(internals.form.invalid).toBe(true);

    internals.form.patchValue({ renewal_requested_on: '2026-11-01' });
    expect(internals.form.invalid).toBe(false);
  });
});

describe('EmployeeStatusDialogComponent', () => {
  it('stays closed without an action', async () => {
    await render(EmployeeStatusDialogComponent, { action: null });

    expect(text()).not.toContain('HCM_MD.SUSPEND');
  });

  it('needs a reason to suspend and emits the payload with the dates', async () => {
    const { fixture, internals } = await render(EmployeeStatusDialogComponent, { action: 'suspend' });
    const confirmed = vi.fn();

    fixture.componentInstance.confirmed.subscribe(confirmed);
    fixture.detectChanges();
    expect(text()).toContain('HCM_MD.SUSPEND');
    expect(text()).toContain('HCM360.ENDS_ON');
    expect(internals.form.invalid).toBe(true);

    internals.submit();
    expect(confirmed).not.toHaveBeenCalled();

    internals.form.patchValue({ effective_date: '2026-11-02', ends_on: '2026-11-30', reason: ' Investigation ' });
    internals.submit();

    expect(confirmed).toHaveBeenCalledWith({
      action: 'suspend',
      payload: { effective_date: '2026-11-02', ends_on: '2026-11-30', reason: 'Investigation' },
    });
  });

  it('refuses an end date before the effective date', async () => {
    const { internals } = await render(EmployeeStatusDialogComponent, { action: 'parental_start' });

    internals.form.patchValue({ effective_date: '2026-11-10', ends_on: '2026-11-01' });

    expect(internals.form.invalid).toBe(true);
  });

  it('does not ask for an end date or a reason to reinstate and sends no end date', async () => {
    const { fixture, internals } = await render(EmployeeStatusDialogComponent, { action: 'reinstate' });
    const confirmed = vi.fn();

    fixture.componentInstance.confirmed.subscribe(confirmed);
    fixture.detectChanges();
    expect(text()).not.toContain('HCM360.ENDS_ON');
    expect(internals.form.invalid).toBe(false);

    internals.form.patchValue({ effective_date: '2026-12-01', ends_on: '2026-12-31' });
    internals.submit();

    expect(confirmed).toHaveBeenCalledWith({ action: 'reinstate', payload: { effective_date: '2026-12-01', ends_on: null, reason: null } });
  });

  it('titles the modal after the action', async () => {
    await render(EmployeeStatusDialogComponent, { action: 'parental_end' });

    expect(text()).toContain('HCM_MD.END_PARENTAL_LEAVE');
  });
});

describe('EmployeeBankDetailsComponent', () => {
  const profile = {
    employee_id: 'e1',
    social_security_number: '756.1234.5678.97',
    italian_tax_code: 'RSSMRA80A01H501U',
    iban: 'CH9300762011623852957',
    qr_iban: null,
    iban_warnings: [],
  } as unknown as PayrollEmployeeProfileRecord;
  const value = (el: HTMLElement, id: string): string => el.querySelector(`[data-testid="${id}"]`)?.textContent ?? '';

  it('masks the identifiers until the user reveals them', async () => {
    const { fixture } = await render(EmployeeBankDetailsComponent, { profile });
    const el = fixture.nativeElement as HTMLElement;

    expect(value(el, 'ssn')).toBe('•'.repeat(12) + '8.97');
    expect(value(el, 'iban')).toBe('•'.repeat(17) + '2957');
    expect(value(el, 'tax-code')).not.toContain('RSSMRA');

    (el.querySelector('[data-testid="toggle-reveal"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(value(el, 'ssn')).toBe('756.1234.5678.97');
    expect(value(el, 'iban')).toBe('CH9300762011623852957');
  });

  it('shows a soft IBAN warning as a warning and keeps the values', async () => {
    const { fixture } = await render(EmployeeBankDetailsComponent, { profile: { ...profile, iban_warnings: ['iban_checksum_invalid'] } });
    const warning = fixture.nativeElement.querySelector('[data-testid="iban-warning"]') as HTMLElement;

    expect(warning.textContent).toContain('HCM360.IBAN_WARNING_CHECKSUM');
    expect(warning.querySelector('.ant-alert-warning')).not.toBeNull();
    expect(warning.querySelector('.ant-alert-error')).toBeNull();
  });

  it('explains when the payroll profile cannot be read', async () => {
    const forbidden = await render(EmployeeBankDetailsComponent, { profile: null, error: 'forbidden' });
    expect(forbidden.fixture.nativeElement.querySelector('[data-testid="payroll-unavailable"]')?.textContent).toContain('HCM360.NOT_AVAILABLE');

    const missing = await render(EmployeeBankDetailsComponent, { profile: null, error: 'missing' });
    expect(missing.fixture.nativeElement.querySelector('[data-testid="payroll-unavailable"]')?.textContent).toContain('HCM360.PAYROLL_UNAVAILABLE');
  });

  it('offers the edit only to a writer', async () => {
    expect((await render(EmployeeBankDetailsComponent, { profile, canWrite: false })).fixture.nativeElement.querySelector('[data-testid="edit-bank"]')).toBeNull();
    expect((await render(EmployeeBankDetailsComponent, { profile, canWrite: true })).fixture.nativeElement.querySelector('[data-testid="edit-bank"]')).not.toBeNull();
  });

  it('emits compact upper-case numbers, null for an empty one, and refuses a malformed QR-IBAN', async () => {
    const { fixture, internals } = await render(EmployeeBankDetailsComponent, { profile, canWrite: true });
    const saved = vi.fn();

    fixture.componentInstance.save.subscribe(saved);
    internals.openForm?.(null);
    expect(internals.form.value['iban']).toBe('CH9300762011623852957');

    internals.form.patchValue({ iban: 'ch93 0076 2011 6238 5295 7', qr_iban: 'DE89 3704 0044 0532 0130 00' });
    expect(internals.form.invalid).toBe(true);
    internals.submit();
    expect(saved).not.toHaveBeenCalled();

    internals.form.patchValue({ qr_iban: '' });
    internals.submit();
    expect(saved).toHaveBeenCalledWith({ iban: 'CH9300762011623852957', qr_iban: null });
  });

  it('puts the 422 of the API on the QR-IBAN field and ignores other failures', async () => {
    const { fixture, internals } = await render(EmployeeBankDetailsComponent, { profile, canWrite: true });
    const component = fixture.componentInstance;
    const unprocessable = new HttpErrorResponse({
      status: 422,
      error: { message: 'Invalid', errors: { qr_iban: ['The QR-IBAN IID is outside the QR range.'] } },
    });

    internals.openForm?.(null);

    expect(component.showServerErrors(unprocessable)).toBe(true);
    expect(internals.form.controls['qr_iban'].errors).toEqual({ serverError: 'The QR-IBAN IID is outside the QR range.' });
    expect(component.showServerErrors(new HttpErrorResponse({ status: 500 }))).toBe(false);
  });
});
