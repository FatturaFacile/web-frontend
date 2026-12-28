import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { environment } from '@env';
import { LocalizationApiService } from './localization-api.service';

describe('LocalizationApiService', () => {
  it('sends the group and the key of a translation as one path segment each', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);

    TestBed.inject(LocalizationApiService)
      .updateTranslation('invoicing', 'title.short/a', 'it-CH', 'Fattura')
      .subscribe();

    const req = http.expectOne(
      `${environment.apiBaseUrl}/settings/translations/invoicing/title.short%2Fa`,
    );
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ locale: 'it-CH', value: 'Fattura' });
    req.flush({ success: true, message: '', data: {} });
    http.verify();
  });
});
