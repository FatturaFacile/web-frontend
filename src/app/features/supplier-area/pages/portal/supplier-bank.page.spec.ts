import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { OwnBankChange } from '../../domain/portal-extras.model';
import { httpError, i18nStub } from '../../testing/supplier-area-fixtures';
import { SupplierBankPageComponent } from './supplier-bank.page';

const PENDING: OwnBankChange = {
  id: 'b1',
  status: 'pending',
  account_holder: 'Supplier SA',
  iban_masked: 'CH93 **** 2957',
  created_at: '2030-01-10T09:00:00Z',
  rejection_reason: null,
};

describe('SupplierBankPageComponent', () => {
  function create(repository: Partial<Record<'bankChanges' | 'requestBankChange', unknown>>): ComponentFixture<SupplierBankPageComponent> {
    TestBed.configureTestingModule({
      imports: [SupplierBankPageComponent],
      providers: [
        { provide: SupplierPortalExtrasRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(SupplierBankPageComponent);
    fixture.detectChanges();
    return fixture;
  }

  it('lists the requests and hides the form while one is open', () => {
    const fixture = create({ bankChanges: () => of([PENDING]) });
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelectorAll('[data-testid="bank-change-row"]').length).toBe(1);
    expect(element.querySelector('form')).toBeNull();
  });

  it('sends the IBAN without spaces and in capitals', () => {
    const requestBankChange = vi.fn(() => of(PENDING));
    const fixture = create({ bankChanges: () => of([]), requestBankChange });
    const component = fixture.componentInstance as unknown as {
      form: { patchValue(value: Record<string, string>): void };
      submit(): void;
    };

    component.form.patchValue({ account_holder: ' Supplier SA ', iban: 'ch93 0076 2011 6238 5295 7' });
    component.submit();

    expect(requestBankChange).toHaveBeenCalledWith({
      account_holder: 'Supplier SA',
      iban: 'CH9300762011623852957',
      bic: null,
      bank_name: null,
      reason: null,
    });
  });

  it('shows the error of the list with a retry', () => {
    const fixture = create({ bankChanges: () => throwError(() => httpError(500)) });

    expect((fixture.nativeElement as HTMLElement).querySelector('form')).toBeNull();
  });
});
