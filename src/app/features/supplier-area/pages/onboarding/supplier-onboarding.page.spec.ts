import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nService } from '@core/i18n/i18n.service';
import { SupplierPortalExtrasRepository } from '../../data-access/repositories/supplier-portal-extras.repository';
import { latestSubmission, missingMandatory, PortalSelfView, PortalSubmission } from '../../domain/portal-extras.model';
import { httpError, i18nStub, messageStub } from '../../testing/supplier-area-fixtures';
import { SupplierOnboardingPageComponent } from './supplier-onboarding.page';

const SENT: PortalSubmission = {
  id: 's1',
  requirement_id: 'r1',
  status: 'submitted',
  reference: 'DURC-1',
  issued_at: '2030-01-01',
  expires_at: '2030-05-01',
  is_expired: false,
  original_name: 'durc.pdf',
  rejection_reason: null,
  created_at: '2030-01-02T08:00:00Z',
};

function view(overrides: Partial<PortalSelfView> = {}): PortalSelfView {
  return {
    supplier_id: 'sup',
    company_name: 'Acme SA',
    vat_number: 'CHE-1',
    fiscal_code: null,
    email: 'info@acme.test',
    phone: null,
    pec: null,
    sdi_code: null,
    country: 'CH',
    iban_masked: null,
    qualification_status: 'pending',
    onboarding_status: 'invited',
    status_reason: null,
    can_edit: true,
    requirements: [
      { id: 'r1', code: 'A', name: 'Register extract', country: 'CH', is_mandatory: true, requires_expiry: true, legal_reference: null, issuing_authority: null },
      { id: 'r2', code: 'B', name: 'Insurance', country: 'CH', is_mandatory: true, requires_expiry: false, legal_reference: null, issuing_authority: 'Insurer' },
    ],
    documents: [SENT],
    ...overrides,
  };
}

describe('Supplier onboarding page', () => {
  const repository = {
    me: vi.fn(),
    register: vi.fn(),
    uploadDocument: vi.fn(),
    submitForReview: vi.fn(),
  };
  let fixture: ComponentFixture<SupplierOnboardingPageComponent>;

  function render(data: PortalSelfView): HTMLElement {
    repository.me.mockReturnValue(of(data));
    fixture = TestBed.createComponent(SupplierOnboardingPageComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [SupplierOnboardingPageComponent],
      providers: [
        { provide: SupplierPortalExtrasRepository, useValue: repository },
        { provide: I18nService, useValue: i18nStub() },
        { provide: NzMessageService, useValue: messageStub() },
      ],
    });
  });

  it('finds the newest version and the missing mandatory documents', () => {
    const data = view();

    expect(latestSubmission(data, 'r1')?.id).toBe('s1');
    expect(latestSubmission(data, 'r2')).toBeNull();
    expect(missingMandatory(data).map((requirement) => requirement.id)).toEqual(['r2']);
    expect(missingMandatory(view({ documents: [{ ...SENT, status: 'rejected' }] })).length).toBe(2);
  });

  it('prefills the registration and sends it in the wire shape', () => {
    render(view());
    repository.register.mockReturnValue(of({ status: 'registration_submitted', country: 'CH' }));
    const component = fixture.componentInstance as unknown as {
      registrationForm: { patchValue(value: Record<string, string>): void };
      register(): void;
    };

    component.registrationForm.patchValue({ addressLine: 'Via 1', postalCode: '6900', city: 'Lugano', contactName: 'Anna' });
    component.register();

    expect(repository.register).toHaveBeenCalledWith(
      expect.objectContaining({ legal_name: 'Acme SA', country: 'CH', vat_number: 'CHE-1', tax_code: null, contact_email: 'info@acme.test' }),
    );
  });

  it('is read only once the buyer reviews', () => {
    const element = render(view({ onboarding_status: 'under_review', can_edit: false }));

    expect(element.querySelector('form')).toBeNull();
    expect(element.textContent).toContain('SUPPLIER_SELF.ONBOARDING.LOCKED');
  });

  it('shows why the page could not load', () => {
    repository.me.mockReturnValue(throwError(() => httpError(500)));
    fixture = TestBed.createComponent(SupplierOnboardingPageComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('SUPPLIER_AREA.ERROR.GENERIC');
  });
});
