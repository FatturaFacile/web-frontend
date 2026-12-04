import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { I18nService, SupplierPortalAreaApiService, TranslateService } from '@core';
import { environment } from '@env';
import { NzMessageService } from 'ng-zorro-antd/message';
import { vi } from 'vitest';

export const AREA_BASE = `${environment.apiBaseUrl}/supplier-self-service`;
export const MGMT_BASE = `${environment.apiBaseUrl}/supplier-portal`;

export interface AreaHarness {
  http: HttpTestingController;
  api: SupplierPortalAreaApiService;
  message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  navigate: ReturnType<typeof vi.fn>;
}

/**
 * Creates a component with HTTP testing, key-echo translations, a message spy and the real router (its `navigate` is
 * spied). Route and query parameters are set on the real route snapshot before the component reads them. The token of the
 * area is set, and every request must be answered by the spec (checked after each test).
 */
export function createArea<T>(component: Type<T>, params: Record<string, string> = {}, query: Record<string, string> = {}): { fixture: ComponentFixture<T>; harness: AreaHarness } {
  TestBed.configureTestingModule({
    imports: [component],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: I18nService, useValue: { translate: (key: string) => key } },
      { provide: TranslateService, useValue: { instant: (key: string) => key, translate: (key: string) => key } },
      { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
    ],
  });
  const snapshot = TestBed.inject(ActivatedRoute).snapshot as unknown as { params: Record<string, string>; queryParams: Record<string, string> };
  snapshot.params = params;
  snapshot.queryParams = query;

  const api = TestBed.inject(SupplierPortalAreaApiService);
  api.setToken('tok');
  const http = TestBed.inject(HttpTestingController);

  const harness: AreaHarness = {
    http,
    api,
    message: TestBed.inject(NzMessageService) as unknown as AreaHarness['message'],
    navigate: vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true) as unknown as AreaHarness['navigate'],
  };
  return { fixture: TestBed.createComponent(component), harness };
}

export function textOf(fixture: { nativeElement: unknown }): string {
  return (fixture.nativeElement as HTMLElement).textContent ?? '';
}

/** For `afterEach`: every request of the test must have been answered. */
export function verifyHttp(): void {
  TestBed.inject(HttpTestingController).verify();
}
