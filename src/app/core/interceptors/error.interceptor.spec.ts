import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NzMessageService } from 'ng-zorro-antd/message';
import { errorInterceptor, HANDLED_ERROR_STATUSES } from './error.interceptor';
import { AuthStore } from '../auth/auth.store';
import { I18nService } from '../i18n';

describe('errorInterceptor (RFC 7807 Problem Details)', () => {
  let http: HttpClient;
  let httpTesting: HttpTestingController;
  let authStore: InstanceType<typeof AuthStore>;
  let router: Router;
  let messageService: { error: ReturnType<typeof vi.fn>; warning: ReturnType<typeof vi.fn> };
  let mockI18n: { translate: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    TestBed.resetTestingModule();
    messageService = {
      error: vi.fn(),
      warning: vi.fn(),
    };
    mockI18n = {
      translate: vi.fn((k: string) => k),
    };

    TestBed.configureTestingModule({
      providers: [
        AuthStore,
        { provide: I18nService, useValue: mockI18n },
        provideHttpClient(withInterceptors([errorInterceptor])),
        provideHttpClientTesting(),
        { provide: NzMessageService, useValue: messageService },
      ],
    });

    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
    authStore = TestBed.inject(AuthStore);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    httpTesting.match(() => true);
  });

  it('triggers twoFactorSetupRequired when 403 problem is two-factor-setup-required', () => {
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    http.get('/api/v1/crm/contacts').subscribe({
      error: () => undefined,
    });

    const req = httpTesting.expectOne('/api/v1/crm/contacts');
    req.flush(
      {
        type: 'urn:fatturafacile:problem:two-factor-setup-required',
        title: 'Two Factor Setup Required',
        detail: 'Devi configurare il 2FA per accedere.',
        status: 403,
      },
      { status: 403, statusText: 'Forbidden' }
    );

    expect(authStore.twoFactorSetupRequired()).toBe(true);
    expect(messageService.warning).toHaveBeenCalledWith(
      'Devi configurare il 2FA per accedere.'
    );
    expect(navigate).toHaveBeenCalledWith(['/two-factor-setup'], expect.anything());
  });

  it('does not end the session when a second factor challenge call is refused', () => {
    const logout = vi.spyOn(authStore, 'logout');
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    http.post('/api/v1/auth/two-factor/challenge/email', {}).subscribe({ error: () => undefined });
    httpTesting
      .expectOne('/api/v1/auth/two-factor/challenge/email')
      .flush({ title: 'Unauthenticated', status: 401 }, { status: 401, statusText: 'Unauthorized' });

    expect(logout).not.toHaveBeenCalled();
    expect(messageService.warning).not.toHaveBeenCalled();
  });

  it('logs out cleanly when a revoked session answers 401', () => {
    const logout = vi.spyOn(authStore, 'logout');
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    http.get('/api/v1/crm/contacts').subscribe({ error: () => undefined });
    httpTesting
      .expectOne('/api/v1/crm/contacts')
      .flush({ title: 'Unauthenticated', status: 401 }, { status: 401, statusText: 'Unauthorized' });

    expect(logout).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(['/login'], expect.anything());
  });

  it('keeps the session when the family portal refuses a guardian token', () => {
    const logout = vi.spyOn(authStore, 'logout');
    const navigate = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    http.get('/api/v1/childcare-family/children').subscribe({ error: () => undefined });
    httpTesting
      .expectOne('/api/v1/childcare-family/children')
      .flush({ title: 'Unauthenticated', status: 401 }, { status: 401, statusText: 'Unauthorized' });

    expect(logout).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(messageService.warning).not.toHaveBeenCalled();
  });

  it('keeps the session when the reception kiosk refuses its key', () => {
    const logout = vi.spyOn(authStore, 'logout');

    http.get('/api/v1/visitor-kiosk/expected').subscribe({ error: () => undefined });
    httpTesting
      .expectOne('/api/v1/visitor-kiosk/expected')
      .flush({ title: 'Unauthenticated', status: 401 }, { status: 401, statusText: 'Unauthorized' });

    expect(logout).not.toHaveBeenCalled();
  });

  it('displays warning on 409 conflict with detail', () => {
    http.put('/api/v1/crm/leads/1', {}).subscribe({
      error: () => undefined,
    });

    const req = httpTesting.expectOne('/api/v1/crm/leads/1');
    req.flush(
      {
        title: 'Conflict',
        detail: 'Il lead è già stato assegnato a un altro utente.',
        status: 409,
      },
      { status: 409, statusText: 'Conflict' }
    );

    expect(messageService.warning).toHaveBeenCalledWith(
      'Il lead è già stato assegnato a un altro utente.'
    );
  });

  it('displays warning on 429 too many requests', () => {
    http.get('/api/v1/search').subscribe({
      error: () => undefined,
    });

    const req = httpTesting.expectOne('/api/v1/search');
    req.flush(
      {
        title: 'Too Many Requests',
        detail: 'Troppe richieste: attendi 60 secondi.',
        status: 429,
      },
      { status: 429, statusText: 'Too Many Requests' }
    );

    expect(messageService.warning).toHaveBeenCalledWith(
      'Troppe richieste: attendi 60 secondi.'
    );
  });

  it('keeps the staff session on a 401 of the member area and the public enrolment', () => {
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    authStore.login();

    for (const url of ['/api/v1/association-area/me', '/api/v1/association-public/enrolment/abc']) {
      http.get(url).subscribe({ error: () => undefined });
      httpTesting.expectOne(url).flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });
    }

    expect(authStore.isAuthenticated()).toBe(true);
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('logs out and redirects to /login on 401 on protected endpoint', () => {
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    authStore.login();
    expect(authStore.isAuthenticated()).toBe(true);

    http.get('/api/v1/documents').subscribe({
      error: () => undefined,
    });

    const req = httpTesting.expectOne('/api/v1/documents');
    req.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });

    expect(authStore.isAuthenticated()).toBe(false);
    expect(router.navigate).toHaveBeenCalledWith(['/login'], expect.anything());
  });

  it('leaves statuses declared as handled by the caller alone', () => {
    const context = new HttpContext().set(HANDLED_ERROR_STATUSES, [404, 409]);
    http.get('/api/x', { context }).subscribe({ error: () => undefined });
    httpTesting
      .expectOne('/api/x')
      .flush({ code: 'invalid_transition' }, { status: 409, statusText: 'Conflict' });
    expect(messageService.warning).not.toHaveBeenCalled();
    expect(messageService.error).not.toHaveBeenCalled();

    http.get('/api/y', { context }).subscribe({ error: () => undefined });
    httpTesting
      .expectOne('/api/y')
      .flush({ message: 'Boom' }, { status: 500, statusText: 'Server Error' });
    expect(messageService.error).toHaveBeenCalledWith('Boom');
  });

  it('displays formatted RFC 9457 ValidationProblemDetails errors on 422', () => {
    http.post('/api/v1/sales/invoices', {}).subscribe({ error: () => undefined });

    httpTesting.expectOne('/api/v1/sales/invoices').flush(
      {
        title: 'Unprocessable Entity',
        status: 422,
        detail: 'The given data was invalid.',
        errors: {
          client_id: ['Il cliente è obbligatorio.'],
          items: ['Inserire almeno una riga.'],
        },
      },
      { status: 422, statusText: 'Unprocessable Entity' }
    );

    expect(messageService.error).toHaveBeenCalledWith(
      'client_id: Il cliente è obbligatorio.; items: Inserire almeno una riga.'
    );
  });

  it('gracefully warns on 404 and 503 for unmigrated backend modules without crashing', () => {
    http.get('/api/v1/phase-c/module').subscribe({ error: () => undefined });
    httpTesting
      .expectOne('/api/v1/phase-c/module')
      .flush({ detail: 'Endpoint non ancora disponibile.' }, { status: 404, statusText: 'Not Found' });
    expect(messageService.warning).toHaveBeenCalledWith('Endpoint non ancora disponibile.');

    http.get('/api/v1/phase-c/unavailable').subscribe({ error: () => undefined });
    httpTesting
      .expectOne('/api/v1/phase-c/unavailable')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    expect(messageService.warning).toHaveBeenCalledWith('ERRORS.SERVICE_UNAVAILABLE');
  });
});
