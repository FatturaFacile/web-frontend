import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { I18nService } from '@core';
import { environment } from '@env';
import { NzMessageService } from 'ng-zorro-antd/message';
import { vi } from 'vitest';

export const MGMT_BASE = `${environment.apiBaseUrl}/supplier-portal`;

export interface AreaHarness {
  http: HttpTestingController;
  message: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  navigate: ReturnType<typeof vi.fn>;
}

/**
 * Creates a management component with HTTP testing, key-echo translations, a message spy, and a spied router.
 * Route and query parameters are set on the route snapshot before the component reads them.
 */
export function createArea<T>(
  component: Type<T>,
  params: Record<string, string> = {},
  query: Record<string, string> = {},
): { fixture: ComponentFixture<T>; harness: AreaHarness } {
  TestBed.configureTestingModule({
    imports: [component],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: I18nService, useValue: { translate: (key: string) => key, instant: (key: string) => key } },
      { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
    ],
  });
  const snapshot = TestBed.inject(ActivatedRoute).snapshot as unknown as {
    params: Record<string, string>;
    queryParams: Record<string, string>;
  };
  snapshot.params = params;
  snapshot.queryParams = query;

  const harness: AreaHarness = {
    http: TestBed.inject(HttpTestingController),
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
