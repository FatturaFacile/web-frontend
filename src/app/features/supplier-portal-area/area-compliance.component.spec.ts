import { afterEach, describe, expect, it } from 'vitest';
import { AreaComplianceComponent } from './area-compliance.component';
import { AREA_BASE, createArea, textOf, verifyHttp } from './supplier-area.testing';

const ROW = { requirement_id: 'q1', code: 'ISO_9001', name: 'ISO 9001', is_mandatory: true, requires_expiry: true, state: 'expiring', submission_id: 's1', document_number: 'CERT-1', issued_at: '2026-01-01', expires_at: '2027-01-20', days_to_expiry: 12, rejection_reason: null };

describe('AreaComplianceComponent', () => {
  afterEach(verifyHttp);

  function open(rows: object[] = [ROW]) {
    const created = createArea(AreaComplianceComponent);
    created.fixture.detectChanges();
    created.harness.http.expectOne(`${AREA_BASE}/compliance`).flush({ data: rows });
    created.fixture.detectChanges();
    return created;
  }

  it('shows every requirement with the state of its latest document', () => {
    const { fixture } = open([ROW, { ...ROW, requirement_id: 'q2', name: 'DURC', state: 'missing', document_number: null, expires_at: null }]);
    const text = textOf(fixture);
    expect(text).toContain('ISO 9001');
    expect(text).toContain('SUPPLIER_AREA.COMPLIANCE_EXPIRING');
    expect(text).toContain('SUPPLIER_AREA.COMPLIANCE_MISSING');
  });

  it('uploads a renewed certificate with number and dates, then reloads the matrix', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.open(ROW as never);
    fixture.componentInstance.form.patchValue({ reference: 'CERT-2', issued_at: '2027-01-10', expires_at: '2030-01-10' });
    fixture.componentInstance.file.set(new File(['x'], 'iso.pdf'));
    fixture.componentInstance.upload();
    const req = harness.http.expectOne(`${AREA_BASE}/documents`);
    const form = req.request.body as FormData;
    expect(form.get('requirement_id')).toBe('q1');
    expect(form.get('reference')).toBe('CERT-2');
    expect(form.get('expires_at')).toBe('2030-01-10');
    req.flush({ data: {} });
    harness.http.expectOne(`${AREA_BASE}/compliance`).flush({ data: [ROW] });
    expect(harness.message.success).toHaveBeenCalled();
  });

  it('shows the server message when the upload is refused', () => {
    const { fixture, harness } = open();
    fixture.componentInstance.open(ROW as never);
    fixture.componentInstance.form.patchValue({ reference: 'X' });
    fixture.componentInstance.file.set(new File(['x'], 'iso.pdf'));
    fixture.componentInstance.upload();
    harness.http.expectOne(`${AREA_BASE}/documents`).flush({ detail: 'Documents cannot be sent in status rejected.' }, { status: 422, statusText: 'Unprocessable' });
    expect(harness.message.error).toHaveBeenCalledWith('Documents cannot be sent in status rejected.');
  });
});
