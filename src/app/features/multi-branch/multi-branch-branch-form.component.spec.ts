import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { en_US, provideNzI18n } from 'ng-zorro-antd/i18n';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { beforeEach, describe, expect, it } from 'vitest';
import { CompanyBranchPayload } from '@core';
import { icons } from '../../icons-provider';
import { MultiBranchBranchFormComponent } from './multi-branch-branch-form.component';

describe('MultiBranchBranchFormComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideNzI18n(en_US),
        provideNzIcons(icons),
      ],
    });
  });

  function create(jurisdiction: 'IT' | 'CH') {
    const fixture = TestBed.createComponent(MultiBranchBranchFormComponent);
    fixture.componentRef.setInput('jurisdiction', jurisdiction);
    fixture.detectChanges();
    const saved: CompanyBranchPayload[] = [];
    fixture.componentInstance.saved.subscribe((payload) => saved.push(payload));
    return { fixture, saved, el: fixture.nativeElement as HTMLElement };
  }

  it('shows the BUR / REE, ZEFIX, canton and QR-IBAN fields for a Swiss company only', () => {
    const { el } = create('CH');

    expect(el.querySelector('[data-test="section-ch"]')).not.toBeNull();
    expect(el.querySelector('[data-test="f-bur-ree"]')).not.toBeNull();
    expect(el.querySelector('[data-test="f-zefix-uid"]')).not.toBeNull();
    expect(el.querySelector('[data-test="f-qr-iban"]')).not.toBeNull();
    expect(el.querySelector('[data-test="section-it"]')).toBeNull();
    expect(el.querySelector('[data-test="f-rea-unit"]')).toBeNull();
  });

  it('shows the REA fields and the Art. 36 activity for an Italian company only', () => {
    const { el } = create('IT');

    expect(el.querySelector('[data-test="section-it"]')).not.toBeNull();
    expect(el.querySelector('[data-test="f-rea-unit"]')).not.toBeNull();
    expect(el.querySelector('[data-test="f-art36-activity"]')).not.toBeNull();
    expect(el.querySelector('[data-test="section-ch"]')).toBeNull();
    expect(el.querySelector('[data-test="f-qr-iban"]')).toBeNull();
  });

  it('does not emit an Italian registered branch without its REA data and emits it once complete', () => {
    const { fixture, saved } = create('IT');
    const component = fixture.componentInstance;

    component.form.patchValue({
      branch_code: 'IT-MIL',
      name: 'Milano',
      branch_type: 'RegisteredBranch_SuccursaleZEFIX_UnitaLocaleREA',
    });
    component['submit']();
    expect(saved).toHaveLength(0);
    expect(component['errorOf']('rea_office_province')).toBe('rea_province_required');

    component.form.patchValue({ rea_office_province: 'MI', rea_local_unit_number: '1234567' });
    component['submit']();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      branch_code: 'IT-MIL',
      rea_office_province: 'MI',
      rea_local_unit_number: '1234567',
    });
    expect(saved[0]).not.toHaveProperty('canton_code');
  });

  it('checks the canton, its language and the QR-IBAN of a Swiss branch', () => {
    const { fixture, saved } = create('CH');
    const component = fixture.componentInstance;

    component.form.patchValue({
      branch_code: 'TI-LUG',
      name: 'Lugano',
      branch_type: 'RegisteredBranch_SuccursaleZEFIX_UnitaLocaleREA',
      canton_code: 'TI',
      default_language: 'de',
      bur_ree_establishment_id: '12345678',
      zefix_branch_uid: 'CHE-123.456.789',
    });
    expect(component['errorOf']('default_language')).toBe('language_not_cantonal');

    component.form.patchValue({ default_language: 'it', qr_iban: 'CH93 0076 2011 6238 5295 7' });
    expect(component['errorOf']('qr_iban')).toBe('qr_iban_invalid');

    component.form.patchValue({ qr_iban: 'CH44 3199 9123 0008 8901 2' });
    component['submit']();
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      canton_code: 'TI',
      default_language: 'it',
      qr_iban: 'CH44 3199 9123 0008 8901 2',
    });
    expect(saved[0]).not.toHaveProperty('rea_office_province');
  });
});
