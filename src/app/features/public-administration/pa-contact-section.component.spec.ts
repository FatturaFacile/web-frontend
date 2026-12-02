import { TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { NzMessageService } from 'ng-zorro-antd/message';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContactResource, I18nService, PublicAdministrationApiService } from '@core';
import { icons } from '../../icons-provider';
import { nsoEndpointValidator, recipientCodeValidator } from './pa-codes';
import { PaContactControls } from './pa-contact.form';
import { PaContactSectionComponent } from './pa-contact-section.component';

describe('PaContactSectionComponent', () => {
  const api = {
    lookupIpa: vi.fn(),
    searchIpa: vi.fn(),
    verifyContactIpa: vi.fn(),
  };
  const message = { success: vi.fn(), error: vi.fn() };
  const office = {
    id: 'o-1',
    office_code: 'UF1234',
    office_name: 'Ufficio fatturazione',
    administration_name: 'ASL Roma',
    is_healthcare: true,
  };

  function controls(overrides: { pa?: boolean; code?: string } = {}): PaContactControls {
    const pa = new FormControl(overrides.pa ?? false, { nonNullable: true });
    return {
      sdi_code: new FormControl(overrides.code ?? '', {
        nonNullable: true,
        validators: [recipientCodeValidator(() => pa.value)],
      }),
      is_public_administration: pa,
      is_healthcare_entity: new FormControl(false, { nonNullable: true }),
      nso_endpoint_id: new FormControl('', {
        nonNullable: true,
        validators: [nsoEndpointValidator],
      }),
    };
  }

  function create(c: PaContactControls, contact: ContactResource | null = null) {
    const fixture = TestBed.createComponent(PaContactSectionComponent);
    fixture.componentRef.setInput('controls', c);
    fixture.componentRef.setInput('contact', contact);
    fixture.detectChanges();
    return fixture;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [PaContactSectionComponent],
      providers: [
        provideNzIcons(icons),
        { provide: PublicAdministrationApiService, useValue: api },
        { provide: NzMessageService, useValue: message },
        { provide: I18nService, useValue: { translate: (key: string) => key } },
      ],
    });
  });

  it('shows the section title from the dictionary and the IPA fields only for a public administration', () => {
    const c = controls();
    const fixture = create(c);
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('legend')?.textContent).toContain('PA.UI.contact.section');
    expect(root.querySelector('[data-testid="ipa-code"]')).toBeNull();

    c.is_public_administration.setValue(true);
    fixture.detectChanges();

    expect(root.querySelector('[data-testid="ipa-code"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="healthcare-flag"]')).not.toBeNull();
  });

  it('upper-cases the code and enables the verification only for 6 valid characters', () => {
    const c = controls({ pa: true });
    const fixture = create(c);
    const button = () =>
      fixture.nativeElement.querySelector('[data-testid="ipa-verify"]') as HTMLButtonElement;

    c.sdi_code.setValue('uf12');
    fixture.detectChanges();
    expect(c.sdi_code.value).toBe('UF12');
    expect(button().disabled).toBe(true);

    c.sdi_code.setValue('uf1234');
    fixture.detectChanges();
    expect(c.sdi_code.value).toBe('UF1234');
    expect(c.sdi_code.valid).toBe(true);
    expect(button().disabled).toBe(false);
  });

  it('explains an invalid code with the dictionary text', () => {
    const c = controls({ pa: true });
    const fixture = create(c);
    c.sdi_code.setValue('ABCDEFG');
    c.sdi_code.markAsTouched();
    fixture.detectChanges();

    expect(c.sdi_code.hasError('sdiCode')).toBe(true);
    expect(fixture.componentInstance['ipaError']()).toBe('PA.ERR.ipa_invalid');
  });

  it('verifies a new code through the lookup and shows the status tag, the office and the administration', async () => {
    api.lookupIpa.mockReturnValue(
      of({
        success: true,
        message: 'Checked',
        data: { code: 'UF1234', status: 'verified', source: 'ipa', reason: null, office },
      }),
    );
    const c = controls({ pa: true, code: 'UF1234' });
    const fixture = create(c);

    await fixture.componentInstance['verify']();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(api.lookupIpa).toHaveBeenCalledWith('UF1234', true);
    expect(root.querySelector('[data-testid="ipa-status"]')?.textContent).toContain(
      'PA.IPA.STATUS.verified',
    );
    expect(root.querySelector('[data-testid="ipa-result"]')?.textContent).toContain(
      'Ufficio fatturazione',
    );
    expect(root.querySelector('[data-testid="ipa-result"]')?.textContent).toContain('ASL Roma');
    expect(message.success).toHaveBeenCalledWith('Checked');
  });

  it('verifies a saved customer with the code it was saved with through its own endpoint', async () => {
    api.verifyContactIpa.mockReturnValue(
      of({
        success: true,
        message: 'Checked',
        data: {
          status: 'inactive',
          source: 'ipa',
          office: null,
          contact: { ipa_verified_at: '2026-12-01T09:00:00Z' },
        },
      }),
    );
    const contact = { id: 'c-1', sdi_code: 'UF1234' } as ContactResource;
    const fixture = create(controls({ pa: true, code: 'UF1234' }), contact);

    await fixture.componentInstance['verify']();

    expect(api.verifyContactIpa).toHaveBeenCalledWith('c-1');
    expect(api.lookupIpa).not.toHaveBeenCalled();
  });

  it('shows the verification stored with the customer until the code is edited', () => {
    const contact = {
      id: 'c-1',
      sdi_code: 'UF1234',
      ipa_status: 'verified',
      ipa_office_name: 'Ufficio fatturazione',
      ipa_administration_name: 'ASL Roma',
      ipa_verified_at: '2026-11-30T09:00:00Z',
    } as ContactResource;
    const c = controls({ pa: true, code: 'UF1234' });
    const fixture = create(c, contact);
    const text = () =>
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="ipa-result"]')
        ?.textContent ?? '';

    expect(text()).toContain('PA.IPA.STATUS.verified');
    expect(text()).toContain('Ufficio fatturazione');

    c.sdi_code.setValue('UF9999');
    fixture.detectChanges();

    expect(text()).not.toContain('PA.IPA.STATUS.verified');
    expect(text()).toContain('PA.UI.contact.not_verified');
  });

  it('shows the NSO endpoint only for a healthcare entity and validates its pattern', () => {
    const c = controls({ pa: true });
    const fixture = create(c);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="nso-endpoint"]')).toBeNull();

    c.is_healthcare_entity.setValue(true);
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="nso-endpoint"]')).not.toBeNull();

    c.nso_endpoint_id.setValue('bad');
    expect(c.nso_endpoint_id.hasError('paNsoEndpoint')).toBe(true);
    c.nso_endpoint_id.setValue('0201:ABC123');
    expect(c.nso_endpoint_id.valid).toBe(true);
  });
});
