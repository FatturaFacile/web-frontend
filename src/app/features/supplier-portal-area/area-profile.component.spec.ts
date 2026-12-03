import { afterEach, describe, expect, it } from 'vitest';
import { AreaProfileComponent } from './area-profile.component';
import { AREA_BASE, AreaHarness, createArea, textOf, verifyHttp } from './supplier-area.testing';

const PROFILE = { company_name: 'ACME Srl', vat_number: 'IT123', fiscal_code: null, email: 'a@acme.it', phone: null, pec: null, sdi_code: null, country: 'IT', iban_masked: 'IT60************3456' };

describe('AreaProfileComponent', () => {
  afterEach(verifyHttp);

  function answerChanges(harness: AreaHarness, profileChanges: object[] = [], bankChanges: object[] = []): void {
    harness.http.expectOne(`${AREA_BASE}/profile-changes`).flush({ data: profileChanges });
    harness.http.expectOne(`${AREA_BASE}/bank-changes`).flush({ data: bankChanges });
  }

  function open(profileChanges: object[] = [], bankChanges: object[] = []) {
    const created = createArea(AreaProfileComponent);
    created.fixture.detectChanges();
    created.harness.http.expectOne(`${AREA_BASE}/profile`).flush({ data: PROFILE });
    answerChanges(created.harness, profileChanges, bankChanges);
    created.fixture.detectChanges();
    return created;
  }

  it('shows the company data with the masked IBAN and the earlier requests', () => {
    const { fixture } = open([{ id: 'c1', supplier_id: 's', status: 'pending', current_values: { phone: null }, requested_values: { phone: '+39 02 1' }, reason: null, decided_at: null, decision_note: null, created_at: null }]);
    const text = textOf(fixture);
    expect(text).toContain('ACME Srl');
    expect(text).toContain('IT60************3456');
    expect(text).toContain('phone: - → +39 02 1');
  });

  it('requests a company data change and reloads the requests', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.profileForm.patchValue({ phone: '+39 02 1', reason: 'New office' });
    fixture.componentInstance.requestProfileChange();
    const req = harness.http.expectOne(`${AREA_BASE}/profile-changes`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toMatchObject({ company_name: 'ACME Srl', phone: '+39 02 1', reason: 'New office' });
    req.flush({ data: {} });
    answerChanges(harness);
    expect(harness.message.success).toHaveBeenCalled();
  });

  it('requests a bank change without sending a supplier id', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.bankForm.patchValue({ account_holder: 'ACME Srl', iban: 'IT60X0542811101000000123456' });
    fixture.componentInstance.requestBankChange();
    const req = harness.http.expectOne(`${AREA_BASE}/bank-changes`);
    expect(req.request.body).toMatchObject({ account_holder: 'ACME Srl', iban: 'IT60X0542811101000000123456' });
    expect(req.request.body).not.toHaveProperty('supplier_id');
    req.flush({ data: {} });
    answerChanges(harness);
  });

  it('shows the server message when a change is refused', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.requestProfileChange();
    harness.http.expectOne(`${AREA_BASE}/profile-changes`).flush({ detail: 'Nothing changes: the data is the same as the one the buyer holds.' }, { status: 422, statusText: 'Unprocessable' });
    expect(harness.message.error).toHaveBeenCalledWith('Nothing changes: the data is the same as the one the buyer holds.');
  });
});
