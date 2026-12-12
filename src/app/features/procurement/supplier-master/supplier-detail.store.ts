import { inject } from '@angular/core';
import { SupplierMasterApiService } from '@data-access/procurement/supplier-master-api.service';
import {
  AnswerInput,
  Certification,
  CertificationCatalog,
  CertificationInput,
  CertificationsResult,
  Onboarding,
  OverrideInput,
  PoEligibility,
  PoOverride,
  RatingCurrent,
  RatingSnapshot,
  SupplierProfile,
  SupplierProfileInput,
  VerificationStatus,
} from '@domain/procurement/supplier-master.models';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { catchError, finalize, Observable, of, tap } from 'rxjs';
import { extractApiErrorMessage } from '../requisitions/pr-status.helpers';
import { fieldErrors, isForbidden } from './supplier-master.helpers';

export type DetailBusy =
  | 'profile'
  | 'saveProfile'
  | 'certifications'
  | 'certificationSave'
  | 'onboarding'
  | 'answers'
  | 'rating'
  | 'recalculate'
  | 'eligibility'
  | 'overrides'
  | 'override';

export interface SupplierDetailState {
  supplierId: string | null;
  profile: SupplierProfile | null;
  certifications: CertificationsResult | null;
  catalog: CertificationCatalog | null;
  onboarding: Onboarding | null;
  onboardingLoaded: boolean;
  rating: RatingCurrent | null;
  history: RatingSnapshot[];
  eligibility: PoEligibility | null;
  overrides: PoOverride[];
  busy: Partial<Record<DetailBusy, boolean>>;
  error: string | null;
  fieldErrors: Record<string, string>;
  /** The last action was refused by the permission check (HTTP 403). */
  forbidden: boolean;
}

const initialState: SupplierDetailState = {
  supplierId: null,
  profile: null,
  certifications: null,
  catalog: null,
  onboarding: null,
  onboardingLoaded: false,
  rating: null,
  history: [],
  eligibility: null,
  overrides: [],
  busy: {},
  error: null,
  fieldErrors: {},
  forbidden: false,
};

/** Signal store of one supplier: master data, certifications, ESG onboarding, rating and PO eligibility. */
export const SupplierDetailStore = signalStore(
  withState(initialState),
  withMethods((store, api = inject(SupplierMasterApiService)) => {
    const setBusy = (key: DetailBusy, value: boolean): void =>
      patchState(store, (state) => ({ busy: { ...state.busy, [key]: value } }));

    /** Runs a request with a busy flag; a failure fills the error state and the field errors. */
    const run = <T>(
      key: DetailBusy,
      source: Observable<T>,
      onSuccess: (value: T) => void,
      onFailure?: () => void,
    ): void => {
      setBusy(key, true);
      // The eligibility check starts together with the profile: it must not wipe the load error of the profile.
      if (key !== 'eligibility') {
        patchState(store, { error: null, fieldErrors: {}, forbidden: false });
      }
      source
        .pipe(
          tap((value) => onSuccess(value)),
          catchError((err: unknown) => {
            patchState(store, {
              error: extractApiErrorMessage(err) || String(err),
              fieldErrors: fieldErrors(err),
              forbidden: isForbidden(err),
            });
            onFailure?.();
            return of(null);
          }),
          finalize(() => setBusy(key, false)),
        )
        .subscribe();
    };

    const id = (): string => store.supplierId() ?? '';

    return {
      select(supplierId: string): void {
        if (store.supplierId() !== supplierId) {
          patchState(store, { ...initialState, supplierId });
        }
      },

      clearError(): void {
        patchState(store, { error: null, fieldErrors: {}, forbidden: false });
      },

      loadProfile(): void {
        run('profile', api.profile(id()), (profile) => patchState(store, { profile }));
      },

      saveProfile(input: SupplierProfileInput, done?: (profile: SupplierProfile) => void): void {
        run('saveProfile', api.saveProfile(id(), input), (profile) => {
          patchState(store, { profile });
          done?.(profile);
        });
      },

      loadCertifications(): void {
        run('certifications', api.certifications(id()), (certifications) =>
          patchState(store, { certifications }),
        );
        if (store.catalog() === null) {
          api
            .certificationCatalog()
            .pipe(catchError(() => of(null)))
            .subscribe((catalog) => patchState(store, { catalog }));
        }
      },

      addCertification(input: CertificationInput, done?: (certification: Certification) => void): void {
        run('certificationSave', api.addCertification(id(), input), (certification) => {
          done?.(certification);
        });
      },

      updateCertification(
        certificationId: string,
        input: CertificationInput,
        done?: (certification: Certification) => void,
      ): void {
        run('certificationSave', api.updateCertification(certificationId, input), (certification) => {
          done?.(certification);
        });
      },

      verifyCertification(certificationId: string, status: VerificationStatus, done?: () => void): void {
        run('certificationSave', api.verifyCertification(certificationId, status), () => done?.());
      },

      deleteCertification(certificationId: string, done?: () => void): void {
        run('certificationSave', api.deleteCertification(certificationId), () => done?.());
      },

      loadOnboarding(): void {
        run('onboarding', api.onboarding(id()), (onboarding) =>
          patchState(store, { onboarding, onboardingLoaded: true }),
        );
      },

      startOnboarding(): void {
        run('onboarding', api.startOnboarding(id()), (onboarding) =>
          patchState(store, { onboarding, onboardingLoaded: true }),
        );
      },

      /** Autosave of the answers; the score and the checklist of the answer replace the stored ones. */
      saveAnswers(answers: AnswerInput[], done?: () => void): void {
        const onboarding = store.onboarding();
        if (!onboarding || answers.length === 0) {
          return;
        }
        run('answers', api.saveAnswers(onboarding.id, answers), (saved) => {
          patchState(store, { onboarding: saved });
          done?.();
        });
      },

      submitOnboarding(done?: () => void): void {
        const onboarding = store.onboarding();
        if (!onboarding) {
          return;
        }
        run('onboarding', api.submitOnboarding(onboarding.id), (saved) => {
          patchState(store, { onboarding: saved });
          done?.();
        });
      },

      decideOnboarding(decision: 'approve' | 'reject', notes: string | null, done?: () => void): void {
        const onboarding = store.onboarding();
        if (!onboarding) {
          return;
        }
        run('onboarding', api.decideOnboarding(onboarding.id, decision, notes), (saved) => {
          patchState(store, { onboarding: saved });
          done?.();
        });
      },

      loadRating(): void {
        run('rating', api.rating(id()), (rating) => patchState(store, { rating }));
        api
          .ratingHistory(id())
          .pipe(catchError(() => of([] as RatingSnapshot[])))
          .subscribe((history) => patchState(store, { history }));
      },

      recalculateRating(done?: () => void): void {
        run('recalculate', api.recalculateRating(id()), () => {
          done?.();
        });
      },

      loadEligibility(): void {
        run('eligibility', api.eligibility(id()), (eligibility) => patchState(store, { eligibility }));
      },

      loadOverrides(): void {
        run('overrides', api.overrides(id()), (overrides) => patchState(store, { overrides }));
      },

      grantOverride(input: OverrideInput, done?: () => void): void {
        run('override', api.grantOverride(id(), input), () => done?.());
      },

      revokeOverride(overrideId: string, done?: () => void): void {
        run('override', api.revokeOverride(overrideId), () => done?.());
      },
    };
  }),
);
