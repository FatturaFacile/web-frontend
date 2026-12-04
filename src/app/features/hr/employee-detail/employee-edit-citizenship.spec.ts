import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env';
import { EmployeeResource } from '@core';
import { NzMessageService } from 'ng-zorro-antd/message';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EmployeeEditComponent } from './employee-edit.component';
import { provideKeyTranslations } from './employee-360.testing';

const API = environment.apiBaseUrl;

interface Internals {
  form: { value: Record<string, unknown>; patchValue(value: Record<string, unknown>): void };
  open(): void;
  submit(): void;
}

describe('EmployeeEditComponent citizenship', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ...provideKeyTranslations(), { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } }],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    document.body.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = ''));
  });

  function setup(flag: boolean | null | undefined): Internals {
    const fixture = TestBed.createComponent(EmployeeEditComponent);

    fixture.componentRef.setInput('employee', { id: 'e1', first_name: 'Mario', last_name: 'Rossi', is_eu_eea_ch_citizen: flag, employment_status: 'active' } as EmployeeResource);
    fixture.detectChanges();

    const internals = fixture.componentInstance as unknown as Internals;

    internals.open();

    return internals;
  }

  it.each([
    [true, 'yes', true],
    [false, 'no', false],
    [null, '', null],
    [undefined, '', null],
  ])('maps %s to the form value %j and back to %s in the payload', (flag, formValue, sent) => {
    const internals = setup(flag);

    expect(internals.form.value['is_eu_eea_ch_citizen']).toBe(formValue);

    internals.submit();

    const request = http.expectOne({ method: 'PUT', url: `${API}/hr/employees/e1` });

    expect(request.request.body['is_eu_eea_ch_citizen']).toBe(sent);
    request.flush({ data: {} });
  });

  it('sends the citizenship the user chose', () => {
    const internals = setup(null);

    internals.form.patchValue({ is_eu_eea_ch_citizen: 'yes' });
    internals.submit();

    const request = http.expectOne({ method: 'PUT', url: `${API}/hr/employees/e1` });

    expect(request.request.body).toMatchObject({ first_name: 'Mario', last_name: 'Rossi', is_eu_eea_ch_citizen: true });
    request.flush({ data: {} });
  });
});
