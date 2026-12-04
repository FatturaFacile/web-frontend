import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService, PaInvoiceValidation, PublicAdministrationApiService } from '@core';
import { icons } from '../../icons-provider';
import { PaInvoiceValidationDrawerComponent } from './pa-invoice-validation-drawer.component';

describe('PaInvoiceValidationDrawerComponent', () => {
  const api = { validateInvoice: vi.fn() };

  const blocked: PaInvoiceValidation = {
    valid: false,
    format: 'FPA12',
    public_administration: true,
    issues: [
      { code: 'general', field: 'invoice', line: null, message: 'General problem' },
      {
        code: 'cig_invalid',
        field: 'items.1.pa_cig',
        line: null,
        message: 'CIG of the line is not valid',
      },
      {
        code: 'ipa_code_missing',
        field: 'contact.sdi_code',
        line: null,
        message: 'Missing office code',
      },
    ],
    schema_errors: ['Element Foo is not expected'],
  };

  function create(invoiceId: string | null) {
    const fixture = TestBed.createComponent(PaInvoiceValidationDrawerComponent);
    fixture.componentRef.setInput('invoiceId', invoiceId);
    fixture.detectChanges();
    return fixture;
  }

  const body = (): HTMLElement => document.body;

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [PaInvoiceValidationDrawerComponent],
      providers: [
        provideNzIcons(icons),
        { provide: PublicAdministrationApiService, useValue: api },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
      ],
    });
  });

  it('does not call the API while closed', () => {
    create(null);

    expect(api.validateInvoice).not.toHaveBeenCalled();
  });

  it('lists the blocking issues of the API with their line, and the schema violations', async () => {
    api.validateInvoice.mockReturnValue(of({ success: true, message: 'ok', data: blocked }));
    const fixture = create('inv-1');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.validateInvoice).toHaveBeenCalledWith('inv-1');
    const text = body().textContent ?? '';
    expect(text).toContain('PA.UI.validation.blocked');
    expect(text).toContain('CIG of the line is not valid');
    expect(text).toContain('PA.UI.validation.line');
    expect(text).toContain('Element Foo is not expected');
    expect(body().querySelectorAll('[data-testid="pa-validation-issue"]')).toHaveLength(3);
  });

  it('puts the issues that point to a field first and offers "go to field" only for them', async () => {
    api.validateInvoice.mockReturnValue(of({ success: true, message: 'ok', data: blocked }));
    const fixture = create('inv-1');
    await fixture.whenStable();
    fixture.detectChanges();

    const views = fixture.componentInstance['views']();
    expect(views.map((v) => v.target.kind)).toEqual(['line', 'contact', 'none']);
    expect(views[0].line).toBe(2);
    expect(body().querySelectorAll('[data-testid="pa-validation-goto"]')).toHaveLength(2);
  });

  it('emits the field the user wants to go to', async () => {
    api.validateInvoice.mockReturnValue(of({ success: true, message: 'ok', data: blocked }));
    const fixture = create('inv-1');
    await fixture.whenStable();
    fixture.detectChanges();
    const selected = vi.fn();
    fixture.componentInstance.fieldSelected.subscribe(selected);

    (body().querySelector('[data-testid="pa-validation-goto"]') as HTMLButtonElement).click();

    expect(selected).toHaveBeenCalledWith({
      target: { kind: 'line', index: 1, field: 'pa_cig' },
      line: 2,
    });
  });

  it('shows the valid state when nothing blocks the invoice', async () => {
    api.validateInvoice.mockReturnValue(
      of({
        success: true,
        message: 'ok',
        data: { ...blocked, valid: true, issues: [], schema_errors: [] },
      }),
    );
    const fixture = create('inv-1');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(body().querySelector('[data-testid="pa-validation-valid"]')).not.toBeNull();
    expect(body().querySelector('[data-testid="pa-validation-blocked"]')).toBeNull();
  });

  it('shows the refusal of the API when the check fails', async () => {
    api.validateInvoice.mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Not allowed' } })),
    );
    const fixture = create('inv-1');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance['error']()).toBe('Not allowed');
  });
});
