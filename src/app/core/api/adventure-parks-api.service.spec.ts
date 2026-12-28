import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { environment } from '@env';
import { AdventureParksApiService } from './adventure-parks-api.service';

describe('AdventureParksApiService', () => {
  let service: AdventureParksApiService;
  let httpTesting: HttpTestingController;
  const base = `${environment.apiBaseUrl}/adventure-parks`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [AdventureParksApiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AdventureParksApiService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('reads the availability of a day', () => {
    service.getAvailability('2026-06-01').subscribe();
    const request = httpTesting.expectOne((req) => req.url === `${base}/slots/availability`);
    expect(request.request.params.get('date')).toBe('2026-06-01');
    request.flush({ data: { date: '2026-06-01', slots: [] } });
  });

  it('looks a ticket up by code and assigns a PPE barcode to a participant', () => {
    service.getTicketByCode('ADV 0001').subscribe();
    httpTesting.expectOne(`${base}/tickets/by-code/ADV%200001`).flush({ data: {} });

    service.assignPpe('t-1', { participant_id: 'p-1', barcode: 'HAR-1' }).subscribe();
    const request = httpTesting.expectOne(`${base}/tickets/t-1/assign-ppe`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ participant_id: 'p-1', barcode: 'HAR-1' });
    request.flush({ data: {} });
  });

  it('opens the public waiver in the requested locale and signs it', () => {
    service.getPublicWaiver('tok', 'de').subscribe();
    const read = httpTesting.expectOne((req) => req.url === `${base}/public/waiver/tok`);
    expect(read.request.params.get('locale')).toBe('de');
    read.flush({ data: {} });

    service
      .signWaiver('tok', {
        signer: {
          full_name: 'A',
          fiscal_code: 'B',
          phone: 'C',
          email: 'd@example.test',
          height_cm: 170,
          weight_kg: 60,
        },
        minors: [],
        signature_data: 'data:image/png;base64,AAAA',
        accepted_rules: true,
        locale: 'de',
      })
      .subscribe();
    const sign = httpTesting.expectOne(`${base}/public/waiver/tok/sign`);
    expect(sign.request.method).toBe('POST');
    sign.flush({ data: {} });
  });

  it('sends the workshops of the quote as an array and the PPE filters without the empty ones', () => {
    service
      .quoteSchoolBooking({
        paying_students: 25,
        disabled_students: 1,
        accompanying_teachers: 3,
        workshop_ids: ['w-1', 'w-2'],
      })
      .subscribe();
    const quote = httpTesting.expectOne((req) => req.url === `${base}/school-bookings/quote`);
    expect(quote.request.params.getAll('workshop_ids[]')).toEqual(['w-1', 'w-2']);
    expect(quote.request.params.get('paying_students')).toBe('25');
    quote.flush({ data: {} });

    service.listPpe({ category: 'HARNESS', search: '' }).subscribe();
    const ppe = httpTesting.expectOne((req) => req.url === `${base}/ppe`);
    expect(ppe.request.params.get('category')).toBe('HARNESS');
    expect(ppe.request.params.has('search')).toBe(false);
    ppe.flush({ data: [] });
  });

  it('records the safety briefing of a ticket', () => {
    service.recordBriefing('t-1', 'u-1').subscribe();
    const request = httpTesting.expectOne(`${base}/tickets/t-1/briefing`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ instructor_id: 'u-1' });
    request.flush({ data: {} });
  });

  it('updates and deletes a school booking', () => {
    const payload = {
      institute_name: 'IC Verdi',
      ipa_office_code: 'UF1A2B',
      split_payment: false,
      visit_date: '2026-10-15',
      start_time: '09:00',
      end_time: '13:00',
      workshop_ids: ['w-1'],
      picnic_reserved: false,
      paying_students: 20,
      disabled_students: 0,
      accompanying_teachers: 2,
    };
    service.updateSchoolBooking('b-1', payload).subscribe();
    const update = httpTesting.expectOne(`${base}/school-bookings/b-1`);
    expect(update.request.method).toBe('PUT');
    expect(update.request.body).toEqual(payload);
    update.flush({ data: {} });

    service.deleteSchoolBooking('b-1').subscribe();
    const remove = httpTesting.expectOne(`${base}/school-bookings/b-1`);
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
  });

  it('generates the FatturaPA of a booking', () => {
    service.generateFatturaPa('b-1').subscribe();
    const request = httpTesting.expectOne(`${base}/school-bookings/b-1/generate-fattura-pa`);
    expect(request.request.method).toBe('POST');
    request.flush({ data: {} });
  });
});
