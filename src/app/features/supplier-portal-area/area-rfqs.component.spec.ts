import { afterEach, describe, expect, it } from 'vitest';
import { AreaRfqsComponent } from './area-rfqs.component';
import { AREA_BASE, createArea, textOf, verifyHttp } from './supplier-area.testing';

describe('AreaRfqsComponent', () => {
  afterEach(verifyHttp);

  it('lists the invited requests and marks the ones open for a quote', () => {
    const { fixture, harness } = createArea(AreaRfqsComponent);
    fixture.detectChanges();
    harness.http.expectOne(`${AREA_BASE}/rfqs`).flush({ data: [{ id: 'r1', rfq_number: 'RFQ-1', title: 'Bolts', status: 'issued', response_deadline: '2027-03-01', can_quote: true }] });
    fixture.detectChanges();
    const text = textOf(fixture);
    expect(text).toContain('RFQ-1');
    expect(text).toContain('Bolts');
    expect(text).toContain('SUPPLIER_AREA.OPEN_FOR_QUOTE');
  });

  it('shows an error when the list cannot be loaded', () => {
    const { fixture, harness } = createArea(AreaRfqsComponent);
    fixture.detectChanges();
    harness.http.expectOne(`${AREA_BASE}/rfqs`).flush({}, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(textOf(fixture)).toContain('SUPPLIER_AREA.LOAD_ERROR');
  });
});
