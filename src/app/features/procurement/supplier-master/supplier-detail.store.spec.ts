import { TestBed } from '@angular/core/testing';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import { Onboarding, PoEligibility, SupplierProfile } from '@domain/procurement/supplier-master.models';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { SupplierDetailStore } from './supplier-detail.store';

function setup(api: Partial<SupplierMasterApiService>) {
  TestBed.configureTestingModule({
    providers: [SupplierDetailStore, { provide: SupplierMasterApiService, useValue: api }],
  });
  const store = TestBed.inject(SupplierDetailStore);
  store.select('s-1');
  return store;
}

describe('SupplierDetailStore', () => {
  it('loads the profile of the selected supplier', () => {
    const profile = { supplier_id: 's-1' } as SupplierProfile;
    const api = vi.fn(() => of(profile));
    const store = setup({ profile: api });

    store.loadProfile();

    expect(api).toHaveBeenCalledWith('s-1');
    expect(store.profile()).toBe(profile);
    expect(store.busy()['profile']).toBe(false);
  });

  it('keeps the field errors of a failed save', () => {
    const store = setup({
      saveProfile: vi.fn(() =>
        throwError(() => ({
          status: 422,
          error: {
            message: 'Invalid',
            errors: { uid_number: ['supplier_master.validation.uid_invalid'] },
          },
        })),
      ),
    });
    const done = vi.fn();

    store.saveProfile({ country_code: 'CH', legal_name: 'A', supplier_type: 'goods' }, done);

    expect(done).not.toHaveBeenCalled();
    expect(store.fieldErrors()).toEqual({ uid_number: 'supplier_master.validation.uid_invalid' });
    expect(store.forbidden()).toBe(false);
    expect(store.busy()['saveProfile']).toBe(false);
  });

  it('flags a refused decision (403) without losing the onboarding', () => {
    const onboarding = { id: 'o1', status: 'submitted' } as Onboarding;
    const store = setup({
      onboarding: vi.fn(() => of(onboarding)),
      decideOnboarding: vi.fn(() =>
        throwError(() => ({ status: 403, error: { message: 'Forbidden' } })),
      ),
    });
    store.loadOnboarding();

    store.decideOnboarding('approve', null);

    expect(store.forbidden()).toBe(true);
    expect(store.onboarding()).toBe(onboarding);
  });

  it('replaces the onboarding with the saved answers and skips an empty save', () => {
    const first = { id: 'o1', status: 'draft' } as Onboarding;
    const saved = { id: 'o1', status: 'in_progress', overall_score: 50 } as Onboarding;
    const saveAnswers = vi.fn(() => of(saved));
    const store = setup({ onboarding: vi.fn(() => of(first)), saveAnswers });
    store.loadOnboarding();

    store.saveAnswers([]);
    expect(saveAnswers).not.toHaveBeenCalled();

    store.saveAnswers([{ question_id: 'q', value: true }]);
    expect(saveAnswers).toHaveBeenCalledWith('o1', [{ question_id: 'q', value: true }]);
    expect(store.onboarding()?.overall_score).toBe(50);
  });

  it('keeps the eligibility and resets when another supplier is selected', () => {
    const eligibility = { issue: { eligible: false } } as unknown as PoEligibility;
    const store = setup({ eligibility: vi.fn(() => of(eligibility)) });
    store.loadEligibility();
    expect(store.eligibility()).toBe(eligibility);

    store.select('s-2');

    expect(store.eligibility()).toBeNull();
    expect(store.supplierId()).toBe('s-2');
  });

  it('calls back after a certification is verified', () => {
    const verify = vi.fn(() => of({}));
    const done = vi.fn();
    const store = setup({ verifyCertification: verify as never });

    store.verifyCertification('c1', 'verified', done);

    expect(verify).toHaveBeenCalledWith('c1', 'verified');
    expect(done).toHaveBeenCalled();
  });
});
