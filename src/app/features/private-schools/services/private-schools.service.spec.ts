import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { PrivateSchoolsService } from './private-schools.service';

describe('PrivateSchoolsService', () => {
  let service: PrivateSchoolsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(PrivateSchoolsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('loads academic years and updates signal', () => {
    service.loadAcademicYears().subscribe();
    const req = httpMock.expectOne('/api/v1/private-schools/academic-years');
    expect(req.request.method).toBe('GET');
    req.flush({ data: [{ id: '1', code: '2026-2027', name: '2026/2027', start_date: '2026-09-01', end_date: '2027-06-30', is_active: true, grading_system: 'it_decimal' }] });
    expect(service.academicYears().length).toBe(1);
  });
});
