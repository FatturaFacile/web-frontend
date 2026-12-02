import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { ScrapMetalService } from './scrap-metal.service';

describe('ScrapMetalService', () => {
  let service: ScrapMetalService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ScrapMetalService],
    });
    service = TestBed.inject(ScrapMetalService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should fetch dashboard data', () => {
    service.getDashboard().subscribe((res) => {
      expect(res.data.today_tonnage).toBe(12.5);
    });

    const req = httpMock.expectOne('/api/v1/scrap-metal/dashboard');
    expect(req.request.method).toBe('GET');
    req.flush({ data: { active_trucks: [], lme_quotes: [], today_tonnage: 12.5, pending_receipts_count: 0 } });
  });

  it('should emit reverse charge Art. 74 invoice', () => {
    service.emitReverseChargeInvoice('ticket-1').subscribe((res) => {
      expect(res.data.invoice_id).toBe('inv-1');
    });

    const req = httpMock.expectOne('/api/v1/scrap-metal/tickets/ticket-1/reverse-charge-invoice');
    expect(req.request.method).toBe('POST');
    req.flush({ data: { invoice_id: 'inv-1' } });
  });
});
