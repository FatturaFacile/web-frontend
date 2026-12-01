import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { HcmDossierService } from './hcm.service';

describe('HcmDossierService', () => {
  let service: HcmDossierService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(HcmDossierService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('fetches employee directory with search filter', () => {
    service.listEmployees({ search: 'Rossi' }).subscribe((res) => {
      expect(res.data).toEqual([]);
    });
    const req = httpMock.expectOne('/api/v1/hcm/employees?search=Rossi');
    expect(req.request.method).toBe('GET');
    req.flush({ data: [] });
  });

  it('fetches compliance alerts', () => {
    service.getComplianceAlerts().subscribe((res) => {
      expect(res.data.pending_change_requests).toBe(2);
    });
    const req = httpMock.expectOne('/api/v1/hcm/dashboard/compliance-alerts');
    expect(req.request.method).toBe('GET');
    req.flush({
      data: { expiring_permits: [], expiring_contracts: [], telework_alerts: [], pending_change_requests: 2 },
    });
  });
});
